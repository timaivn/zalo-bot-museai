#!/usr/bin/env python3
"""Zalo inbox poll - Phase 5 (file 09 in the 2anh deploy run).

Reads the sidecar SQLite store READ-ONLY and prints new messages that
match the approved scope, as JSON. The cron job runs this script every
2 minutes and delivers any matches to the user; no matches -> silence.

Scope (approved in file 09; user said "lam tiep phase tiep theo" 09/11):
  - Group messages ONLY in approved threads (Tesst) AND tagging the bot.
  - Non-self DMs (thread_type 0) addressed to the owner.
  - Never the owner's own messages (is_self=1).
  - Dedup by msg_id + watermark (state file). Anti-burst: a non-owner
    sender with >=6 messages inside 15s gets only the first forwarded,
    then is suppressed for 90s. Owner is exempt from burst suppression.
  - P1.3 trivial filter: a message that is ONLY an ack / thanks / emoji /
    sticker is still logged (output field `filtered_trivial`) but is NOT
    forwarded as a match, so no draft is composed for it. A greeting with
    real content still matches normally.
  - P1.6 waiting priority: every match carries `priority` (P0/P1/P2) from
    how long its thread has waited for a reply, plus `silent_72h: true`
    when the thread has waited >72h.

Usage: poll-inbox.py [--init]
  --init marks every message currently in the store as seen (no output
  of matches) and records the watermark. Run it once before the cron
  starts, so the backlog is never forwarded.
Test-only env overrides: ZALO_POLL_DB, ZALO_POLL_STATE.
No secret is printed. The DB is opened read-only (mode=ro).
"""
import json
import os
import sqlite3
import sys
import time
import unicodedata
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

HOME = Path.home()
REPO = HOME / "workspace/tools/repos/2anh-zalo-bot"
DB_PATH = Path(os.environ.get("ZALO_POLL_DB", REPO / "data/zalo.sqlite"))
STATE_PATH = Path(os.environ.get(
    "ZALO_POLL_STATE",
    HOME / "workspace/goals/zalo-connection-maintenance/hidden_files/zalo-inbox-poll-state.json"))
# Approved threads: Tesst (Q4 test group). Add a thread only with user approval.
APPROVED_GROUP_THREADS = {"6387627562054942050"}
BOT_DISPLAY_NAME = "Tuấn Phong"  # the account's display name; a tag renders as @<name>
BURST_COUNT = 6
BURST_WINDOW_MS = 15_000
BURST_QUIET_MS = 90_000
SEEN_CAP = 500

# P1.3 — default trivial list (diacritic-folded, lowercased; user may adjust).
# A message counts as trivial ONLY when its whole content matches one of these,
# or is emoji/punctuation-only, or is a sticker. Anything else (incl. greetings
# with real content, e.g. "chào shop, em hỏi giá...") still matches normally.
# NOTE (known limit): a bare "ok" that answers the owner's question ("gửi file
# nhé?" -> "ok") is also filtered; restoring that needs a last-outgoing check.
TRIVIAL_EXACT = {
    "ok", "oke", "okie", "okey", "okay", "okela",
    "cam on", "thanks", "thank", "thank you", "tks", "thx",
    "vang", "da", "da vang", "vang a", "da a",
    "ok a", "ok nhe", "ok nha", "da ok", "ok em", "ok anh", "ok chi",
    "hihi", "haha", "hehe", "hi hi", "ha ha",
}
STICKER_MSG_TYPES = {"chat.sticker"}
# Waiting-priority thresholds (P1.6), in hours.
P1_HOURS = 2
P0_HOURS = 24
SILENT_HOURS = 72


def is_trivial(text, msg_type):
    """True when the message is only an ack / thanks / emoji / sticker."""
    if (msg_type or "") in STICKER_MSG_TYPES:
        return True
    t = (text or "").strip()
    if not t:
        return True
    folded = norm(t)
    if folded.startswith("[nhan dan"):
        return True
    # Emoji-only / punctuation-only: no letters or digits left.
    stripped = "".join(c for c in t if not c.isspace())
    if stripped and all(not c.isalnum() for c in stripped):
        return True
    # Whole-message ack: strip punctuation, fold diacritics, collapse spaces.
    core = "".join(c if c.isalnum() or c.isspace() else " " for c in folded)
    core = " ".join(core.split())
    return core in TRIVIAL_EXACT


def waiting_priority(thread_rows, now_ms):
    """P0/P1/P2 for a thread from its oldest unanswered inbound message.

    waiting_from = ts of the earliest inbound (is_self=0) with no outbound
    (is_self=1) after it; if every inbound already has an outbound after it,
    the thread is not waiting (returns P2, 0.0h)."""
    last_out = max((r[7] for r in thread_rows if r[8] == 1), default=None)
    unanswered = [r[7] for r in thread_rows
                  if r[8] == 0 and (last_out is None or r[7] > last_out)]
    if not unanswered:
        return "P2", 0.0
    wait_h = (now_ms - min(unanswered)) / 3_600_000
    if wait_h > P0_HOURS:
        prio = "P0"
    elif wait_h >= P1_HOURS:
        prio = "P1"
    else:
        prio = "P2"
    return prio, round(wait_h, 1)


def norm(s):
    return unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower()


def load_owner_uid():
    env = REPO / ".env"
    try:
        for line in env.read_text(errors="ignore").splitlines():
            if line.startswith("ZALO_ALLOWED_USERS="):
                return line.split("=", 1)[1].strip().strip('"').split(",")[0].strip()
    except Exception:
        pass
    return ""


def load_state():
    try:
        st = json.loads(STATE_PATH.read_text())
        return st if isinstance(st, dict) else {}
    except Exception:
        return {}


