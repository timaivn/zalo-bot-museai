# 05 — Phase 1: Cài đặt sidecar + doctor (kết quả thật, 2026-11-09 01:01 +07)

Phase 1 chạy sau khi plan đã duyệt (00:46) và Q1 đã trả lời: tài khoản
**cá nhân** (00:59). Không cài Hermes, không bật VieNeu, đúng hướng (a).

## 1. Clone repo

- Lệnh: `git clone https://github.com/timaivn/2anh-zalo-bot ~/workspace/tools/repos/2anh-zalo-bot`
- Kết quả: thành công. Commit `9ab55105c83487588e66b55f0ef66894224250a7`,
  ngày 2026-11-03 23:32 +07, v2.66.1 — trùng đúng commit đã đọc ở Phase 0.
- Thư mục `~/workspace/tools/repos/2anh-zalo-bot/` trước đó chưa tồn tại
  (đã kiểm tra bằng `ls` trước khi clone).

## 2. Đọc AGENTS.md của repo (trước khi cài)

Repo yêu cầu workflow Hermes: xác nhận Node ≥ 22, tìm Hermes home, hỏi
VieNeu, `npm ci`, `npm run install:hermes`, `npm run doctor`, hỏi 2 câu
(giọng trả lời + hành vi nhóm), rồi `npm start` và quét QR bằng tài khoản
phụ. Hướng của chúng ta khác ở đúng 3 điểm: không tìm Hermes home,
không chạy `install:hermes`, không hỏi VieNeu (đã loại ở file 04).
Hai câu hỏi giọng/hành vi nhóm của repo vẫn còn giá trị cho Phase 5
(giọng mặc định an toàn: không tự giới thiệu, chỉ trả lời khi được tag).

## 3. npm ci + .env

- `npm ci`: thành công, `added 88 packages in 4s`, exit 0. Repo nặng 30M
  sau cài. Cảnh báo duy nhất: `crypto-js@4.2.0` đã ngừng phát triển
  (thư viện của zca-js, không phải do chúng ta chọn).
- Node trên VM: v24.22.1 (đạt yêu cầu ≥ 22, đo lại ở Phase 0).
- `.env` đã tạo, quyền 0600, 14 khóa ZALO_*:
  `ZALO_BRIDGE_PORT=3873`, `ZALO_BRIDGE_TOKEN=<ngẫu nhiên 64 ký tự hex,
  sinh bằng crypto, không in ra màn hình>`, `ZCA_PORT=3872`,
  `ZALO_DASHBOARD_PORT=3880`, `ZALO_DASHBOARD_URL=http://localhost:3880`,
  `ZALO_GROUP_REPLY_ONLY_TAGGED=true`, `ZALO_DM_POLICY=owner-only`,
  `ZALO_ALLOW_ALL_USERS=false`, `ZALO_CONFIRM_DANGEROUS=false`,
  và 5 khóa giới hạn tốc độ/chống nhắn dồn mặc định của repo
  (BURST 5, INTERVAL 3000ms, MAX_WAIT 20000ms, FLOOD 6 tin/15s → im 90s).
- `ZALO_ALLOWED_USERS` để trống — chỉ điền sau khi `/sethome` ở Phase 2.
  `HERMES_HOME` không đặt (không có Hermes).

## 4. Doctor: FAIL — đúng như dự kiến khi không có Hermes

- Lệnh: `npm run doctor` (không tham số). Kết quả: exit 1, chỉ 1 dòng:
  `[FAIL] hermes-layout - Không tự tìm thấy Hermes Agent; hãy truyền
  --hermes-home <đường-dẫn>`.
- Đọc mã `scripts/hermes-install-lib.js` (dòng 724–741): `doctorHermes`
  **dừng ngay sau check đầu tiên** nếu không tìm thấy Hermes home; 8 check
  còn lại (zalo-platform, zalo-tools, portable-manifest, config,
  style-guide, bridge-token, sidecar-server, +1) không bao giờ chạy.
  Vậy "doctor đủ 9 mục" trong plan chỉ có nghĩa khi có Hermes — với
  hướng adapter mới, check V2 này không thể PASS theo đúng nghĩa gốc.
  Đây không phải lỗi code, mà là giới hạn thiết kế của doctor.
- Kết luận: doctor = FAIL (ghi thật, không sửa check cho đạt).
  Phần kiểm chứng thay thế là mục 5 dưới đây.

## 5. Sidecar: PASS — đang chạy

- Khởi động: `setsid nohup node server.js` (PID node 63409, tách khỏi
  terminal). Log: `[boot] chưa có phiên — cần quét QR`,
  `ZCA UI running at http://127.0.0.1:3872`.
- Hai cảnh báo trong log (đúng như dự kiến, không phải lỗi):
  - Không tìm thấy HERMES_HOME — bỏ qua nạp .env của Hermes.
  - Lớp chặn thứ hai cho tin nhắn riêng đang tắt (dm-rules cần Hermes);
    lớp này sẽ viết lại phía Muse ở Phase 5.
