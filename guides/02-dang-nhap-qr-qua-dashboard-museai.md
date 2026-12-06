# 02 — Đăng nhập Zalo bằng mã QR (qua dashboard MuseAI)

Sidecar chỉ giữ phiên Zalo sau khi có người quét mã QR bằng điện thoại.
Không ai nhập mật khẩu hay mã OTP cho agent — đăng nhập hoàn toàn bằng QR.

**Trạng thái hiện tại: ĐÃ ĐĂNG NHẬP từ 01:23 ngày 2026-11-09 và phiên vẫn
còn hiệu lực tới 06/12/2026.** File `data/session.json` đã có, sidecar
khởi động lại vẫn giữ phiên, không cần quét lại. File này vì vậy chủ yếu
để dùng **khi mất phiên và phải quét lại** — các bước quét vẫn đúng như
dưới đây.

## 1. Quét mã bằng tài khoản nào?

**Tài khoản Zalo cá nhân** — đã chọn ngày 2026-11-09 00:59 +07.

Đây là lựa chọn ngược với khuyến nghị (khuyến nghị là tài khoản phụ).
Hệ quả đã nói rõ với người dùng:

- Nếu tài khoản bị Zalo khoá vì dùng thư viện không chính thức thì mất
  luôn tài khoản chính.
- Khi bot đang chạy, **không mở tab chat.zalo.me cùng tài khoản** trên
  trình duyệt — một tài khoản chỉ có một listener, tab sẽ làm sidecar
  dừng (và ngược lại).

Vì vậy: quét mã QR bằng đúng tài khoản cá nhân trên điện thoại, rồi
đóng tab Zalo cá nhân trên trình duyệt trong lúc bot chạy.

## 2. Cách 1 (chính): quét mã trong dashboard MuseAI

Dashboard MuseAI là trang quản trị thay cho dashboard gốc của repo
(dashboard gốc không chạy được vì cần Hermes — xem file 01 §7).
Dashboard MuseAI là artifact fullstack `dashboard-zalo-bot`, đã pin
lên sidebar, bắt đầu build lúc 01:13 ngày 2026-11-09, **đã build xong
01:21 09/11 và đang chạy tốt**.

Các bước bấm nút dưới đây đã kiểm chứng trên giao diện thật, kể cả phần
sau đăng nhập (danh sách nhóm thật, gửi tin thật đã thử 09/11):

1. Mở dashboard MuseAI trên sidebar.
2. Vào mục **Tài khoản Zalo** (mục này đặt lên đầu khi chưa đăng nhập).
3. Bấm nút **Tạo mã QR**. Mã QR hiện to trên màn hình.
4. Trên điện thoại, mở app Zalo (tài khoản cá nhân) → quét mã → xác
   nhận đăng nhập trên điện thoại.
5. Trạng thái trong dashboard đổi theo thời gian thực: chờ quét →
   đã quét → đã đăng nhập, rồi hiện tên và UID của tài khoản.
6. Mã QR hết hạn thì bấm tạo lại. Theo plan: tạo lại tối đa **1 lần**
   rồi báo lại, không tạo lại nhiều lần liên tục.

Sau khi đăng nhập xong, sidecar tự lưu phiên vào `data/session.json`
và lần khởi động sau sẽ dùng lại phiên này (không cần quét lại, trừ
khi phiên hết hạn hoặc bị đá). Thực tế: phiên quét ngày 09/11 vẫn dùng
được tới 06/12, qua nhiều lần sidecar dừng rồi chạy lại.

## 3. Cách 2 (dự phòng): qua Control API của sidecar

Nếu dashboard MuseAI chưa sẵn sàng, agent có thể tạo mã QR bằng API
điều khiển của sidecar (đã kiểm chứng bằng cách đọc code; các lệnh dưới
đây do agent chạy, người dùng chỉ cần quét mã):

- `POST /control/qr/start` — bắt đầu tạo mã QR.
- `GET /control/qr` — lấy trạng thái + ảnh QR (trả về
  `{status, image, user}`; `image` là ảnh PNG dạng base64).
- Các trạng thái: `idle` → `qr-pending` (đang chờ quét) → `scanned`
  (đã quét) → `logged-in` (đã đăng nhập).

Kênh `/control` cần header `Authorization: Bearer <token>` (token nằm
trong `.env` của repo, chỉ agent phía máy chủ được dùng — xem file 05).
Người dùng không cần biết token này, không cần tự gọi API.

Trang QR cũ ở cổng sidecar (3872) đã bị repo bỏ: mở `/` ở cổng 3872
sẽ chuyển thẳng sang dashboard gốc ở cổng 3880 (vốn không chạy được).
Vì vậy đừng mở cổng 3872 để tìm mã QR.

## 4. Kiểm tra đã đăng nhập thành công chưa

Sau khi quét mã, kiểm tra bằng:

```
curl http://127.0.0.1:3872/api/status
```

Khi đăng nhập xong, kết quả (đã thấy thật, không còn là kỳ vọng):

