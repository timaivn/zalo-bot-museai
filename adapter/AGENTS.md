# AGENTS.md — custom.zalo-sidecar (adapter Zalo → MuseAI)

SSOT cho agent làm việc trong folder này. Domain language: `CONTEXT.md` — đọc trước
khi đặt tên, thiết kế, hoặc sửa logic. Tài liệu vận hành đầy đủ (54 công cụ, log kiểm
chứng): `CONNECTOR.md` — không copy nội dung đó sang đây. Workflow prompt/ideas của
workspace: `~/workspace/AGENTS.md`.

## Commands (đọc đầu tiên)

- Stack: Node v24.22.1 + Python 3.12.3, chỉ một dependency `ws ^8.22.2`. Không có
  build, lint, hay test runner (`package.json` không có script nào ngoài `test`
  placeholder — đừng chạy, nó luôn fail).
- Liệt kê công cụ (nguồn đúng nhất, không đếm từ tài liệu):
  `python3 bin/client.py list-tools` — đã kiểm chứng 11/11/2026: đúng 54 công cụ (v1.7).
- Gọi một công cụ (chỉ đọc an toàn để kiểm chứng đường gọi):
  `python3 bin/client.py call-tool --name zalo_get_status --arguments-file <file.json>`
  — tham số là JSON object trong file, `{}` nếu không có tham số. Hết 90 giây không
  trả lời thì lỗi, không gọi lại tự động.
- Kiểm tra cú pháp sau khi sửa `.mjs`: `node --check bin/server.mjs bin/store.mjs bin/guard.mjs bin/sanitize.mjs bin/interactions.mjs bin/lookup.mjs bin/kb.mjs bin/settings.mjs bin/pending.mjs bin/context-guard.mjs`
- Kiểm tra sidecar còn sống: `curl -s http://127.0.0.1:3872/api/health`
  (`degraded` + `attachedClients: 0` khi rảnh là bình thường — xem CONTEXT.md).
- Biến môi trường (đọc từ `.env` của repo sidecar lúc chạy, không ghi vào file ở đây):
  `ZALO_SIDECAR_DIR` (mặc định `~/workspace/tools/repos/2anh-zalo-bot`),
  `ZALO_ALLOWED_USERS`, `ZALO_SEND_GROUP_ALLOWLIST`, `ZALO_SEND_DM_ALLOWLIST`.
- Test đơn vị của guard: viết lại 10/11/2026, **13/13 PASS** (`/tmp/test-guard.mjs` — file
  test cũ 22/22 đã mất theo VM, không trích dẫn nữa). Test đơn vị tương tác:
  `node bin/interactions.test.mjs` → 24/24 PASS. Test đợt 3 (11/11/2026):
  `node bin/kb.test.mjs` → 11/11 PASS; `node bin/settings.test.mjs` → 8/8 PASS;
  `node bin/pending.test.mjs` → 10/10 PASS; `node bin/context-guard.test.mjs` → 8/8 PASS.

## Testing

- Framework: không có. Kiểm chứng = `list-tools` đếm đủ 54 + một lần `call-tool`
  chỉ-đọc (`zalo_get_status`) + `node --check` sau khi sửa code.
- Không bao giờ test bằng tin gửi thật khi chưa duyệt đúng nội dung. Kiểm chứng gửi
  thành công bằng cách đọc lại kho tin — `call-tool` không trả msgId.
- Không xóa hay bỏ qua check đang fail. `zalo_find_user_by_username` fail phía Zalo
  (2/2 lần) — ghi nhận, không "sửa" bằng cách xóa công cụ. `zalo_list_reminders` ở
  nhóm Tesst lỗi `ZcaApiError` phía Zalo nhưng DM chạy được (v1.4) — ghi nhận,
  không "sửa" bằng cách đổi shape khi shape đã đối chiếu đúng source zca-js.
- Công cụ đọc không qua guard; đừng kết luận guard hỏng chỉ vì một công cụ đọc chạy được.
- P3.2 (v1.7): mọi lệnh gửi (chữ/thoại/file/tương tác gửi/kết bạn) đều bị chặn
  `guard: context_not_read` nếu chưa đọc lịch sử đúng thread qua adapter trong
  2 giờ qua — đọc kho trực tiếp bằng SQL KHÔNG được ghi nhận. Trước mỗi lần
  gửi, gọi `zalo_reply_context` (hoặc `zalo_get_history` / `zalo_get_history_range` /
  `zalo_search_history`) của đúng thread trước.
  Ngoại lệ v1.4: 3 tool đọc qua `handleInteraction` (`zalo_list_reminders`,
  `zalo_get_poll` và mọi tool P2.2/P2.3) vẫn qua guard nên tiêu 1 token nhịp gửi.

## Project structure (chỉ path không đoán được)

