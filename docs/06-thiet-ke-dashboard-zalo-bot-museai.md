# 06 — Thiết kế dashboard Zalo Bot của MuseAI (bản chạy thật, nối sidecar)

Tài liệu này là nguồn sự thật cho người build artifact dashboard.
Người dùng đã chọn 01:13 09/11: **dashboard chạy thật, nối với sidecar
Zalo** (không phải file HTML tĩnh). Pin lên sidebar.

## 1. Bối cảnh (đã kiểm chứng, xem file 05)

- Sidecar repo 2anh-zalo-bot v2.66.1 đang chạy trên VM này (node PID 63409,
  cổng 3872, `/api/status` trả `idle`, chưa đăng nhập Zalo, chưa có
  `data/session.json`).
- Dashboard gốc của repo KHÔNG chạy được (bắt buộc `HERMES_HOME`,
  `dashboard/lib/paths.js:5`). Dashboard này thay thế nó.
- Bot dùng **tài khoản Zalo cá nhân** (Q1, 00:59 09/11): có nguy cơ bị khoá
  tài khoản chính; khi bot chạy thì không mở tab chat.zalo.me cùng tài
  khoản (một tài khoản chỉ có một listener).
- VieNeu đã loại (RAM không đủ). Giọng nói: native chính + Piper dự phòng,
  tin thoại Zalo cần file .aac (file 04).
- Nhóm + nội dung tin kiểm thử (Q4) CHƯA duyệt — form gửi tin trong
  dashboard mặc định để trống và có cảnh báo, không tự gửi gì.

## 2. Sidecar API (nguồn: `control-api.js`, `server.js` trong repo)

Máy chủ artifact chạy trên cùng VM nên gọi được `http://127.0.0.1:3872`.
Trình duyệt chỉ gọi máy chủ artifact, KHÔNG gọi thẳng sidecar.

| Gọi | Dùng cho |
|---|---|
| `GET /api/status` | Trạng thái: `idle` / `qr-pending` / `scanned` / `logged-in`, user, `hermesAttached: false`, `mode: waiting-for-hermes` |
| `GET /api/health` | Sức khoẻ: zalo (userId, displayName, listener, needsRelogin), bridge (attachedClients), database (ready, messageCount, auditCount), traffic, authorization (ownerConfigured) |
| `POST /control/qr/start` | Bắt đầu quét QR (Bearer) |
| `GET /control/qr` | Lấy trạng thái + ảnh QR (Bearer). Trả `{status, image, user}`; image là base64 PNG hoặc data URL |
| `POST /control/logout` | Đăng xuất Zalo (Bearer) |
| `GET /control/groups` | Liệt kê nhóm (Bearer) |
| `GET /control/group-members?groupId=` | Thành viên nhóm (Bearer) |
| `GET /control/friends`, `GET /control/friend-requests` | Bạn bè, lời mời kết bạn (Bearer) |
| `GET /control/pinned-threads`, `GET /control/board?groupId=` | Ghim, bảng tin nhóm (Bearer) |
| `POST /control/send` | Gửi tin chữ (Bearer). Body: threadId (chỉ số), threadType 0/1, text ≤ 2000 ký tự, actor, quote, mentions |
| `POST /control/send-file` | Gửi file (Bearer) |
| `GET /control/health` | Sức khoẻ qua kênh control (Bearer) |

Xác thực kênh `/control`: header `Authorization: Bearer <ZALO_BRIDGE_TOKEN>`,
so bằng timingSafeEqual (`control-api.js:37`). Token nằm trong
`~/workspace/tools/repos/2anh-zalo-bot/.env` (quyền 0600).

## 3. Các mục của dashboard (giao diện tiếng Việt)

1. **Trạng thái tổng quan** — trạng thái sidecar, tài khoản đã đăng nhập
   hay chưa, số tin trong SQLite, bridge có client nào gắn không, RAM
   và thời gian chạy. Làm mới tự động mỗi vài giây.
2. **Tài khoản Zalo (đăng nhập QR)** — nút "Tạo mã QR", hiện ảnh QR to
   để quét bằng điện thoại (tài khoản cá nhân), trạng thái đổi theo thời
   gian thực (chờ quét → đã quét → đã đăng nhập → hiện tên + UID).
   QR hết hạn thì nút tạo lại. Nút đăng xuất có xác nhận.
3. **Nhóm & bạn bè** — danh sách nhóm (tên, số thành viên), bấm vào xem
   thành viên; danh sách bạn bè; nhóm đã ghim.
4. **Gửi tin** — chọn nhóm/người, nhập nội dung, xem trước rồi bấm gửi.
   Chỉ gửi khi người dùng bấm nút trong dashboard. Cảnh báo rõ khi nhóm
   kiểm thử chưa được duyệt (Q4): không gửi tin thật vào nhóm chưa duyệt.
5. **Phân quyền & bảo vệ** — hiển thị: `ZALO_ALLOWED_USERS` (đang trống,
   điền sau khi `/sethome`), `ZALO_DM_POLICY=owner-only`,
   `ZALO_GROUP_REPLY_ONLY_TAGGED=true`, giới hạn tốc độ (5 tin dồn,
   6 tin/15 giây thì im 90 giây). Chỉ hiển thị, chưa cho sửa ở bản này.
6. **Giọng nói** — backend native chính / Piper dự phòng, định dạng
   tin thoại .aac mono 24 kHz, giới hạn tin thoại ngắn (~<30 giây).
   Chỉ hiển thị cấu hình, chưa có nút gửi thoại ở bản này.
7. **Nhật ký & sức khoẻ máy chủ** — dòng log mới nhất của sidecar
   (`logs/sidecar.log`), RAM khả dụng, cổng đang nghe (3872/3873).

## 4. Quy tắc an toàn — bắt buộc, không được bỏ

- **Bridge token CHỈ ở phía máy chủ.** Không bao giờ đưa token vào mã
  chạy trên trình duyệt, không hiển thị lên giao diện, không ghi vào
  file ideas hay chat. Mọi gọi API sidecar đi qua máy chủ artifact.
- **Không tự gửi tin.** Dashboard chỉ gửi khi người dùng bấm nút gửi
  trong dashboard. Không có nút kết bạn / tạo nhóm / đổi tên nhóm thật.
- **Không hỏi, không lưu mật khẩu Zalo hay OTP.** Đăng nhập chỉ bằng QR.
- **Không dùng dữ liệu mẫu giả làm dữ liệu thật.** Chưa đăng nhập thì
  hiện rõ "chưa đăng nhập", số liệu 0 thì ghi 0, không bịa tên nhóm
  hay tin nhắn mẫu.
- **Không chia sẻ công khai.** Dashboard này không có link công khai.

## 5. Phong cách (theo skill playground)

- Giao diện tiếng Việt, dark theme, font hệ thống cho chữ thường,
  monospace cho giá trị kỹ thuật (trạng thái, UID, số liệu).
- Một đối tượng state duy nhất; mọi thay đổi cập nhật ngay, không có
  nút "Áp dụng" cho phần hiển thị.
- Mở lên đã thấy trạng thái thật (hoặc "chưa đăng nhập"), không trang trống.
- Các mục xếp theo thứ tự ở §3; mục đăng nhập QR đặt lên đầu khi chưa
  đăng nhập.
