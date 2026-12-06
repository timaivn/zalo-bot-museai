Approved: 2026-11-09 07:38 +07 — qua widget duyệt kế hoạch (side chat Deploy 2anh-zalo-bot to MuseAI).

# 12 — Kế hoạch nâng cấp Zalo tools lên ngang tính năng gốc của repo

> **ĐÃ DUYỆT 07:38 09/11 — kế hoạch đã duyệt, chưa làm phase nào.** File này viết theo
> yêu cầu ngày 2026-11-09 07:27 +07 ("đọc lại tài liệu kiến trúc, lập
> kế hoạch toàn diện... nâng cấp zalo tools... đáp ứng được như bản
> tính năng gốc của repo"). Không sửa code, không gửi tin, không đổi
> cron, không commit trong lúc viết file này.
>
> **Muốn chạy kế hoạch này phải qua đủ checkpoint của run:** Grill →
> duyệt Plan → duyệt từng phase (mỗi phase duyệt riêng) → duyệt gói
> cuối. Duyệt file kế hoạch này KHÔNG phải duyệt bất cứ phase nào.
>
> **Số liệu nền:** đo lại bằng lệnh thật lúc ~07:30 09/11/2026
> (sidecar logged-in, listener `connected`, kho 67 tin / 8 cuộc trò
> chuyện, adapter đúng 5 công cụ đọc, cầu WS 0 client). Chi tiết ở §0.
> Chỗ nào chưa kiểm chứng thì ghi `[CHƯA KIỂM CHỨNG]`.
>
> **Quy tắc an toàn của file này:** chỉ ghi TÊN khoá cấu hình, không
> ghi GIÁ TRỊ nào (không token, không cookie/phiên, không ID giọng
> nói, không OTP, không UID). ID nhóm Tesst và msgId kiểm thử đã có
> sẵn trong file 08/10 nên file này không nhắc lại.

## §0. Tóm tắt — hiện trạng vs mục tiêu

### Hiện trạng (đo lúc ~07:30 09/11/2026)

| Mảnh | Trạng thái |
|---|---|
| Sidecar Node (3872 HTTP + 3873 WS), đăng nhập tài khoản CÁ NHÂN Tuấn Phong | Đang chạy (khởi động lại tay 07:13 sau khi dừng 07:11; phiên tự khôi phục, không cần quét QR lại). Listener `connected`. Kho 67 tin / 8 cuộc trò chuyện (đếm SQLite chỉ đọc). Backfill: type 0: 3 trang / 1 tin; type 1: 7 trang / 19 tin. Audit 6 dòng. |
| Adapter `custom.zalo-sidecar` | Đúng 5 công cụ CHỈ ĐỌC (`zalo_get_status`, `zalo_get_account_info`, `zalo_list_groups`, `zalo_get_history`, `zalo_get_group_members`) — kiểm chứng lại bằng `list-tools` lúc ~07:30. Không có gửi. |
| Dashboard `dashboard-zalo-bot` v2 | 7 action, gửi tay có xác nhận. Thiếu so với dashboard gốc: insight nhóm bằng AI, sức khoẻ máy 24h, cảnh báo Telegram, cập nhật một chạm, skill chuyên môn. |
| Cron `zalo-inbox-poll` (mỗi 2 phút) | Chỉ báo tin tag/DM về chat, không tự trả lời. Đã báo đúng 2 DM Gia Bảo (06:57) và tin Thanh Hiếu (07:17, 07:21). |
| Giọng nói | Native chính + Piper dự phòng, tới `.aac`, đã gửi thử thành công 06:27. Nghe thử bằng tai vẫn [CHƯA KIỂM CHỨNG]. Chi phí/giới hạn native [CHƯA KIỂM CHỨNG]. |
| Cầu WS 3873 | 48 hàm trong danh sách trắng, nhưng 0 client đang nối (`attachedClients: 0`). Adapter nói chuyện qua HTTP Control API, không qua WS. |

### Mục tiêu — "ngang tính năng gốc" nghĩa là gì

Repo gốc có **73 công cụ thật** (41 chủ nhân + 31 công khai + 1 chỉ-dùng-cho-cron,
đếm từ bảng đăng ký `TOOLS` trong `tools.py`, đã xác minh ở file 11 §1).
"Ngang" trong kế hoạch này nghĩa là **đủ 3 điều**:

1. **Đủ công cụ:** Muse gọi được 73 công cụ đó (trừ 6 công cụ Facebook
   qua Zalo — xem dưới đây vì sao không làm) qua adapter, với cùng
   phân quyền chủ nhân / người ngoài như repo gốc.
2. **Đủ hành vi:** bot trả lời được tin nhắn (khi được tag trong nhóm,
   hoặc nhắn riêng), hẹn giờ được trong nhóm, nhớ được từng người,
   quản trị được nhóm/poll/nhắc hẹn như repo gốc.
3. **Đủ vận hành:** chạy ổn định, tự chạy lại khi VM thay mới, có
   dashboard quản trị tương đương.

### Cái gì KHÔNG thể ngang — nói rõ trước, không hứa quá

| Giới hạn | Vì sao | Hệ quả chấp nhận được |
|---|---|---|
| **Trả lời theo thời gian thực (vài giây)** | Repo gốc có Hermes gateway LUÔN CHẠY, tin tới là trả lời ngay. MuseAI chỉ làm việc khi được gọi (chat, cron, adapter). Không có đường nào để tiến trình local "đánh thức" Muse ngay khi tin tới — đây là khác biệt kiến trúc, không phải thiếu một công cụ. | Tốt nhất đạt được là **poll mỗi 1–2 phút** (hiện 2 phút) + trả lời khi cron chạy. Tin nhắn sẽ chậm vài phút so với bot gốc. Nếu người dùng cần trả lời trong vài giây thì kế hoạch này KHÔNG đáp ứng được — phải kiểm chứng lại ở §A1 trước khi hứa. |
| **Đổi model giữa chừng theo lệnh chat (`/model`)** | Muse không đổi model theo lệnh trong chat. | Không làm. Ghi rõ là KHÔNG CHUYỂN (đã ghi ở file 02 §2.5). |
| **Plugin Python chạy trong Hermes** | Không có Hermes, không có `gateway.*`. | Không cài Hermes trong kế hoạch này. Mọi công cụ phải viết lại phía Muse (adapter + skill + cron). |
| **6 công cụ Facebook qua Zalo** (`zalo_fb_pages/posts/comments/draft/check/publish`) | MuseAI đã có connector Facebook riêng (`facebook_cli`) đọc/đăng trực tiếp — đi vòng qua Zalo không thêm gì, chỉ thêm rủi ro (đăng nhầm Page từ trong chat Zalo). | KHÔNG LÀM 6 công cụ này. Ghi rõ trong §C. Nếu sau này muốn đăng Facebook từ Zalo thì đó là quyết định riêng. |

**Kết luận §0:** nâng cấp lên "ngang" là làm được ở mức công cụ +
hành vi + vận hành, với độ trễ trả lời tính bằng phút thay vì giây.
Muốn nhanh hơn vài giây thì phải qua §A1 và có thể phải chấp nhận
một kiến trúc khác (ví dụ: cài Hermes — dự án riêng, ngoài kế hoạch
này).

---

## §A. Kế hoạch tìm hiểu lại khả năng MuseAI — phải kiểm chứng trước khi làm

Mỗi mục có 4 phần: **câu hỏi — cách kiểm chứng — bằng chứng cần có —
kết quả kỳ vọng**. Làm xong §A mới được chốt thiết kế từng phase ở §B.
Thứ tự §A theo mức độ quyết định kiến trúc (cái nào làm đổi cả kế
hoạch thì tìm hiểu trước).

### A1. Có đường nào để Muse "nghe" tin Zalo ngay khi tin tới không? (quyết định độ trễ trả lời)

- **Câu hỏi:** Ngoài cron poll mỗi 2 phút, MuseAI có cơ chế nào
  nhận sự kiện gần-thời-gian-thực từ tiến trình local không?
  (a) Hook event-driven có nhận sự kiện từ file SQLite đổi hay từ
  WebSocket không? (b) Cron chạy nhanh nhất mỗi mấy phút? (c) Có API
  nào để tiến trình local kích hoạt một lượt chạy của Muse không?
- **Cách kiểm chứng:** (1) Đọc `~/docs/scheduling-and-watching.md`
  + tài liệu hooks (namespace `hooks`) — xem hook nhận sự kiện từ
  nguồn nào, có nguồn "file thay đổi" hay "tiến trình local" không.
  (2) Đọc định nghĩa cron `zalo-inbox-poll` + thử tạo cron test
  interval 1 phút (trên cron test riêng, xoá sau) xem có cho chạy
  không. (3) Hỏi/tìm trong tài liệu connector xem có cách nào để
  daemon gọi ngược vào Muse không (webhook vào, API kích hoạt).
- **Bằng chứng cần có:** trích đoạn tài liệu ghi rõ nguồn sự kiện
  hook hỗ trợ; kết quả cron test 1 phút (chạy được hay bị từ chối);
  kết luận có/không có đường đẩy.
- **Kết quả kỳ vọng:** hoặc tìm ra đường đẩy (ghi rõ cơ chế + độ trễ
  đo được), hoặc kết luận chính thức "không có đường đẩy — độ trễ
  tối thiểu là chu kỳ poll" và ghi con số đó vào §B (P2). Nếu không
  có đường đẩy thì P2 phải thiết kế theo kiểu poll, không được thiết
  kế như thể có gateway luôn chạy.

### A2. Mặt bằng hàm của sidecar: 48 hàm cầu WS + 24 đường Control API gọi được tới đâu?

- **Câu hỏi:** Từng hàm trong danh sách trắng WS và từng đường
  Control API thực sự chạy được không, cần tham số gì, trả về gì,
  lỗi ra sao? (Đặc biệt các hàm chưa từng gọi: poll, reminder,
  quản trị nhóm, kết bạn, ghim, phản ứng.)
- **Cách kiểm chứng:** Viết một bảng thử nghiệm chỉ-đọc trước:
  gọi từng hàm ĐỌC qua `invoke` (cầu WS) hoặc Control API với tham
  số vô hại trên nhóm Tesst / tài khoản bot, ghi lại kết quả. Hàm
  GHI chỉ thử sau khi có duyệt riêng từng hàm, trên nhóm Tesst,
  một hàm một lần, có rollback (thu hồi / hoàn tác).
- **Bằng chứng cần có:** bảng 48 hàm + 24 đường, mỗi dòng: chạy
  được / lỗi gì / tham số mẫu / kết quả mẫu. Hàm nào chưa thử thì
  ghi "chưa thử", không ghi "chạy được".
- **Kết quả kỳ vọng:** bản đồ chính xác "cái gì gọi được" để P1/P5
  không phải đoán; phát hiện sớm hàm nào trong danh sách trắng
  nhưng zca-js không chạy (ví dụ `getAllGroups` chỉ trả
  `{version, gridVerMap}` — đã biết, còn các hàm khác chưa biết).

### A3. Gửi tin qua adapter: duyệt từng tin bằng cách nào, audit ghi ra sao?

- **Câu hỏi:** Khi adapter có công cụ gửi, mỗi lần gửi thật sẽ được
  duyệt bằng cơ chế nào (thẻ phê duyệt của Muse? xác nhận trong
  dashboard? mã 6 ký tự như repo gốc?), và audit ghi lại những gì
  để tra cứu sau?
- **Cách kiểm chứng:** (1) Đọc quy tắc đứng của run: "mọi tin thật
  cần duyệt đúng nội dung trước" — xem cơ chế phê duyệt sẵn có của
  Muse (approval card) áp dụng cho công cụ MCP như thế nào; thử
  với một công cụ gửi mẫu TRÊN MÔI TRƯỜNG TEST (chưa nối Zalo thật)
  hoặc đọc tài liệu connector về per-action approval. (2) Đọc
  `audit_log` hiện có (6 dòng) xem trường nào ghi actor/thread/
  kết quả — để thiết kế audit cho công cụ gửi mới khớp.
- **Bằng chứng cần có:** ảnh/chép lại luồng duyệt mẫu; danh sách
  trường audit sẽ ghi cho mỗi lần gửi.
- **Kết quả kỳ vọng:** quy tắc duyệt chốt được cho P1: ai duyệt,
  duyệt ở đâu, duyệt xong mới gửi, gửi xong ghi audit gì. Nếu cơ
  chế duyệt của Muse không chặn được ở mức từng lần gọi thì P1 phải
  giữ gửi ở dashboard (người bấm tay) thay vì mở công cụ gửi trong
  adapter.

### A4. Trí nhớ theo từng người Zalo: nối skill `ghi-nho` như thế nào?

- **Câu hỏi:** Làm sao để bot nhớ từng người nhắn Zalo (ai là ai,
  đã hỏi gì, thích gì, đã nhờ gì) mà không trộn với trí nhớ chung
  của user, và ai được xem/xoá trí nhớ đó?
- **Cách kiểm chứng:** (1) Đọc `SKILL.md` của `ghi-nho`
  (`~/workspace/custom-skills/ghi-nho/SKILL.md`): nó lưu trí nhớ ở
  đâu, phân biệt "trí nhớ của user" với "trí nhớ về khách" như thế
  nào, có trường UID/nguồn không. (2) Đọc `~/memory/people/*`
  xem mẫu hồ sơ người đã có (Gia Bảo đã có file). (3) Đọc
  `hermes-plugin/zalo_tools/people.py` + `memory_store.py` của repo
  gốc: sổ người quen lưu trường gì (`ZALO_PEOPLE_FILE`), trí nhớ dài
  hạn lưu ở đâu, `zalo_memory_remember/forget` ghi gì.
- **Bằng chứng cần có:** bảng đối chiếu trường dữ liệu repo gốc →
  nơi lưu tương đương bên Muse (file people / MEMORY.md / SQLite);
  quy tắc "nhớ cái gì, không nhớ cái gì" (mật khẩu/OTP/thẻ không
  bao giờ ghi — đã có trong skill).
- **Kết quả kỳ vọng:** thiết kế P4 chốt được: nhớ ở đâu, tra cứu
  khi trả lời như thế nào, người lạ có được nhớ không, user xoá
  trí nhớ về một người bằng cách nào.

### A5. Phong cách trả lời riêng cho Zalo (`zalo_reply_style`)?

- **Câu hỏi:** Repo gốc cho đặt giọng trả lời riêng cho Zalo. Bên
  Muse, giọng trả lời đặt ở đâu, có giữ riêng theo kênh (Zalo khác
  chat chính) được không, và ai được đổi?
- **Cách kiểm chứng:** Đọc handler `zalo_reply_style` trong
  `tools.py` (nó lưu style ở đâu, áp dụng khi nào) + xem Muse có
  cơ chế "giọng theo kênh" không (đọc `SOUL.md` / tài liệu skill
  về phong cách). Thử đặt một style mẫu cho kênh Zalo trong file
  cấu hình của adapter/skill rồi nhờ Muse trả lời thử một tin mẫu
  (chưa gửi lên Zalo) xem giọng có đổi không.
- **Bằng chứng cần có:** nơi lưu style, ví dụ style mẫu, kết quả
  thử giọng.
- **Kết quả kỳ vọng:** P4 biết đặt style ở đâu; nếu Muse không giữ
  style riêng theo kênh thì ghi rõ "dùng chung giọng Muse" và bỏ
  công cụ này khỏi P4 (ghi lý do).

### A6. Hẹn giờ cho nhóm (`zalo_group_cron`): thay bằng cron của Muse như thế nào?

- **Câu hỏi:** Repo gốc cho thành viên nhóm tự tạo việc hẹn giờ
  (tối đa 3 việc/người, 10 việc/nhóm, lặp tối đa 1 lần/ngày, prompt
  tối đa 1000 ký tự, tên tối đa 80 ký tự — đã đối chiếu code
  `tools.py:2900-2904`). Bên Muse, ai tạo được cron, cron chạy
  prompt của thành viên nhóm thì kiểm soát ra sao (prompt có thể
  chứa lệnh ẩn, từ khoá đe doạ — repo gốc quét bằng
  `_scan_cron_prompt`)?
- **Cách kiểm chứng:** (1) Đọc `_group_cron_create` +
  `_scan_cron_prompt` trong repo gốc: quét cái gì, chặn cái gì.
  (2) Đọc cơ chế cron của Muse (tài liệu scheduling + một cron
  đang chạy `zalo-inbox-poll`): ai được tạo cron, cron có chạy
  prompt do người ngoài viết không, có giới hạn số cron không.
  (3) Thử tạo một cron test từ prompt mẫu của thành viên nhóm
  (chưa chạy thật) xem quy trình tạo/xoá ra sao.
- **Bằng chứng cần có:** bảng giới hạn repo gốc ↔ giới hạn cron
  Muse; danh sách kiểm tra prompt sẽ áp dụng; quy trình ai tạo/
  ai xoá việc hẹn giờ.
- **Kết quả kỳ vọng:** thiết kế P3 chốt được: giới hạn giữ nguyên
  như gốc hay đổi, prompt của thành viên được quét như thế nào
  trước khi tạo cron, job chạy thì chỉ được dùng toolset
  `zalo_cron_member` (5 công cụ) chứ không được dùng công cụ chủ.

### A7. Dashboard nâng cấp: insight AI + cảnh báo Telegram + cập nhật một chạm làm được không?

- **Câu hỏi:** Dashboard gốc có insight nhóm bằng AI (ai nhắn
  nhiều, bot trả lời bao nhiêu, tóm tắt chủ đề), sức khoẻ máy 24h,
  cảnh báo Telegram, cập nhật một chạm, skill chuyên môn. Bên
  dashboard artifact `dashboard-zalo-bot` (fullstack, máy chủ Node
  trên VM) làm được những gì trong số đó, cái gì không?
- **Cách kiểm chứng:** (1) Đọc code dashboard gốc trong repo
  (`dashboard/`) xem insight tính từ dữ liệu nào (kho SQLite có
  đủ không: tin nhắn có `timestamp_ms` + `sender_name` nên đếm
  được ai nhắn nhiều; tóm tắt chủ đề cần gọi model — model nào?).
  (2) Kiểm tra artifact fullstack có gọi được model/kết nối ngoài
  không, và Telegram alert cần gì (bot token + chat ID — ai cấp,
  lưu ở đâu). (3) "Cập nhật một chạm" của repo gốc là cập nhật code
  repo — bên Muse tương đương là gì (có được tự sửa code repo
  không? không — cần duyệt riêng).
- **Bằng chứng cần có:** từng tính năng: làm được / không / cần
  thêm gì (token, quyền, chi phí).
- **Kết quả kỳ vọng:** danh sách tính năng dashboard cho P7, bỏ
  những gì không làm được (ghi lý do), không hứa insight AI nếu
  chưa biết model nào làm.

### A8. Tự chạy lại 24/7: systemd / watchdog / cron giữ sidecar sống như thế nào?

- **Câu hỏi:** Sidecar hiện chạy bằng tay, VM thay mới là chết
  (đã xảy ra 04:40 09/11, dừng 07:11, khởi động lại tay 07:13).
  Cơ chế tự chạy lại nào dùng được trên VM này (systemd user unit?
  cron watchdog mỗi phút kiểm tra `/api/health` rồi khởi động lại?
  cái gì sống sót qua VM thay mới, cái gì không)?
- **Cách kiểm chứng:** (1) Kiểm tra VM có systemd user unit được
  không (`systemctl --user status`, xem tiền lệ ComfyUI chạy tay).
  (2) Kiểm tra cron của Muse có sống qua VM thay mới không (cron
  `zalo-inbox-poll` đã sống qua lần thay 04:40 — bằng chứng: nó
  vẫn chạy sau đó). (3) Viết watchdog mẫu (CHỈ CHẠY TAY, chưa bật
  tự động): script kiểm tra `/api/health`, nếu chết thì ghi log
  (chưa khởi động lại) — chạy thử tay 1 lần xem logic đúng không.
- **Bằng chứng cần có:** kết quả kiểm tra systemd; bằng chứng cron
  sống qua VM thay mới; log chạy thử watchdog.
- **Kết quả kỳ vọng:** thiết kế P7 chốt được: dùng systemd hay
  cron watchdog, ai khởi động lại, log ở đâu, và quan trọng nhất —
  **VM thay mới thì cái gì phải làm tay lại** (cài lại service?
  cron có tự về không?).

### A9. Mở cho người lạ (public): bề mặt tấn công và chi phí là gì?

- **Câu hỏi:** 31 công cụ công khai của repo gốc cho người lạ dùng
  (tra web, video, skill, kho tài liệu...). Bên Muse, mỗi công cụ
  đó tốn gì (gọi model? gọi web? tải video?), người lạ lạm dụng
  thì chặn bằng gì (giới hạn theo người? theo nhóm? theo ngày?),
  và có công cụ nào TUYỆT ĐỐI không mở cho người lạ không?
- **Cách kiểm chứng:** (1) Liệt kê 31 công cụ public (§C) + đối
  chiếu từng cái với chi phí/cơ chế tương đương bên Muse (web
  search dùng công cụ nào, video download dùng yt-dlp có sẵn
  không, kho tài liệu đọc từ đâu). (2) Đọc `_owner_only` +
  `toolsets_for_source` trong `tools.py` xem repo gốc chặn người
  lạ như thế nào (chỉ giấu khỏi danh sách hay chặn thật lúc gọi).
  (3) Thử gọi một công cụ public mẫu (ví dụ tra thời tiết) bằng
  tay với vai trò người ngoài (chưa mở thật) để đo chi phí/thời
  gian.
- **Bằng chứng cần có:** bảng 31 công cụ public + chi phí + giới
  hạn đề xuất + công cụ nào cấm mở.
- **Kết quả kỳ vọng:** P6 có danh sách mở/không mở rõ ràng + giới
  hạn chống lạm dụng; nếu phát hiện công cụ public nào tốn kém
  hoặc nguy hiểm thì ghi vào danh sách cấm mở.

### A10. Giới hạn giọng nói và tin thoại: native tốn bao nhiêu, Zalo nhận dài bao nhiêu?

- **Câu hỏi:** Chi phí/giới hạn giọng native (vẫn [CHƯA KIỂM CHỨNG]
  từ file 04); Zalo nhận tin thoại dài tối đa bao nhiêu giây/bao
  nhiêu byte; link công khai hết hạn thì tin thoại cũ còn nghe
  được không?
- **Cách kiểm chứng:** (1) Đo chi phí native bằng cách tổng hợp
  các câu dài khác nhau và xem có lỗi giới hạn không (ghi lại,
  dừng ngay nếu lỗi xác thực/giới hạn — theo quy tắc file 04).
  (2) Gửi thử tin thoại dài (ví dụ 30 giây, 60 giây) vào nhóm
  Tesst sau khi duyệt, xem Zalo có nhận không. (3) Kiểm tra link
  file `.aac` đã hết hạn 10/11 23:29 UTC: sau hạn đó lịch sử nhóm
  còn phát được không (nhờ thành viên nhóm bấm nghe thử — bước
  xác nhận bằng tai còn mở từ V10).
- **Bằng chứng cần có:** số đo chi phí native (nếu đo được), độ
  dài tối đa tin thoại Zalo nhận, kết quả nghe thử bằng tai.
- **Kết quả kỳ vọng:** giới hạn tin thoại chốt được cho P1/P2
  (câu trả lời bằng thoại dài tối đa bao nhiêu, link lưu bao lâu,
  có cần kho file riêng lâu dài không).

### A11. Kết bạn + lập nhóm: Zalo khoá tới mức nào, thử bằng tài khoản nào?

- **Câu hỏi:** Repo gốc mặc định TẮT kết bạn (`ZALO_FRIEND_TOOLS`
  không có trong `.env` thật) vì "gửi hàng loạt dễ bị Zalo khoá
  tính năng". Ngưỡng khoá là gì, có cách nào thử an toàn không
  (tài khoản phụ? một lời mời một lần?), và `zalo_friend_group`
  (lập nhóm từ lời mời, hết hạn 30 ngày) hoạt động ra sao?
- **Cách kiểm chứng:** (1) Đọc `zalo-friends.js` + handler
  `zalo_send_friend_request` / `zalo_accept_friend_request` /
  `zalo_friend_group` trong `tools.py`: giới hạn nào trong code
  (mỗi người lạ tự gửi lời mời thì bot chỉ nhắn riêng báo chủ,
  tối đa 1 lần/12 giờ — theo file 11 §1.2). (2) Kiểm tra tài khoản
  phụ có sẵn không (hiện dùng tài khoản cá nhân — thử kết bạn
  bằng tài khoản cá nhân là rủi ro cao nhất, phải có duyệt riêng
  + thử 1 lời mời duy nhất).
- **Bằng chứng cần có:** giới hạn trong code; quyết định tài khoản
  thử (phụ hay cá nhân).
- **Kết quả kỳ vọng:** P6 biết thử kết bạn như thế nào mà không
  khoá tài khoản; nếu không có tài khoản phụ thì P6 phần kết bạn
  PHẢI DỪNG cho tới khi có tài khoản phụ (ghi rõ điều kiện dừng
  ở §D).

### A12. Tin nhắn riêng (DM): chính sách `dm-rules.js` + `permissions.json` áp dụng ra sao bên Muse?

- **Câu hỏi:** Repo gốc có lớp chặn DM thứ hai ở sidecar
  (`dm-rules.js` + `permissions.json`: `who` = owners/list/
  everyone, bật/tắt từng tính năng web/files/voice/reminders/kb/
  people/academic/video/history theo người). Hiện `.env` đặt
  `ZALO_DM_POLICY=owner-only`. Khi mở rộng adapter, chính sách
  này nằm ở đâu (sidecar giữ, adapter kiểm lại, hay cả hai)?
- **Cách kiểm chứng:** (1) Đọc `dm-rules.js` (đã đọc phần đầu:
  `normalizeDm`, `DM_FEATURE_KEYS`) + `group_permissions.py`
  bên Python xem hai bên khớp nhau thế nào. (2) Kiểm tra file
  `permissions.json` có tồn tại trên VM không, nội dung hiện tại
  (chỉ đọc tên khoá, không ghi UID vào file này). (3) Thử gửi
  một lệnh DM từ người không phải chủ (mô phỏng bằng test tổng
  hợp như test poll) xem lớp chặn nào bắt.
- **Bằng chứng cần có:** sơ đồ "ai chặn ở đâu" (sidecar / adapter
  / cả hai); nội dung hiện tại của chính sách DM.
- **Kết quả kỳ vọng:** P1/P2/P6 biết rõ DM của người lạ bị chặn ở
  lớp nào; không có lỗ hổng "adapter mở nhưng sidecar cũng mở".

---

## §B. Kế hoạch nâng cấp theo phase

> Quy tắc chung mọi phase: **duyệt phase này KHÔNG phải duyệt phase
> sau**. Mỗi phase có mục tiêu + việc làm + kiểm chứng + điều kiện
> duyệt riêng. Phase nào cũng bắt đầu bằng "đọc lại §A liên quan"
> và kết thúc bằng "ghi vào checks.md + progress.md + đồng bộ
> docs-museai/". Không phase nào tự chạy tiếp phase sau.
>
> **Thứ tự được xếp theo giá trị/rủi ro:** làm nền tảng gửi/đọc
> trước (P1) vì mọi phase sau đều dùng; trả lời hẹp trước khi trả
> lời rộng (P2 trước P6); hẹn giờ + trí nhớ là tính năng giữ chân
> (P3, P4); quản trị nhóm là thao tác nguy hiểm nên sau khi đã có
> duyệt + audit chắc (P5); mở cho người lạ + kết bạn là rủi ro cao
> nhất nên để cuối (P6); vận hành 24/7 + dashboard để cuối vì nó
> chỉ có ý nghĩa khi bot đã làm được nhiều việc (P7).

### P0. Nền đã có (không phải làm lại) — baseline lúc ~07:30 09/11

- Sidecar + listener + SQLite + Control API + cầu WS + adapter 5
  công cụ đọc + dashboard v2 + cron poll 2 phút + giọng native/Piper.
- Kiểm chứng: đã có ở file 11 + đo lại §0. P0 là điểm xuất phát,
  không cần duyệt lại.

### P1. Mở rộng adapter — đọc sâu + gửi có duyệt (nền tảng, làm trước)

**Mục tiêu:** adapter từ 5 công cụ đọc lên đủ đường đọc + gửi của
sidecar, nhưng gửi vẫn phải duyệt từng tin. Mọi phase sau dùng P1.

**Việc làm:**
1. Đọc lại §A2 (bản đồ hàm) + §A3 (cơ chế duyệt) + §A12 (chính sách DM).
2. Thêm công cụ ĐỌC vào adapter (theo thứ tự an toàn): lịch sử —
   **lưu ý §A2: `getGroupChatHistory` gọi live lỗi 2/2 lần
   (`ZcaApiError` phía Zalo/zca-js), nên P1 KHÔNG hứa đọc lịch sử
   live qua cầu; đường đang chạy được là lệnh cầu `history`
   (SQLite)** — tìm người (`findUser`,
   `findUserByUsername`), hồ sơ (`getUserInfo`, `fetchAccountInfo`),
   bạn bè (`getAllFriends`), nhóm live (`getGroupInfo`), sticker
   (`searchSticker`, `getStickersDetail`), lịch sử theo khoảng
   (`history_range`) + tìm trong lịch sử (`history_search` — đã có
   trong thiết kế v0 nhưng chưa mở, xem file 10 §5.5).
3. Thêm công cụ GỬI vào adapter, mỗi cái một lần duyệt riêng trong
   phase: gửi chữ (`sendMessage` qua `send` hoặc Control API),
   gửi thoại (`sendVoice` — đã có đường làm tay 06:27, đưa vào
   adapter), gửi sticker/link/file (`sendSticker`, `sendLink`,
   `uploadAttachment`), chuyển tiếp (`forwardMessage`), thu hồi tin
   mình gửi (`zalo_undo` — bạn đồng hành của gửi, để sửa sai),
   đang nhập/đã xem/phản ứng (`sendTypingEvent`, `sendSeenEvent`,
   `addReaction`).
4. Viết lại lớp bảo vệ trong adapter theo file 02 §3.3: kiểm UID
   người gửi (chỉ UID trong `ZALO_ALLOWED_USERS` được gửi), khoá
   phạm vi theo thread (không truyền thread_id của hội thoại khác),
   nhịp gửi của cầu (5 burst → 20/phút) + chống nhắn dồn, audit
   mỗi lần gửi (actor/thread/kết quả) vào `audit_log`.
5. Cập nhật `CONNECTOR.md` (xoá các dòng trạng thái cũ) + file 07
   (adapter v0 → v1) + file 10 §5.

**Kiểm chứng (V11):** `list-tools` trả đủ công cụ mới; gọi từng
công cụ đọc với tham số vô hại trên nhóm Tesst; gửi 1 tin chữ +
1 tin thoại qua ADAPTER (không qua Control API trực tiếp) vào
nhóm Tesst đúng nội dung đã duyệt, kiểm chứng trong lịch sử nhóm
+ audit; gọi công cụ gửi với UID không phải chủ → bị từ chối;
gọi gửi sang thread chưa duyệt → bị từ chối.

**Điều kiện duyệt riêng:** duyệt danh sách công cụ gửi được mở
(từng cái một); duyệt quy tắc "mỗi tin thật vẫn cần duyệt đúng
nội dung trước" áp dụng cho adapter (xem §A3 — nếu cơ chế duyệt
của Muse không chặn được từng lần gọi thì P1 chỉ mở công cụ đọc,
phần gửi giữ ở dashboard).

