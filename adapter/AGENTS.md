# AGENTS.md — custom.zalo-sidecar (adapter Zalo → MuseAI)

SSOT cho agent làm việc trong folder này. Domain language: `CONTEXT.md` — đọc trước
khi đặt tên, thiết kế, hoặc sửa logic. Tài liệu vận hành đầy đủ (80 công cụ, log kiểm
chứng): `CONNECTOR.md` — không copy nội dung đó sang đây. Workflow prompt/ideas của
workspace: `~/workspace/AGENTS.md`.

## Commands (đọc đầu tiên)

- Stack: Node v24.22.1 + Python 3.12.3, chỉ một dependency `ws ^8.22.2`. Không có
  build, lint, hay test runner (`package.json` không có script nào ngoài `test`
  placeholder — đừng chạy, nó luôn fail).
- Liệt kê công cụ (nguồn đúng nhất, không đếm từ tài liệu):
  `python3 bin/client.py list-tools` — đã kiểm chứng 08/12/2026: đúng 80 công cụ (v1.9).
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
- Test đơn vị của guard: `node bin/guard.test.mjs` → 9/9 PASS (08/12/2026,
  gồm allowlist `*` mở hết nhóm, Tesst-only, DM mở/siết, nhịp burst).
  Test đơn vị tương tác:
  `node bin/interactions.test.mjs` → 24/24 PASS. Test nhóm (v1.8):
  `node bin/group-tools.test.mjs` → 29/29 PASS. Test đợt 3 (11/11/2026):
  `node bin/kb.test.mjs` → 11/11 PASS; `node bin/settings.test.mjs` → 8/8 PASS;
  `node bin/pending.test.mjs` → 10/10 PASS; `node bin/context-guard.test.mjs` → 8/8 PASS;
  `node bin/send-file.test.mjs` → 14/14 PASS (08/12/2026, mới — gửi file/ảnh + công tắc
  `send_file`, mock bridge/guard/context, không gửi thật).

## Testing

- Framework: không có. Kiểm chứng = `list-tools` đếm đủ 80 + một lần `call-tool`
  chỉ-đọc (`zalo_get_status`) + `node --check` sau khi sửa code.
- Không bao giờ test bằng tin gửi thật khi chưa duyệt đúng nội dung. Kiểm chứng gửi
  thành công bằng cách đọc lại kho tin — `call-tool` không trả msgId.
- Không xóa hay bỏ qua check đang fail. `zalo_find_user_by_username` fail phía Zalo
  (2/2 lần) — ghi nhận, không "sửa" bằng cách xóa công cụ. `zalo_get_group_chat_history`
  (mở 08/12/2026) fail phía Zalo 2/2 lần dù sidecar logged-in + listener connected —
  ghi nhận, không xóa. `zalo_list_reminders` ở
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

- `bin/server.mjs` — MCP server stdio (v1.9, 08/12/2026); mảng `TOOLS` (:458), hai khối
  `SEND_TOOLS_DISABLED`/`FILE_TOOLS_DISABLED` hiện rỗng (cả 4 tool đã mở 11/11).
  Đợt v1.9 (08/12/2026): `bin/send-file.mjs` (tool `zalo_send_file` gửi 1 file bất kỳ
  đã có sẵn + công tắc `send_file` mặc định TẮT trong bảng settings — chặn cả 4 tool
  gửi file khi TẮT) + `bin/send-file.test.mjs` (14/14 PASS).
  Đợt v1.8 (08/12/2026): `bin/group-tools.mjs` (25 tool quản lý nhóm/poll/ghi chú/
  sticker/link/chuyển tiếp/cloud/hồ sơ/chấp nhận kết bạn/đọc lịch sử nhóm live —
  hàm nguy hiểm bắt buộc `confirmed=true`) + `bin/guard.test.mjs` (9/9 PASS) +
  `zalo_recall_message` trong `server.mjs` (qua Control API `/recall`, bắt buộc
  người dùng cung cấp `msgId` + `cliMsgId` vì lệnh `send` không trả msgId).
  Đợt 3 (v1.7): `bin/kb.mjs` (KB tìm từ khóa, P3.4), `bin/settings.mjs` (3 toggle,
  P3.9 — thêm `send_file` 08/12/2026), `bin/pending.mjs` (hàng chờ duyệt nháp, P3.3), `bin/context-guard.mjs`
  (luật cứng đọc lịch sử trước khi gửi, P3.2 — `assertContextRead` chạy TRƯỚC
  guard ở `runSendTool`/`runFileTool`/case tương tác gửi; 4 case đọc lịch sử
  ghi lại lần đọc vào bảng `context_reads`).
