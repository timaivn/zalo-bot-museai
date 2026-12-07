# zalo-bot-museai

Bot Zalo chạy trên **tài khoản Zalo cá nhân** của chủ nhân, với MuseAI làm "bộ
não" thay cho Hermes: sidecar 2anh giữ kết nối Zalo, adapter MCP nối sidecar
với MuseAI, dashboard web theo dõi + điều khiển, kèm script vận hành để bot
chạy 24/7.

> **Đây là repo công cụ, không phải sản phẩm cho người khác dùng ngay.**
> Bạn cần tự chuẩn bị tài khoản Zalo, máy chủ và sidecar (xem Cài đặt).
> Bot dùng thư viện Zalo không chính thức (`zca-js` trong sidecar) nên luôn
> có nguy cơ tài khoản bị Zalo khóa — đọc kỹ mục Quy tắc an toàn trước khi
> chạy.

## Thành phần

| Thư mục | Là gì |
|---|---|
| [`dashboard/`](dashboard/README.md) | Dashboard web (Muse web artifact, React + Bun + Drizzle): xem trạng thái, đăng nhập QR, danh bạ/nhóm, gửi tin chữ, insight, sức khỏe, 2 toggle Auto AI/HITL. **32 action** (xem `docs/dashboard-data-plan.md`). |
| [`adapter/`](adapter/README.md) | Adapter MCP `custom.zalo-sidecar` v1.7: nối Muse với sidecar qua WebSocket 3873 + HTTP 3872. **54 công cụ** (đọc, gửi, tương tác, nhắc việc/poll, tạo file/media, tra cứu công khai, KB, cài đặt, hàng chờ duyệt). Xem `adapter/CONNECTOR.md`. |
| [`ops/`](ops/README.md) | Script vận hành đang chạy: watchdog (tự khởi động lại sidecar), poll inbox, daily summary, refresh profiles, đồng bộ danh bạ, backfill tên thành viên, unit systemd, định nghĩa cron. |
| `skills/` | Skill `zalo-miniapp` (xây Zalo Mini App — lĩnh vực liên quan, xem `skills/zalo-miniapp/SKILL.md`). |
| [`docs/`](docs/README.md) | Tài liệu thiết kế + triển khai của dự án (xem mục Tài liệu). |
| [`guides/`](guides/README.md) | Hướng dẫn sử dụng chi tiết (cài đặt, QR, dùng dashboard, xử lý sự cố, an toàn). |
| [`kb/`](kb/README.md) | Kiến thức BĐS Ecopark cho công cụ `zalo_search_kb` (giá rao 11/2026, không phải giá chốt). |
| [`reference/`](reference/zalo-ts/README.md) | Source tham chiếu (không chạy): 21 file `.ts` service Zalo của app desktop — xem mục dưới. |

## Sidecar — code gốc không nằm trong repo này

Sidecar là code của dự án 2anh, giấy phép MIT của họ, repo gốc:

- Upstream: <https://github.com/luonghaianh1208/2anh-zalo-bot>
- Fork đang dùng: <https://github.com/timaivn/2anh-zalo-bot>

Repo này **chỉ trỏ link + ghi rõ dependency**, không copy code sidecar vào.
Mọi đường dẫn trong repo này (`ZALO_SIDECAR_DIR`, ...) đều trỏ tới thư mục
repo sidecar trên máy của bạn. Lấy sidecar trước khi làm các bước dưới.

## Quy tắc an toàn (đọc trước khi chạy)

- **Tài khoản cá nhân, nguy cơ khóa tài khoản.** Bot đăng nhập bằng tài khoản
  Zalo cá nhân của chủ nhân qua thư viện không chính thức. Đừng dùng tài khoản
  chính cho việc quan trọng khác; đừng gửi tin ồ ạt; vi phạm điều khoản Zalo
  có thể bị khóa tài khoản.
- **Mặc định an toàn (đo P3.1: NO-GO cho tự gửi): Auto AI chat OFF, HITL ON.**
  Bot không tự trả lời khi chưa có người duyệt. Đổi 2 toggle này trong
  dashboard (mục AI tự động) — tổ hợp Auto ON + HITL OFF sẽ hiện hộp xác nhận
  riêng, cân nhắc kỹ trước khi bật.