- `bin/server.mjs` — MCP server stdio (v1.7, 1.821 dòng); mảng `TOOLS` (:458), hai khối
  `SEND_TOOLS_DISABLED`/`FILE_TOOLS_DISABLED` hiện rỗng (cả 4 tool đã mở 11/11).
  Đợt 3 (v1.7): `bin/kb.mjs` (KB tìm từ khóa, P3.4), `bin/settings.mjs` (2 toggle,
  P3.9), `bin/pending.mjs` (hàng chờ duyệt nháp, P3.3), `bin/context-guard.mjs`
  (luật cứng đọc lịch sử trước khi gửi, P3.2 — `assertContextRead` chạy TRƯỚC
  guard ở `runSendTool`/`runFileTool`/case tương tác gửi; 4 case đọc lịch sử
  ghi lại lần đọc vào bảng `context_reads`).
- `bin/store.mjs` (v1.4, 74 dòng) — đọc kho SQLite chỉ đọc (`queryStore`/`execStore`).
- `bin/sanitize.mjs` (v1.4, 139 dòng) — che PII + escape injection (P1.2).
- `bin/interactions.mjs` (v1.5, 695 dòng) — 12 tool tương tác/nhắc việc/poll/kết bạn (P2.1/P2.2/P2.3 + `zalo_send_friend_request` v1.5); test đi kèm `bin/interactions.test.mjs` (24/24 PASS).
- `bin/guard.mjs` — lớp chặn gửi, hàm thuần (không I/O).
- `bin/lookup.mjs` — 7 công cụ tra cứu công khai (Bing trước, DDG dự phòng).
- `bin/client.py` — allowlist `ALLOWED_TOOLS` (:51), spawn `node bin/server.mjs`.
- `bin/make_file.py`, `bin/pdf_tool.py` — wrapper tạo file, đã mở (v1.6, 11/11).
- `connector.yaml` — id `custom.zalo-sidecar`, v1.7. `CONNECTOR.md` — tài liệu vận hành.
- Repo sidecar: `~/workspace/tools/repos/2anh-zalo-bot/` — không thuộc folder này,
  không sửa code ở đó từ đây.

## Code style

- Stack: Node 24 ESM (`.mjs`) + Python 3.12. MCP stdio: JSON-RPC 2.0, mỗi dòng một message.
- Mở một công cụ phải đủ 3 chỗ cùng tên — thiếu một chỗ là công cụ không chạy:
  - ✅ Good: thêm vào `TOOLS` + case trong `runTool` (server.mjs) + `ALLOWED_TOOLS` (client.py).
  - ❌ Bad: chỉ thêm vào `TOOLS` — `client.py` chặn tên ngoài allowlist, exit 2.
  - ❌ Bad: chỉ thêm vào `ALLOWED_TOOLS` — server không có case xử lý.
- Lỗi trả về bằng tiếng Việt ngắn, mã chặn gửi dạng `guard: <code>`
  (`not_owner`, `group_not_allowed`, `rate_limited`, `burst_quiet`).
- Token cầu nối + UID chỉ đọc từ `.env` của repo sidecar lúc chạy, chỉ nằm trong
  tiến trình server — không ghi ra file, log, hay chat.

## Git workflow

- Folder này **không phải repo git** — không có commit/push ở đây. Đừng commit repo
  sidecar khi chưa được người dùng yêu cầu rõ ràng (code sửa ở đó hiện chưa commit).

## Boundaries

- ✅ Always: đọc `CONTEXT.md` trước khi đặt tên hay sửa logic; kiểm chứng bằng
  `list-tools` + `call-tool` chỉ-đọc trước khi báo một công cụ hoạt động; chạy
  `node --check` sau khi sửa `.mjs`; mọi tin gửi thật cần duyệt đúng nội dung trước.
- ⚠️ Ask first: mở bất kỳ công cụ đang tắt nào (`zalo_send_voice`, `zalo_make_file`,
  `zalo_pdf`, `zalo_media` — mỗi cái một lần duyệt riêng, kèm cài thư viện còn thiếu:
  `python-pptx` cho pptx, `pymupdf` + `pdf2docx` cho `zalo_pdf`); đổi allowlist gửi
  (nhóm/DM); thêm dependency; sửa bất cứ gì trong repo sidecar.
- 🚫 Never: gửi tin Zalo thật khi chưa duyệt đúng nội dung; ghi bridge token,
  session/cookie, IMEI, OTP, API key hay mật khẩu vào bất kỳ file hay chat nào; bật
  công cụ nguy hiểm hay kết bạn; chạy `git push` hay tạo PR; đọc health `degraded`
  như "sidecar hỏng" khi listener vẫn connected; dùng `zalo_find_user_by_username`
  như thể nó hoạt động; copy nội dung `CONNECTOR.md` sang file này (drift sau 2 tuần).
