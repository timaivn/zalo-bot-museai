# CONTEXT.md — custom.zalo-sidecar (adapter Zalo → MuseAI)

Ngôn ngữ domain của folder này. AGENTS.md là SSOT cho cách làm việc; file này chỉ
định nghĩa từ ngữ và cái gì luôn đúng. Nguồn: kiểm kê Phase 0 ngày 09/11/2026
(`~/workspace/ideas/zalo-dashboard-nang-cap-ui-webapp/00-kiem-ke-tools-va-chuc-nang.md`).

## Glossary (mỗi thuật ngữ 1 dòng, cấm synonym)

- **Sidecar**: tiến trình `node server.js` trong repo 2anh, nghe 127.0.0.1:3872, giữ phiên đăng nhập Zalo và kho SQLite.
- **Cầu nối (bridge)**: WebSocket 127.0.0.1:3873 do sidecar mở sau khi đăng nhập; adapter gọi lệnh Zalo qua đó.
- **Adapter**: folder này — MCP server stdio (`bin/server.mjs`) + client dòng lệnh (`bin/client.py`), nối Muse với sidecar.
- **Guard (lớp chặn gửi)**: `bin/guard.mjs`, kiểm tra trước mọi lệnh gửi (chỉ chủ nhân, chỉ nhóm trong allowlist, giới hạn nhịp).
- **Chủ nhân**: tài khoản Zalo cá nhân của người dùng (Tuấn Phong), UID trong `ZALO_ALLOWED_USERS` ở `.env` của repo sidecar.
- **Tesst**: nhóm kiểm thử duy nhất trong allowlist gửi mặc định, id `6387627562054942050`.
- **Thread**: một hội thoại — DM (`threadType 0`) hoặc nhóm (`threadType 1`).
- **Tin tự gửi (`is_self=1`)**: mọi tin gửi đi từ tài khoản, gồm cả tin người dùng tự gõ trên điện thoại — không phải chỉ tin qua adapter.
- **Bridge client**: một kết nối đang giữ trên cầu nối 3873; adapter chỉ nối khi có tool gọi, không giữ thường trực.
- **Kho SQLite**: `data/zalo.sqlite` trong repo sidecar (WAL, 14 bảng) — nguồn đọc lịch sử tin.

## Invariants (luôn đúng)

- Adapter có **54 công cụ, KHÔNG công cụ nào tắt** (v1.7, 11/11/2026: 22 đọc + gửi chữ/thoại/kết bạn + 11 tương tác/nhắc việc/poll + 3 tạo file/media + 7 tra cứu công khai + KB + 2 toggle cài đặt + 5 hàng chờ duyệt). Mở một công cụ không phải là chạy nó.
- Health `degraded` là **bình thường khi rảnh** (0 bridge client đang nối); `healthy` chỉ khi có ≥1 bridge client đang nối. Đừng đọc `degraded` như "sidecar hỏng".
- Guard **chỉ chặn gửi**; công cụ đọc không qua guard — trừ 3 tool đọc qua `handleInteraction` (`zalo_list_reminders`, `zalo_get_poll` và mọi tool P2.2/P2.3) vẫn qua guard nên tiêu 1 token nhịp gửi.
- Cầu nối chỉ mở sau khi đăng nhập; client không gửi `ping` bị đóng sau 15 giây.
- Lệnh `send` của cầu nối trả ack ok nhưng **KHÔNG trả msgId** — muốn thu hồi phải lấy msgId từ nơi khác.
- `POST /control/send-file` **không tồn tại** trên VM này (chỉ đăng ký khi có `HERMES_HOME`).
- `zalo_find_user_by_username` lỗi phía Zalo (2/2 lần) — giữ công cụ, không hứa tìm được bằng username.
- `zalo_web_search` thử **Bing trước**, DuckDuckGo lite chỉ dự phòng — dòng mô tả trong `server.mjs` ghi "DuckDuckGo lite" đã cũ.
- Lịch sử tin đọc từ kho SQLite; `getGroupChatHistory` live lỗi phía Zalo nên không dùng.
- **Đọc kho SQLite trực tiếp (v1.4):** các tool đọc mới đọc `data/zalo.sqlite` ở chế độ chỉ đọc (`bin/store.mjs`, sqlite3 CLI URI `mode=ro`); chỉ `zalo_update_thread_memory` ghi — duy nhất bảng `thread_memory`. Adapter vẫn không đọc/ghi `.env`, session hay log của sidecar.
- **Công cụ tương tác đã mở (v1.7, đều qua guard):** ghim (`zalo_pin_conversation`), tắt tiếng (`zalo_set_mute`), typing/seen/reaction, nhắc việc, poll, kết bạn (`zalo_send_friend_request`, mở 11/11/2026, `ZALO_FRIEND_TOOLS=true` trong `.env` sidecar). Vẫn đóng: thu hồi, khóa poll, đổi tên nhóm, thêm/bớt thành viên, tạo nhóm.
- Nhóm Tesst là nhóm duy nhất trong allowlist gửi mặc định (`ZALO_SEND_GROUP_ALLOWLIST` đổi được bằng biến môi trường).

## Triển khai nhiều tài khoản (07/12/2026)

