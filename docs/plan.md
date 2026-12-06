Approved: 2026-11-09 00:46 +07 — qua widget duyệt plan (side chat Deploy 2anh-zalo-bot to MuseAI).

# Plan — Chuyển 2Anh Zalo Bot sang MuseAI (viết adapter mới)

> Trạng thái: **ĐÃ DUYỆT 00:46 09/11**. Cổng Analyze tự đánh giá PASS (xem §5).
> Phase 1 chỉ bắt đầu sau khi Grill Q1 (tài khoản Zalo nào) đã trả lời.
>
> Bổ sung 01:10 09/11 — **Quyết định A: bỏ dashboard, đăng nhập bằng
> Control API** (`/control/qr/*`). Dashboard không chạy được vì bắt buộc
> HERMES_HOME (chi tiết ở `05-cai-dat-va-doctor.md` §6). Phase 2 bước 1
> đổi sang tạo QR qua API, không dùng browser live; bước 3 (duyệt các mục
> dashboard) bỏ, phần quản trị sẽ nằm trong adapter Muse.

- Hướng đã chọn (00:25 09/11, qua widget): **(a) Chuyển sang MuseAI, viết
  adapter mới** — không cài Hermes.
- Tài liệu nền: `01-kiem-ke-tools-va-vm.md` (Phase 0), `02-ban-do-chuyen-kien-truc-zalo-sang-museai.md`
  (bản đồ kiến trúc), `03-vieneu-lien-quan-va-danh-gia.md` (VieNeu),
  `04-thiet-ke-thay-the-vieneu-bang-native-piper.md` (thiết kế giọng nói).
- Prompt gốc: `~/workspace/prompt/2anh-zalo-bot-deploy-va-tich-hop-museai.md`.
- Thư mục chạy: `~/workspace/ideas/2anh-zalo-bot-deploy-va-tich-hop-museai/`.
- Thư mục cài: `~/workspace/tools/repos/2anh-zalo-bot/`.

## 0. Quyết định Grill — cái nào đã có, cái nào còn thiếu

| # | Quyết định | Trạng thái |
|---|---|---|
| 1 | Tài khoản Zalo nào làm bot (phụ / cá nhân) | **ĐÃ CHỌN: TÀI KHOẢN CÁ NHÂN** (00:59 09/11, qua widget — chọn ngược khuyến nghị). Hệ quả đã nêu cho người dùng: tài khoản cá nhân có nguy cơ bị khoá thì mất luôn tài khoản chính; tab chat.zalo.me cùng tài khoản sẽ xung đột với sidecar (listener dừng) nên khi bot chạy thì không mở tab Zalo cá nhân song song. |
| 2 | Hướng nào | **ĐÃ CHỌN (a)** — chuyển sang MuseAI, viết adapter mới. |
| 3 | VieNeu bật hay không | **ĐÃ TRẢ LỜI BẰNG BẰNG CHỨNG: KHÔNG** — RAM VM chỉ còn ~537Mi, cần ~10GB (file 01 + 03). Thiết kế thay thế ở file 04. |
| 4 | Gửi tin kiểm thử thật không — nhóm nào, nội dung gì | **CHƯA TRẢ LỜI** — Phase 3 (gửi thử) không làm được nếu chưa duyệt nhóm + nội dung chính xác. Chưa duyệt thì chỉ kiểm thử ở mức dashboard. |
| 5 | Xem dashboard bằng browser live trên VM | **ĐÃ THAY ĐỔI theo quyết định A (01:10 09/11)** — không dùng dashboard/browser live để đăng nhập nữa; tạo QR qua Control API (`/control/qr/*`). Dashboard không chạy được vì bắt buộc HERMES_HOME. |

**Câu phản biện cuối Grill:** quyết định dễ sai nhất là **(1) tài khoản Zalo**
— nếu dùng nhầm tài khoản cá nhân, tab Zalo cá nhân sẽ xung đột với sidecar
(listener dừng) và tài khoản cá nhân có nguy cơ bị khoá. Gắn cờ **tin cậy thấp**.
Quyết định dễ sai thứ hai là **adapter chọn MCP hay CLI** (xem §4) — gắn cờ
tin cậy thấp, hệ quả nếu sai: chỉ viết lại lớp adapter, sidecar không đổi.

## 1. Mục tiêu

Cài sidecar + dashboard của repo 2anh lên VM, đăng nhập Zalo bằng QR, rồi nối
sidecar với MuseAI bằng một adapter mới (không Hermes), sao cho Muse có thể
đọc và gửi tin Zalo qua adapter đó, trả lời bằng chữ trước, bằng thoại sau
(native chính, Piper dự phòng — file 04). Dừng ở mỗi checkpoint để người dùng
duyệt trước khi sang bước tiếp theo.

## 2. Các phase (mỗi bước có đầu ra + check riêng)