- `"status": "logged-in"`.
- `"user"` có tên hiển thị thay vì `null`.

Và:

```
curl http://127.0.0.1:3872/api/health
```

Khi đăng nhập xong: `zalo.userId` và `zalo.displayName` có giá trị,
`zalo.status` là `logged-in`, `needsRelogin: false`. Đồng thời file
`data/session.json` đã xuất hiện (lúc chưa đăng nhập thì chưa có file
này). Dấu hiệu phụ: cổng cầu 3873 bắt đầu nghe (xem file 01 §6).

## 5. Lấy UID và điền vào `.env` — ĐÃ XONG

Sau khi đăng nhập, sidecar cần biết UID của chủ nhân để phân quyền.
Cách đã làm thật (khả năng 1 trong bản cũ — đã kiểm chứng và dùng):

- Lấy UID từ `zalo.userId` trong kết quả của `/api/health` sau khi đăng
  nhập (đó chính là UID của tài khoản bot = tài khoản cá nhân = chủ nhân).
- Điền UID này vào `ZALO_ALLOWED_USERS` trong `.env`, rồi khởi động lại
  sidecar.

Hiện tại `/api/health` báo `ownerConfigured: true` — bot đã phân biệt
được ai là chủ. **Không cần làm lại bước này** trừ khi đổi tài khoản bot
hoặc đổi UID chủ nhân.

Cách `/sethome` (nhắn `/sethome` cho bot để bot trả UID) không áp dụng
được trong trường hợp này vì bot đang dùng chính tài khoản cá nhân của
chủ nhân — hai bên là cùng một tài khoản nên không nhắn riêng cho nhau
được. Không cần thử cách này nữa.

## 6. Đăng xuất / quét lại

- Đăng xuất: `POST /control/logout` (qua dashboard MuseAI có nút đăng
  xuất kèm xác nhận).
- Mất phiên (file `session.json` hết hạn, hoặc Zalo đá phiên):
  `/api/health` sẽ báo `needsRelogin: true`. Lúc đó quét mã QR lại
  từ đầu theo §2. Phiên cũ bị đá thì sidecar tự dỡ phiên để quét mã mới
  (code `qr-login.js` đã ghi vậy).
- **Lưu ý:** sidecar dừng rồi chạy lại (kể cả khi máy ảo bị thay mới)
  **không** làm mất phiên — phiên nằm trong `data/session.json` và
  watchdog chạy lại sidecar vẫn đăng nhập sẵn. Chỉ quét lại khi
  `needsRelogin: true` hoặc `/api/status` về `idle` sau khi đã đăng
  nhập trước đó (xem file 04 §4).

## Nguồn kiểm chứng

- `../docs/05-cai-dat-va-doctor.md`
  §7 (Control API `/control/qr/*`, WebSocket `qr-generated`) và §9
  (trạng thái trước đăng nhập).
- `../docs/06-thiet-ke-dashboard-zalo-bot-museai.md`
  §2–§3 (mục Tài khoản Zalo trong dashboard MuseAI, các API điều khiển).
- `../docs/08-kiem-thu-gui.md`
  (đăng nhập xong 01:23 09/11, gửi thử tin chữ + thoại vào nhóm Tesst).
- `../docs/plan.md`
  Phase 2 (đăng nhập QR, `/sethome` lấy UID, tạo lại QR tối đa 1 lần).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/control-api.js` dòng 72–81
  (`/control/qr/start`, `/control/qr`, `/control/logout`) và dòng 37
  (xác thực Bearer bằng so sánh an toàn thời gian).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/server.js` dòng 151
  (trang QR cũ ở cổng sidecar đã bỏ, đăng nhập nằm ở dashboard).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/qr-login.js`
  (các trạng thái QR, phiên cũ bị đá thì dỡ phiên để quét mã mới).
- Kiểm tra live 06/12/2026: `/api/status` = `logged-in`,
  `needsRelogin: false`, phiên 09/11 vẫn hiệu lực.

## Đã sửa so với bản 09/11

- Đầu file: "chưa đăng nhập, chưa có `data/session.json`" → **đã đăng
  nhập 01:23 09/11, phiên còn hiệu lực tới 06/12**; file nay chủ yếu để
  quét lại khi mất phiên.
- §2: bỏ dòng "phần sau đăng nhập vẫn `[CHƯA KIỂM CHỨNG]`" — danh sách
  nhóm thật và gửi tin thật đã kiểm chứng 09/11.
- §4: kết quả kỳ vọng → kết quả đã thấy thật; thêm `needsRelogin: false`
  và cổng 3873 bắt đầu nghe.
- §5: từ "chưa kiểm chứng, 2 khả năng" → **đã xong bằng khả năng 1**
  (lấy UID từ `/api/health`); `/sethome` ghi rõ không áp dụng, không cần
  thử nữa; `ownerConfigured` nay là `true`.
- §6: thêm lưu ý sidecar dừng/chạy lại hay máy bị thay mới không làm mất
  phiên — chỉ quét lại khi `needsRelogin: true`.