- **Chỉ chủ nhân được gửi.** Lớp chặn `guard.mjs`: gửi tin chỉ khi UID gọi là
  chủ nhân (`ZALO_ALLOWED_USERS`), nhóm chỉ nhóm trong allowlist (mặc định chỉ
  nhóm Tesst — đổi bằng `ZALO_SEND_GROUP_ALLOWLIST`), nhịp 5 burst → 20
  tin/phút, chống nhắn dồn 6 tin/15 giây → im 90 giây. Trước mỗi lần gửi,
  adapter bắt buộc đã đọc lịch sử đúng thread trong 2 giờ qua (luật P3.2).
- **Bridge token không bao giờ rời máy chủ.** Token nằm trong `.env` của repo
  sidecar. Dashboard đọc token từ file đó **mỗi lần gọi** (privileged handler,
  chỉ phía máy chủ) rồi gắn header `Authorization: Bearer …` gọi sidecar;
  adapter đọc token 1 lần lúc khởi động tiến trình server. Token không vào mã
  trình duyệt, không vào log (log được lọc bằng `scrub()`), không trả về
  client. Đừng commit `.env` — đã có trong `.gitignore`.
- **`health=degraded` là bình thường khi rảnh.** Sidecar báo `degraded` khi
  không có bridge client nào gắn vào; **listener connected mới là tín hiệu
  sống** (xem dashboard mục Trạng thái). Đừng đọc `degraded` như "sidecar hỏng".
- **Không hỏi/lưu mật khẩu hay OTP.** Đăng nhập Zalo chỉ bằng QR (xem dưới);
  dashboard không có chỗ nhập mật khẩu/OTP, không lưu chúng ở đâu.
- **Không bịa dữ liệu.** Chưa đăng nhập thì dashboard hiện đúng `chưa đăng
  nhập`; số 0 thì ghi 0; dữ liệu nào chưa có thì ghi rõ chưa có.
- **Mọi tin gửi thật đều cần duyệt đúng nội dung trước** — trong dashboard
  (xem trước + xác nhận) và trong Muse (mỗi lệnh gửi là một lần duyệt riêng).
  Cron không gửi tin.

## Bridge token lấy bằng cách nào (đã xác minh từ source)

- Dashboard (`dashboard/server/src/privileged.ts`, hàm `readEnv()` +
  handler `sidecarCall`): đọc file `<ZALO_SIDECAR_DIR>/.env` lúc gọi, lấy
  `ZALO_BRIDGE_TOKEN` làm header Bearer gọi HTTP Control API của sidecar
  (127.0.0.1:3872, cổng theo `ZCA_PORT` trong `.env`, mặc định 3872). Token
  không hardcode trong source (đã quét: không có literal token trong
  `client/src`/`server/src`).
- Adapter (`adapter/bin/server.mjs`): đọc cùng file `.env` lúc khởi động
  (`ZALO_BRIDGE_TOKEN`, `ZALO_ALLOWED_USERS`, `ZALO_BRIDGE_PORT`,
  `ZCA_PORT`), nối WebSocket `ws://127.0.0.1:3873/?token=…`. Thư mục sidecar
  đổi bằng biến môi trường `ZALO_SIDECAR_DIR`.
- Tạo token mới: `openssl rand -hex 32` rồi ghi vào `.env` của sidecar.

## Cài đặt

Yêu cầu: Node ≥ 22, Python 3.12, Bun, `sqlite3` CLI, systemd (cho chạy 24/7),
máy Linux có thể chạy sidecar.

1. **Lấy sidecar** (fork): `git clone https://github.com/timaivn/2anh-zalo-bot`
   (hoặc upstream, rồi tự fork). Cài dependency theo README của sidecar.
   Sau đó nâng `zca-js` lên 2.4 (bản GitHub mới nhất, gồm sửa đăng nhập
   QR) theo `guides/06-build-va-cai-zca-2.4.md` — bản khóa trong sidecar
   là 2.3.0.
