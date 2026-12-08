# 10 — Gửi file/ảnh qua Zalo + công tắc `send_file`

Adapter v1.9 (08/12/2026). Chưa deploy live — đang ở staging, chờ duyệt push
riêng. Báo cáo đầy đủ: `../2026-12-08-gui-file-anh-bao-cao.md`.

## 1. Dùng thế nào (sau khi deploy)

1. **Bật công tắc** trên dashboard artifact `dashboard-zalo-bot` (mục AI tự động):
   công tắc "Gửi file/ảnh qua Zalo". Mặc định TẮT — khi TẮT thì không gửi được
   file/ảnh nào (cả 4 tool gửi file đều bị chặn, lỗi rõ ràng, không gửi lén).
   Bật/tắt có hiệu lực ngay, không cần khởi động lại.
2. **Nhờ Muse gửi:** nói rõ tệp nào (đường dẫn trên VM, vd. `~/workspace/bao-cao.pdf`)
   + gửi cho ai/nhóm nào + lời nhắn kèm (nếu có). Muse đọc lịch sử đúng thread
   trước (luật P3.2), rồi gửi. Mỗi lần gửi thật vẫn cần bạn duyệt đúng tệp +
   nội dung trước — như mọi tin gửi khác.
3. **Tắt công tắc** khi không cần nữa để khóa hẳn tính năng.

## 2. Tool mới: `zalo_send_file`

- Gửi **1 file bất kỳ đã có sẵn** trong `~/workspace` hoặc `/tmp`: ảnh, video,
  docx/pdf/xlsx/zip... — chỉ 1 tool, không tách tool ảnh riêng (zca-js xử lý
  ảnh/file chung một đường đính kèm).
- Caption (lời nhắn kèm) gửi chung trong cùng 1 lệnh với file.
- Chỉ nhận **đường dẫn tuyệt đối** trên VM (vd. `~/workspace/anh.jpg`).
- **Không gửi được:** `.env`, `session.json`, `*.sqlite`, file trong `~/.ssh`,
  file chứa `credential`, `*.pem`/`*.key`, file ngoài `~/workspace` và `/tmp`.
  Kể cả đường tắt (symlink) trỏ ra ngoài cũng bị chặn.
- **Giới hạn kích thước của adapter:** ảnh 20 MB, file/video 100 MB.
  Giới hạn thật của Zalo CHƯA XÁC MINH (nguồn phụ nói Zalo cho tới 1 GB/tep;
  adapter đặt mức thận trọng hơn).
- **Thu hồi:** lệnh gửi không trả `msgId` — muốn thu hồi tin file/ảnh thì cần
  lấy `msgId` + `cliMsgId` từ lịch sử tin (dùng `zalo_recall_message`), giống
  như thu hồi tin chữ. Người nhận có thể đã đọc trước khi thu hồi.

## 3. Công tắc chặn cả 4 tool gửi file

Khi `send_file` đang TẮT, các tool sau đều bị chặn (không chỉ `zalo_send_file`):

- `zalo_send_file` (mới) — gửi file bất kỳ.
- `zalo_media` — gửi ảnh/video đã có sẵn.
- `zalo_make_file` — tạo file docx/pptx/xlsx/pdf/md rồi gửi.
- `zalo_pdf` — xử lý PDF rồi gửi.

Nghĩa là: sau khi deploy v1.9, 3 tool cũ này **tạm ngừng gửi file** cho tới khi
bạn bật công tắc lần đầu. Đây là chủ ý (mặc định an toàn), không phải lỗi.

## 4. Gửi file qua cầu nối hoạt động ra sao

- Adapter gọi cầu nối bằng lệnh `invoke` + `sendMessage` kèm `attachments`
  (cùng kênh WebSocket adapter vẫn dùng — không cần API riêng của dashboard).
- zca-js tự phân loại khi tải lên: ảnh → photo, video → video, còn lại → file.
  Caption hiển thị kèm file hay không còn tùy phía Zalo — CHƯA XÁC MINH bằng
  test gửi thật (chưa gửi test nào trong đợt này).