### P2. Trả lời trong phạm vi hẹp — Tesst + DM chủ nhân (giá trị thấy ngay, rủi ro thấp)

**Mục tiêu:** bot trả lời được (thay vì chỉ báo tin về), nhưng chỉ
trong 2 nơi đã duyệt: nhóm Tesst (khi được tag) + DM gửi tới chủ
nhân. Bắt đầu bằng duyệt tay, sau đó mới tự động có giới hạn.

**Việc làm:**
1. Đọc lại §A1 (độ trễ), §A10 (giới hạn thoại).
2. Bước 2a — **duyệt tay (làm trước):** cron poll báo tin về như
   hiện tại → Muse soạn câu trả lời → user duyệt đúng nội dung →
   gửi qua adapter P1 (chữ hoặc thoại). Đây chính là việc đã làm
   tay với Gia Bảo (06:59) và Thanh Hiếu (07:17–07:21), chỉ khác
   là đưa thành quy trình chuẩn trong file 09.
3. Bước 2b — **tự động có giới hạn (chỉ sau khi 2a chạy ổn + duyệt
   riêng):** cron poll chạy mỗi 1–2 phút; nếu tin khớp (tag trong
   Tesst hoặc DM tới chủ) thì Muse tự trả lời NGAY trong lượt cron
   đó, với giới hạn: chỉ trả lời bằng các công cụ tra cứu công khai
   (§C, P2) + kiến thức chung; không dùng công cụ chủ; không gửi
   file/video; mỗi tin chỉ trả lời 1 lần; nếu không chắc thì KHÔNG
   trả lời mà báo về cho user (thà im lặng còn hơn trả lời sai);
   tin thoại chỉ dùng khi user bật riêng (mặc định trả lời bằng chữ).