### Phase 1 — Cài sidecar + dashboard (chỉ sau khi duyệt Plan VÀ trả lời Q1)

1. Clone `https://github.com/timaivn/2anh-zalo-bot` vào
   `~/workspace/tools/repos/2anh-zalo-bot/`. Ghi commit hash + ngày clone.
   Nếu thư mục đã tồn tại thì dừng, hỏi — không xoá đè.
   Đầu ra: thư mục repo + `git rev-parse HEAD`.
   Check: V1.
2. Đọc `AGENTS.md` trong repo vừa clone. `npm ci` trong thư mục repo.
   Đầu ra: log cài đặt. Check: V2.
3. Tạo `.env` của repo: sinh bridge token ngẫu nhiên (không ghi token vào
   file ideas hay chat), đặt cổng 3872/3873/3880 mặc định. **KHÔNG chạy
   `install:hermes`** (không có Hermes). **KHÔNG bật VieNeu.**
   Đầu ra: `.env` trong thư mục repo (file chứa secret — chỉ ghi "đã tạo",
   không ghi nội dung). Check: V2, V7.
4. Chạy `npm run doctor` — ghi đủ 9 mục. Doctor chưa đạt thì chưa sang bước 5.
   Check: V2.
5. Chạy sidecar (`npm start`) + dashboard. Kiểm tra `curl
   http://127.0.0.1:3872/api/status` và `/api/health`.
   Đầu ra: log khởi động, PID/cổng. Check: V3.
   Ghi vào: `05-cai-dat-va-doctor.md` (sẽ tạo ở lượt chạy).

### Phase 2 — Đăng nhập Zalo + xem dashboard (agent cha làm, bằng browser live)

1. **(Đã đổi theo quyết định A 01:10 09/11: không mở dashboard 3880.)**
   Tạo mã QR bằng Control API: `POST /control/qr/start` rồi `GET /control/qr`
   lấy ảnh QR, đưa ảnh cho người dùng quét bằng điện thoại, dùng đúng tài
   khoản đã chọn ở Q1. Agent không hỏi/không nhập mật khẩu hay OTP.
   QR hết hạn thì tạo lại tối đa 1 lần rồi báo.
2. Lấy UID bằng `/sethome` (nhắn riêng từ tài khoản cá nhân tới tài khoản bot),
   thêm `ZALO_ALLOWED_USERS` vào `.env` đúng chỗ, khởi động lại sidecar.
3. **(Bỏ theo quyết định A 01:10 09/11: không có dashboard.)** Thay bằng:
   kiểm tra `/api/status` + `/api/health` sau đăng nhập và ghi lại trạng
   thái tài khoản, UID, danh sách nhóm (qua `/control/groups`).
   Check: V4. Ghi vào: `06-dang-nhap-zalo-va-dashboard.md` (sẽ tạo ở lượt chạy).

### Phase 3 — Adapter phía Muse, bản chỉ-đọc trước (v0)

1. Quyết định kỹ thuật (đã nêu trong plan, chờ duyệt): **MCP server (stdio)
   bọc cầu WebSocket 3873**, theo mẫu `custom.comfyui-bvpt03`
   (`bin/client.py` list-tools/call-tool, allowlist từng công cụ) và skill
   `custom-connector-setup`. Lý do chọn MCP thay vì CLI: theo đúng cơ chế
   connector đã có của Muse, công cụ được gọi tên rõ ràng, allowlist chặn
   được từng công cụ; CLI + cron poll vẫn làm được nhưng mỗi lần gọi là một
   tiến trình mới, khó giữ phiên WebSocket.
   Lựa chọn dự phòng nếu MCP gặp chặn: CLI client nhỏ + cron poll SQLite.
2. Viết adapter v0: kết nối WS tới `ws://127.0.0.1:3873` bằng bridge token
   (đọc từ `.env` của repo lúc chạy), nói đúng giao thức JSON
   (`hello`/`message`/`ack` nhận; `send`/`typing`/`reaction`/`ping` gửi).
   Chỉ bật công cụ **đọc** trước: trạng thái sức khoẻ, liệt kê nhóm, đọc
   lịch sử, xem thành viên nhóm. Công cụ gửi ở trạng thái tắt.
3. Đăng ký connector `custom.zalo-sidecar` (scaffold docs theo
   `custom-connector-setup`), viết `CONNECTOR.md`, kiểm chứng bằng một
   lệnh đọc vô hại (xem trạng thái) rồi mới tới lệnh đọc thật.
   Check: V5. Ghi vào: `07-adapter-v0-chi-doc.md` (sẽ tạo ở lượt chạy).

### Phase 4 — Gửi thử (chỉ sau khi Q4 đã duyệt nhóm + nội dung chính xác)

1. Gửi đúng **MỘT** tin chữ kiểm thử vào đúng nhóm đã duyệt, đúng nội dung
   đã duyệt. Kiểm tra bot trả lời, lịch sử + nhật ký ghi nhận.
