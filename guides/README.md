# Hướng dẫn sử dụng Zalo Bot trên MuseAI

Bot Zalo 2Anh (repo `2anh-zalo-bot`) chuyển sang chạy với MuseAI, không dùng
Hermes Agent. Cách nó hoạt động, nói đơn giản:

- **Sidecar** là một chương trình nhỏ chạy trên máy MuseAI. Nó giữ phiên
  đăng nhập Zalo, gửi và nhận tin, lưu lịch sử vào một file cơ sở dữ liệu.
- **Dashboard MuseAI** là trang quản trị của riêng MuseAI (artifact
  `dashboard-zalo-bot`, pin lên sidebar), để xem trạng thái, quét mã QR
  đăng nhập, xem nhóm và gửi tin.
- **MuseAI** là "bộ não": hiểu tin nhắn và quyết định trả lời. Phần này
  nối qua **adapter v1.7** (54 công cụ: đọc, gửi, tương tác, tra cứu công
  khai, tìm KB, chờ duyệt nháp, bật/tắt chế độ tự động).

Tài liệu này viết cho người không biết code. Chỉ ghi những gì đã kiểm chứng
bằng lệnh thật hoặc bằng cách đọc code của repo. Chỗ nào chưa kiểm chứng sẽ
ghi rõ `[CHƯA KIỂM CHỨNG]`, không bịa số liệu.

> **Bản cập nhật tháng 12/2026** (viết lại từ bản 09/11/2026 — xem
> `CHANGELOG.md`): sidecar nay chạy bằng systemd + watchdog tự khởi động
> lại; đã đăng nhập Zalo từ 09/11 và phiên vẫn còn hiệu lực; đã gửi thử tin
> chữ + tin thoại thật vào nhóm Tesst; adapter lên v1.7; có thêm công tắc
> an toàn Auto OFF / HITL ON và hàng chờ duyệt nháp. Những gì bản cũ ghi
> "chưa làm / chưa duyệt" mà nay đã xong đều đã sửa lại dưới đây.

## Trạng thái hiện tại (cập nhật 06/12/2026)

| Hạng mục | Trạng thái |
|---|---|
| Repo đã cài | Có — `~/workspace/tools/repos/2anh-zalo-bot/`, commit `9ab55105`, bản v2.66.1 |
| Cài gói (`npm ci`) | Xong — 88 gói |
| File `.env` | Đã tạo — 15 dòng khóa, quyền 0600; `ZALO_ALLOWED_USERS` đã điền UID chủ nhân |
| Sidecar | **Đang chạy bằng systemd** — service `zalo-sidecar`, `Restart=always`, tự chạy lại sau khi máy khởi động lại; watchdog kiểm tra mỗi 1 phút |
| Đăng nhập Zalo | **Đã đăng nhập từ 01:23 09/11** — quét mã QR bằng tài khoản cá nhân, phiên vẫn còn hiệu lực tới 06/12, không cần quét lại |
| Tài khoản làm bot | **Tài khoản Zalo cá nhân** (đã chọn 00:59 09/11, ngược khuyến nghị tài khoản phụ) |
| Dashboard MuseAI | **Đã build xong, đang chạy tốt** — artifact `dashboard-zalo-bot`, 32 action, không chia sẻ công khai; đã xem được trạng thái thật (đã đăng nhập, listener đang nghe, kho tin hàng chục nghìn tin) |
| Dashboard gốc của repo | **Không chạy được** — bắt buộc phải có Hermes (`HERMES_HOME`), đã thử 3 lần (không đổi) |
| Công cụ `doctor` của repo | **FAIL** — cũng vì bắt buộc phải có Hermes; không phải lỗi cài đặt (không đổi) |
| Giọng nói (VieNeu) | **Không dùng** — máy chỉ còn ~0,9 GB RAM trống, VieNeu cần ~10 GB (không đổi) |
| Giọng thay thế | Native chính + Piper dự phòng (đã gửi thử tin thoại thật ra file .aac ngày 09/11) |
| Gửi tin kiểm thử (Q4) | **ĐÃ XONG 09/11** — 1 tin chữ + 1 tin thoại gửi thật vào nhóm Tesst, kiểm chứng độc lập qua lịch sử nhóm (V6/V10 PASS) |
| Adapter MuseAI | **v1.7 (11/11)** — 54 công cụ, không công cụ nào bị tắt; lớp chặn gửi: chỉ chủ nhân, nhóm chỉ trong allowlist (mặc định chỉ nhóm Tesst) |
| Chế độ tự động (P3.9) | **Mặc định an toàn: Auto OFF, HITL ON** — bot không tự trả lời khi chưa bật; mọi bản nháp phải có người duyệt |
| Cron chạy nền | Watchdog 1 phút, poll inbox 2 phút, đồng bộ directory 06:10, insight daily 06:00 |
| `health=degraded` | **Bình thường khi idle** (không có client cầu nối) — tín hiệu sống thật là **listener `connected`** |

## Mục lục

1. [`01-cai-dat-va-khoi-dong.md`](01-cai-dat-va-khoi-dong.md) — Clone repo,
   cài gói, tạo `.env`, khởi động / dừng sidecar (nay bằng systemd),
   kiểm tra trạng thái.
2. [`02-dang-nhap-qr-qua-dashboard-museai.md`](02-dang-nhap-qr-qua-dashboard-museai.md) —
   Đăng nhập bằng mã QR (hiện đã đăng nhập rồi — file này chủ yếu để
   quét lại khi mất phiên) và lấy UID chủ nhân.
