#!/usr/bin/env python3
"""Zalo sidecar watchdog - P7 (file 12 §B P7, file 13 §A8).

Checks the sidecar health endpoint every run (cron: every 1 minute) and
restarts the sidecar ONLY when it is really down.

Supervision layers (09/11/2026, after the 13:15 VM reboot):
  - Layer 1 — systemd service `zalo-sidecar` (system manager; PID 1 IS
    systemd here). Restart=always restarts a crashed process in ~10s.
    The unit needs EnvironmentFile=/etc/environment (proxy vars for
    the Zalo listener); the manager's own environment has none.
    NOTE: there is NO user bus / logind on this VM (`systemctl --user`
    -> "Failed to connect to bus", `loginctl` likewise), so user
    services and `loginctl enable-linger` do NOT work — linger is not
    an option. Only the system service is used.
  - Layer 2 — this watchdog cron. It restarts via `systemctl restart`
    and, if the unit file is missing from /etc (wiped by a VM
    replacement), reinstalls it from the canonical copy in home
    (hidden_files/zalo-sidecar.service) and enables it. Raw
    `node server.js` spawn remains only as a fallback if systemctl
    itself fails.

Rules (approved in P7; user said "Duyet P7" 12:01 09/11):
  - Healthy = /api/health reachable AND zalo.status == "logged-in"
    AND zalo.listener == "connected". NOTE: health.status "degraded"
    is NORMAL (0 bridge clients attached) and is NOT a failure.
  - Two consecutive failures required: check, wait 15s, check again.
    Only then restart. This avoids restarting on a transient blip
    (e.g. listener briefly reconnecting).
  - Restart = `systemctl restart zalo-sidecar` (layer 1 above), with
    the unit reinstalled from home first if /etc lost it. If systemctl
    fails, fall back to spawning `node server.js` detached
    (start_new_session=True), same command as the manual restarts.
    Then wait 60s and verify /api/status logged-in + listener
    connected before reporting success. (Was 12s until 08/12: the
    cold start + listener connect takes 40-60s, so the 12s verify
    kept reporting false restart_failed.)
  - Anti-loop: at most 3 restarts in 30 minutes. Over the limit ->
    do NOT restart, log "rate_limited" and report it (a human has
    to look). NOTE: there is deliberately NO minimum delay between
    restarts — a sidecar that was healthy and then dies again is a
    new incident, not a loop; the 3-in-30-min cap alone bounds the
    loop. (A 5-minute cooldown was tried first and proved wrong in
    the live test: it blocked a genuine restart 3 minutes after a
    successful one.)
  - needsRelogin (session dead) -> do NOT restart in a loop;
    restarting cannot fix a dead session (needs QR). Log + report.
  - Kill-switch: if file `zalo-watchdog.off` exists next to this
    script, exit without doing anything (used by the file 09 §3
    full-stop procedure).

Telegram alerts (optional, not configured yet):
  - Config file `telegram.json` next to this script (mode 0600):
    {"bot_token": "...", "chat_id": "..."}. The user creates the bot
    at @BotFather and supplies token + chat ID via secure entry.
  - If the file is absent, alerts are skipped and the run still works.
  - The token is NEVER printed or logged. Dry-run prints the exact
    message text that WOULD be sent, without sending anything.

Usage: zalo-watchdog.py [--dry-run] [--test-notify <event>]
  --dry-run      : check health only; never restart, never send Telegram.
  --test-notify  : print the Telegram message for <event> (down |
                   restarted | restart_failed | needs_relogin) and exit.
                   With --dry-run it only prints; without it, it sends
                   if telegram.json exists.
Test-only env overrides: ZALO_WATCHDOG_REPO, ZALO_WATCHDOG_STATE,
ZALO_WATCHDOG_LOG, ZALO_WATCHDOG_TELEGRAM, ZALO_WATCHDOG_OFF.
"""
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

TZ7 = timezone(timedelta(hours=7))


def fmt_now(fmt="%H:%M %d/%m"):
    return datetime.now(TZ7).strftime(fmt)

HOME = Path.home()
REPO = Path(os.environ.get(
    "ZALO_WATCHDOG_REPO", HOME / "workspace/tools/repos/2anh-zalo-bot"))
HIDDEN = Path(os.environ.get(
    "ZALO_WATCHDOG_HIDDEN",
    HOME / "workspace/goals/zalo-connection-maintenance/hidden_files"))