4. Thêm 7 công cụ tra cứu công khai để bot trả lời có nội dung:
   `zalo_web_search`, `zalo_web_read`, `zalo_academic_search`,
   `zalo_weather`, `zalo_exchange_rate`, `zalo_dictionary`,
   `zalo_species` + 3 công cụ tạo file kèm trả lời: `zalo_make_file`,
   `zalo_pdf`, `zalo_media` (tạo file rồi gửi — cần duyệt riêng
   vì tạo file tốn tài nguyên).
5. Quy tắc "chỉ trả lời khi được tag" trong nhóm
   (`ZALO_GROUP_REPLY_ONLY_TAGGED=true` đã có trong `.env`) +
   chống nhắn dồn (6 tin/15s → im 90s) + giới hạn: không trả lời
   tin của chính chủ nhân, không trả lời trong nhóm chưa duyệt.

**Kiểm chứng (V12):** 2a: 3 lượt tin thật (tag trong Tesst + DM)
đi đủ vòng poll → soạn → duyệt → gửi, đúng nội dung, đúng audit.
2b: bật tự động trong 1 ngày chỉ ở Tesst + DM, ghi lại mọi câu
trả lời tự động; 0 câu trả lời sai phạm vi, 0 câu trả lời lặp,
0 tin gửi nhầm nhóm; câu nào không chắc đã chuyển về cho user
thay vì tự trả lời.

