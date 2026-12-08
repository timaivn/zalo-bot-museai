# CONTEXT.md — custom.zalo-sidecar (adapter Zalo → MuseAI)

Ngôn ngữ domain của folder này. AGENTS.md là SSOT cho cách làm việc; file này chỉ
định nghĩa từ ngữ và cái gì luôn đúng. Nguồn: kiểm kê Phase 0 ngày 09/11/2026
(`~/workspace/ideas/zalo-dashboard-nang-cap-ui-webapp/00-kiem-ke-tools-va-chuc-nang.md`).

## Glossary (mỗi thuật ngữ 1 dòng, cấm synonym)

- **Sidecar**: tiến trình `node server.js` trong repo 2anh, nghe 127.0.0.1:3872, giữ phiên đăng nhập Zalo và kho SQLite.
- **Cầu nối (bridge)**: WebSocket 127.0.0.1:3873 do sidecar mở sau khi đăng nhập; adapter gọi lệnh Zalo qua đó.
- **Adapter**: folder này — MCP server stdio (`bin/server.mjs`) + client dòng lệnh (`bin/client.py`), nối Muse với sidecar.
- **Guard (lớp chặn gửi)**: `bin/guard.mjs`, kiểm tra trước mọi lệnh gửi (chỉ chủ nhân, chỉ nhóm trong allowlist, giới hạn nhịp). Giá trị `*` trong allowlist nhóm = mở hết mọi nhóm (phương án B, duyệt 08/12/2026).
- **Chủ nhân**: tài khoản Zalo cá nhân của người dùng (Tuấn Phong), UID trong `ZALO_ALLOWED_USERS` ở `.env` của repo sidecar.
- **Tesst**: nhóm kiểm thử, id `6387627562054942050`. Từ 08/12/2026 allowlist gửi đã mở hết (`*`) nên Tesst không còn là nhóm duy nhất được gửi — nó vẫn là nhóm dùng để test gửi thật.
- **Thread**: một hội thoại — DM (`threadType 0`) hoặc nhóm (`threadType 1`).
- **Tin tự gửi (`is_self=1`)**: mọi tin gửi đi từ tài khoản, gồm cả tin người dùng tự gõ trên điện thoại — không phải chỉ tin qua adapter.
- **Bridge client**: một kết nối đang giữ trên cầu nối 3873; adapter chỉ nối khi có tool gọi, không giữ thường trực.
- **Kho SQLite**: `data/zalo.sqlite` trong repo sidecar (WAL, 14 bảng) — nguồn đọc lịch sử tin.

## Invariants (luôn đúng)

- Adapter có **80 công cụ, KHÔNG công cụ nào tắt** (v1.9, 08/12/2026: 79 công cụ v1.8 + 1 công cụ mới `zalo_send_file` — gửi 1 file bất kỳ đã có sẵn trong `~/workspace`/`/tmp`, kèm caption; xem guides/10). Mở một công cụ không phải là chạy nó.
- **Công tắc gửi file/ảnh `send_file` (v1.9, 08/12/2026):** khóa thứ 3 trong bảng `settings` SQLite, **mặc định TẮT** (fail-closed). Khi TẮT, cả 4 tool gửi file (`zalo_send_file`, `zalo_media`, `zalo_make_file`, `zalo_pdf`) đều bị chặn với lỗi rõ ràng, không gửi lén. Bật/tắt trên dashboard artifact (mục AI tự động) qua `zalo_get_settings`/`zalo_set_settings` — đường ghi duy nhất, chỉ chủ nhân; adapter đọc lại cờ mỗi lần gửi, không cache, nên bật/tắt có hiệu lực ngay, không cần khởi động lại.
- Health `degraded` là **bình thường khi rảnh** (0 bridge client đang nối); `healthy` chỉ khi có ≥1 bridge client đang nối. Đừng đọc `degraded` như "sidecar hỏng".
- Guard **chỉ chặn gửi**; công cụ đọc không qua guard — trừ 3 tool đọc qua `handleInteraction` (`zalo_list_reminders`, `zalo_get_poll` và mọi tool P2.2/P2.3) vẫn qua guard nên tiêu 1 token nhịp gửi.
- Cầu nối chỉ mở sau khi đăng nhập; client không gửi `ping` bị đóng sau 15 giây.
- Lệnh `send` của cầu nối trả ack ok nhưng **KHÔNG trả msgId** — muốn thu hồi phải lấy msgId từ nơi khác. Tool `zalo_recall_message` (mở 08/12/2026) bắt buộc người dùng cung cấp cả `msgId` VÀ `cliMsgId` (chữ số, lấy từ tin thô trong lịch sử); chỉ thu hồi được tin của chính tài khoản này; người nhận có thể đã đọc trước.
- `POST /control/send-file` **không tồn tại** trên VM này (chỉ đăng ký khi có `HERMES_HOME`).
- `zalo_find_user_by_username` lỗi phía Zalo (2/2 lần) — giữ công cụ, không hứa tìm được bằng username.
- `zalo_web_search` thử **Bing trước**, DuckDuckGo lite chỉ dự phòng — dòng mô tả trong `server.mjs` ghi "DuckDuckGo lite" đã cũ.
- Lịch sử tin đọc từ kho SQLite. Tool `zalo_get_group_chat_history` (mở 08/12/2026) gọi live qua cầu nối nhưng **gọi live vẫn lỗi phía Zalo** (2/2 lần 08/12, sidecar đang logged-in + listener connected) — giữ tool, không hứa đọc live được.
- **Đọc kho SQLite trực tiếp (v1.4):** các tool đọc mới đọc `data/zalo.sqlite` ở chế độ chỉ đọc (`bin/store.mjs`, sqlite3 CLI URI `mode=ro`); chỉ `zalo_update_thread_memory` ghi — duy nhất bảng `thread_memory`. Adapter vẫn không đọc/ghi `.env`, session hay log của sidecar.
- **Công cụ quản lý nhóm/bạn bè đã mở (v1.8, 08/12/2026, phương án B):** đổi tên nhóm, thêm/xóa thành viên, thêm/bớt phó nhóm, xem + duyệt thành viên chờ, bật/tắt link nhóm, xem link nhóm, tạo nhóm, mời một người vào nhiều nhóm, vào nhóm bằng link, khóa poll, thêm lựa chọn poll, tạo ghi chú, gửi sticker/link, chuyển tiếp tin, xem tin cloud, đổi tiểu sử, đổi trạng thái, chấp nhận kết bạn, thu hồi tin. Các hàm nguy hiểm (đổi tên, thêm/xóa thành viên, phó nhóm, duyệt chờ, bật/tắt link, tạo nhóm, mời nhiều nhóm, vào nhóm bằng link, khóa poll, đổi tiểu sử/trạng thái) bắt buộc `confirmed=true`. Tạo nhóm và mời vào nhiều nhóm vẫn duyệt từng lần như mọi tin gửi.
- Allowlist gửi nhóm từ 08/12/2026 là `*` = mọi nhóm đều gửi được (`ZALO_SEND_GROUP_ALLOWLIST=*` trong `.env` sidecar; DM vốn đã mở hết). Mọi tin gửi thật vẫn cần chủ nhân duyệt đúng nội dung trước; nhịp gửi + luật đọc lịch sử P3.2 vẫn giữ nguyên.

