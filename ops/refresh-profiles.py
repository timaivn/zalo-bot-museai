#!/usr/bin/env python3
"""refresh-profiles.py — P3.7 (dot 3, plan 07-plan-dot-3.md Q7).

Lam moi ho so Zalo theo ngan sach: moi lan chay lay toi da --limit UID
status=queued trong bang `profile_refresh_queue` (ban be truoc, roi thanh
vien nhom; updated_at_ms cu nhat truoc), goi `zalo_get_user_info` qua
`bin/client.py` (moi lan goi la 1 tien trinh node moi), roi cap nhat kho.

Ghi kho:
  - Thanh cong: users.display_name <- ten hien thi moi (neu khac rong);
    KHONG dong vao alias (ten goi nho do chu nhan dat), KHONG doi UID,
    KHONG them cot; queue -> status=done, last_refresh_ms=now.
  - Loi: attempts+1; neu attempts>=3 -> status=failed, neu khong thi
    status=queued voi next_try_ms = now + 1h.

Khong in SDT/email/ten day du ra stdout — chi UID rut gon dang ...xxx.

Cach dung:
  python3 refresh-profiles.py --dry-run [--limit 5]
  python3 refresh-profiles.py [--limit 100] [--db <path>]

Neu sidecar khong reachable (health check that bai): dung sach, exit 2,
khong retry vo han. Moi UID chi goi Zalo 1 lan trong 1 luot chay.
"""
import argparse
import json
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

HOME = Path.home()
DEFAULT_DB = HOME / "workspace/tools/repos/2anh-zalo-bot/data/zalo.sqlite"
CLIENT = HOME / "workspace/custom-connectors/custom.zalo-sidecar/bin/client.py"
HEALTH_URL = "http://127.0.0.1:3872/api/health"
MAX_ATTEMPTS = 3
RETRY_DELAY_MS = 60 * 60 * 1000  # 1h
CALL_TIMEOUT_S = 120


def mask(uid: str) -> str:
    return "..." + uid[-3:] if len(uid) > 3 else "..."


def sidecar_ok() -> bool:
    """True neu sidecar tra health logged-in. False thi dung sach."""
    try:
        with urllib.request.urlopen(HEALTH_URL, timeout=5) as r:
            data = json.loads(r.read().decode("utf-8"))
        zalo = data.get("zalo", {})
        return zalo.get("status") == "logged-in" and not zalo.get("needsRelogin")
    except Exception:
        return False


def extract_profile(result, uid):
    """Lay dict ho so cua 1 UID tu ket qua tra ve cua client.py.

    client.py in JSON cua MCP tools/call: co the la truc tiep dict tu
    bridge, hoac boc trong {"content": [{"type": "text", "text": "{...}"}]}.
    zca-js getUserInfo tra ve dict khoa theo UID (co the boc them "infos").
    """
    obj = result
    if isinstance(obj, dict) and isinstance(obj.get("content"), list):
        for part in obj["content"]:
            if isinstance(part, dict) and isinstance(part.get("text"), str):
                try:
                    obj = json.loads(part["text"])
                    break
                except json.JSONDecodeError:
                    continue
    if not isinstance(obj, dict):
        return None
    # zca-js getUserInfo tra ve {changed_profiles: {uid: {...}},
    # unchanged_profiles: {uid: {...}}, phonebook_version: N} — ho so
    # nam trong 1 trong 2 dict do (lan goi sau co the ve unchanged).
    for bucket in ("changed_profiles", "unchanged_profiles", "infos"):
        sub = obj.get(bucket)
        if isinstance(sub, dict) and uid in sub and isinstance(sub[uid], dict):
            return sub[uid]
    if uid in obj and isinstance(obj[uid], dict):
        return obj[uid]
    # Truong hop tra ve truc tiep 1 ho so (co id trung UID)
    if str(obj.get("id", "")) == uid or str(obj.get("userId", "")) == uid:
        return obj
    return None


def extract_name(profile):
    """Ten hien thi moi: uu tien displayName, roi zaloName, roi name."""
    if not isinstance(profile, dict):
        return ""
    for key in ("displayName", "zaloName", "name"):
        v = profile.get(key)
        if isinstance(v, str) and v.strip():
            return v.strip()
    return ""