2. **Lấy repo này** rồi copy `.env.example` thành 2 file thật:
   - `.env` trong thư mục sidecar (phần A trong file mẫu: token, UID chủ
     nhân, cổng, chính sách gửi).
   - Biến môi trường lúc chạy dashboard/adapter/ops (phần B: `ZALO_SIDECAR_DIR`,
     `ZALO_OPS_DIR`, `ZALO_ADAPTER_CLIENT`, `ZALO_SIDECAR_SERVICE`, ...).
3. **Cài adapter**: `cd adapter && npm install` (chỉ 1 dependency: `ws`).
   Kiểm tra: `python3 bin/client.py list-tools` phải liệt kê đủ 54 công cụ.
4. **Cài dashboard**: xem `dashboard/` — đây là source của một Muse web
   artifact (React + Bun + Drizzle). Deploy lại thành artifact trong Muse của
   bạn theo `guides/03-su-dung-dashboard.md` (phần triển khai); hoặc chạy
   source trực tiếp nếu bạn dùng ngoài Muse (cần tự cấp runtime tương đương).
5. **Ops**: copy `ops/zalo-sidecar.service` thành systemd unit (đổi
   `WorkingDirectory` thành thư mục sidecar của bạn), `systemctl enable --now
   zalo-sidecar`. Đặt cron watchdog 1 phút + poll inbox 2 phút theo
   `ops/crons/` (xem `guides/01-cai-dat-va-khoi-dong.md`).

## Đăng nhập QR

1. Mở dashboard → tab Tổng quan. Nếu hiện `chưa đăng nhập`, bấm bắt đầu đăng
   nhập QR.
2. Quét mã QR bằng app Zalo trên điện thoại (tài khoản sẽ làm bot).
3. Dashboard hiện tên tài khoản + listener connected là xong. Phiên đăng nhập
   lưu trong `data/session.json` của sidecar — **không bao giờ commit file này**.
4. Nếu phiên hết hạn, dashboard báo `needsRelogin` — quét QR lại. Đừng xóa
   `session.json` khi chưa cần (xóa = đăng nhập lại từ đầu).

## Triển khai nhiều tài khoản

Code trong repo này không gắn với tài khoản nào — cùng một bộ code chạy
được cho bao nhiêu tài khoản cũng được, mỗi VM một tài khoản. Muốn thêm
tài khoản mới: clone 2 repo về VM mới rồi làm lại 5 bước (không sửa code).
Chi tiết đầy đủ: [`guides/07-trien-khai-nhieu-tai-khoan-zalo.md`](guides/07-trien-khai-nhieu-tai-khoan-zalo.md).

Tóm tắt 5 bước: clone code → tạo `.env` mới bằng script
`ops/setup-new-account.sh` (sinh token mới + hỏi UID chủ nhân, không copy
`.env` máy cũ) → quét QR bằng điện thoại của chủ tài khoản mới → trỏ
adapter (`ZALO_SIDECAR_DIR`) + đổi allowlist nhóm sang nhóm kiểm thử của
tài khoản mới → cài lại cron watchdog/poll inbox trên VM mới.

**Không bao giờ copy từ VM cũ sang VM mới:** `data/session.json` (phiên
của tài khoản cũ), `.env` (token + UID cũ), `data/zalo.sqlite` (kho tin
cũ), `docs-museai/` (chứa UID/tên thật của chủ cũ).

## Dashboard — 32 action

Nhóm theo việc người dùng làm (chi tiết + hình dạng dữ liệu: xem
`docs/dashboard-data-plan.md`):

- **Trạng thái & phiên (4):** `getOverview`, `getQrState`, `startQrLogin`,
  `logout`.
- **Danh bạ & nhóm (3):** `listDirectory`, `getPinnedThreads`, `getGroupMembers`.
- **Gửi tin (1):** `sendMessage` — chỉ tin chữ, xem trước + xác nhận, tối đa
  2000 ký tự.