STATE_PATH = Path(os.environ.get(
    "ZALO_WATCHDOG_STATE", HIDDEN / "zalo-watchdog-state.json"))
LOG_PATH = Path(os.environ.get(
    "ZALO_WATCHDOG_LOG", HIDDEN / "zalo-watchdog-health.log"))
TELEGRAM_PATH = Path(os.environ.get(
    "ZALO_WATCHDOG_TELEGRAM", HIDDEN / "telegram.json"))
OFF_PATH = Path(os.environ.get(
    "ZALO_WATCHDOG_OFF", HIDDEN / "zalo-watchdog.off"))

HEALTH_URL = "http://127.0.0.1:3872/api/health"
STATUS_URL = "http://127.0.0.1:3872/api/status"
UNIT_NAME = "zalo-sidecar"
UNIT_HOME = HIDDEN / "zalo-sidecar.service"
UNIT_SYSTEM = Path("/etc/systemd/system/zalo-sidecar.service")
HEALTH_TIMEOUT = 5
RECHECK_WAIT_SECS = 15
RESTART_VERIFY_WAIT_SECS = 60
MAX_RESTARTS_PER_WINDOW = 3
RESTART_WINDOW_SECS = 30 * 60
HEARTBEAT_SECS = 60 * 60


def now_ms():
    return int(time.time() * 1000)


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


def log_event(event, detail=""):
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    ts = fmt_now("%Y-%m-%dT%H:%M:%S+07:00")
    line = json.dumps({"ts": ts, "event": event, "detail": detail},
                      ensure_ascii=False)
    with LOG_PATH.open("a") as f:
        f.write(line + "\n")


def fetch_json(url, timeout=HEALTH_TIMEOUT):
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            if r.status != 200:
                return None, f"http {r.status}"
            return json.loads(r.read().decode("utf-8", "replace")), ""
    except Exception as e:
        return None, f"{type(e).__name__}: {e}"


def check_health():
    """Returns (healthy, needs_relogin, detail)."""
    data, err = fetch_json(HEALTH_URL)
    if data is None:
        return False, False, f"health unreachable ({err})"
    zalo = data.get("zalo") or {}
    status = zalo.get("status")
    listener = zalo.get("listener")
    if zalo.get("needsRelogin"):
        return False, True, "needsRelogin=true (session dead, QR needed)"
    if status == "logged-in" and listener == "connected":
        return True, False, "logged-in, listener connected"
    return False, False, f"zalo.status={status}, listener={listener}"


def load_telegram():
    try:
        cfg = json.loads(TELEGRAM_PATH.read_text())
        token = str(cfg.get("bot_token") or "").strip()
        chat_id = str(cfg.get("chat_id") or "").strip()
        if token and chat_id:
            return token, chat_id
    except Exception:
        pass
    return None, None


def telegram_text(event, detail=""):
    now = fmt_now("%H:%M %d/%m")
    if event == "down":
        return (f"[Zalo] Sidecar da dung luc {now} ({detail}). "
                "Watchdog se khoi dong lai.")
    if event == "restarted":
        return (f"[Zalo] Sidecar da chay lai luc {now} ({detail}). "
                "Dang nhap binh thuong, listener da noi lai.")
    if event == "restart_failed":
        return (f"[Zalo] CANH BAO: sidecar dung luc {now} va khoi dong "
                f"lai THAT BAI ({detail}). Can nguoi kiem tra.")
    if event == "needs_relogin":
        return (f"[Zalo] CANH BAO: phien Zalo het han luc {now} ({detail}). "
                "Can quet QR dang nhap lai, khoi dong lai khong sua duoc.")
    if event == "rate_limited":
        return (f"[Zalo] CANH BAO: sidecar dung luc {now} nhung watchdog "
                f"da khoi dong lai qua nhieu lan ({detail}). Dung lai de "
                "nguoi kiem tra.")
    return f"[Zalo] {event} luc {now} ({detail})"