- `bin/store.mjs` (v1.4, 74 dòng) — đọc kho SQLite chỉ đọc (`queryStore`/`execStore`).
- `bin/sanitize.mjs` (v1.4, 139 dòng) — che PII + escape injection (P1.2).
- `bin/interactions.mjs` (v1.5, 695 dòng) — 12 tool tương tác/nhắc việc/poll/kết bạn (P2.1/P2.2/P2.3 + `zalo_send_friend_request` v1.5); test đi kèm `bin/interactions.test.mjs` (24/24 PASS).
- `bin/guard.mjs` — lớp chặn gửi, hàm thuần (không I/O). Từ 08/12/2026:
  `ZALO_SEND_GROUP_ALLOWLIST=*` = mở hết mọi nhóm (phương án B).
- `bin/lookup.mjs` — 7 công cụ tra cứu công khai (Bing trước, DDG dự phòng).
- `bin/client.py` — allowlist `ALLOWED_TOOLS` (:51), spawn `node bin/server.mjs`.
- `bin/make_file.py`, `bin/pdf_tool.py` — wrapper tạo file, đã mở (v1.6, 11/11).
- `connector.yaml` — id `custom.zalo-sidecar`, v1.9. `CONNECTOR.md` — tài liệu vận hành.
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

## Trạng thái repo + triển khai nhiều tài khoản (cập nhật 08/12/2026)

- Repo `timaivn/zalo-bot-museai` (private): HEAD `9e9fa6da` (07/12 14:31),
  130 file. Commit mới nhất `9e9fa6da` chỉ thêm `ops/install-sidecar-service.sh`
  (cài lại unit systemd). Staging local đã kéo đủ 2 file từng thiếu
  (`guides/06-build-va-cai-zca-2.4.md`, `ops/install-sidecar-service.sh`) —
  SHA khớp remote. Lưu ý: script mới mặc định đọc bản chính của unit tại
  `~/workspace/zalo-bot-museai/ops-state/` — thư mục này **không tồn tại**
  trên VM; bản chính thật đang ở `hidden_files/zalo-sidecar.service`
  (giống hệt bản trong `/etc`). Chạy script không tham số sẽ lỗi; gọi kèm
  tham số đường dẫn thật hoặc tạo thư mục ops-state rồi copy unit vào.
  **Nâng cấp phương án B 08/12/2026 (user duyệt 06:56):** adapter v1.7 → v1.8,
  54 → 79 công cụ (thêm 25: quản lý nhóm/poll/ghi chú/sticker/link/chuyển tiếp/
  cloud/hồ sơ/chấp nhận kết bạn/đọc lịch sử nhóm live/thu hồi tin), allowlist
  gửi mở hết (`ZALO_SEND_GROUP_ALLOWLIST=*`), sửa 2 điểm yếu nền 7.1
  (watchdog verify 12 → 60 giây) + 7.2 (poll kiểm tra thêm `logged-in` +
  listener `connected`). KHÔNG mở tầng 2, KHÔNG gửi hàng loạt, KHÔNG tự gửi.
  **Gửi file/ảnh 08/12/2026 (chờ duyệt push riêng):** adapter v1.8 → v1.9,
  79 → 80 công cụ (thêm `zalo_send_file`) + công tắc `send_file` mặc định TẮT
  trong bảng `settings` (chặn cả 4 tool gửi file khi TẮT); công tắc hiện trên
  dashboard artifact (mục AI tự động) sau khi builder cập nhật artifact — xem
  báo cáo `2026-12-08-gui-file-anh-bao-cao.md` + guides/10. Chưa push — các file mới/sửa đang ở staging, chờ duyệt push riêng.
  Lần push sau phải cập nhật sync record với các file mới (danh sách trong
  báo cáo `2026-12-08-trien-khai-phuong-an-b-bao-cao.md`).