- **Insight & sức khỏe (5):** `getInsights`, `getHealthHistory`,
  `getUpdateCheck`, `getTelegramStatus`, `getInsightSummary`.
- **Điều khiển (1):** `restartSidecar` — `sudo -n systemctl restart
  zalo-sidecar`, có xác nhận (cần quyền sudo không mật khẩu cho lệnh này).
- **Hội thoại qua adapter, chỉ đọc (3):** `getThreadHistory`,
  `getHistoryRange`, `searchThreadHistory`.
- **Danh bạ qua adapter, chỉ đọc (4):** `findUserByPhone`, `getUserProfile`,
  `findFriendByName`, `getGroupInfoLive`.
- **Sticker / tra cứu qua adapter, chỉ đọc (9):** `searchStickers`,
  `getStickerDetail`, `webSearch`, `webRead`, `academicSearch`, `weather`,
  `exchangeRate`, `dictionary`, `species`.
- **AI tự động (2):** `getZaloSettings`, `setZaloSettings` (2 toggle Auto AI
  chat + HITL; ghi qua tool của adapter, không ghi thẳng SQLite).

Tổng cộng 14 + 16 + 2 = **32 action**. (Con số 34 từng xuất hiện trong một
bản kiểm tra trước là đếm nhầm — đã đếm lại từ source: 32.)

## Adapter — 54 công cụ

Chạy: `python3 adapter/bin/client.py list-tools` (liệt kê) /
`call-tool --name <tool> --arguments-file <file.json>` (gọi một công cụ).
Nhóm công cụ: 22 đọc (trạng thái, lịch sử, danh bạ, nhóm), gửi chữ/thoại/kết
bạn, 11 tương tác/nhắc việc/poll, 3 tạo file/media, 7 tra cứu công khai, KB
(`zalo_search_kb`), 2 toggle cài đặt, 5 hàng chờ duyệt nháp. Không công cụ nào
đang tắt. Đầy đủ: `adapter/CONNECTOR.md` (54 công cụ, log kiểm chứng).

Lưu ý đã biết: `zalo_find_user_by_username` lỗi phía Zalo/zca-js (không phải
lỗi adapter) — giữ nguyên công cụ, không dùng; tra cứu thời tiết đôi khi bị
dịch vụ giới hạn lượt (HTTP 429) — adapter trả đúng lỗi đó, không bịa số.

## Ops scripts

| File | Việc |
|---|---|
| `ops/zalo-watchdog.py` | Cron 1 phút: kiểm tra `/api/health`, tự `systemctl restart` khi sidecar dừng, chống restart dồn, báo Telegram (nếu cấu hình `telegram.json`). |
| `ops/poll-inbox.py` | Cron 2 phút: poll inbox (tin chưa đọc/chưa trả lời) phục vụ Muse. |
| `ops/daily-summary.py` | Cron 06:00: tóm tắt tin ngày trước (chủ đề, tâm trạng, câu hỏi mở) ra file JSON cho dashboard đọc. |
| `ops/refresh-profiles.py` | Làm mới hồ sơ bạn bè/nhóm qua adapter. |
| `ops/sync-directory.mjs` | Cron 06:10: đồng bộ danh bạ (bạn bè + nhóm) từ Zalo về SQLite, chỉ upsert, không xóa. |
| `ops/backfill-member-names.mjs` | Điền tên thành viên nhóm còn thiếu. |
| `ops/zalo-sidecar.service` | Unit systemd chạy sidecar 24/7 (`Restart=always`). |
| `ops/setup-new-account.sh` | Tạo `.env` mới cho một tài khoản Zalo mới trên VM mới (sinh token, hỏi UID + ID nhóm kiểm thử, quyền 0600, từ chối ghi đè). Xem `guides/07-trien-khai-nhieu-tai-khoan-zalo.md`. |
| `ops/crons/` | Định nghĩa 4 cron đang chạy (watchdog 1 phút, inbox-poll 2 phút, directory-sync 06:10, insight-daily 06:00). |

File trạng thái/log/JSON dữ liệu thật của các script này **không có trong
repo** (đã loại theo `.gitignore`) — repo chỉ chứa code + định nghĩa cron.