- Cổng 3872 đang nghe trên 127.0.0.1 (kiểm bằng `ss`).
- `curl http://127.0.0.1:3872/api/status`:
  `{"status":"idle","user":null,"hermesAttached":false,"mode":"waiting-for-hermes"}`
- `curl http://127.0.0.1:3872/api/health`:
  `{"status":"degraded",...,"zalo":{"status":"idle","userId":null,...},
  "bridge":{"attachedClients":0,...},"database":{"ready":true,
  "databaseSizeBytes":4096,"messageCount":0,"auditCount":0},...,
  "authorization":{"model":"public-owner","ownerConfigured":false}}`
  — "degraded" là đúng vì chưa đăng nhập Zalo và chưa có Hermes;
  SQLite đã sẵn sàng, 0 tin nhắn.
- Thư mục `data/` đã tạo: `zalo.sqlite` (4.096 byte), `broadcasts.json`,
  `sidecar.pid`. Chưa có `data/session.json` (chưa đăng nhập — đúng).
- RAM sau khi sidecar chạy: 539–594Mi khả dụng (trước đó 537Mi) —
  sidecar nhẹ, không đáng kể.

## 6. Dashboard: FAIL — cần HERMES_HOME, không chạy được

Ba lần thử (đúng giới hạn 3 lần của plan, không thử lần 4):

1. Khởi động nền `node dashboard/server.js`: không nghe cổng 3880,
   `curl` trả 000 (không kết nối được).
2. Chạy trực tiếp `node dashboard/server.js`: thoát ngay, exit 1.
3. Đọc mã tìm nguyên nhân: `dashboard/lib/paths.js:5` —
   `resolveDashboardPaths` ném lỗi nếu `HERMES_HOME` trống:
   "Không tìm thấy HERMES_HOME — chạy lại npm run install:hermes...".
   Dòng này chính là dòng `[dashboard] ...` in ra ở lần thử 2
   (đó là thông báo lỗi của catch, không phải cảnh báo).
   Dashboard lưu mọi dữ liệu dưới `<HERMES_HOME>/zalo/dashboard/`
   (users.json, sessions.json, setup.json...) và đọc
   `<HERMES_HOME>/config.yaml`, `<HERMES_HOME>/.env`,
   `<HERMES_HOME>/state.db` — không có Hermes thì không chạy được.

Hệ quả: đăng nhập Zalo theo thiết kế gốc của repo **nằm ở dashboard**
(mục Tài khoản Zalo). Trang QR cũ ở cổng sidecar đã bị bỏ
(`server.js:151`: "Trang quét QR cũ ở cổng này đã bỏ"), cổng 3872 giờ
chỉ còn `/control` + `/api/status` + `/api/health`, và mở `/`
sẽ chuyển thẳng tới `http://localhost:3880/#/zalo`.

## 7. Đường đăng nhập thay thế (đã kiểm chứng bằng mã, chưa chạy)

Control API của sidecar có đủ đầu mối để đăng nhập mà không cần dashboard
(`control-api.js`):
- `POST /control/qr/start` — bắt đầu quét QR.
- `GET /control/qr` — lấy trạng thái + ảnh QR.
- `POST /control/logout`, `POST /control/send`, `GET /control/groups`,
  `GET /control/group-members`, `GET /control/friends`...
- Sidecar cũng phát ảnh QR qua WebSocket (`qr-generated`, `server.js:208`).

Vậy Phase 2 có thể đăng nhập bằng cách: gọi `/control/qr/start`,
lấy ảnh QR, đưa cho người dùng quét bằng tài khoản cá nhân đã chọn.
Không cần tạo thư mục Hermes giả, không cần dashboard cho bước này.

## 8. Quyết định cần người dùng chốt (trước Phase 2)

- **(A) Bỏ dashboard, đăng nhập bằng Control API** (khuyến nghị):
  dùng `/control/qr/*` để quét QR; phần quản trị (cấu hình, danh sách
  nhóm, nhật ký) sẽ nằm trong adapter Muse ở Phase 3/5, không dùng
  dashboard của repo.
- **(B) Tạo thư mục Hermes giả** để dashboard chạy được: cần tự tạo
  `config.yaml`, `.env`, `state.db` và `zalo/dashboard/` — dashboard
  có thể vẫn lỗi ở các chỗ khác (đọc plugin, trí nhớ Hermes...),
  và đây là một hướng đi vòng, chưa từng kiểm chứng.

## 9. Ghi chú vận hành

- Sidecar đang chạy nền (node PID 63409). VM thay mới hoặc khởi động lại
  sẽ làm nó dừng — cơ chế chạy lại tự động (systemd/cron) là quyết định
  riêng, chưa duyệt, sẽ bàn ở Phase 5.
- Chưa đăng nhập Zalo, chưa gửi tin nào. Chưa có `data/session.json`.
- Không có secret nào trong file này (token chỉ ghi là "đã tạo").
