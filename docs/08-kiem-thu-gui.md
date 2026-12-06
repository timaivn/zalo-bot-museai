# 08 — Kiểm thử gửi tin thật (Phase 4)

> Viết 01:46 09/11/2026. **Trạng thái: CHƯA KIỂM THỬ TIN THẬT.**
> Q4 (nhóm + nội dung tin kiểm thử) chưa được duyệt nên cả hai bước
> gửi thử đều chưa làm, đúng như plan Phase 4 bước 2 đã ghi.

## 1. Vì sao chưa gửi thử

Phase 4 khóa bởi Q4: chưa có nhóm kiểm thử và nội dung tin chính xác
được duyệt. Gửi tin thật vào một nhóm thật mà chưa duyệt là việc không
được làm. Mọi thứ khác đã sẵn sàng (xem §3).

## 2. Kế hoạch kiểm thử khi Q4 được duyệt

**Bước 1 — tin chữ (đúng 1 tin):**
- Gửi đúng 1 tin chữ vào đúng nhóm đã duyệt, đúng nội dung đã duyệt.
- Kiểm tra: tin có tới nhóm không, lịch sử + nhật ký có ghi nhận không.
- Đường gửi: Control API `/control/send` của sidecar (đã có sẵn) hoặc
  lệnh `send` qua cầu WebSocket (đã có trong giao thức).

**Bước 2 — tin thoại (đúng 1 tin):**
- Native tổng hợp mp3 → ffmpeg sang .aac mono 24 kHz → gửi qua
  `sendVoice`. Nếu native lỗi thì dùng Piper, báo rõ backend đã dùng.
- Chuỗi giọng tới file .aac đã kiểm chứng bằng test thật (V9 PASS,
  file 04): Piper wav 3,52s → aac 3,66s; native mp3 4,87s → aac 5,02s.
- **Zalo có nhận file .aac này khi gửi thật hay không vẫn
  [CHƯA KIỂM CHỨNG]** (V10) — chỉ biết được sau khi gửi thử thật.

## 3. Cái gì đã sẵn sàng cho việc gửi thử

| Hạng mục | Trạng thái |
|---|---|
| Sidecar đã đăng nhập | Xong (01:23, Tuấn Phong) |
| Listener nhận tin | Đã sửa xong, `connected` (01:42) — tin bot trả lời sẽ về được |
| Đường gửi của sidecar | Có sẵn (`/control/send` + lệnh `send` qua cầu) |
| Adapter v0 | **KHÔNG có công cụ gửi** (cố ý, đã kiểm chứng 2 lớp) — muốn gửi qua adapter thì phải thêm công cụ gửi SAU khi Q4 duyệt, duyệt riêng |
| Form gửi trong dashboard | Có sẵn: xem trước → tích xác nhận → gửi, kèm cảnh báo Q4 (đã kiểm chứng bởi builder, chưa bấm gửi thật) |
| Nhóm kiểm thử | **Chưa chọn** — tài khoản có 609 nhóm, 110 nhóm ≤ 3 người (số thành viên do API trả có thể không chính xác, ví dụ nhóm tên 3 người nhưng báo 1). Nhóm 1 người như "ADMIN APEX19" là ứng viên tốt vì tin thử chỉ mình người dùng thấy |

## 4. Kết quả gửi thử tin chữ — XONG 06:23 09/11/2026

- Nhóm: **Tesst** (id đã xác minh qua adapter, đúng 1 kết quả khi tìm
  "Tesst"). Nội dung đúng câu đã duyệt: "Xin chào, đây là tin kiểm thử
  từ bot Zalo MuseAI. Bạn bỏ qua tin này nhé."
- Gửi qua Control API `POST /control/send` (actor `museai`):
  HTTP 200, `ok: true`, `msgId: 8467074534396`.
- Kiểm chứng độc lập ngay sau đó bằng adapter (`zalo_get_history`):
  lịch sử nhóm Tesst có đúng 1 tin — đúng msgId, đúng nội dung, người
  gửi Tuấn Phong, `isSelf: true`, `source: "live"`. Kho tin: 21 tin,
  audit: 2, `lastOutbound` đúng lúc gửi, listener vẫn `connected`.
- Phần "bot trả lời" trong V6: chưa áp dụng — v0 chưa có logic tự trả
  lời (đó là việc Phase 5), và nội dung tin đã nhờ mọi người bỏ qua.
- Tin ngoài lề tốt: lần backfill này chạy được — 5 trang, **19 tin cũ
  đã chèn vào kho** (trước đó 0 tin). Kho tin giờ 21 tin (19 cũ + 1
  tin vừa gửi + 1 tin trước đó).

## 5. Còn lại của Phase 4 — tin thoại — XONG 06:27 09/11/2026

- Người dùng duyệt "Gửi thử tin thoại luôn" (widget, 06:25).
- Giọng: **native chính, không cần Piper dự phòng**. Câu giống tin chữ.
  `tts speak` (giọng VI nam trong registry) → MP3 45.157 byte → ffmpeg
  → **.aac 52.437 byte, 5,68 giây, mono 24 kHz** (ffprobe kiểm chứng).
- Gửi: file .aac đưa lên kho file của Muse để có link công khai (hết
  hạn 10/11/2026 23:29 UTC — ai có link cũng mở được; nội dung chỉ là
  câu kiểm thử). Sidecar gọi `sendVoice` qua cầu WebSocket với link đó:
  ack `ok: true`, msgId **8467080356792**.
- Kiểm chứng độc lập: lịch sử nhóm Tesst giờ có 2 tin — tin chữ cũ +
  tin mới kiểu **chat.voice**, đúng msgId, người gửi Tuấn Phong,
  `isSelf: true`, `source: "live"`. Kho tin 24, audit 4, listener
  `connected`.
- Lưu ý thật: Zalo đã nhận tin (trả msgId, lịch sử ghi chat.voice).
  Bước xác nhận cuối bằng tai nghe: mở nhóm Tesst trên Zalo và bấm
  nghe tin thoại — máy này không có ứng dụng Zalo để nghe giúp bạn.
  **V10 PASS** (bằng chứng như trên).

## Nguồn kiểm chứng

- Plan Phase 4 (`plan.md` §2) + check V6, V9, V10 (`checks.md`).
- Trạng thái sidecar lúc 01:45: logged-in, listener `connected`,
  uptime 10,2 phút, kho tin 0 tin.
- Số nhóm: `/control/groups` qua adapter — 609 nhóm, 110 nhóm ≤ 3
  người (01:45).