## Triển khai nhiều tài khoản (07/12/2026)

- **Một VM = một tài khoản Zalo.** Mỗi sidecar chỉ giữ một phiên đăng nhập (`data/session.json`). Code adapter/dashboard/ops không gắn với tài khoản nào.
- Cái riêng của mỗi tài khoản chỉ có 3 thứ, đều ngoài code: `.env` (bridge token + `ZALO_ALLOWED_USERS` + allowlist nhóm), `session.json`, kho `data/zalo.sqlite`.
- **Không bao giờ copy từ VM cũ sang VM mới:** `session.json`, `.env`, `zalo.sqlite`, `docs-museai/` (chứa UID/tên thật của chủ cũ).
- Tài khoản mới quét QR bằng điện thoại của chính chủ tài khoản đó. Script `ops/setup-new-account.sh` (repo `timaivn/zalo-bot-museai`) tạo `.env` mới: sinh token `openssl rand -hex 32`, hỏi UID + ID nhóm kiểm thử, quyền 0600, từ chối ghi đè.
- Allowlist nhóm gửi mặc định của code là chỉ nhóm Tesst (id `6387627562054942050`) — nhóm của tài khoản đầu tiên. Tài khoản mới phải đổi `ZALO_SEND_GROUP_ALLOWLIST` sang nhóm kiểm thử của nó, nếu không mọi lệnh gửi bị chặn `guard: group_not_allowed`. Tài khoản này đã đổi thành `*` (mở hết) theo phương án B duyệt 08/12/2026.
- Chi tiết đầy đủ: `guides/07-trien-khai-nhieu-tai-khoan-zalo.md` trong repo `timaivn/zalo-bot-museai` (HEAD `9e9fa6da`, 08/12/2026).

## Sự cố vận hành đã biết (07/12/2026)

Chi tiết đầy đủ + bằng chứng log: `guides/08-loi-da-gap-va-cach-khac-phuc.md`
trong repo. Mục này chỉ ghi cái luôn đúng để agent sau không kết luận sai.

- **Sidecar rớt tiến trình ~2 giờ/lần, luôn tự hồi phục** trong 1–2,5 phút
  (systemd `Restart=always` + watchdog 1 phút). Rớt tiến trình **chưa từng
  làm mất phiên đăng nhập hay mất tin nhắn** — tin trong lúc rớt vào lại
  khi listener nối lại.
- **`restart_failed` của watchdog thường là giả**: cửa sổ kiểm chứng sau
  restart trước đây chỉ 12 giây, ngắn hơn thời gian khởi động lạnh + nối listener
  (40–60 giây). **Đã sửa 08/12/2026: `RESTART_VERIFY_WAIT_SECS` tăng lên 60 giây**
  (cả bản repo `ops/zalo-watchdog.py` và bản live). `restart_failed` rồi `recovered`
  ~1 phút sau vẫn là mẫu có thể gặp nếu khởi động chậm hơn 60 giây, nhưng đã hiếm hơn.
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
- Không mở công cụ nguy hiểm tầng 2 (giải tán nhóm, chặn/hủy kết bạn, xóa hội thoại/tin nhắn, tiền bạc), không gửi hàng loạt, không tự gửi — phương án B duyệt 08/12/2026 chỉ mở tầng 1 + thu hồi tin, vẫn duyệt từng nội dung trước khi gửi.
- Không tự trả lời tin nhắn (D2 chưa quyết) — chiều tin về là cron poll, không phải adapter.
- Không mở `zalo_send_voice` hay 3 công cụ tạo file khi chưa có duyệt riêng từng cái.
- Không gửi tin Zalo thật khi chưa duyệt đúng nội dung; không commit/push code.
