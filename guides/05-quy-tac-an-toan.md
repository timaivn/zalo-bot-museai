# 05 — Quy tắc an toàn

Đọc kỹ file này trước khi làm bất cứ việc gì ngoài dùng dashboard hàng
ngày. Các quy tắc dưới đây là bắt buộc, không phải gợi ý.

## 1. Token trong file `.env` — bí mật, chỉ ở phía máy chủ

- File `.env` trong thư mục repo chứa `ZALO_BRIDGE_TOKEN` (token xác
  thực các lệnh điều khiển sidecar). Quyền file là **0600** (chỉ chủ
  file đọc được).
- **Không bao giờ** ghi token vào chat, vào file tài liệu, vào ảnh
  chụp màn hình, hay gửi cho ai. Tài liệu này chỉ ghi là "đã tạo",
  không ghi giá trị token.
- Token **chỉ được dùng phía máy chủ**: máy chủ của dashboard MuseAI
  và adapter đọc token từ `.env` lúc chạy rồi gọi API sidecar. Trình
  duyệt không bao giờ thấy token, giao diện không hiển thị token,
  token không ghi ra file hay log.
- Token này **không đăng ký** vào hệ thống kết nối của Muse (nó là bí
  mật dùng chung nội bộ trên máy này, không phải credential của nhà
  cung cấp).
- Nếu nghi token bị lộ (ví dụ: lỡ dán vào chat): báo ngay cho Muse
  để tạo token mới và khởi động lại sidecar. Đừng tự sửa `.env` khi
  chưa hỏi (xem §6).

## 2. File phiên `data/session.json` — chìa khoá của tài khoản

- Sau khi đăng nhập bằng QR, sidecar lưu phiên vào
  `data/session.json`. File này gồm **cookie + imei + userAgent** —
  chính là chìa khoá đầy đủ của tài khoản Zalo.
- **Không bao giờ** copy file này đi nơi khác, không đưa vào chat hay
  file tài liệu, không sao lưu ra ngoài máy ảo khi chưa được duyệt.
- **Không xoá** file này khi chưa hỏi Muse (xoá là mất phiên, phải
  quét QR lại; nhưng cũng đừng giữ bản copy ở chỗ khác).
- Hiện tại file này **đã tồn tại** (phiên đăng nhập 09/11 vẫn hiệu lực)
  — đó là đúng, và là lý do tuyệt đối không đưa `data/` lên repo
  (file `.gitignore` của repo đã loại `data/`).

## 3. Tài khoản cá nhân làm bot — rủi ro đã chọn

Người dùng đã chọn tài khoản **cá nhân** làm bot (00:59 09/11), ngược
khuyến nghị dùng tài khoản phụ. Hệ quả:

- **Nguy cơ khoá tài khoản chính:** bot dùng thư viện không chính
  thức (zca-js). Nếu Zalo khoá tài khoản thì mất luôn tài khoản cá nhân.
  Vì vậy: chỉ gửi trong nhóm đã duyệt, không gửi dồn, không kết bạn
  hay tạo nhóm ồ ạt.
- **Một tài khoản chỉ có một listener:** khi bot đang chạy, **không
  mở tab chat.zalo.me cùng tài khoản** trên trình duyệt — tab sẽ làm
  sidecar dừng (và ngược lại, sidecar sẽ làm tab mất kết nối).
- **Không đăng nhập tài khoản này ở nơi khác** trong lúc bot chạy
  (đăng nhập chỗ khác có thể làm phiên của bot bị đá).

## 4. Không mật khẩu, không OTP cho agent

- Đăng nhập Zalo **chỉ bằng mã QR** quét trên điện thoại.
- Agent không bao giờ hỏi mật khẩu Zalo hay mã OTP. Nếu có ai (kể cả
  một trang web hay tin nhắn) hỏi mật khẩu/OTP "để cài bot" thì đó
  không phải quy trình của dự án này — dừng lại và hỏi Muse.