- Gửi file lớn có thể chậm: adapter chờ tối đa 60 giây; quá 60 giây thì adapter
  báo hết giờ chờ, nhưng lệnh gửi ở phía cầu nối có thể vẫn đang chạy — đừng
  gửi lại ngay khi chưa xác nhận.

## 5. Những gì đã đổi trong v1.9 (staging)

- `adapter/bin/send-file.mjs` (mới): tool + kiểm tra đường dẫn/kích thước/công tắc.
- `adapter/bin/send-file.test.mjs` (mới): 14/14 PASS (mock, không gửi thật).
- `adapter/bin/settings.mjs`: thêm khóa `send_file` (mặc định `off`) — 2 → 3 toggle.
- `adapter/bin/server.mjs`: nối tool + cổng công tắc vào `runFileTool`.
- `adapter/bin/client.py`: thêm `zalo_send_file` vào allowlist.
- `adapter/bin/settings.test.mjs`: cập nhật cho key thứ 3 (8/8 PASS).
- Tài liệu: `adapter/CONTEXT.md`, `adapter/CONNECTOR.md`, `adapter/connector.yaml`,
  `adapter/AGENTS.md`, `guides/CHANGELOG.md`, file 10 này.
- Dashboard artifact: **chưa cập nhật** — cần builder artifact thêm công tắc
  thứ 3 (xem báo cáo ngày 08/12 mục "bước tiếp theo"). Dashboard gốc trong
  repo fork (`dashboard/`) không chạy trên VM này (cần Hermes) nên không đặt
  công tắc ở đó.

## 6. Còn lại để dùng được thật

1. Duyệt push GitHub repo `timaivn/zalo-bot-museai` (user đã dặn push sau khi
   build xong và kiểm chứng).
2. Đồng bộ staging → live (chưa làm — live vẫn v1.8).
3. Builder cập nhật dashboard artifact: thêm công tắc `send_file`.
4. Test gửi thật ở nhóm Tesst (cần duyệt đúng tệp + nội dung trước): bật công
   tắc → gửi 1 ảnh nhỏ + 1 file PDF → xác nhận bên nhận thấy đủ file + caption
   → thu hồi thử (lấy `msgId`/`cliMsgId` từ lịch sử).

## 7. Hotfix timeout 08/12/2026 (giữa trưa, vẫn v1.9)

- Lần gửi thật đầu tiên 13:02 08/12 (thư ngỏ VAST .docx lên Tesst) chỉ tới tin
  chữ, file không tới: lệnh invoke tới cầu nối muộn ~58s, adapter hết 60s cắt
  kết nối khi file chưa tải xong (xem CHANGELOG).
- Sửa: `send-file.mjs` cho lệnh gửi file timeout riêng 180s + log thời gian
  invoke (`invoke_ms`); `client.py` cho 4 tool gửi file 240s (các tool khác
  giữ 90s). Test `send-file` 15/15, `settings` 8/8. Gửi lại cùng file sau khi
  đẩy GitHub + đồng bộ live.

## 8. Cảnh báo: `settings.test.mjs` reset các công tắc về mặc định

- Test 4 của `adapter/bin/settings.test.mjs` ghi cả 3 khóa vào kho settings
  SQLite **thật** rồi khôi phục về giá trị mặc định (`auto_ai_chat=off`,
  `hitl=on`, `send_file=off`) thay vì giá trị cũ.
- Ngày 08/12/2026 lúc 13:26:56, chạy test này trong đợt hotfix đã làm công
  tắc `send_file` chủ nhân bật lúc 12:58:27 bị tắt mất, chặn bước gửi lại
  file — phải bật lại bằng tay rồi mới gửi được (xem file 08, Lỗi 8).
- Quy tắc: **không chạy `settings.test.mjs` khi đang có toggle nào do người
  dùng bật**. Việc còn lại: sửa test để snapshot + khôi phục đúng giá trị cũ
  (chưa làm).