def call_get_user_info(uid):
    """Goi zalo_get_user_info 1 UID. Tra (ok, name, err_ngan)."""
    t0 = time.monotonic()
    args = {"userId": uid}
    try:
        with tempfile.NamedTemporaryFile(
            "w", suffix=".json", delete=False
        ) as f:
            json.dump(args, f)
            args_file = f.name
        proc = subprocess.run(
            [sys.executable, str(CLIENT), "call-tool",
             "--name", "zalo_get_user_info",
             "--arguments-file", args_file],
            capture_output=True, text=True, timeout=CALL_TIMEOUT_S,
        )
    except subprocess.TimeoutExpired:
        return False, "", f"timeout {CALL_TIMEOUT_S}s", time.monotonic() - t0
    except Exception as e:  # noqa: BLE001 - bao loi khoi dong tien trinh
        return False, "", f"spawn: {e}", time.monotonic() - t0
    finally:
        try:
            Path(args_file).unlink(missing_ok=True)
        except Exception:
            pass
    elapsed = time.monotonic() - t0
    if proc.returncode != 0:
        err = (proc.stderr or proc.stdout or "").strip().splitlines()
        short = err[-1][:120] if err else f"exit {proc.returncode}"
        return False, "", short, elapsed
    try:
        result = json.loads(proc.stdout)
    except json.JSONDecodeError:
        return False, "", "ket qua khong phai JSON", elapsed
    if isinstance(result, dict) and result.get("isError"):
        return False, "", "isError tu adapter", elapsed
    profile = extract_profile(result, uid)
    name = extract_name(profile)
    if not name:
        return False, "", "khong co ten trong ket qua", elapsed
    return True, name, "", elapsed


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--limit", type=int, default=100)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--db", default=str(DEFAULT_DB))
    args = ap.parse_args()
    if args.limit < 1:
        print("error: --limit phai >= 1", file=sys.stderr)
        return 2

    now_ms = int(time.time() * 1000)
    con = sqlite3.connect(args.db, timeout=10)
    con.execute("PRAGMA busy_timeout = 10000")
    try:
        rows = con.execute(
            "SELECT uid, kind FROM profile_refresh_queue "
            "WHERE status = 'queued' "
            "AND (next_try_ms IS NULL OR next_try_ms <= ?) "
            "ORDER BY CASE kind WHEN 'friend' THEN 0 ELSE 1 END, "
            "updated_at_ms ASC LIMIT ?",
            (now_ms, args.limit),
        ).fetchall()
    finally:
        con.close()

    print(f"queued due: {len(rows)} (limit {args.limit})")
    if args.dry_run:
        for uid, kind in rows:
            print(f"  would refresh {mask(uid)} ({kind})")
        print("dry-run: khong goi Zalo, khong ghi kho.")
        return 0

    if not sidecar_ok():
        print(
            "error: sidecar khong reachable hoac chua logged-in "
            "(GET 127.0.0.1:3872/api/health that bai) — dung sach, "
            "khong goi Zalo, khong ghi kho.",
            file=sys.stderr,
        )
        return 2

    ok_n = fail_n = 0
    total_call_s = 0.0
    t_start = time.monotonic()
    con = sqlite3.connect(args.db, timeout=10)
    con.execute("PRAGMA busy_timeout = 10000")
    try:
        for uid, kind in rows:
            ok, name, err, elapsed = call_get_user_info(uid)
            total_call_s += elapsed
            now_ms = int(time.time() * 1000)
            if ok:
                con.execute(
                    "UPDATE users SET display_name = ?, updated_at_ms = ? "
                    "WHERE uid = ? AND COALESCE(display_name, '') <> ?",
                    (name, now_ms, uid, name),
                )
                # Van cap nhat updated_at_ms ngay ca khi ten khong doi,
                # de luot sau khong lay lai UID nay truoc.
                con.execute(
                    "UPDATE users SET updated_at_ms = ? WHERE uid = ?",
                    (now_ms, uid),
                )
                con.execute(
                    "UPDATE profile_refresh_queue SET status = 'done', "
                    "last_refresh_ms = ?, next_try_ms = NULL, "
                    "updated_at_ms = ? WHERE uid = ?",
                    (now_ms, now_ms, uid),
                )
                con.commit()
                ok_n += 1
                print(f"ok {mask(uid)} ({kind}) {elapsed:.1f}s")
            else:
                row = con.execute(
                    "SELECT attempts FROM profile_refresh_queue WHERE uid = ?",
                    (uid,),
                ).fetchone()
                attempts = (row[0] if row else 0) + 1
                if attempts >= MAX_ATTEMPTS:
                    con.execute(
                        "UPDATE profile_refresh_queue SET status = 'failed', "
                        "attempts = ?, next_try_ms = NULL, updated_at_ms = ? "
                        "WHERE uid = ?",
                        (attempts, now_ms, uid),
                    )
                    print(f"failed {mask(uid)} ({kind}) {elapsed:.1f}s "
                          f"attempts={attempts} -> failed: {err}")
                else:
                    con.execute(
                        "UPDATE profile_refresh_queue SET status = 'queued', "
                        "attempts = ?, next_try_ms = ?, updated_at_ms = ? "
                        "WHERE uid = ?",
                        (attempts, now_ms + RETRY_DELAY_MS, now_ms, uid),
                    )
                    print(f"failed {mask(uid)} ({kind}) {elapsed:.1f}s "
                          f"attempts={attempts} retry sau 1h: {err}")
                con.commit()
                fail_n += 1
                # Neu loi co ve la mat ket noi sidecar thi dung sach.
                if "refused" in err.lower() or "econnrefused" in err.lower() \
                        or "bridge" in err.lower() or "timeout" in err.lower():
                    if not sidecar_ok():
                        print("error: sidecar mat ket noi giua chung — "
                              "dung sach, cac UID con lai giu queued.",
                              file=sys.stderr)
                        break
    finally:
        con.close()

    wall = time.monotonic() - t_start
    avg = total_call_s / max(ok_n + fail_n, 1)
    print(f"done: ok={ok_n} failed={fail_n} "
          f"tong {wall:.1f}s, trung binh {avg:.1f}s/lan goi "
          f"(uoc 100 profile ~ {avg * 100 / 60:.0f} phut)")
    return 0 if fail_n == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