**Điều kiện duyệt riêng:** 2a duyệt quy trình; 2b duyệt riêng
(tự động hay không, giờ nào được tự động, tin thoại tự động bật
hay tắt). Nếu user chưa quyết 2b thì P2 dừng ở 2a — vẫn có giá
trị (bot trả lời nhanh qua duyệt tay).

### P3. Hẹn giờ cho nhóm + nhắc việc + kho tài liệu (tính năng giữ chân)

**Mục tiêu:** thành viên nhóm tự nhờ bot hẹn giờ / nhắc việc như
repo gốc; bot có kho tài liệu + skill để trả lời khi job chạy.

**Việc làm:**
1. Đọc lại §A6 (giới hạn + quét prompt), §A2 (hàm reminder).
2. `zalo_group_cron` (create/list/remove): thành viên nhóm tạo
   việc hẹn giờ bằng câu lệnh trong nhóm; giới hạn giữ nguyên như
   gốc (tối đa 3 việc/người, 10 việc/nhóm, lặp tối đa 1 lần/ngày,
   prompt tối đa 1000 ký tự, tên tối đa 80 ký tự — đã đối chiếu
   code `tools.py:2900-2904`). Job chạy bằng cron của Muse, chỉ
   được dùng toolset `zalo_cron_member` (5 công cụ:
   `zalo_web_search`, `zalo_web_read`, `zalo_kb_list`,
   `zalo_kb_read`, `zalo_group_history`).
3. Nhắc việc: `zalo_create_reminder`, `zalo_list_reminders`,
   `zalo_remove_reminder` (qua hàm cầu `createReminder` /
   `getListReminder` / `removeReminder` + Control API
   `/control/reminders`).
4. Kho tài liệu + skill cho job chạy: `zalo_kb_list`,
   `zalo_kb_read` (kho tài liệu chỉ đọc — cần quyết kho này là
   gì bên Muse: thư mục tài liệu trong workspace? xem §A6),
   `zalo_skill_list`, `zalo_skill_read` (cho thành viên xem bot
   biết làm gì — cần quyết skill nào được lộ ra ngoài).
5. Quét prompt trước khi tạo job (tương đương `_scan_cron_prompt`
   của repo gốc): chặn lệnh ẩn, từ khoá đe doạ, prompt đòi dùng
   công cụ ngoài toolset cho phép. Prompt không qua quét thì không
   tạo job.

**Kiểm chứng (V13):** tạo 1 việc hẹn giờ test trong nhóm Tesst
(tạo/xem/xoá); job chạy đúng giờ, chỉ dùng 5 công cụ cron_member
(kiểm tra log: không gọi công cụ chủ); vượt giới hạn (người thứ
4 tạo việc thứ 4, nhóm thứ 11) bị từ chối đúng; prompt chứa lệnh
ẩn bị quét chặn; nhắc việc tạo/xem/xoá đúng trong 1 hội thoại.

**Điều kiện duyệt riêng:** duyệt giới hạn (giữ nguyên như gốc hay
đổi); duyệt kho tài liệu là gì + skill nào được lộ; duyệt quy tắc
quét prompt. Nếu chưa quyết kho tài liệu thì P3 làm hẹn giờ +
nhắc việc trước, kho tài liệu làm sau (ghi rõ phần nào xong).

### P4. Trí nhớ theo từng người + phong cách trả lời + chào mừng