## Tài liệu

- `docs/` — tài liệu triển khai + kiểm thử của dự án (mục lục:
  `docs/README.md`; nguồn chính: thư mục ideas
  `2anh-zalo-bot-deploy-va-tich-hop-museai`, 09–10/11/2026): 17 doc
  01–17 (kiểm kê, kiến trúc, VieNeu, cài đặt, đăng nhập, adapter, kiểm thử
  gửi, bảo vệ, tài liệu tools, mở rộng P1/P2, dashboard 24/7, nâng cấp toàn
  diện) + `checks.md` / `plan.md` / `progress.md` (nhật ký vận hành, gồm
  điều tra sidecar dừng 09–10/11). 2 file voice test của đợt kiểm thử
  không đưa vào repo (giữ ở ngoài làm bằng chứng).
- `docs/dashboard-data-plan.md` — tài liệu thiết kế nội bộ của dashboard
  (nguồn dữ liệu, action, quy tắc an toàn, lịch sử sửa 09–11/11/2026; đã làm
  sạch ID/tên thật).
- `docs/connector-v1.3-archive.md` — LƯU TRỮ: tài liệu connector adapter
  v1.3 (lỗi thời; tài liệu hiện hành là `adapter/CONNECTOR.md` v1.7).
- `guides/` — hướng dẫn sử dụng chi tiết (cập nhật 07/12/2026 từ bản
  09/11): README + 01 cài đặt/khởi động + 02 đăng nhập QR + 03 dùng
  dashboard + 04 xử lý sự cố + 05 quy tắc an toàn + CHANGELOG (ghi rõ đã
  sửa gì so với bản cũ) + 06 build/cài zca-js 2.4 từ GitHub (thêm
  07/12/2026) + 07 triển khai nhiều tài khoản (thêm 07/12/2026).
- `kb/` — kiến thức BĐS Ecopark cho công cụ `zalo_search_kb` (giá rao tháng
  11/2026, không phải giá chốt; xem `kb/README.md` để biết giới hạn).

## Source tham chiếu — 21 file .ts (không chạy)

`reference/zalo-ts/` là lớp service Zalo (.ts) của app desktop, lấy từ
`zalo.zip` đính kèm 29/10/2026 (4.093 dòng). Chỉ để tham chiếu cho adapter/
dashboard — **không build/chạy độc lập** (thiếu `database/`, `utils/`,
`crm/` + project config) và không code live nào import nó. Chi tiết nguồn
gốc + delta 13 dòng `getProxyUrl()` so với bản review Archive-3: xem
`reference/zalo-ts/README.md`. Mật khẩu hardcode trong `zaloGroupScan.ts`
đã được gỡ trước khi đưa vào repo (thay bằng biến môi trường
`ZALO_GROUP_SCAN_PASSWORD` + fail-closed).

## Giấy phép

MIT — xem file `LICENSE` (Copyright © 2026 Phong).

Sidecar 2anh có giấy phép MIT riêng của tác giả upstream
(`luonghaianh1208/2anh-zalo-bot`); repo này không chứa code sidecar nên không
đụng tới giấy phép đó — khi dùng sidecar, giữ nguyên giấy phép của họ.

## Giới hạn đã biết

- Sidecar dùng `zca-js` (thư viện Zalo không chính thức): Zalo có thể đổi API
  bất cứ lúc nào; bot có thể ngừng hoạt động sau một bản cập nhật Zalo.
- Dashboard artifact chạy trên Muse (web artifact fullstack): source ở đây để
  tham chiếu + deploy lại; không chạy trực tiếp bằng `bun run build` (xem
  `dashboard/` + hướng dẫn triển khai trong `guides/`).
- `zalo_find_user_by_username` lỗi phía Zalo (ghi ở trên).
- Repo này là ảnh chụp trạng thái 07/12/2026. Các thay đổi local chưa commit
  trong repo sidecar (fork `timaivn/2anh-zalo-bot`) không thuộc phạm vi repo
  này — xử lý riêng.
