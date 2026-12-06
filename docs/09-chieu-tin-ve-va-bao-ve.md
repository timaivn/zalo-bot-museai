# 09 — Chiều tin về (cron poll) + lớp bảo vệ (Phase 5)

> Viết 01:46 09/11/2026. **Trạng thái: ĐÃ DUYỆT + ĐÃ LÀM (06:51
> 09/11).** Người dùng nói "làm tiếp phase tiếp theo đi" lúc 06:47 —
> coi như duyệt đề xuất này đúng như đã viết. Cron đã tạo, lớp bảo
> vệ đã viết thành script poll và kiểm chứng (xem §5). **P2 bước 2a
> (trả lời duyệt tay) đã chuẩn hoá thành §6 lúc ~10:30 09/11.**
> Bước 2b (tự động trả lời) KHÔNG làm, chưa duyệt.

## 5. Kết quả làm thật (06:51 09/11/2026)

## 1. Đề xuất cron poll — cần duyệt 3 điểm

Cron đọc kho SQLite của sidecar (`data/zalo.sqlite`, chỉ đọc) rồi đưa
tin mới vào chat chính cho Muse trả lời. Đề xuất:

| Điểm cần duyệt | Đề xuất | Ghi chú |
|---|---|---|
| Cron nào | Cron mới tên `zalo-inbox-poll`, chạy mỗi **2 phút** | 2 phút là cân bằng: đủ nhanh để trả lời kịp, đủ thưa để không nặng máy (RAM còn ít). Có thể chọn 1 hoặc 5 phút thay thế |
| Thread nào | **Chỉ nhóm kiểm thử Q4** lúc đầu | Mở rộng sang thread khác chỉ khi người dùng duyệt thêm từng thread |
| Tin nào được chuyển | Chỉ tin **tag bot** trong nhóm, hoặc **nhắn riêng của chủ nhân** | Tin thường trong nhóm (không tag) không chuyển, để bot không xen vào chuyện người khác |

Chống trùng: mỗi tin có ID riêng, cron chỉ chuyển tin chưa chuyển
bao giờ. Tin đã chuyển rồi thì không chuyển lại.

## 2. Đề xuất lớp bảo vệ trong adapter — cần duyệt trước khi viết code

Viết lại trong adapter (giữ nguyên `dm-rules.js` + rate limiter ở
sidecar, không thay):

- **Kiểm UID người gửi:** chỉ tin của chủ nhân (UID trong `.env`)
  hoặc tin tag bot trong thread đã duyệt mới được chuyển; tin của
  người ngoài trong thread chưa duyệt thì bỏ.
- **Khoá phạm vi theo thread:** bot chỉ hoạt động trong thread đã
  duyệt; ngoài thread đó thì im lặng.
- **Chống nhắn dồn:** nếu một người gửi 6 tin trong 15 giây, bot chỉ
  nói một câu rồi im 90 giây; chủ nhân được miễn.
- **Xác nhận thao tác nguy hiểm:** mọi thao tác nguy hiểm (gửi tin,
  đổi tên nhóm, kết bạn...) đều phải qua thẻ phê duyệt của Muse trước
  khi làm, không tự làm.

## 3. Rollback viết sẵn (V8)

Nếu muốn dừng hẳn, theo thứ tự:
1. Tắt cron `zalo-sidecar-watchdog` (P7) và tạo file `hidden_files/zalo-watchdog.off` (công tắc dừng hẳn — watchdog sẽ không khởi động lại sidecar nữa). Chi tiết xem file 16 §7.
2. Dừng cron `zalo-inbox-poll` (nếu đã tạo).
2. Dừng sidecar (tiến trình `node server.js`) và đóng dashboard.
3. Phiên đăng nhập vẫn nằm ở `data/session.json` — muốn đăng xuất hẳn
   thì bấm Đăng xuất trong dashboard (xoá phiên phía sidecar).
4. Muốn gỡ repo: xoá thư mục `~/workspace/tools/repos/2anh-zalo-bot/`
   (chỉ làm khi người dùng duyệt riêng; `.env` và phiên sẽ mất theo).

## 5. Kết quả làm thật (06:51 09/11/2026)

- **Script poll** `~/workspace/goals/zalo-connection-maintenance/hidden_files/poll-inbox.py`
  (đọc SQLite chỉ đọc, không sửa adapter — adapter v0 vẫn chỉ-đọc, nên
  "xác nhận thao tác nguy hiểm" được giữ bằng thiết kế: không có công
  cụ gửi nào để mà làm liều). Phạm vi đúng đề xuất: tin tag bot
  (@Tuấn Phong) trong nhóm Tesst + DM nhắn riêng tới chủ nhân; không
  bao giờ chuyển tin của chính chủ nhân; chống trùng bằng msg_id +
  watermark; chống nhắn dồn 6 tin/15s → chỉ chuyển tin đầu, im 90s,
  chủ nhân miễn.
- **Kiểm chứng script:** `--init` đánh dấu 26 tin hiện có, chạy
  thường ra 0 tin khớp, sidecar ok. Test tổng hợp trên bản sao DB
  (13 tin giả): ra đúng 3 tin khớp (tag trong Tesst, DM, tin đầu của
  đợt nhắn dồn), 6 tin nhắn dồn bị giữ lại, loại đúng tin không tag,
  tin tag ở nhóm chưa duyệt, tin của chính chủ nhân; chạy lần 2 ra
  0 (chống trùng chạy đúng). Lưu ý khi test: DB đang ở chế độ WAL —
  sao chép phải kèm file `-wal`/`-shm`, không thì bản sao trống.