**Mục tiêu:** bot nhớ từng người (ai là ai, đã hỏi gì) và trả lời
đúng giọng đã đặt, như `zalo_memory` + `zalo_reply_style` +
`zalo_group_welcome` của repo gốc.

**Việc làm:**
1. Đọc lại §A4 (nối `ghi-nho`), §A5 (phong cách).
2. Sổ người quen: `zalo_remember_person`, `zalo_recall_person`,
   `zalo_list_people`, `zalo_forget_person` — lưu theo mẫu
   `~/memory/people/*` (đã có file Gia Bảo) + trường UID/nguồn
   Zalo; chỉ chủ nhân được xem/xoá; người lạ không được nhớ mặc
   định (trừ khi chủ nhân bật).
3. Trí nhớ dài hạn của bot: `zalo_memory_remember`,
   `zalo_memory_forget` — tương đương `memory_store.py` của repo
   gốc (lưu vào trí nhớ dài hạn của Hermes); bên Muse lưu vào
   MEMORY.md / skill `ghi-nho` với nhãn "nhớ từ Zalo", có nguồn
   (ai nói, ở đâu, lúc nào).
4. Phong cách trả lời: `zalo_reply_style` — đặt giọng riêng cho
   Zalo (nếu §A5 kết luận làm được; nếu không thì bỏ công cụ này,
   ghi lý do).
5. Chào mừng thành viên mới: `zalo_group_welcome` — bot chào khi
   có người mới vào nhóm đã duyệt (chỉ nhóm đã duyệt, nội dung chào
   do chủ nhân đặt trước, không tự bịa).

**Kiểm chứng (V14):** nhớ 1 người test (lưu → tra lại đúng →
quên → tra lại không còn); trí nhớ có nguồn rõ ràng; người lạ
không bị nhớ mặc định; style đổi thì câu trả lời mẫu đổi giọng
(nếu làm); thành viên mới vào nhóm Tesst nhận đúng câu chào đã đặt.

**Điều kiện duyệt riêng:** duyệt "nhớ cái gì, không nhớ cái gì"
(riêng tư?); duyệt ai được xem/xoá trí nhớ về người khác; duyệt
nội dung câu chào. Nếu user chưa quyết về riêng tư thì P4 chỉ làm
phần nhớ cho CHỦ NHÂN dùng (bot nhớ để trả lời chủ tốt hơn),
không nhớ về người lạ.

### P5. Quản trị nhóm / bình chọn / ghi chú (thao tác nguy hiểm — làm sau khi duyệt + audit chắc)

**Mục tiêu:** chủ nhân quản trị được nhóm qua bot như repo gốc,
với xác nhận thao tác nguy hiểm như `ZALO_CONFIRM_DANGEROUS`
(mã 6 ký tự) hoặc thẻ duyệt của Muse.

**Việc làm:**
1. Đọc lại §A2 (bản đồ hàm quản trị), §A3 (cơ chế duyệt).
2. Bình chọn + ghi chú (rủi ro thấp trong nhóm này, làm trước):
   `zalo_create_poll`, `zalo_poll_detail`, `zalo_lock_poll`,
   `zalo_vote_poll`, `zalo_add_poll_options`, `zalo_create_note`.
3. Quản lý hội thoại: `zalo_pin_conversation`, `zalo_mute`.
4. Quản trị nhóm (rủi ro cao, làm sau, từng cái duyệt riêng):
   `zalo_rename_group`, `zalo_group_member_change` (thêm/xoá
   thành viên), `zalo_group_deputy` (phó nhóm),
   `zalo_pending_members`, `zalo_review_member` (duyệt người xin
   vào), `zalo_create_group`, `zalo_invite_to_groups`,
   `zalo_group_link`, `zalo_join_group_link` (link mời vào nhóm).
5. Hồ sơ tài khoản bot: `zalo_set_bio`, `zalo_set_active_status`
   (đổi tiểu sử/trạng thái của chính tài khoản bot — chỉ chủ nhân).
6. Mọi công cụ trong P5 đều nằm trong danh sách "nguy hiểm"
   của repo gốc (`DANGEROUS_TOOL_NAMES` trong `tools.py`) trừ
   poll/note — nên mọi lần gọi đều cần xác nhận (mã 6 ký tự hoặc
   thẻ duyệt) + ghi audit đầy đủ.

**Kiểm chứng (V15):** tạo 1 poll test trong nhóm Tesst (tạo/xem/
bỏ phiếu/khoá); ghi chú tạo/xem đúng; đổi tên nhóm Tesst rồi đổi
lại (có duyệt + có audit); thêm/xoá thành viên test (chỉ sau
duyệt riêng); gọi quản trị bằng UID không phải chủ → bị từ chối;
gọi không có mã xác nhận → bị từ chối (không làm gì cả).

**Điều kiện duyệt riêng:** duyệt từng nhóm con (poll/note trước,
quản trị nhóm sau); duyệt cơ chế xác nhận (mã 6 ký tự hay thẻ
duyệt); duyệt "đổi tên nhóm thật" có cho phép không (đây là thao
tác đổi dữ liệu thật của người khác trong nhóm).

### P6. Mở cho người lạ + kết bạn + video (rủi ro cao nhất — để cuối)

**Mục tiêu:** người lạ trong nhóm dùng được bot (31 công cụ công
khai) như repo gốc, và bật kết bạn nếu user muốn. Đây là phase
nguy hiểm nhất vì bề mặt mở ra ngoài.

**Việc làm:**
1. Đọc lại §A9 (bề mặt + chi phí), §A11 (kết bạn), §A12 (DM).
2. Mở công cụ công khai theo danh sách chốt ở §A9 (mặc định:
   CHỈ mở các công cụ đã làm ở P1–P5; công cụ nào trong §A9 bị
   cấm thì không mở). Người lạ chỉ tác động đúng hội thoại họ
   đang ở (khoá phạm vi thread), chỉ được công cụ public, không
   terminal/không đọc file/không browser.
3. Kết bạn (chỉ sau duyệt riêng + có tài khoản phụ để thử —
   xem §A11): `zalo_send_friend_request`,
   `zalo_accept_friend_request`, `zalo_friend_group` (lập nhóm
   từ lời mời, hết hạn 30 ngày). Bật `ZALO_FRIEND_TOOLS` trong
   `.env` (hiện không có khoá này = đang tắt). Người lạ tự gửi
   lời mời thì bot không đồng ý, chỉ nhắn riêng báo chủ nhân
   (tối đa 1 lần/12 giờ, như repo gốc).
4. Video (nặng, làm cuối trong P6): `zalo_video_info`,
   `zalo_video_download`, `zalo_video_ghep`, `zalo_video_edit`
   + `zalo_studio` (xưởng tạo sản phẩm: slides/docs/exams/video/
   ảnh — cần duyệt riêng vì nặng và tốn tài nguyên). Cần quyết
   yt-dlp có sẵn không, lưu video ở đâu, giới hạn dung lượng.
5. Giới hạn chống lạm dụng cho người lạ: theo người/theo nhóm/
   theo ngày (đề xuất: mỗi người lạ tối đa 10 lần gọi/ngày, mỗi
   nhóm tối đa 50 lần/ngày — chốt ở duyệt P6); vượt thì bot im
   lặng + báo chủ nhân.

**Kiểm chứng (V16):** người lạ (tài khoản test) gọi 1 công cụ
public trong nhóm Tesst → trả lời đúng, chỉ trong thread đó;
gọi công cụ chủ → bị từ chối; vượt giới hạn ngày → bị chặn;
kết bạn: gửi 1 lời mời test (sau duyệt) → đúng 1 lần, không
gửi hàng loạt; video: lấy info 1 video test (chưa tải) đúng.

**Điều kiện duyệt riêng:** duyệt danh sách công cụ public được
mở (từng cái); duyệt giới hạn chống lạm dụng; duyệt bật kết bạn
hay không (mặc định KHÔNG bật); duyệt tài khoản thử (phụ hay
cá nhân — nếu không có tài khoản phụ thì phần kết bạn DỪNG).
Nếu user chưa quyết mở cho người lạ thì P6 dừng hẳn — bot vẫn
chỉ phục vụ chủ nhân + nhóm đã duyệt (P1–P5 vẫn có giá trị đầy đủ).

### P7. Dashboard nâng cấp + tự chạy lại 24/7 (vận hành — làm cuối)

**Mục tiêu:** dashboard tương đương dashboard gốc + bot tự sống
lại khi VM thay mới.

**Việc làm:**
1. Đọc lại §A7 (dashboard), §A8 (24/7).
2. Dashboard: insight nhóm bằng AI (ai nhắn nhiều, bot trả lời
   bao nhiêu, tóm tắt chủ đề — tính từ kho SQLite), sức khoẻ máy
   24h, cảnh báo Telegram (cần bot token + chat ID — user cấp),
   skill chuyên môn (soạn đề/giáo án — chỉ làm nếu user cần),
   "cập nhật một chạm" (tương đương bên Muse: KHÔNG tự sửa code
   repo — chỉ báo có bản mới, user duyệt rồi mới cập nhật).
   Giữ nguyên quy tắc: không bịa "active gần nhất" (sidecar
   không có mốc này).
3. Tự chạy lại: chọn cơ chế theo §A8 (systemd user unit hoặc
   cron watchdog kiểm tra `/api/health` mỗi phút). Log rõ ràng.
   Kiểm tra: VM thay mới thì cái gì tự về, cái gì làm tay.
4. Ghi chú vận hành: ai restart khi nào, log ở đâu, cách dừng
   hẳn (rollback file 09 §3 vẫn đúng).