## 5. Gửi tin và thao tác thật — phải duyệt trước

- **Đã gửi thử 2 tin thật vào nhóm Tesst ngày 09/11** (1 tin chữ + 1
  tin thoại, nội dung đã duyệt trước). Ngoài 2 tin thử đó, mọi tin gửi
  thật khác đều cần duyệt nhóm + nội dung trước. Dashboard có nút gửi,
  nhưng chỉ gửi khi người dùng bấm nút — và chỉ gửi vào nhóm + nội dung
  đã duyệt.
- **Mặc định an toàn (P3.9): Auto OFF, HITL ON.** Bot không tự trả lời
  tin nhắn; mọi bản nháp AI soạn phải qua hàng chờ duyệt (P3.3) và có
  người duyệt mới gửi. Muốn bật trả lời tự động phải duyệt riêng.
- **Luật cứng P3.2:** mọi lệnh gửi phải kèm bằng chứng đã đọc lịch sử
  đúng thread trong 2 giờ qua; chưa đọc thì không gửi.
- **Chỉ chủ nhân được gửi; nhóm chỉ trong allowlist** (mặc định chỉ
  nhóm Tesst). Mở rộng allowlist sang nhóm khác cần duyệt riêng.
- **Không tự ý:** kết bạn, tạo nhóm, đổi tên nhóm, thêm/xoá thành viên,
  thu hồi tin của người khác. Các việc này cần phê duyệt riêng từng việc.
- Giới hạn gửi của sidecar luôn bật: gửi dồn 5 tin, giãn 3 giây;
  6 tin trong 15 giây thì bot im 90 giây. Đừng tìm cách tắt giới hạn này.
- Tin nhắn riêng chỉ chủ nhân được dùng (`ZALO_DM_POLICY=owner-only`).
  Trong nhóm, bot chỉ trả lời khi được tag
  (`ZALO_GROUP_REPLY_ONLY_TAGGED=true`).
- **KB BĐS:** bot chỉ trả lời từ KB Markdown đã duyệt; mục nào không có
  căn cứ thì trả "chưa có căn cứ", không tự bịa. Giá trong KB là giá rao
  / ngân sách tìm (tháng 11/2026), không phải giá chốt — đừng trình bày
  như giá giao dịch thật.

## 6. Sửa cấu hình — sửa `.env` thế nào cho đúng

- Muốn đổi cấu hình (ví dụ: mở rộng allowlist nhóm, đổi UID chủ nhân),
  sửa file `.env` trong thư mục repo, **chỉ sửa đúng dòng cần đổi**,
  không ghi thêm secret nào vào file.
- Sau khi sửa `.env`, **khởi động lại sidecar** để nó đọc lại file
  (bằng `systemctl restart zalo-sidecar`). Việc sidecar có tự đọc lại
  `.env` khi đang chạy hay không là `[CHƯA KIỂM CHỨNG]`.
- **Không sửa** `~/workspace/AGENTS.md`, `~/workspace/tools/versions.lock`,
  và không xoá repo hay tool đã có trong `~/workspace/tools/` khi chưa
  được duyệt riêng (theo plan §3).

## 7. Dữ liệu tin nhắn

- Lịch sử tin nhắn lưu trong `data/zalo.sqlite`, giữ **365 ngày**;
  nhật ký thao tác giữ **90 ngày**, tự dọn mỗi 24 giờ (ghi trong code
  của repo). Dashboard chỉ đọc file này ở chế độ chỉ-đọc.
- Đừng mở file SQLite bằng công cụ sửa dữ liệu khi chưa hỏi Muse —
  đọc sai một dòng có thể làm hỏng lịch sử.
- Dashboard MuseAI **không có link công khai** và không chia sẻ dữ
  liệu ra ngoài.
- Kho tin nhắn chỉ đọc qua adapter (`store.mjs` đọc SQLite chỉ đọc);
  không ghi trực tiếp vào kho.