- **Cron `zalo-inbox-poll`** đã tạo: mỗi 2 phút, múi giờ
  Asia/Ho_Chi_Minh, chủ sở hữu goal `zalo-connection-maintenance`,
  lần chạy tiếp theo 06:53:20 +07. Lượt chạy thử bằng tay đã xếp hàng
  lúc 06:51:29 (run_id 1fc57a91...) và **chạy xong 06:51:49, trạng
  thái succeeded, không lỗi, không báo gì (đúng thiết kế: 0 tin mới
  thì im lặng)** — cron chạy được từ đầu tới cuối.
- Diễn giải §2 đã ghi rõ khi làm: "tin của chủ nhân" hiểu theo §1 là
  tin nhắn riêng gửi tới chủ nhân (DM từ người khác), không phải tin
  do chính chủ nhân gửi đi (tin đó không bao giờ chuyển).

## 6. Quy trình trả lời duyệt tay — P2 bước 2a (chuẩn, từ 09/11/2026)

Đây chính là việc đã làm tay với Gia Bảo (06:59) và Thanh Hiếu
(07:17–07:21), giờ ghi thành quy trình chuẩn. Bước 2b (tự động trả
lời trong lượt cron) KHÔNG làm — chưa duyệt, không viết code tự trả
lời, không sửa cron để tự gửi.

**Vòng trả lời 2a (5 bước):**
1. **Cron poll báo tin về chat** — như hiện tại: tin tag bot trong
   nhóm Tesst, hoặc DM gửi tới chủ nhân. Không có tin mới thì im lặng.
2. **Muse đọc ngữ cảnh** — đọc lịch sử hội thoại (adapter) và tra cứu
   bằng 7 công cụ tra cứu công khai khi câu hỏi cần dữ kiện mới (thời
   tiết, tỷ giá, từ điển, loài, bài báo, tìm web, đọc trang).
3. **Muse soạn câu trả lời** — đúng giọng user, ngắn gọn, chỉ trả lời
   đúng câu hỏi; không chắc thì nói không chắc, đừng bịa.
4. **User duyệt đúng nội dung** — bấm widget hoặc nhắn "gửi". Chưa
   duyệt thì KHÔNG gửi.
5. **Muse gửi qua adapter** — công cụ `zalo_send_text` (đã mở 08:25
   09/11), qua lớp chặn (chỉ chủ nhân, chỉ nhóm trong allowlist, nhịp
   5 burst → 20 tin/phút, chống nhắn dồn). Cầu nối ghi audit cặp
   attempted → succeeded/failed.

**Phạm vi — chỉ trả lời khi:**
- Được tag trong nhóm Tesst, HOẶC tin nhắn riêng gửi tới chủ nhân.
- KHÔNG trả lời tin của chính chủ nhân.
- KHÔNG trả lời trong nhóm chưa duyệt.
- KHÔNG trả lời tin nhắn dồn: 6 tin/15 giây thì chỉ chuyển tin đầu,
  im 90 giây (poll đã giữ, xem §5).

**Độ trễ phải nói rõ với người hỏi:** tin tới → bot trả lời nhanh
nhất khoảng **2 phút** (chu kỳ poll) + thời gian user duyệt. Không có
đường đẩy gần-thời-gian-thực (file 13 §A1). Đừng hứa trả lời ngay.

**Tin thoại:** mặc định trả lời bằng **chữ**. Thoại chỉ khi user bật
riêng từng lần; câu thoại tối đa **~30 giây/lần** (file 13 §A10);
giọng native chính + Piper dự phòng; file `.aac`; link công khai hết
hạn sau ~1 ngày — chưa có kho lưu file lâu dài.

**Thân cron poll KHÔNG cần sửa cho 2a:** poll chỉ báo, việc soạn/gửi
diễn ra trong chat với user. Có 1 câu trong thân cron đã cũ ("adapter
cố ý không có công cụ gửi" — nay `zalo_send_text` đã mở 08:25):
đề xuất sửa câu đó, **CHƯA ÁP DỤNG — chờ duyệt riêng**.

## 4. Cái gì còn thiếu để làm Phase 5

- Q4 duyệt xong (nhóm kiểm thử) — để cron có thread đầu tiên.
- Người dùng duyệt 3 điểm ở §1 (tên cron, mấy phút, thread nào).
- Người dùng duyệt lớp bảo vệ ở §2.
- Listener đã nối ổn định (xong 01:42) — tin mới về được thì cron
  mới có việc để làm. Kho tin hiện 0 tin; backfill tin cũ chạy được
  nhưng 0 tin được chèn (thử 2 nhóm, 01:42).

## Nguồn kiểm chứng

- Plan Phase 5 (`plan.md` §2) + check V5, V8 (`checks.md`).
- Cơ chế cron poll + chống trùng + lớp bảo vệ: theo plan, chưa viết
  code nên chưa có bằng chứng chạy thật — toàn bộ file này là
  **[CHƯA KIỂM CHỨNG]** cho tới khi duyệt và làm thật.