- Ba commit ngày 07/12: `f52edfe8` (11:24, hướng dẫn build/cài
  zca-js 2.4, `guides/06-build-va-cai-zca-2.4.md`), `3dc554a5` (11:54,
  hướng dẫn triển khai nhiều tài khoản `guides/07-...` + script
  `ops/setup-new-account.sh`, 5/5 blob SHA khớp sau khi đẩy) và `0446cc06`
  (20:37, nhật ký lỗi đã gặp `guides/08-loi-da-gap-va-cach-khac-phuc.md` +
  cập nhật `guides/README.md` + `guides/CHANGELOG.md`, 3/3 blob SHA khớp
  sau khi đẩy).
- Vụ gộp 07/12: đợt đẩy 11:54 suýt ghi đè commit 11:24 (cùng sửa 3 file,
  cùng muốn tên `guides/06-...`) — đã dừng lại, gộp tay, đổi hướng dẫn
  của đợt này thành `guides/07-...`. Bài học: **trước mỗi lần đẩy, kiểm
  tra lại HEAD remote** (đợt đó HEAD đã đổi `34c09dc5` → `f52edfe8`
  trong lúc chuẩn bị); không đẩy khi 1 trong 5 file đã lệch khỏi sync
  base mà chưa gộp.
- Triển khai nhiều tài khoản: code không gắn với tài khoản nào; mỗi VM
  một tài khoản; `.env` + QR + allowlist làm mới cho mỗi tài khoản (xem
  CONTEXT.md mục "Triển khai nhiều tài khoản").
- Drift cố ý KHÔNG đồng bộ (giữ nguyên khi sửa file này):
  `CONNECTOR.md:154` bản live giữ ví dụ SĐT thật, bản repo giữ số giả
  `0912345678` (không đẩy SĐT thật lên repo); `ops/sync-directory.mjs`
  và `ops/zalo-sidecar.service` bản repo là bản portable (biến môi
  trường `ZALO_SIDECAR_DIR` / placeholder `/path/to/...`), bản live giữ
  đường dẫn cứng của VM này.
- File này trong staging là bản sẽ đẩy lên repo ở lần push sau (cần duyệt
  riêng). Bản live trong `~/workspace/custom-connectors/custom.zalo-sidecar/`
  giữ đồng bộ nội dung với bản này.

## Lỗi vận hành đã biết + cách xử lý (cập nhật 07/12/2026)

Chi tiết đầy đủ + bằng chứng log: `guides/08-loi-da-gap-va-cach-khac-phuc.md`.
Mục này chỉ ghi quy tắc xử lý ngắn gọn cho agent.

- **Sidecar rớt tiến trình ~2 giờ/lần** (04/12: 20 lần `down`, 05/12: 11,
  06/12: 12, 07/12: 9 lần rớt + 2 lần chập chờn phiên). Mọi lần đều tự hồi
  phục trong 1–2,5 phút nhờ systemd `Restart=always` + watchdog 1 phút,
  **không mất phiên, không mất tin**. Quy tắc: chờ, không can thiệp tay.
  Nguyên nhân gốc **CHƯA XÁC MINH** — tiến trình chưa bao giờ chết vì lỗi
  code (0 `uncaughtException` trong 286 dòng bẫy crash 01–07/12); 5/9 lần
  rớt 07/12 có SIGTERM tới cùng giây với listener rớt mã 1006, người gửi
  chưa tìm ra.
