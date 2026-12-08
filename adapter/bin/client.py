#!/usr/bin/env python3
"""Stdio MCP client for the Zalo sidecar adapter (v1.9).

Route (local only, no account, no network beyond this VM):

  Muse (this VM)
    │  python3 bin/client.py list-tools | call-tool
    ▼  spawns: node bin/server.mjs (stdio MCP server, this folder)
  server.mjs
    │  WebSocket ws://127.0.0.1:3873/?token=... (bridge token read
    │  from the sidecar repo .env at runtime, never filed or logged)
    │  HTTP GET 127.0.0.1:3872/api/status + /api/health (no token)
    ▼
  sidecar Zalo (~/workspace/tools/repos/2anh-zalo-bot, node server.js)
    -> zca-js -> Zalo (personal account, logged in 2026-11-09 01:23)

Shape mirrors the other custom MCP clients: `list-tools` and
`call-tool`, with an allowlist gate. v1.9 has 80 tools (79 cua v1.8 +
1 gui file/anh bat ky `zalo_send_file` (bin/send-file.mjs) + cong tac
`send_file` mac dinh TAT trong bang settings — cong tac chan ca 4 tool
gui file khi TAT):
this client refuses any name outside the allowed tools before spawning
the server, so a tool can neither be listed nor smuggled in through a
facade (there is no facade tool in this server). The 4 send/file tools
that were prepared but disabled in v1.4 (`zalo_send_voice`,
`zalo_make_file`, `zalo_pdf`, `zalo_media`) were opened 11/11/2026,
each with its own separate user approval.
Enabling a NEW tool needs a separate user approval naming the exact
tool; then the name goes into the server TOOLS list AND this allowlist.

Safety that remains:
- A server request arriving during a call is NEVER answered
  automatically: the call fails instead, and the user decides.
- A result carrying isError exits with status 1.
- A call that times out fails without a replay.
- File sends wait longer than other calls: the adapter gives a file
  send 180s (send-file.mjs) and this client gives the 4 file tools
  240s (FILE_TOOL_TIMEOUT_SECS), so the client never cuts a file
  upload short; other tools still time out at 90s.
- Enabling a tool is not running it: every send still needs
  its own approval.
"""

import argparse
import json
import os
import queue
import subprocess
import sys
import threading
from pathlib import Path

HERE = Path(__file__).resolve().parent
SERVER = HERE / "server.mjs"
ALLOWED_TOOLS = {
    "zalo_get_status",
    "zalo_get_account_info",
    "zalo_list_groups",
    "zalo_get_history",
    "zalo_get_group_members",
    "zalo_find_user",
    "zalo_find_user_by_username",
    "zalo_get_user_info",
    "zalo_list_friends",
    "zalo_find_user_by_name",
    "zalo_get_group_info",
    "zalo_search_stickers",
    "zalo_get_sticker_detail",
    "zalo_get_history_range",
    "zalo_search_history",
    "zalo_reply_context",
    "zalo_check_draft_repetition",
    "zalo_get_waiting_threads",
    "zalo_get_response_stats",
    "zalo_render_quick_message",
    "zalo_get_thread_memory",
    "zalo_update_thread_memory",
    "zalo_send_text",
    "zalo_send_voice",
    "zalo_send_friend_request",
    "zalo_make_file",
    "zalo_pdf",
    "zalo_media",
    "zalo_send_file",
    "zalo_send_typing",
    "zalo_send_seen",
    "zalo_add_reaction",
    "zalo_pin_conversation",
    "zalo_set_mute",
    "zalo_create_reminder",
    "zalo_list_reminders",
    "zalo_remove_reminder",
    "zalo_create_poll",
    "zalo_vote_poll",
    "zalo_get_poll",
    "zalo_web_search",
    "zalo_web_read",
    "zalo_academic_search",
    "zalo_weather",
    "zalo_exchange_rate",
    "zalo_dictionary",
    "zalo_species",
    "zalo_search_kb",
    "zalo_get_settings",
    "zalo_set_settings",
    "zalo_create_pending_reply",
    "zalo_list_pending_replies",
    "zalo_claim_pending_reply",
    "zalo_decide_pending_reply",
    "zalo_expire_pending_replies",
    # Dot B (08/12/2026): 24 tool quan ly nhom / poll / ghi chu / gui /
    # ho so / ket ban / lich su live (bin/group-tools.mjs) + 1 thu hoi tin.
    "zalo_change_group_name",
    "zalo_add_user_to_group",
    "zalo_remove_user_from_group",
    "zalo_add_group_deputy",
    "zalo_remove_group_deputy",
    "zalo_get_pending_group_members",
    "zalo_review_pending_member",
    "zalo_enable_group_link",
    "zalo_disable_group_link",
    "zalo_get_group_link_detail",
    "zalo_create_group",
    "zalo_invite_user_to_groups",
    "zalo_join_group_link",
    "zalo_lock_poll",
    "zalo_add_poll_options",
    "zalo_create_note",
    "zalo_send_sticker",
    "zalo_send_link",
    "zalo_forward_message",
    "zalo_get_cloud_message",
    "zalo_update_profile_bio",
    "zalo_update_active_status",
    "zalo_accept_friend_request",
    "zalo_get_group_chat_history",
    "zalo_recall_message",
}
PROTOCOLS = {"2025-11-25", "2025-06-18", "2025-03-26"}
CALL_TIMEOUT_SECS = 90
# Hotfix 08/12/2026: adapter cho lenh gui file 180s (send-file.mjs,
# SEND_FILE_TIMEOUT_MS) — client phai cho lau hon muc do, neu khong
# chinh client se cat lenh o 90s truoc. 4 tool gui file duoc 240s,
# cac tool khac giu 90s de bao loi nhanh nhu cu.
FILE_TOOL_TIMEOUT_SECS = 240
FILE_TOOLS = {"zalo_send_file", "zalo_media", "zalo_make_file", "zalo_pdf"}


