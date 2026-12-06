# 06 — Đăng nhập Zalo và kiểm tra sau đăng nhập (Phase 2)

> Viết 01:32 09/11/2026, sau khi đăng nhập xong. Chỗ nào chưa kiểm chứng
> ghi rõ `[CHƯA KIỂM CHỨNG]`.

## 1. Đăng nhập bằng mã QR — cách làm thật

Theo quyết định A (01:10 09/11), không dùng dashboard gốc của repo (cần
Hermes) và không dùng browser live. Đường đăng nhập thật là Control API
của sidecar (`/control/qr/*`), nhưng người dùng không gọi API bằng tay —
người dùng bấm nút **"Tạo mã QR" trong dashboard MuseAI**
(`dashboard-zalo-bot`, đã ghim sidebar), nút này gọi đúng API đó phía
máy chủ. Agent không hỏi, không nhập mật khẩu hay OTP.

Diễn biến thật:
- 01:21 +07: dashboard build xong, khối QR ở đầu trang, trạng thái `idle`.
- 01:23 +07: người dùng bấm "Tạo mã QR" và quét bằng tài khoản Zalo
  cá nhân trên điện thoại. Trạng thái QR chuyển `qr-pending` → `scanned`.
- 01:23 +07: `/api/status` trả `logged-in`, tên hiển thị **Tuấn Phong**.
  File `data/session.json` xuất hiện (4.079 byte) — đây là phiên đăng
  nhập đầy đủ, không copy, không đưa vào chat hay file nào khác.

## 2. Lấy UID và thêm vào `.env`

Plan viết "lấy UID bằng `/sethome`" (nhắn riêng từ tài khoản cá nhân tới
tài khoản bot). Cách này **không khớp** khi bot chính là tài khoản cá
nhân — không thể nhắn riêng cho chính mình để lấy UID. UID lấy trực tiếp
từ `/api/health` sau đăng nhập (trường `zalo.userId`), rồi thêm vào
`.env` thành `ZALO_ALLOWED_USERS` (lúc này `.env` có 15 khóa `ZALO_*`).
Sau đó khởi động lại sidecar đúng thứ tự (dừng PID cũ → cổng 3872 trống
→ chạy lại): sidecar tự đăng nhập lại từ `data/session.json`, không cần
quét lại. Kiểm chứng 01:24: `/api/status` vẫn `logged-in`, đúng tên
Tuấn Phong.

## 3. Kiểm tra sau đăng nhập

Kiểm tra lúc 01:24–01:32 +07, đều bằng lệnh thật:

| Mục | Kết quả |
|---|---|
| `/api/status` | `logged-in`, `hermesAttached: false`, `mode: waiting-for-hermes` |
| `/api/health` | `degraded`, uptime tăng dần, SQLite sẵn sàng, 0 tin, 0 audit |
| `/control/groups` | **Trả về 609 nhóm** — danh sách nhóm thật đã đọc được |
| Cổng cầu 3873 | Đã nghe sau đăng nhập (trước đăng nhập chỉ có 3872) — cầu chỉ mở sau khi đăng nhập, theo mã `server.js:184` |
| Backfill lịch sử | Đã lên lịch (nhóm + cá nhân), 0 trang đã lấy, 0 tin đã chèn |
| Listener nhận tin | **ĐANG LỖI** — xem §4 |

Tên các nhóm không copy vào file này (609 nhóm, là dữ liệu riêng của
tài khoản). Muốn xem tên nhóm thì mở dashboard MuseAI — danh sách hiện
ở đó, và bản nâng cấp UI sắp tới chỉ hiện 5–10 nhóm/cá nhân active gần
nhất kèm ô tìm kiếm.

## 4. Vấn đề mở sau đăng nhập

- **Listener nhận tin đang lỗi.** Từ lúc đăng nhập, listener thử nối 5
  lần đều lỗi `write EPROTO ... tls_validate_record_header:wrong
  version number`, đóng mã 1006, tự thử lại với backoff tới 120 giây.
  Nguyên nhân nghi ngờ: WebSocket `ws` nối trực tiếp, không qua proxy
  egress của máy. Hệ quả: bot gửi tin được (đường REST) nhưng chưa nhận
  được tin. Đang có subagent sửa song song (tối đa 3 lần thử sửa).
- **Q4 chưa duyệt** (nhóm + nội dung tin kiểm thử) — Phase 4 gửi thử
  vẫn khóa.
- **Phase 5** (cron poll + lớp bảo vệ) cần phê duyệt riêng.

## Nguồn kiểm chứng

- `/api/status` + `/api/health` (curl trực tiếp, 01:23–01:24).
- `/control/groups` qua script Node đọc token từ `.env` (01:32):
  609 nhóm.
- `ss -ltn`: 3872 + 3873 đều LISTEN sau đăng nhập (01:29).
- `logs/sidecar.log`: các lần listener lỗi + backoff (01:24–01:26).
- Mã: `server.js:184` (`startHermesBridge` chỉ gọi sau đăng nhập),
  `node_modules/zca-js/dist/apis/listen.js:101` (`new WebSocket`
  không truyền `agent`).
