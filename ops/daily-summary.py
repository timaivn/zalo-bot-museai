#!/usr/bin/env python3
"""Daily summary for the Zalo store (P3.8, dot 3).

Computes one row per day for the `daily_summary` table + one JSON file:
  ~/workspace/goals/zalo-connection-maintenance/hidden_files/daily-summary-<YYYY-MM-DD>.json

What it counts (all timestamps Asia/Ho_Chi_Minh, day = 00:00-24:00 +07):
  - total_msgs / incoming (is_self=0) / self_msgs (is_self=1) in the day.
  - new_threads: thread_id whose FIRST message ever falls inside the day.
    NOTE: the store starts with a backfill (09/11), so "new" on backfill
    days mostly means "first seen in the store", not truly new.
  - waiting_p0/p1/p2: threads with at least one inbound message still
    unanswered at the end of the day (same definition as poll-inbox.py
    `waiting_priority`: oldest unanswered inbound; last outbound wins).
    Thresholds follow poll-inbox.py exactly: P0 wait > 24h, P1 >= 2h,
    P2 < 2h. (The P3.8 task text said P1 6-24h / P2 <6h, but the code
    in poll-inbox.py uses P1_HOURS=2 -- code wins, discrepancy is
    recorded in p38-daily-summary.md. On 11/11 both give the same
    counts: no thread waits between 2h and 6h.)
  - top_topics: simple keyword hits on that day's message text
    (diacritic-folded, like poll-inbox.py `norm`). Groups are taken
    from the topics already observed in insight-summary.json
    (2026-11-11) -- no new topics invented. Caveat: most texts are
    long reposted product price-lists, so one listing forwarded many
    times counts many times; keyword hits are a rough signal, not a
    topic classifier.

Usage:
  python3 daily-summary.py [--date YYYY-MM-DD]   # default: yesterday (+07)
  python3 daily-summary.py --date 2026-11-10
  python3 daily-summary.py --date 2026-11-11     # partial day, snapshot = now

Idempotent: re-running a date does INSERT OR REPLACE on the same
`date` PRIMARY KEY row and overwrites the same JSON file -- never
duplicates. No message text, name, UID, phone or email is written
to the table or the JSON file (counts + topic labels only).
No Zalo send. No sidecar code touched.

DB access: counts are read from a mode=ro connection; only the single
INSERT OR REPLACE into `daily_summary` uses a short read-write
connection. The table must exist first (created by the P3.8 migration,
CREATE TABLE IF NOT EXISTS).
Test-only env overrides: ZALO_SUMMARY_DB, ZALO_SUMMARY_OUTDIR.
"""
import argparse
import json
import os
import sqlite3
import sys
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOME = Path.home()
REPO = HOME / "workspace/tools/repos/2anh-zalo-bot"
DB_PATH = Path(os.environ.get(
    "ZALO_SUMMARY_DB", REPO / "data/zalo.sqlite"))
OUT_DIR = Path(os.environ.get(
    "ZALO_SUMMARY_OUTDIR",
    HOME / "workspace/goals/zalo-connection-maintenance/hidden_files"))
TZ = timezone(timedelta(hours=7))  # Asia/Ho_Chi_Minh (no DST)

# P1.6 thresholds, copied from poll-inbox.py (P1_HOURS=2, P0_HOURS=24).
P1_HOURS = 2
P0_HOURS = 24

# Keyword groups, folded (no diacritics, lowercase) -- labels + keywords
# mirror the topics already in insight-summary.json (2026-11-11). A group
# is only reported when it has >= 1 hit that day.
TOPIC_KEYWORDS = {
    "phu_tung_o_to": ["phu tung", "phu kien", "man hinh", "camera hanh trinh",
                      "gat mua", "the nho", "bao gia", "o to", "ford"],
    "pickleball": ["pickleball", "xep ve", "diem danh", "doi san"],
    "vot_pickleball": ["vot", "luzz", "rpm", "boom usa", "omni", "gen 5",
                       "ky gui", "mua ban"],
    "greenfield_20_11": ["greenfield", "20/11", "20-11", "lang hoa",
                         "thay co", "lop 3a6", "lop 9", "lop 1a6"],
    "tuyen_dung_viec_lam": ["tuyen dung", "jobup", "ung vien", "kcn",
                            "bhxh", "vieclam", "viec lam"],
    "gia_dinh": ["siro", "sudoku", "luyen toan", "chup anh",
                 "concept quan ao"],
    "sunhouse_sku": ["sunhouse", "sku", "san luong", "mo hinh tinh toan"],
}


def norm(s):
    return unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower()