def telegram_send(event, detail="", dry_run=False):
    """Returns (sent, status): status in sent|not_configured|dry_run|failed."""
    text = telegram_text(event, detail)
    if dry_run:
        print(json.dumps({"telegram_dry_run": True, "event": event,
                          "text": text}, ensure_ascii=False))
        return False, "dry_run"
    token, chat_id = load_telegram()
    if not token:
        return False, "not_configured"
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    body = json.dumps({"chat_id": chat_id, "text": text}).encode()
    req = urllib.request.Request(url, data=body,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            if r.status == 200:
                return True, "sent"
            return False, f"http {r.status}"
    except Exception as e:
        return False, f"{type(e).__name__}"


def _run(cmd, timeout=30):
    """Run a command; returns (ok, combined output, one line)."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True,
                           timeout=timeout)
        out = (r.stdout + r.stderr).strip().replace("\n", " ")[:300]
        return r.returncode == 0, out
    except Exception as e:
        return False, f"{type(e).__name__}: {e}"


def ensure_unit_installed():
    """Copy the canonical unit from home to /etc if missing; enable it.

    /etc is wiped on VM replacement, home persists — so the home copy
    is canonical and this reinstall is the boot-recovery path.
    Returns (ok, detail)."""
    if UNIT_SYSTEM.exists():
        return True, "unit present"
    try:
        shutil.copyfile(UNIT_HOME, UNIT_SYSTEM)
        os.chmod(UNIT_SYSTEM, 0o644)
    except Exception as e:
        return False, f"copy unit failed: {e}"
    ok, out = _run(["systemctl", "daemon-reload"])
    if not ok:
        return False, f"daemon-reload failed: {out}"
    ok, out = _run(["systemctl", "enable", UNIT_NAME])
    if not ok:
        return False, f"enable failed: {out}"
    return True, "unit installed + enabled"


def _verify_after_start():
    """Wait then verify logged-in + listener connected. (ok, detail)."""
    time.sleep(RESTART_VERIFY_WAIT_SECS)
    data, err = fetch_json(STATUS_URL, timeout=10)
    if data is None:
        return False, f"started but /api/status unreachable ({err})"
    if data.get("status") != "logged-in":
        return False, f"started but status={data.get('status')}"
    healthy, _, detail = check_health()
    if not healthy:
        return False, f"started, logged-in, but health not ok: {detail}"
    return True, "logged-in, listener connected"


def _spawn_raw():
    """Fallback: spawn `node server.js` detached (pre-systemd behavior)."""
    logf = open("/tmp/zalo-sidecar.log", "ab")
    try:
        subprocess.Popen(
            ["node", "server.js"],
            cwd=str(REPO),
            stdin=subprocess.DEVNULL,
            stdout=logf,
            stderr=subprocess.STDOUT,
            start_new_session=True,
            close_fds=True,
        )
    except Exception as e:
        return False, f"spawn failed: {e}"
    finally:
        logf.close()
    return _verify_after_start()


def restart_sidecar():
    """Restart via systemd when available; fall back to raw spawn.

    Returns (ok, detail)."""
    ok, detail = ensure_unit_installed()
    if ok:
        ok2, out = _run(["systemctl", "restart", UNIT_NAME])
        if ok2:
            ok3, detail3 = _verify_after_start()
            if ok3:
                return True, detail3 + " (systemd)"
            return False, f"systemctl restart ok but verify failed: {detail3}"
        detail = f"systemctl restart failed: {out}; falling back to raw spawn"
    else:
        detail = f"unit install failed: {detail}; falling back to raw spawn"
    ok_raw, detail_raw = _spawn_raw()
    if ok_raw:
        return True, detail_raw + " (raw spawn fallback; " + detail + ")"
    return False, f"{detail} | raw spawn also failed: {detail_raw}"


def main():
    argv = sys.argv[1:]
    dry_run = "--dry-run" in argv
    test_notify = None
    if "--test-notify" in argv:
        i = argv.index("--test-notify")
        test_notify = argv[i + 1] if i + 1 < len(argv) else "down"

    if test_notify is not None:
        sent, status = telegram_send(test_notify, "thu nghiem (dry-run)",
                                     dry_run=True)
        print(json.dumps({"test_notify": test_notify,
                          "telegram": status}, ensure_ascii=False))
        return 0

    if OFF_PATH.exists():
        print(json.dumps({"disabled": True,
                          "reason": "zalo-watchdog.off exists"},
                         ensure_ascii=False))
        return 0

    st = load_state()
    prev_ok = st.get("last_ok")
    healthy, needs_relogin, detail = check_health()

    if healthy:
        changed = prev_ok is not None and prev_ok is not True
        last_hb = st.get("last_heartbeat_ms", 0)
        if changed:
            log_event("recovered", detail)
        elif now_ms() - last_hb >= HEARTBEAT_SECS * 1000:
            log_event("heartbeat", detail)
            st["last_heartbeat_ms"] = now_ms()
        st["last_ok"] = True
        save_state(st)
        print(json.dumps({"ok": True, "status_changed": changed,
                          "restart": "none", "detail": detail},
                         ensure_ascii=False))
        return 0

    # Unhealthy: re-check after 15s (2 consecutive failures required).
    if not dry_run:
        time.sleep(RECHECK_WAIT_SECS)
    healthy2, needs_relogin2, detail2 = check_health()
    if healthy2:
        st["last_ok"] = True
        save_state(st)
        log_event("flap_recovered", f"1st: {detail}; 2nd: {detail2}")
        print(json.dumps({"ok": True, "status_changed": False,
                          "restart": "none",
                          "detail": f"transient: {detail} -> ok"},
                         ensure_ascii=False))
        return 0

    detail = f"{detail} | recheck: {detail2}"
    changed = prev_ok is not None and prev_ok is not False
    st["last_ok"] = False
    log_event("down", detail)
    telegram_send("down", detail, dry_run=dry_run)

    # Grace wait: another run may have JUST restarted the sidecar
    # (cron ticks every 1 min, runs overlap). If a restart happened
    # <90s ago, the new process may still be starting up (it needs
    # ~10-12s before /api/health answers). Wait 20s and recheck once
    # before restarting again — this is NOT a cooldown: if it is
    # still down after the wait, restart proceeds normally.
    restarts_pre = [t for t in (st.get("restarts") or [])
                    if now_ms() - t < RESTART_WINDOW_SECS * 1000]
    if restarts_pre and now_ms() - restarts_pre[-1] < 90_000 and not dry_run:
        time.sleep(20)
        healthy3, _, detail3 = check_health()
        if healthy3:
            st["last_ok"] = True
            save_state(st)
            log_event("restart_in_progress",
                      f"down at first, healthy after 20s grace wait: {detail3}")
            print(json.dumps({"ok": True, "status_changed": changed,
                              "restart": "none (grace wait: already restarted)",
                              "detail": detail3}, ensure_ascii=False))
            return 0
        detail = f"{detail} | grace-wait recheck: {detail3}"

    if needs_relogin or needs_relogin2:
        log_event("needs_relogin", detail)
        telegram_send("needs_relogin", detail, dry_run=dry_run)
        save_state(st)
        print(json.dumps({"ok": False, "status_changed": changed,
                          "restart": "skipped_needs_relogin",
                          "detail": detail}, ensure_ascii=False))
        return 0

    restarts = [t for t in (st.get("restarts") or [])
                if now_ms() - t < RESTART_WINDOW_SECS * 1000]
    if len(restarts) >= MAX_RESTARTS_PER_WINDOW:
        log_event("rate_limited", f"{len(restarts)} restarts in 30 min")
        telegram_send("rate_limited", f"{len(restarts)} restarts in 30 min",
                      dry_run=dry_run)
        st["restarts"] = restarts
        save_state(st)
        print(json.dumps({"ok": False, "status_changed": changed,
                          "restart": "rate_limited", "detail": detail},
                         ensure_ascii=False))
        return 0

    if dry_run:
        print(json.dumps({"ok": False, "status_changed": changed,
                          "restart": "would_restart (dry-run)",
                          "detail": detail}, ensure_ascii=False))
        return 0

    restarts.append(now_ms())
    st["restarts"] = restarts
    save_state(st)
    ok, rdetail = restart_sidecar()
    if ok:
        log_event("restarted", rdetail)
        telegram_send("restarted", rdetail, dry_run=False)
        st["last_ok"] = True
        save_state(st)
        print(json.dumps({"ok": True, "status_changed": changed,
                          "restart": "done", "detail": rdetail},
                         ensure_ascii=False))
        return 0
    log_event("restart_failed", rdetail)
    telegram_send("restart_failed", rdetail, dry_run=False)
    print(json.dumps({"ok": False, "status_changed": changed,
                      "restart": "failed", "detail": rdetail},
                     ensure_ascii=False))
    return 1


if __name__ == "__main__":
    sys.exit(main())