**Kiểm chứng (V17):** dashboard hiện đủ insight mới (số liệu
đúng với kho SQLite); cảnh báo Telegram test 1 lần tới đúng chat;
dừng sidecar tay → watchdog khởi động lại trong 1 phút (hoặc
systemd restart); VM thay mới (nếu xảy ra trong lúc thử) → ghi
lại cái gì tự về, cái gì làm tay.

**Điều kiện duyệt riêng:** duyệt cảnh báo Telegram (cấp token/
chat ID hay không); duyệt cơ chế tự chạy lại (systemd hay cron
watchdog); duyệt "cập nhật một chạm" chỉ báo, không tự sửa code.
Nếu user chưa duyệt 24/7 thì sidecar vẫn chạy tay như hiện tại
— bot vẫn dùng được, chỉ cần khởi động lại tay khi VM thay mới.

### Thứ tự tóm tắt + phụ thuộc

| Phase | Làm gì | Phụ thuộc | Rủi ro chính |
|---|---|---|---|
| P1 | Adapter: đọc sâu + gửi có duyệt | §A2, §A3, §A12 | Gửi nhầm (giảm bằng duyệt từng tin + khoá thread) |
| P2 | Trả lời hẹp (Tesst + DM), duyệt tay → tự động giới hạn | P1; §A1, §A10 | Trả lời sai / nhầm phạm vi |
| P3 | Hẹn giờ nhóm + nhắc việc + kho tài liệu | P1, P2 (công cụ tra cứu); §A6 | Job của người lạ chạy lặp, prompt chứa lệnh ẩn |
| P4 | Trí nhớ từng người + phong cách + chào mừng | P1; §A4, §A5 | Lộ/nhớ sai thông tin riêng tư |
| P5 | Quản trị nhóm / poll / note | P1; §A2, §A3 | Đổi dữ liệu thật của nhóm |
| P6 | Mở cho người lạ + kết bạn + video | P1–P5; §A9, §A11, §A12 | Người lạ lạm dụng, khoá tài khoản |
| P7 | Dashboard + 24/7 | §A7, §A8 | Token Telegram lộ, tự chạy lại lỗi vòng lặp |

**Không làm trong kế hoạch này:** 6 công cụ Facebook qua Zalo
(đã có connector riêng); đổi model theo lệnh chat; cài Hermes.
Mỗi việc đó là quyết định riêng, ngoài kế hoạch này.

---

## §C. Bảng đối chiếu đủ 73 công cụ của repo gốc

> Nguồn: bảng đăng ký `TOOLS` trong `hermes-plugin/zalo_tools/tools.py`
> (dòng 3384–4354), đếm lại bằng script lúc viết file này: 41 chủ nhân
> (OWNER) + 31 công khai (PUBLIC) + 1 chỉ-dùng-cho-cron (CRON) = 73.
> Nhóm gốc là chú thích `# --- Nhóm ... ---` trong code.
>
> Trạng thái hiện tại — "Có (một phần)" nghĩa là adapter v0 đã có
> công cụ tương đương nhưng chưa đủ (đọc qua SQLite hoặc Control API,
> chưa đọc live qua cầu); "Có bằng tay" nghĩa là đã làm tay 1 lần
> qua Control API/cầu nối, chưa có trong adapter; "Chưa" nghĩa là
> chưa có đường nào gọi từ Muse.

### C1. Fanpage Facebook — KHÔNG LÀM (đã có connector Facebook riêng)

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_fb_pages` | Fanpage Facebook | OWNER | Chưa | Không làm | Đăng/đọc nhầm Page |
| `zalo_fb_posts` | Fanpage Facebook | OWNER | Chưa | Không làm | Lộ bài Page chưa đăng |
| `zalo_fb_comments` | Fanpage Facebook | OWNER | Chưa | Không làm | Lộ bình luận riêng tư |
| `zalo_fb_draft` | Fanpage Facebook | OWNER | Chưa | Không làm | Soạn nhầm nội dung đăng |
| `zalo_fb_check` | Fanpage Facebook | OWNER | Chưa | Không làm | — |
| `zalo_fb_publish` | Fanpage Facebook | OWNER | Chưa | Không làm | Đăng nhầm lên Page thật, công khai |

### C2. Hẹn giờ của nhóm

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_group_cron` | Việc hẹn giờ của nhóm | PUBLIC | Chưa | P3 | Job lặp của người lạ; prompt chứa lệnh ẩn |

### C3. Gửi nội dung

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_send_file` | Gửi nội dung | PUBLIC | Chưa | P1 | Gửi nhầm file/nhầm người |
| `zalo_make_file` | Gửi nội dung | PUBLIC | Chưa | P2 | Tốn tài nguyên tạo file; gửi nhầm |
| `zalo_pdf` | Gửi nội dung | PUBLIC | Chưa | P2 | Tốn tài nguyên; file sai nội dung |
| `zalo_studio` | Gửi nội dung | PUBLIC | Chưa | P6 | Nặng máy (slides/docs/video); tốn tài nguyên |
| `zalo_media` | Gửi nội dung | PUBLIC | Chưa | P2 | Gửi nhầm ảnh/media |
| `zalo_send_voice` | Gửi nội dung | PUBLIC | Có bằng tay | P1 | Gửi nhầm; thoại sai nội dung đã duyệt |
| `zalo_send_sticker` | Gửi nội dung | PUBLIC | Chưa | P1 | Gửi nhầm nhóm |
| `zalo_send_link` | Gửi nội dung | PUBLIC | Chưa | P1 | Gửi link độc hại nhầm |
| `zalo_forward` | Gửi nội dung | OWNER | Chưa | P1 | Chuyển tiếp tin riêng tư nhầm nhóm |

### C4. Đọc ngữ cảnh

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_read_history` | Đọc ngữ cảnh | OWNER | Có (một phần) | P1 | Lộ lịch sử hội thoại |
| `zalo_group_history` | Đọc ngữ cảnh | CRON | Có (một phần) | P1 | Lộ lịch sử nhóm (job cron đọc) |
| `zalo_list_groups` | Đọc ngữ cảnh | OWNER | Có (một phần) | P1 | Lộ danh sách 609 nhóm |
| `zalo_group_welcome` | Đọc ngữ cảnh | OWNER | Chưa | P4 | Chào sai người/nhóm chưa duyệt |
| `zalo_friend_group` | Đọc ngữ cảnh | OWNER | Chưa | P6 | Lập nhóm từ lời mời sai người |
| `zalo_thread_history` | Đọc ngữ cảnh | PUBLIC | Có (một phần) | P1 | Lộ lịch sử hội thoại |
| `zalo_reply_style` | Đọc ngữ cảnh | OWNER | Chưa | P4 | Giọng sai kênh (rủi ro thấp) |
| `zalo_memory_remember` | Đọc ngữ cảnh | OWNER | Chưa | P4 | Nhớ sai/lộ thông tin riêng tư |
| `zalo_memory_forget` | Đọc ngữ cảnh | OWNER | Chưa | P4 | Xoá nhầm trí nhớ |
| `zalo_group_members` | Đọc ngữ cảnh | PUBLIC | Có (một phần) | P1 | Lộ danh sách thành viên nhóm |
| `zalo_find_user` | Đọc ngữ cảnh | OWNER | Chưa | P1 | Tìm lộ thông tin người khác |
| `zalo_user_info` | Đọc ngữ cảnh | OWNER | Chưa | P1 | Lộ hồ sơ người khác |
| `zalo_list_friends` | Đọc ngữ cảnh | OWNER | Chưa | P1 | Lộ danh sách 1.354 bạn bè |
| `zalo_send_friend_request` | Đọc ngữ cảnh | OWNER | Chưa | P6 | Khoá tính năng kết bạn |
| `zalo_accept_friend_request` | Đọc ngữ cảnh | OWNER | Chưa | P6 | Đồng ý nhầm người lạ |

### C5. Tính năng riêng của Zalo

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_create_poll` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Spam bình chọn trong nhóm |
| `zalo_poll_detail` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Lộ kết quả bình chọn |
| `zalo_lock_poll` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Khoá nhầm bình chọn đang chạy |
| `zalo_vote_poll` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Bỏ phiếu sai ý chủ nhân |
| `zalo_add_poll_options` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Thêm lựa chọn sai |
| `zalo_create_note` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Ghi chú sai nhóm |
| `zalo_create_reminder` | Tính năng riêng của Zalo | PUBLIC | Chưa | P3 | Nhắc sai giờ/người |
| `zalo_list_reminders` | Tính năng riêng của Zalo | PUBLIC | Chưa | P3 | Lộ nhắc hẹn riêng tư |
| `zalo_remove_reminder` | Tính năng riêng của Zalo | PUBLIC | Chưa | P3 | Xoá nhầm nhắc hẹn |
| `zalo_pin_conversation` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Ghim/bỏ ghim nhầm hội thoại |
| `zalo_mute` | Tính năng riêng của Zalo | OWNER | Chưa | P5 | Tắt tiếng nhầm hội thoại |

### C6. Sửa sai & quản trị

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_undo` | Sửa sai & quản trị | OWNER | Chưa | P1 | Thu hồi nhầm tin |
| `zalo_rename_group` | Sửa sai & quản trị | OWNER | Chưa | P5 | Đổi tên nhóm thật của người khác |
| `zalo_group_member_change` | Sửa sai & quản trị | OWNER | Chưa | P5 | Thêm/xoá người thật khỏi nhóm |
| `zalo_group_deputy` | Sửa sai & quản trị | OWNER | Chưa | P5 | Đổi phó nhóm thật |
| `zalo_pending_members` | Sửa sai & quản trị | OWNER | Chưa | P5 | Lộ danh sách người xin vào |
| `zalo_review_member` | Sửa sai & quản trị | OWNER | Chưa | P5 | Duyệt/từ chối nhầm người xin vào |