def day_bounds(date_str):
    """(start_ms, end_ms) for a +07 calendar day; end is exclusive."""
    d = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=TZ)
    start = int(d.timestamp() * 1000)
    end = int((d + timedelta(days=1)).timestamp() * 1000)
    return start, end


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=None,
                    help="YYYY-MM-DD, default: yesterday (+07)")
    args = ap.parse_args()
    date_str = args.date or (datetime.now(TZ) - timedelta(days=1)).strftime("%Y-%m-%d")
    try:
        start_ms, end_ms = day_bounds(date_str)
    except ValueError:
        print(f"bad --date, want YYYY-MM-DD: {args.date}", file=sys.stderr)
        return 2
    now_ms = int(datetime.now(TZ).timestamp() * 1000)
    # Waiting snapshot: end of the requested day, or now for today/partial.
    snap_ms = min(end_ms - 1, now_ms)
    is_partial = end_ms - 1 > now_ms

    con = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    total, incoming, self_msgs = con.execute(
        "SELECT COUNT(*), SUM(is_self=0), SUM(is_self=1) FROM messages"
        " WHERE timestamp_ms >= ? AND timestamp_ms < ?",
        (start_ms, end_ms)).fetchone()
    new_threads = con.execute(
        "SELECT COUNT(*) FROM (SELECT thread_id FROM messages"
        " GROUP BY thread_id HAVING MIN(timestamp_ms) >= ?"
        " AND MIN(timestamp_ms) < ?)",
        (start_ms, end_ms)).fetchone()[0]
    texts = [r[0] for r in con.execute(
        "SELECT text FROM messages WHERE timestamp_ms >= ?"
        " AND timestamp_ms < ? AND text <> ''",
        (start_ms, end_ms)).fetchall()]
    con.close()

    p0 = p1 = p2 = 0
    # Precise unanswered computation (single query, snapshot-bounded):
    # per thread, earliest inbound with no outbound after it (<= snapshot).
    con2 = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    unans_rows = con2.execute(
        "SELECT m.thread_id, MIN(m.timestamp_ms) AS first_unans"
        " FROM messages m LEFT JOIN"
        " (SELECT thread_id, MAX(timestamp_ms) AS lo FROM messages"
        "  WHERE is_self=1 AND timestamp_ms <= ? GROUP BY thread_id) l"
        " ON l.thread_id = m.thread_id"
        " WHERE m.is_self=0 AND m.timestamp_ms <= ?"
        " AND (l.lo IS NULL OR m.timestamp_ms > l.lo)"
        " GROUP BY m.thread_id",
        (snap_ms, snap_ms)).fetchall()
    con2.close()
    for _tid, first_unans in unans_rows:
        wait_h = (snap_ms - first_unans) / 3_600_000
        if wait_h > P0_HOURS:
            p0 += 1
        elif wait_h >= P1_HOURS:
            p1 += 1
        else:
            p2 += 1

    folded = [norm(t) for t in texts]
    topics = []
    for label, kws in TOPIC_KEYWORDS.items():
        n = sum(1 for t in folded if any(k in t for k in kws))
        if n:
            topics.append({"topic": label, "count": n})
    topics.sort(key=lambda x: -x["count"])

    created_at_ms = now_ms
    payload = {
        "date": date_str,
        "generated_at": datetime.fromtimestamp(now_ms / 1000, TZ).isoformat(),
        "partial_day": is_partial,
        "snapshot_at": datetime.fromtimestamp(snap_ms / 1000, TZ).isoformat(),
        "total_msgs": total or 0,
        "incoming": incoming or 0,
        "self_msgs": self_msgs or 0,
        "new_threads": new_threads,
        "waiting_p0": p0,
        "waiting_p1": p1,
        "waiting_p2": p2,
        "waiting_thresholds_hours": {"p0_gt": P0_HOURS, "p1_gte": P1_HOURS},
        "top_topics": topics,
        "notes": ("new_threads counts first-seen thread_id (backfill skew on"
                  " 09/11); top_topics counts keyword hits on text;"
                  " repeated forwards of the same listing count repeatedly."),
    }
    top_json = json.dumps(topics, ensure_ascii=False)

    con3 = sqlite3.connect(str(DB_PATH))
    con3.execute(
        "INSERT OR REPLACE INTO daily_summary"
        " (date, total_msgs, incoming, self_msgs, new_threads,"
        "  waiting_p0, waiting_p1, waiting_p2, top_topics, created_at_ms)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (date_str, payload["total_msgs"], payload["incoming"],
         payload["self_msgs"], new_threads, p0, p1, p2, top_json,
         created_at_ms))
    con3.commit()
    con3.close()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"daily-summary-{date_str}.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(payload, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