class McpError(RuntimeError):
    """A transport or protocol failure with no automatic replay."""


class Client:
    def __init__(self):
        if not SERVER.is_file():
            raise McpError(f"MCP server not found: {SERVER}")
        try:
            self.proc = subprocess.Popen(
                ["node", str(SERVER)],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                text=True,
                bufsize=1,
                env={**os.environ},
            )
        except OSError as error:
            raise McpError(f"could not start the Zalo MCP server: {error}") from None
        self.lines: queue.Queue[str] = queue.Queue()
        self.reader = threading.Thread(target=self._pump, daemon=True)
        self.reader.start()
        self.sequence = 0

    def _pump(self):
        try:
            assert self.proc.stdout is not None
            for line in self.proc.stdout:
                self.lines.put(line)
        except Exception:
            pass

    def _send(self, method, params, *, notification=False):
        assert self.proc.stdin is not None
        self.sequence += 1
        body = {"jsonrpc": "2.0", "method": method, "params": params}
        if not notification:
            body["id"] = self.sequence
        try:
            self.proc.stdin.write(json.dumps(body) + "\n")
            self.proc.stdin.flush()
        except (BrokenPipeError, OSError) as error:
            raise McpError("MCP server closed its stdin") from error
        return self.sequence

    def _read_result(self, request_id, timeout_secs=CALL_TIMEOUT_SECS):
        while True:
            try:
                line = self.lines.get(timeout=timeout_secs)
            except queue.Empty:
                raise McpError("MCP server did not answer in time; the call was not replayed") from None
            try:
                message = json.loads(line)
            except ValueError:
                continue
            if not isinstance(message, dict) or message.get("jsonrpc") != "2.0":
                continue
            if "method" in message:
                raise McpError(
                    f"MCP server asked the client ({message.get('method')}); "
                    "refusing to answer automatically, the call was not replayed"
                )
            if message.get("id") != request_id:
                continue
            if "error" in message:
                raise McpError("MCP returned a JSON-RPC error; the operation was not replayed") from None
            result = message.get("result")
            if not isinstance(result, dict):
                raise McpError("MCP returned no result object") from None
            return result

    def call(self, method, params, *, notification=False, timeout_secs=None):
        request_id = self._send(method, params, notification=notification)
        if notification:
            return None
        return self._read_result(
            request_id,
            timeout_secs if timeout_secs is not None else CALL_TIMEOUT_SECS,
        )

    def initialize(self):
        result = self.call("initialize", {
            "protocolVersion": "2025-11-25",
            "capabilities": {},
            "clientInfo": {"name": "muse-custom-connector", "version": "1"},
        })
        protocol = result.get("protocolVersion")
        capabilities = result.get("capabilities")
        if (
            not isinstance(protocol, str)
            or protocol not in PROTOCOLS
            or not isinstance(capabilities, dict)
            or not isinstance(capabilities.get("tools"), dict)
        ):
            raise McpError("MCP server did not negotiate a supported tool protocol")
        self.call("notifications/initialized", {}, notification=True)

    def close(self):
        try:
            if self.proc.stdin:
                self.proc.stdin.close()
        except Exception:
            pass
        try:
            self.proc.wait(timeout=10)
        except Exception:
            self.proc.kill()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subparsers = parser.add_subparsers(dest="command", required=True)
    listing = subparsers.add_parser("list-tools")
    listing.add_argument("--cursor")
    calling = subparsers.add_parser("call-tool")
    calling.add_argument("--name", required=True)
    calling.add_argument("--arguments-file", type=Path, required=True)
    args = parser.parse_args()
    arguments = None
    if args.command == "call-tool":
        arguments = json.loads(args.arguments_file.read_bytes())
        if not isinstance(arguments, dict):
            parser.error("arguments must be a JSON object")
        if args.name not in ALLOWED_TOOLS:
            parser.error(
                "Tool refused by this client: not in the allowlist (v1.9: 80 tools). Disabled send/file tools need a separate "
                "user approval naming the exact tool and task before their name is added."
            )
    client = Client()
    try:
        client.initialize()
        if args.command == "list-tools":
            result = client.call("tools/list", {"cursor": args.cursor} if args.cursor else {})
        else:
            # 4 tool gui file duoc cho lau hon (240s) vi adapter cho lenh
            # gui file 180s; cac tool khac giu 90s.
            timeout = FILE_TOOL_TIMEOUT_SECS if args.name in FILE_TOOLS else CALL_TIMEOUT_SECS
            result = client.call(
                "tools/call", {"name": args.name, "arguments": arguments}, timeout_secs=timeout
            )
    finally:
        client.close()
    print(json.dumps(result, ensure_ascii=False))
    return 1 if result.get("isError") else 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (McpError, ValueError, OSError) as error:
        print(f"error: {error}", file=sys.stderr)
        raise SystemExit(1)