def save_state(st):
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(st, ensure_ascii=False))
    os.replace(tmp, STATE_PATH)


def sidecar_ok():
    """Healthy = HTTP 200 AND zalo.status == "logged-in" AND
    listener == "connected". (7.2 fix 08/12: HTTP 200 alone misses a
    "deaf" sidecar whose listener dropped while the HTTP server still
    answers — that happened 01/12, sidecar idle all day.)"""
    try:
        with urlopen("http://127.0.0.1:3872/api/health", timeout=3) as r:
            if r.status != 200:
                return False
            data = json.loads(r.read().decode("utf-8", "replace"))
    except Exception:
        return False
    zalo = (data or {}).get("zalo") or {}
    return zalo.get("status") == "logged-in" and zalo.get("listener") == "connected"


def is_tagged(text):
    return ("@" + norm(BOT_DISPLAY_NAME)) in norm(text)


def main():
    init = "--init" in sys.argv
    owner = load_owner_uid()
    now_ms = int(time.time() * 1000)
    st = load_state()
    seen = set(st.get("seen", []))
    watermark = st.get("watermark_ms", 0)
    suppressed = {k: v for k, v in (st.get("suppressed_until") or {}).items() if v > now_ms}
    ok = sidecar_ok()
    prev_ok = st.get("sidecar_ok")
    status_changed = (prev_ok is not None and prev_ok != ok)
    try:
        con = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
        rows = con.execute(
            "SELECT msg_id, thread_id, thread_type, sender_uid, sender_name,"
            " text, msg_type, timestamp_ms, is_self FROM messages"
            " ORDER BY timestamp_ms ASC"
        ).fetchall()
        con.close()
    except Exception as e:
        err = f"cannot read store: {e}"
        changed = st.get("last_error") != err
        st["last_error"] = err
        st["sidecar_ok"] = ok
        save_state(st)
        print(json.dumps({"error": err, "error_changed": changed,
                          "sidecar_ok": ok}, ensure_ascii=False))
        return 1
    max_ts = max((r[7] for r in rows), default=watermark)
    if init:
        st["seen"] = [r[0] for r in rows][-SEEN_CAP:]
        st["watermark_ms"] = max_ts
        st["suppressed_until"] = suppressed
        st["sidecar_ok"] = ok
        st.pop("last_error", None)
        st["initialized_at_ms"] = now_ms
        save_state(st)
        print(json.dumps({"initialized": len(rows), "sidecar_ok": ok},
                     ensure_ascii=False))
        return 0
    if not st.get("initialized_at_ms"):
        print(json.dumps({"error": "state not initialized; run with --init first",
                          "sidecar_ok": ok}, ensure_ascii=False))
        return 1
    new = [r for r in rows if r[0] not in seen and r[7] > watermark]
    # Burst counting: new messages per non-owner sender inside the 15s window.
    win_start = now_ms - BURST_WINDOW_MS
    recent = Counter()
    for r in new:
        if r[7] >= win_start and r[3] != owner:
            recent[r[3]] += 1
    matches, held, filtered = [], [], []
    forwarded_burst = set()
    rows_by_thread = {}
    for r in rows:
        rows_by_thread.setdefault(str(r[1]), []).append(r)
    for r in new:
        msg_id, thread_id, thread_type, sender_uid, sender_name, text, msg_type, ts, is_self = r
        if is_self:
            continue
        in_group = str(thread_id) in APPROVED_GROUP_THREADS and thread_type == 1
        is_dm = thread_type == 0
        if not ((in_group and is_tagged(text)) or is_dm):
            continue
        # P1.3: trivial messages are logged, never forwarded as matches.
        if is_trivial(text, msg_type):
            filtered.append({"msg_id": msg_id, "thread_id": str(thread_id),
                             "thread_type": thread_type, "sender_uid": sender_uid,
                             "sender_name": sender_name, "text": text or "",
                             "msg_type": msg_type, "ts": ts,
                             "reason": "trivial", "filtered_trivial": True})
            continue
        if sender_uid in suppressed:
            held.append({"msg_id": msg_id, "sender_uid": sender_uid,
                         "sender_name": sender_name, "reason": "burst-quiet"})
            continue
        if recent.get(sender_uid, 0) >= BURST_COUNT and sender_uid != owner:
            if sender_uid in forwarded_burst:
                held.append({"msg_id": msg_id, "sender_uid": sender_uid,
                             "sender_name": sender_name, "reason": "burst-quiet"})
                continue
            forwarded_burst.add(sender_uid)
            suppressed[sender_uid] = now_ms + BURST_QUIET_MS
        # P1.6: waiting priority from the thread's oldest unanswered inbound.
        prio, wait_h = waiting_priority(rows_by_thread.get(str(thread_id), []), now_ms)
        match = {"msg_id": msg_id, "thread_id": str(thread_id),
                 "thread_type": thread_type, "sender_uid": sender_uid,
                 "sender_name": sender_name, "text": text or "",
                 "msg_type": msg_type, "ts": ts,
                 "priority": prio, "waiting_hours": wait_h}
        if wait_h > SILENT_HOURS:
            match["silent_72h"] = True
        matches.append(match)
    st["seen"] = [r[0] for r in rows][-SEEN_CAP:]
    st["watermark_ms"] = max_ts
    st["suppressed_until"] = suppressed
    st["sidecar_ok"] = ok
    st.pop("last_error", None)
    save_state(st)
    print(json.dumps({"matches": matches, "held": held, "sidecar_ok": ok,
                      "sidecar_status_changed": status_changed,
                      "filtered_trivial": filtered,
                      "filtered_trivial_count": len(filtered)},
                     ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