### C7. Lập nhóm & lời mời

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_create_group` | Lập nhóm & lời mời | OWNER | Chưa | P5 | Tạo nhóm thật nhầm người |
| `zalo_invite_to_groups` | Lập nhóm & lời mời | OWNER | Chưa | P5 | Mời nhầm người vào nhóm |
| `zalo_group_link` | Lập nhóm & lời mời | OWNER | Chưa | P5 | Bật/tắt link mời nhầm (người lạ vào được) |
| `zalo_join_group_link` | Lập nhóm & lời mời | OWNER | Chưa | P5 | Vào nhóm lạ bằng link |

### C8. Hồ sơ tài khoản bot

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_set_bio` | Hồ sơ tài khoản bot | OWNER | Chưa | P5 | Đổi tiểu sử tài khoản cá nhân |
| `zalo_set_active_status` | Hồ sơ tài khoản bot | OWNER | Chưa | P5 | Đổi trạng thái tài khoản cá nhân |

### C9. Kho tài liệu tư vấn

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_kb_list` | Kho tài liệu tư vấn | PUBLIC | Chưa | P3 | Lộ danh sách tài liệu nội bộ |
| `zalo_kb_read` | Kho tài liệu tư vấn | PUBLIC | Chưa | P3 | Lộ nội dung tài liệu nội bộ |
| `zalo_skill_list` | Kho tài liệu tư vấn | PUBLIC | Chưa | P3 | Lộ skill/hướng dẫn nội bộ |
| `zalo_skill_read` | Kho tài liệu tư vấn | PUBLIC | Chưa | P3 | Lộ nội dung skill nội bộ |

### C10. Tra cứu Internet

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_web_search` | Tra cứu Internet | PUBLIC | Chưa | P2 | Người lạ lạm dụng tra cứu; trả lời sai nguồn |
| `zalo_web_read` | Tra cứu Internet | PUBLIC | Chưa | P2 | Đọc nhầm trang; lộ URL riêng tư |
| `zalo_academic_search` | Tra cứu Internet | PUBLIC | Chưa | P2 | Trả lời sai nguồn học thuật |
| `zalo_weather` | Tra cứu Internet | PUBLIC | Chưa | P2 | Rủi ro thấp |
| `zalo_exchange_rate` | Tra cứu Internet | PUBLIC | Chưa | P2 | Tỷ giá sai thời điểm |
| `zalo_dictionary` | Tra cứu Internet | PUBLIC | Chưa | P2 | Rủi ro thấp |
| `zalo_species` | Tra cứu Internet | PUBLIC | Chưa | P2 | Rủi ro thấp |
| `zalo_video_info` | Tra cứu Internet | PUBLIC | Chưa | P6 | Lộ video riêng tư |
| `zalo_video_ghep` | Tra cứu Internet | PUBLIC | Chưa | P6 | Nặng máy; bản quyền |
| `zalo_video_edit` | Tra cứu Internet | PUBLIC | Chưa | P6 | Nặng máy; bản quyền |
| `zalo_video_download` | Tra cứu Internet | PUBLIC | Chưa | P6 | Nặng máy; dung lượng; bản quyền |

### C11. Sổ hồ sơ người quen

| Công cụ | Nhóm gốc | Toolset | Hiện tại | Phase | Rủi ro chính |
|---|---|---|---|---|---|
| `zalo_remember_person` | Sổ hồ sơ người quen | PUBLIC | Chưa | P4 | Nhớ sai thông tin về người khác |
| `zalo_recall_person` | Sổ hồ sơ người quen | PUBLIC | Chưa | P4 | Lộ hồ sơ người quen cho người khác |
| `zalo_list_people` | Sổ hồ sơ người quen | OWNER | Chưa | P4 | Lộ danh sách người quen |
| `zalo_forget_person` | Sổ hồ sơ người quen | OWNER | Chưa | P4 | Xoá nhầm hồ sơ người quen |

**Đếm lại:** C1: 6 (không làm) + C2: 1 + C3: 9 + C4: 15 + C5: 11 +
C6: 6 + C7: 4 + C8: 2 + C9: 4 + C10: 11 + C11: 4 = **73 công cụ**,
khớp bảng đăng ký trong code.

**Ghi chú về toolset trong §C:** "PUBLIC" trong code của repo gốc
nghĩa là công cụ đó NẰM TRONG toolset công khai (người ngoài được
thấy), nhưng rào chắn thật là kiểm tra UID lúc gọi (`_owner_only`
trong `tools.py`) — chia toolset chỉ giấu khỏi danh sách. Khi làm
P6 phải kiểm tra lại từng công cụ: không phải cứ PUBLIC là người lạ
được gọi (ví dụ `zalo_send_file` là PUBLIC nhưng gửi file thì vẫn
phải qua duyệt + giới hạn).

---

## §D. Câu hỏi cần user quyết trước khi chạy từng phase

> Nếu user chưa quyết thì phase đó DỪNG ở chỗ ghi rõ dưới đây —
> không tự quyết thay, không chạy tiếp.

### D0. Trước mọi phase — tài khoản bot: cá nhân hay phụ?

- **Câu hỏi:** Tiếp tục dùng tài khoản CÁ NHÂN Tuấn Phong, hay
  chuyển sang tài khoản Zalo PHỤ trước khi nâng cấp?
- **Vì sao quan trọng:** Hiện dùng tài khoản cá nhân (user chọn
  00:59 09/11, ngược khuyến nghị). Càng mở rộng (P5 quản trị nhóm,
  P6 người lạ + kết bạn) thì nguy cơ khoá tài khoản cá nhân càng
  cao. Tài khoản phụ thì mất tài khoản phụ cũng không mất tài
  khoản chính, và tab chat.zalo.me cá nhân không xung đột với
  sidecar.
- **Nếu chưa quyết:** P1–P4 làm được với tài khoản cá nhân (chỉ
  đọc + gửi có duyệt trong phạm vi hẹp). **P5 phần quản trị nhóm
  và toàn bộ P6 phần kết bạn DỪNG** cho tới khi có tài khoản phụ
  hoặc user chấp nhận rủi ro bằng văn bản (ghi rõ vào plan).
- **Cần user trả lời:** (a) chuyển sang tài khoản phụ ngay, (b)
  giữ tài khoản cá nhân và chấp nhận rủi ro, hay (c) giữ cá nhân
  cho P1–P4, chuyển phụ trước P5/P6.

### D1. Cho P1 — gửi qua adapter duyệt như thế nào?

- Mỗi tin gửi qua adapter có cần user duyệt đúng nội dung trước
  không (như quy tắc đứng hiện tại), hay chủ nhân được gửi thẳng?
- Gửi thoại tự động có bật không, hay chỉ gửi chữ (thoại cần duyệt
  riêng từng lần)?
- **Nếu chưa quyết:** P1 chỉ mở công cụ ĐỌC; phần gửi giữ ở
  dashboard (người bấm tay) như hiện tại.

### D2. Cho P2 — bot tự trả lời hay chỉ duyệt tay?

- (a) Chỉ duyệt tay (cron báo tin → Muse soạn → user duyệt →
  gửi), hay (b) cho tự động trả lời trong Tesst + DM với giới hạn?
- Tự động thì giờ nào được tự động (cả ngày hay chỉ giờ user
  rảnh)? Tin thoại tự động bật hay tắt? Câu nào không chắc thì
  im lặng báo về hay trả lời thử?
- **Nếu chưa quyết:** P2 dừng ở bước 2a (duyệt tay) — vẫn có giá trị.

### D3. Cho P3 — ai được hẹn giờ, giới hạn nào?

- Giữ nguyên giới hạn gốc (3 việc/người, 10 việc/nhóm, lặp tối đa
  1 lần/ngày) hay đổi?
- Kho tài liệu cho job chạy là gì (thư mục nào trong workspace)?
  Skill nào được lộ ra cho thành viên nhóm xem?
- **Nếu chưa quyết kho tài liệu:** P3 làm hẹn giờ + nhắc việc
  trước, kho tài liệu + skill làm sau.

### D4. Cho P4 — nhớ gì về từng người?

- Bot được nhớ những gì về người nhắn Zalo (tên, sở thích, đã hỏi
  gì)? Có nhớ người lạ không, hay chỉ nhớ người chủ nhân quen?
- Ai được xem/xoá trí nhớ về một người? User xoá bằng cách nào?
- Nội dung câu chào thành viên mới là gì, chào ở nhóm nào?
- **Nếu chưa quyết về riêng tư:** P4 chỉ nhớ để phục vụ CHỦ NHÂN
  (bot nhớ để trả lời chủ tốt hơn), không nhớ về người lạ.

### D5. Cho P5 — thao tác nguy hiểm nào được phép?

- Đổi tên nhóm thật, thêm/xoá thành viên, duyệt người xin vào:
  cho phép không? Xác nhận bằng mã 6 ký tự (như repo gốc) hay
  thẻ duyệt của Muse?
- Đổi tiểu sử/trạng thái tài khoản bot có cho phép không?
- **Nếu chưa quyết:** P5 chỉ làm poll + ghi chú (rủi ro thấp);
  phần quản trị nhóm DỪNG.

### D6. Cho P6 — mở cho người lạ không, kết bạn không?

- Mở công cụ public nào cho người lạ (duyệt từng cái theo §C)?
  Giới hạn chống lạm dụng là bao nhiêu (đề xuất: 10 lần/người/
  ngày, 50 lần/nhóm/ngày)?