- **`restart_failed` thường là GIẢ — đã giảm từ 08/12/2026.** Watchdog chờ kiểm chứng
  12 giây (`RESTART_VERIFY_WAIT_SECS = 12`) trong khi sidecar khởi động lạnh +
  nối listener mất 40–60 giây. **08/12 đã tăng lên 60 giây** (cả bản repo và bản
  live). Thấy `restart_failed` thì **đừng khởi động
  lại bằng tay thêm** — chờ ~1 phút, sidecar tự lên (`recovered`).
- **`needsRelogin=true` có thể tự hết — đừng vội quét QR.** Đã tự hết 2
  lần không cần QR (11/11: 6 lần rồi hồi phục; 07/12 20:19–20:20: 2 lần
  rồi `recovered` 20:20:45). Quy tắc: chờ 2–5 phút, kiểm tra lại; sau 5
  phút vẫn `true` mới quét QR theo `guides/02`. Ngược lại, **đừng tin
  tuyệt đối `needsRelogin=false`**: ngày 01/12 sidecar chạy idle "điếc"
  cả ngày (phiên chết từ 30/11 ~16:27) mà trường này có lúc vẫn `false`.
  Kiểm tra phiên thật bằng `/api/status` có `user_id` không.
- **Mã QR 18005** ("không hợp lệ hoặc đã hết hạn"): mã QR đăng nhập chỉ
  sống ~1 phút. Nếu sidecar không sinh QR nào trong khung giờ đó thì mã
  đã quét không phải của sidecar này — đừng quét lại sidecar. Tải lại
  trang đăng nhập, quét mã mới ngay trong 1 phút.
- **Tín hiệu sống thật là listener `connected`**, không phải chữ
  `degraded`/`ok` trong health, cũng không phải HTTP 200 của
  `/api/health`. `poll-inbox.py` trước đây chỉ kiểm tra HTTP 200, không đọc
  `zalo.status`/listener — sidecar "điếc" mà poll vẫn tưởng ổn. **Đã sửa
  08/12/2026: poll kiểm tra thêm `zalo.status == logged-in` + listener
  `connected`.**
- Ba điểm yếu thiết kế đã biết: cửa sổ kiểm chứng
  watchdog 12 giây (**đã sửa 08/12: 60 giây**); poll không kiểm tra trạng thái Zalo thật
  (**đã sửa 08/12**); sau restart
  sidecar có thể chạy không phiên trong khi `needsRelogin=false` (chưa sửa).
  Đề xuất sửa xem `guides/08` mục 7.

## Boundaries

- ✅ Always: đọc `CONTEXT.md` trước khi đặt tên hay sửa logic; kiểm chứng bằng
  `list-tools` + `call-tool` chỉ-đọc trước khi báo một công cụ hoạt động; chạy
  `node --check` sau khi sửa `.mjs`; mọi tin gửi thật cần duyệt đúng nội dung trước.
- ⚠️ Ask first: mở bất kỳ công cụ đang tắt nào (`zalo_send_voice`, `zalo_make_file`,
  `zalo_pdf`, `zalo_media` — mỗi cái một lần duyệt riêng, kèm cài thư viện còn thiếu:
  `python-pptx` cho pptx, `pymupdf` + `pdf2docx` cho `zalo_pdf`); thêm dependency;
  sửa bất cứ gì trong repo sidecar. Đổi allowlist gửi (nhóm/DM) đã duyệt theo
  phương án B 08/12/2026 (mở hết bằng `*`); đổi lại phạm vi khác vẫn cần duyệt riêng.
- 🚫 Never: gửi tin Zalo thật khi chưa duyệt đúng nội dung; ghi bridge token,
  session/cookie, IMEI, OTP, API key hay mật khẩu vào bất kỳ file hay chat nào; bật
  công cụ nguy hiểm tầng 2 (giải tán nhóm, chặn/hủy kết bạn, xóa hội thoại, tiền bạc),
  gửi hàng loạt, tự gửi; chạy `git push` hay tạo PR; đọc health `degraded`
  như "sidecar hỏng" khi listener vẫn connected; dùng `zalo_find_user_by_username`
  như thể nó hoạt động; copy nội dung `CONNECTOR.md` sang file này (drift sau 2 tuần).