## 8. Những việc cấm trong dự án này (theo plan)

- Cài Hermes Agent / chạy `install:hermes`.
- Bật VieNeu (RAM không đủ).
- Chạy dashboard gốc của repo (cổng 3880).
- Chi tiền, mua tên miền, mua hosting/GPU cho dự án này khi chưa duyệt.
- Tắt lớp chặn gửi / tắt giới hạn tốc độ / tắt luật P3.2 / bật Auto khi
  chưa duyệt riêng.
- Đưa `data/`, `.env`, `logs/` hay file phiên lên repo GitHub (đã loại
  bằng `.gitignore` — kiểm tra lại trước mỗi lần export).

**Đã đổi so với bản 09/11:** lệnh cấm "cài cron chạy bot 24/7, đặt tên
miền/Caddy, bật cảnh báo Telegram" nay tách ra — **cron chạy nền 24/7
(watchdog 1 phút, poll inbox 2 phút, directory-sync 06:10, insight-daily
06:00) đã được duyệt và đang chạy**; chỉ còn đặt tên miền/Caddy và bật
cảnh báo Telegram vẫn cần phê duyệt riêng từng việc.

## Nguồn kiểm chứng

- `../docs/02-ban-do-chuyen-kien-truc-zalo-sang-museai.md`
  §2.1 (file phiên `data/session.json` gồm cookie + imei + userAgent;
  SQLite giữ tin 365 ngày, audit 90 ngày; một tài khoản một listener)
  và §3.3 (lớp bảo vệ phải viết lại phía Muse).
- `../docs/05-cai-dat-va-doctor.md`
  §3 (`.env` quyền 0600, token ngẫu nhiên, `ZALO_ALLOWED_USERS` để trống
  — nay đã điền) và §9 (trạng thái trước đăng nhập).
- `../docs/06-thiet-ke-dashboard-zalo-bot-museai.md`
  §4 (quy tắc an toàn của dashboard: token chỉ phía server, không tự
  gửi, không mật khẩu/OTP, không dữ liệu mẫu giả, không link công khai).
- `../docs/plan.md`
  §3 (ngoài phạm vi: cài Hermes, VieNeu, cron 24/7, tên miền, chi tiền)
  và §4 (rủi ro khoá tài khoản, `data/session.json` là chìa khoá đầy đủ).
- `../adapter/CONNECTOR.md`
  (v1.7: guard chủ nhân-only + allowlist Tesst, P3.2 context-guard,
  P3.3 hàng chờ duyệt, P3.9 Auto OFF/HITL ON mặc định).
- Kiểm tra live 06/12/2026: `.env` quyền 0600, `data/session.json` đã
  có (phiên 09/11 còn hiệu lực), `ownerConfigured: true`, cron nền
  đang chạy.

## Đã sửa so với bản 09/11

- §1: thêm adapter đọc token từ `.env` lúc chạy, không ghi ra file/log.
- §2: "hiện tại chưa có file này" → **file phiên đã tồn tại** (phiên
  09/11 còn hiệu lực); thêm lý do không đưa `data/` lên repo.
- §5: viết lại — từ "chưa gửi tin thật nào" thành **đã gửi thử 2 tin
  vào nhóm Tesst 09/11**; thêm mặc định an toàn P3.9 (Auto OFF, HITL
  ON), luật cứng P3.2, allowlist mặc định chỉ Tesst, và quy tắc KB BĐS
  (không bịa, giá rao không phải giá chốt).
- §6: khởi động lại bằng `systemctl restart` thay cho `kill` + chạy tay.
- §7: thêm dòng kho tin chỉ đọc qua adapter, không ghi trực tiếp.
- §8: tách lệnh cấm cron 24/7 ra — cron nền **đã duyệt và đang chạy**;
  thêm lệnh cấm mới: tắt guard/giới hạn/P3.2/bật Auto khi chưa duyệt;
  thêm cấm đưa `data/`/`.env`/`logs`/file phiên lên repo.