3. [`03-su-dung-dashboard.md`](03-su-dung-dashboard.md) — Các mục của
   dashboard: trạng thái, nhóm, gửi tin, phân quyền, giọng nói, nhật ký,
   công tắc Auto/HITL, hàng chờ duyệt nháp.
4. [`04-xu-ly-su-co.md`](04-xu-ly-su-co.md) — Sidecar dừng, mã QR hết hạn,
   mất phiên, RAM thấp, tài khoản bị khoá; khi nào cứ để watchdog tự xử.
5. [`05-quy-tac-an-toan.md`](05-quy-tac-an-toan.md) — Token, file phiên,
   tài khoản cá nhân, những việc không được làm.
6. [`06-build-va-cai-zca-2.4.md`](06-build-va-cai-zca-2.4.md) — Build
   zca-js 2.4 từ GitHub main (gồm 2 commit sửa đăng nhập QR chưa có trên
   npm) và cài vào sidecar; thêm ngày 07/12/2026.
7. [`07-trien-khai-nhieu-tai-khoan-zalo.md`](07-trien-khai-nhieu-tai-khoan-zalo.md) —
   Triển khai cho nhiều tài khoản Zalo (mỗi VM một tài khoản): code thì
   chung, cấu hình thì riêng — 5 bước cho mỗi tài khoản mới, checklist,
   và những thứ không bao giờ copy từ VM cũ sang.
8. [`08-loi-da-gap-va-cach-khac-phuc.md`](08-loi-da-gap-va-cach-khac-phuc.md) —
   Lỗi đã gặp thật và cách khắc phục (ghi nhận tới 07/12/2026): sidecar
   rớt khoảng 2 giờ/lần, watchdog báo `restart_failed` giả, phiên chập
   chờn tự hồi phục, mã QR 18005, lỗi deploy của Minh Tuấn, đồng bộ
   thư mục thất bại 01/12, và 3 điểm yếu thiết kế đã biết (chưa duyệt
   sửa). Mỗi lỗi có triệu chứng, bằng chứng trong log, nguyên nhân
   (ghi rõ [CHƯA XÁC MINH] khi chưa đủ bằng chứng) và trạng thái.
9. [`09-nang-cap-full-quyen-gui-phuong-an-b.md`](09-nang-cap-full-quyen-gui-phuong-an-b.md) —
   Nâng cấp adapter lên full quyền gửi, phương án B (08/12/2026): mở 24 chức năng
   tầng 1 + thu hồi tin, allowlist mở hết mọi nhóm, vẫn duyệt từng nội dung trước
   khi gửi; sửa 2 điểm yếu nền 7.1/7.2; những gì KHÔNG mở và cách test.
10. [`10-gui-file-anh-va-cong-tac.md`](10-gui-file-anh-va-cong-tac.md) —
    Gửi file/ảnh qua Zalo + công tắc `send_file` (08/12/2026): tool mới
    `zalo_send_file`, công tắc mặc định TẮT chặn cả 4 tool gửi file, cách bật
    trên dashboard, giới hạn đã biết, các bước còn lại để dùng thật.

## Đọc thế nào

- Mới bắt đầu: đọc theo thứ tự từ file 01 tới file 05.
- Triển khai thêm tài khoản Zalo khác: đọc file 07.
- Chỉ muốn dùng hàng ngày: đọc file 02 (đăng nhập) và file 03 (dashboard).
- Gặp sự cố: mở file 04, tìm đúng triệu chứng.
- Muốn xem lại các lỗi đã từng xảy ra (có log + giờ cụ thể, nguyên nhân
  nào còn chưa xác minh): mở file 08.
- Muốn biết adapter đang mở tới đâu, gửi được những gì, giới hạn nào còn lại:
  mở file 09 (full quyền gửi) và file 10 (gửi file/ảnh + công tắc).
- Trước khi làm gì "lạ" (gửi tin thật, đổi cấu hình, chia sẻ): đọc file 05 trước.

## Nguồn kiểm chứng

- Thư mục tài liệu dự án (bản chính, mới nhất):
  `../docs/`
  (17 file 01–17 + `plan.md`, `checks.md`, `progress.md` — bản này mới hơn
  bản sao trong repo `docs-museai/` ở các file 02, 08, 09, `checks.md`,
  `progress.md`; xem báo cáo B2).
- Repo: `https://github.com/timaivn/2anh-zalo-bot` (commit `9ab55105`,
  bản v2.66.1), đọc trực tiếp `server.js`, `control-api.js`,
  `hermes-bridge.js`, `qr-login.js`, `package.json`, `.env.example`.
- Adapter: `../adapter/`
  (`CONNECTOR.md`, v1.9, 80 công cụ).
- Trạng thái live đo 06/12/2026: sidecar chạy qua systemd, `/api/health`
  trả `logged-in`, health `degraded` (bình thường khi idle), listener
  `connected`, không cần đăng nhập lại.

## Đã sửa so với bản 09/11

- Bảng trạng thái: đăng nhập, gửi thử, adapter, công tắc Auto/HITL, cron
  nền đều cập nhật từ "chưa" thành "đã xong / đang chạy"; thêm dòng giải
  thích `health=degraded` là bình thường.
- Nguồn kiểm chứng: chỉ rõ bộ tài liệu chính là thư mục ideas (mới hơn
  bản sao trong repo).
- Xem chi tiết từng file trong `CHANGELOG.md`.