- **Một VM = một tài khoản Zalo.** Mỗi sidecar chỉ giữ một phiên đăng nhập (`data/session.json`). Code adapter/dashboard/ops không gắn với tài khoản nào.
- Cái riêng của mỗi tài khoản chỉ có 3 thứ, đều ngoài code: `.env` (bridge token + `ZALO_ALLOWED_USERS` + allowlist nhóm), `session.json`, kho `data/zalo.sqlite`.
- **Không bao giờ copy từ VM cũ sang VM mới:** `session.json`, `.env`, `zalo.sqlite`, `docs-museai/` (chứa UID/tên thật của chủ cũ).
- Tài khoản mới quét QR bằng điện thoại của chính chủ tài khoản đó. Script `ops/setup-new-account.sh` (repo `timaivn/zalo-bot-museai`) tạo `.env` mới: sinh token `openssl rand -hex 32`, hỏi UID + ID nhóm kiểm thử, quyền 0600, từ chối ghi đè.
- Allowlist nhóm gửi mặc định chỉ nhóm Tesst (id `6387627562054942050`) — nhóm của tài khoản đầu tiên. Tài khoản mới phải đổi `ZALO_SEND_GROUP_ALLOWLIST` sang nhóm kiểm thử của nó, nếu không mọi lệnh gửi bị chặn `guard: group_not_allowed`.
- Chi tiết đầy đủ: `guides/07-trien-khai-nhieu-tai-khoan-zalo.md` trong repo `timaivn/zalo-bot-museai` (HEAD `0446cc06`, 07/12/2026).

## Sự cố vận hành đã biết (07/12/2026)

Chi tiết đầy đủ + bằng chứng log: `guides/08-loi-da-gap-va-cach-khac-phuc.md`
trong repo. Mục này chỉ ghi cái luôn đúng để agent sau không kết luận sai.

- **Sidecar rớt tiến trình ~2 giờ/lần, luôn tự hồi phục** trong 1–2,5 phút
  (systemd `Restart=always` + watchdog 1 phút). Rớt tiến trình **chưa từng
  làm mất phiên đăng nhập hay mất tin nhắn** — tin trong lúc rớt vào lại
  khi listener nối lại.
- **`restart_failed` của watchdog thường là giả**: cửa sổ kiểm chứng sau
  restart chỉ 12 giây, ngắn hơn thời gian khởi động lạnh + nối listener
  (40–60 giây). `restart_failed` rồi `recovered` ~1 phút sau là mẫu bình
  thường, không phải restart hỏng.
- **`needsRelogin` không đáng tin tuyệt đối, cả hai chiều.** Nó có thể
  tự bật rồi tự tắt không cần QR (đã xảy ra 11/11 và 07/12 20:19–20:20,
  lần sau `recovered` 20:20:45). Ngược lại nó có thể báo `false` trong
  khi phiên đã chết (01/12: sidecar idle "điếc" cả ngày, phiên chết từ
  30/11 ~16:27). Phiên sống thật = `/api/status` có `user_id` + listener
  `connected`.
- **Mã QR đăng nhập Zalo chỉ sống ~1 phút.** Lỗi 18005 ("không hợp lệ
  hoặc đã hết hạn") thường là quét chậm, quét ảnh cũ, hoặc quét nhầm mã
  QR cá nhân / mã của sidecar khác — không tự kết luận sidecar này bị
  đăng xuất.
- **Nguyên nhân gốc của các lần rớt tiến trình CHƯA XÁC MINH.** Tiến
  trình chưa bao giờ chết vì lỗi code (0 `uncaughtException` /
  `unhandledRejection`, 0 lần thoát mã khác 0 trong bẫy crash 01–07/12).
  5/9 lần rớt 07/12 có SIGTERM tới cùng giây với listener rớt mã 1006;
  người gửi SIGTERM chưa tìm ra.

## Boundaries (ai sở hữu gì)

- **`bin/server.mjs`**: sở hữu mặt MCP (`TOOLS`, `runTool`), gọi cầu WS 3873 + HTTP `/control/*` + đọc kho SQLite (chỉ đọc, qua `bin/store.mjs`) + ghi duy nhất bảng `thread_memory` (P2.5). Không sở hữu phiên đăng nhập hay listener.
- **`bin/guard.mjs`**: sở hữu quyết định chặn/cho gửi. Hàm thuần, không I/O, không gọi Zalo.
- **`bin/store.mjs`** (v1.4): sở hữu việc đọc kho SQLite (`queryStore`/`execStore`, URI `mode=ro`); không SELECT cột `phone`.
- **`bin/sanitize.mjs`** (v1.4): sở hữu che PII + escape injection trên text trả về (P1.2).
- **`bin/interactions.mjs`** (v1.4): sở hữu 11 tool tương tác/nhắc việc/poll (P2.1 quote/mention, P2.2, P2.3) + `handleInteraction` (guard trước mọi lệnh cầu).
- **`bin/lookup.mjs`**: sở hữu 7 công cụ tra cứu công khai, gọi thẳng API/web công khai, không qua Zalo, không khoá.
- **`bin/client.py`**: sở hữu allowlist (`ALLOWED_TOOLS`) và việc spawn server. Mỗi lần gọi là một phiên mới, không daemon, không lưu trạng thái.
- **`bin/make_file.py` / `bin/pdf_tool.py`**: wrapper tạo file, đã mở (v1.6, 11/11/2026).
- **Repo sidecar** (`~/workspace/tools/repos/2anh-zalo-bot/`): sở hữu phiên đăng nhập, listener, kho SQLite, `.env`. Folder này không sửa code sidecar, không đọc/ghi `.env`, session hay log của sidecar (chỉ đọc kho SQLite ở chế độ chỉ đọc + ghi bảng `thread_memory`).

## Out of scope (folder này cố tình KHÔNG làm)

- Không cài Hermes; Hermes không có trên VM này.
- Không mở công cụ nguy hiểm, không kết bạn, không tạo nhóm.
- Không tự trả lời tin nhắn (D2 chưa quyết) — chiều tin về là cron poll, không phải adapter.
- Không mở `zalo_send_voice` hay 3 công cụ tạo file khi chưa có duyệt riêng từng cái.
- Không gửi tin Zalo thật khi chưa duyệt đúng nội dung; không commit/push code.