- Bật kết bạn (`ZALO_FRIEND_TOOLS`) không? Thử bằng tài khoản
  nào (phụ hay cá nhân)?
- Video (tải/ghép/sửa) có làm không, lưu ở đâu, giới hạn dung
  lượng bao nhiêu?
- **Nếu chưa quyết:** P6 dừng hẳn. Bot vẫn chỉ phục vụ chủ nhân
  + nhóm đã duyệt (P1–P5 vẫn đầy đủ giá trị).

### D7. Cho P7 — 24/7 và Telegram?

- Có cho sidecar tự chạy lại không (systemd hay cron watchdog)?
- Cảnh báo Telegram: cấp bot token + chat ID không? (Token là
  secret — cấp qua kênh an toàn, không ghi vào file này.)
- Dashboard có chia sẻ công khai không, hay chỉ user mở?
- **Nếu chưa quyết:** sidecar vẫn chạy tay như hiện tại; dashboard
  vẫn chỉ user mở.

### D8. Ưu tiên phase nào trước?

- Thứ tự đề xuất ở §B là P1 → P2 → P3 → P4 → P5 → P6 → P7.
  User có muốn đổi thứ tự không (ví dụ: cần hẹn giờ ngay thì làm
  P3 trước P2; cần 24/7 ngay thì làm P7 trước)?
- **Nếu chưa quyết:** làm theo thứ tự đề xuất.

---

## §E. Quy tắc an toàn + checkpoint + rủi ro lớn nhất

### E1. Quy tắc an toàn giữ nguyên từ run này (không đổi)

- Không bao giờ ghi secret vào file/chat: bridge token, phiên
  đăng nhập (`data/session.json`), ID giọng nói, OTP, mật khẩu.
  Chỉ ghi TÊN khoá cấu hình.
- Mọi tin thật cần duyệt đúng nhóm + đúng nội dung trước khi gửi
  (trừ khi P2 bước 2b được duyệt riêng với giới hạn rõ ràng).
- Không kết bạn / tạo nhóm / đổi tên nhóm thật khi chưa duyệt
  riêng từng việc.
- Không commit/push repo khi chưa được yêu cầu rõ ràng; không
  copy `data/`, `.env`, logs, databases, `node_modules/` đi đâu.
- Adapter không bao giờ tự trả lời câu hỏi ngược của server
  trong lúc gọi (lệnh lỗi, người quyết định) — giữ nguyên ở mọi
  phase.
- Mọi công cụ mới vào adapter đều qua allowlist từng cái (như
  `client.py` đang chặn 5 tên); không mở "invoke chung" cho
  phép gọi hàm tuỳ ý.

### E2. Checkpoint của run (áp dụng cho cả kế hoạch này)

1. **Grill** — hỏi và trả lời các câu §D (ít nhất 2 vòng + xác
   nhận, theo quy tắc đứng của run).
2. **Duyệt Plan** — file kế hoạch này + plan từng phase được duyệt
   thì phase đó mới chạy. Đầu plan phải có dòng
   `Approved: <thời gian> — qua <kênh duyệt>`.
3. **Duyệt từng phase** — mỗi phase có check riêng (V11–V17 ở
   §B); xong phase nào ghi vào `checks.md` + `progress.md` rồi
   mới sang phase sau.
4. **Duyệt gói cuối** — handover kết luận + khuyến nghị (Phase 6
   gốc của run). Duyệt gói KHÔNG phải duyệt các việc ngoài gói:
   cài Hermes, gửi tin ngoài phạm vi đã duyệt, bật kết bạn,
   chi tiền — mỗi việc cần duyệt riêng.

### E3. Rủi ro lớn nhất + cách giảm

**Rủi ro lớn nhất: dùng thư viện không chính thức (zca-js) trên
tài khoản CÁ NHÂN.** Zalo không phát hành API bot cho tài khoản
cá nhân; zca-js giả làm trình duyệt. Zalo có thể khoá tài khoản
hoặc khoá tính năng bất cứ lúc nào — nhất là khi gửi hàng loạt,
kết bạn hàng loạt, hoặc hoạt động giống bot (trả lời nhanh, đều,
nhiều nhóm cùng lúc). Tài khoản đang dùng là tài khoản cá nhân
của user — khoá thì mất luôn tài khoản chính, không chỉ mất bot.

Cách giảm (xếp theo mức hiệu quả):
1. **Chuyển sang tài khoản Zalo phụ** trước P5/P6 (xem §D0) —
   biện pháp mạnh nhất, đã khuyến nghị từ file 02.
2. **Giữ nhịp gửi chậm:** token bucket 5 burst → 20 tin/phút
   (sidecar) + chống nhắn dồn 6 tin/15s → im 90s (cả sidecar
   lẫn poll) — không tắt, không nới khi chưa có lý do.
3. **Mở rộng từ từ, nhóm hẹp trước:** mọi tính năng mới thử ở
   nhóm Tesst trước (1 nhóm, 3 người), chạy ổn 1 ngày mới mở
   thêm nhóm; P6 (người lạ) làm cuối cùng.
4. **Duyệt tay trước, tự động sau:** P2 bước 2a trước 2b; P1 gửi
   có duyệt từng tin; P5 thao tác nguy hiểm có xác nhận.
5. **Audit đầy đủ:** mọi lần gửi/quản trị ghi vào `audit_log`
   (actor/thread/kết quả) để tra cứu khi có sự cố; kiểm tra
   audit mỗi tuần trong P7.
6. **Công tắc dừng khẩn (kill switch):** dừng sidecar + dừng
   cron `zalo-inbox-poll` + đăng xuất trong dashboard là bot
   dừng hẳn (rollback file 09 §3). Mọi phase phải ghi rõ cách
   dừng của phase đó.
7. **Không lưu secret lung tung:** phiên đăng nhập chỉ ở
   `data/session.json` trên VM; token chỉ trong `.env` (0600)
   và tiến trình server; không đưa vào file ideas/chat.

**Rủi ro thứ hai: Muse trả lời sai / lộ thông tin.** Bot trả lời
tự động có thể nói sai sự thật, lộ lịch sử hội thoại của người
này cho người khác, hoặc bị người lạ "dụ" nói ra thông tin
riêng (prompt injection qua tin nhắn Zalo). Cách giảm: P2 chỉ
trả lời khi chắc, không chắc thì im lặng báo về; khoá phạm vi
theo thread (người ngoài chỉ tác động đúng hội thoại họ đang ở);
không bao giờ đọc lịch sử nhóm này trả lời cho nhóm khác; quét
prompt khi tạo job hẹn giờ (P3).

**Rủi ro thứ ba: VM thay mới làm chết bot.** Đã xảy ra 2 lần
(04:40 và 07:11 09/11). Cách giảm: P7 (tự chạy lại) + ghi rõ
"VM thay mới thì làm gì" trong tài liệu vận hành; cron của Muse
sống qua VM thay mới (đã kiểm chứng: cron vẫn chạy sau lần thay
04:40) nên chiều tin về ít nhất vẫn báo được sidecar dừng.

---

## Nguồn và cách đo (để kiểm tra lại)

- Tài liệu run: file 01–11, `plan.md`, `checks.md`,
  `progress.md` trong
  `~/workspace/ideas/2anh-zalo-bot-deploy-va-tich-hop-museai/`
  (đặc biệt file 02 bản đồ kiến trúc, file 10 tài liệu tools đầy
  đủ, file 11 đối chiếu Hermes→MuseAI).
- Code repo (`~/workspace/tools/repos/2anh-zalo-bot/`, commit
  `9ab55105`, v2.66.1): `hermes-plugin/zalo_tools/tools.py`
  (bảng `TOOLS` dòng 3384–4354 — đếm lại bằng script lúc viết
  file này: 73 công cụ, 41 OWNER + 31 PUBLIC + 1 CRON;
  `DANGEROUS_TOOL_NAMES` 15 công cụ (sửa theo §A file 13: đếm lại trực tiếp dòng 4357–4363, gồm cả `zalo_undo`; bản đầu ghi 14 là sai); giới hạn hẹn giờ
  `GROUP_CRON_*` dòng 2900–2904; `CRON_MEMBER_TOOLS` 5 công cụ),
  `hermes-bridge.js` (danh sách trắng `ALLOWED_METHODS` 48 hàm +
  `FRIEND_METHODS` 2 hàm), `control-api.js` (24 đường),
  `bot-handler.js` (không có não dự phòng — đã bỏ), `dm-rules.js`
  (chính sách DM), `hermes-plugin/zalo_tools/people.py` +
  `memory_store.py` (sổ người quen + trí nhớ dài hạn),
  `dashboard/` (dashboard gốc).
- Trạng thái live đo bằng lệnh thật lúc ~07:30 09/11/2026:
  `curl 127.0.0.1:3872/api/health` (logged-in, listener
  connected, kho 67 tin, cầu 0 client), `curl …/api/status`
  (logged-in, `hermesAttached: false`), `sqlite3 … mode=ro`
  (67 tin / 6 audit / 8 cuộc trò chuyện),
  `client.py list-tools` (đúng 5 công cụ đọc).
- Tài liệu MuseAI cần đọc khi làm §A: `~/docs/scheduling-and-
  watching.md` (cron + hook), skill `ghi-nho` (`SKILL.md`),
  skill `custom-connector-setup`, tài liệu cron/hook trong
  namespace tương ứng.
- Không gửi tin, không kết bạn/tạo nhóm/đổi tên, không đổi cron,
  không commit/push, không sửa file nào khác trong lúc viết file
  này. Quét secret sau khi viết: xem báo cáo cho parent.

*Hết file 12.*