2. Gửi thử **MỘT** tin thoại theo thiết kế file 04: native tổng hợp mp3 →
   ffmpeg sang .aac mono 24 kHz → gửi qua `sendVoice`. Nếu native lỗi thì
   Piper, báo rõ backend đã dùng. **Chưa duyệt gửi thật thì bỏ qua cả hai
   bước, ghi rõ "chưa kiểm thử tin thật".**
   Check: V6, V9, V10. Ghi vào: `08-kiem-thu-gui.md` (sẽ tạo ở lượt chạy).

### Phase 5 — Chiều tin về (cron poll) + lớp bảo vệ

1. Cron poll SQLite (`data/zalo.sqlite`, chỉ đọc) mỗi vài phút: chỉ chuyển
   tin đã tag bot hoặc nhắn riêng của chủ nhân, trong các thread đã duyệt,
   chống trùng bằng ID tin, đưa vào chat chính cho Muse trả lời.
   Cần phê duyệt riêng: cron nào, mỗi mấy phút, thread nào.
2. Viết lại lớp bảo vệ trong adapter: kiểm UID người gửi (chủ / người ngoài),
   khoá phạm vi theo thread, chống nhắn dồn (6 tin/15 giây thì nói một câu
   rồi im 90 giây, chủ nhân được miễn), xác nhận thao tác nguy hiểm bằng
   thẻ phê duyệt của Muse. Giữ `dm-rules.js` + rate limiter ở sidecar.
   Check: V5, V8. Ghi vào: `09-chieu-tin-ve-va-bao-ve.md` (sẽ tạo ở lượt chạy).

### Phase 6 — Handover

Viết `10-ket-luan-va-khuyen-nghi.md` (tóm tắt 1 trang cho người không biết
code + phần kỹ thuật), cập nhật `checks.md` + `progress.md` lần cuối.
Dừng ở checkpoint **duyệt PR / gói cuối**. Phê duyệt gói KHÔNG phê duyệt các
việc ngoài gói: cài Hermes, gửi tin thật ngoài nhóm kiểm thử, bật cron 24/7,
mua tên miền, tạo service chạy nền — mỗi việc cần phê duyệt riêng.

## 3. Ngoài phạm vi (cần phê duyệt riêng, nêu tên bước)

Cài Hermes Agent; dùng tài khoản Zalo cá nhân làm bot (khi Q1 chưa chọn phụ);
gửi tin tới nhóm/người thật ngoài nhóm kiểm thử; kết bạn, tạo nhóm, đổi tên
nhóm thật; bật VieNeu; bật cảnh báo Telegram; đặt Caddy/tên miền; tạo systemd
service hay cron chạy bot 24/7; mua/chi bất kỳ khoản nào; sửa
`~/workspace/AGENTS.md` hay `~/workspace/tools/versions.lock`; xoá repo/tool
đã có trong tools; gọi sang gen-tts trên bvpt03.

## 4. Rủi ro đã biết (ghi để duyệt cùng plan)

- Tài khoản Zalo có thể bị khoá vì dùng thư viện không chính thức (zca-js);
  dùng tài khoản phụ để tài khoản cá nhân không bị ảnh hưởng.
- Một tài khoản chỉ có một listener: tab chat.zalo.me cùng tài khoản sẽ làm
  sidecar dừng — dùng tài khoản phụ thì tab cá nhân không xung đột.
- `data/session.json` là chìa khoá đầy đủ của tài khoản (cookie + imei +
  userAgent): không copy, không đưa vào chat/file.
- RAM VM còn ~537Mi: sidecar nhẹ nhưng phải đo lại sau khi chạy; VieNeu
  đã loại.
- Chi phí/giới hạn của giọng native CHƯA XÁC MINH: lỗi xác thực hoặc nghi
  chạm giới hạn thì dừng native ngay, chuyển Piper, báo lỗi nguyên văn.
- File .aac gửi thử có được Zalo nhận không: CHƯA XÁC MINH tới khi gửi thật.

## 5. Cổng Analyze (tự đối chiếu trước khi trình duyệt)

- Plan có trái README của repo không: không — cài sidecar đúng README, chỉ
  bỏ bước `install:hermes` vì không có Hermes (đã nêu rõ lý do).
- Plan có trái phạm vi đã duyệt không: không — mọi bước ngoài phạm vi đều
  liệt kê ở §3, cần phê duyệt riêng.
- Có bước nào cần Hermes mà Hermes chưa có không: không — Phase 1–5 đều
  không cần Hermes.
- Có bước nào gửi tin thật mà chưa duyệt không: không — Phase 4 khóa bởi Q4.
- Verdict Analyze: **PASS** (tự đánh giá — người duyệt vẫn là người quyết định cuối).
