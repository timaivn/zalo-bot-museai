# 08 — Lỗi đã gặp và cách khắc phục

Tài liệu này ghi lại các lỗi thật đã xảy ra với hệ thống Zalo sidecar
trên VM MuseAI, kèm bằng chứng trong log và cách đã xử lý. Tài liệu ghi
lại lỗi đã gặp, **không phải hướng dẫn sửa code**. Muốn xử lý nhanh một
sự cố đang diễn ra, đọc file `04-xu-ly-su-co.md` trước; file này để tra
lại "lỗi này đã từng xảy ra chưa, lần trước xử lý thế nào".

## Phạm vi ghi nhận

- **Hệ thống:** sidecar Zalo `2anh-zalo-bot` chạy trên VM MuseAI bằng
  systemd (service `zalo-sidecar`, `Restart=always`), watchdog kiểm tra
  mỗi 1 phút, poll inbox mỗi 2 phút.
- **Tài khoản:** tài khoản Zalo cá nhân của chủ nhân (UID
  `2088546667138932795` — UID này đã công khai trong tài liệu repo).
  Phiên đăng nhập hiện tại bắt đầu bằng quét mã QR ngày 03/12/2026
  lúc 22:51:53.
- **Giai đoạn ghi nhận:** từ khi hệ thống bắt đầu chạy ổn định tới
  ngày 08/12/2026. Số liệu trong file này đếm trực tiếp từ log, không
  ước lượng.
- **Giờ giấc:** log watchdog ghi giờ Việt Nam (+07:00). Log sidecar
  (`logs/sidecar.log`) ghi giờ UTC — cộng 7 giờ mới ra giờ Việt Nam.
  Trong file này, giờ nào không ghi chú thì hiểu là giờ Việt Nam.
- Chỗ nào chưa đủ bằng chứng sẽ ghi rõ **[CHƯA XÁC MINH]**, không đoán.

## Cách đọc nhanh các log khi gặp lỗi

- **Watchdog** (`zalo-watchdog-health.log`): mỗi dòng là một sự kiện —
  `down` (phát hiện sidecar không khỏe), `restarted` (khởi động lại
  xong và kiểm chứng đạt), `restart_failed` (khởi động lại nhưng kiểm
  chứng chưa đạt), `recovered` (lần kiểm tra sau thấy đã khỏe lại),
  `needs_relogin` (phiên chết, cần quét QR), `flap_recovered` (tự
  khỏe lại sau một lần chập chờn ngắn), `rate_limited` (watchdog tạm
  ngưng restart vì đã restart quá nhiều lần trong 30 phút).
- **Bẫy crash** (`logs/sidecar-crash.log`): sidecar ghi lại mỗi lần
  tiến trình thoát. Dòng `signal: SIGTERM (thoát sạch mã 0)` nghĩa là
  tiến trình bị ra lệnh dừng từ bên ngoài rồi thoát sạch; dòng
  `exit: code 0` nghĩa là thoát sạch. Từ trước tới nay **chưa có dòng
  nào** ghi `uncaughtException` hay `unhandledRejection` (lỗi code),
  và chưa có lần nào thoát với mã khác 0 — tức tiến trình chưa bao giờ
  chết vì lỗi code của chính nó. Nếu một lần rớt không để lại dòng nào
  trong file này, theo chú thích trong code thì có thể là bị SIGKILL
  (hết RAM / hệ thống giết) hoặc tắt đột ngột — **[CHƯA XÁC MINH]** cho
  từng trường hợp cụ thể.
- **Tín hiệu sống thật** là listener `connected`, không phải chữ
  `degraded`/`ok` trong health — `health=degraded` là bình thường khi
  sidecar đang chờ (idle), không có client cầu nối.

---

## Lỗi 1 — Sidecar rớt tiến trình lặp lại, khoảng 2 giờ/lần

### Triệu chứng

Đang chạy bình thường thì sidecar đột ngột dừng hẳn: `/api/health`
không trả lời (`Connection refused`), tin nhắn không vào/ra được.
Watchdog phát hiện sau tối đa 1 phút, khởi động lại qua systemd, sau
khoảng 1–2 phút sidecar chạy lại bình thường. Không cần quét mã QR lại
— phiên đăng nhập vẫn còn hiệu lực sau mỗi lần rớt.

### Thời gian / bằng chứng

Số lần watchdog báo `down` (đếm trực tiếp từ log watchdog):

| Ngày | `down` | Khởi động lại xong (`restarted`) | Kiểm chứng lỗi (`restart_failed`) | Khỏe lại (`recovered`) |
|---|---|---|---|---|
| 04/12 | 20 | 7 | 7 | 9 |
| 05/12 | 11 | 6 | 5 | 5 |
| 06/12 | 12 | 2 | 10 | 10 |
| 07/12 | 11 | 3 | 6 | 7 |

Ngày 07/12, 11 lần `down` gồm 9 lần rớt tiến trình thật + 2 lần báo
`needs_relogin` (xem Lỗi 3, không phải rớt tiến trình). Giờ rớt tiến
trình ngày 07/12 và thời gian hồi phục:

| Rớt lúc | Hồi phục | Cách hồi phục |
|---|---|---|
| 00:59 | 01:00:25 (~1,5 phút) | `recovered` |
| 03:07 | 03:07:41 (17 giây) | `restarted` — kiểm chứng đạt ngay |
| 04:54 | 04:56:30 (~2,5 phút) | `recovered` |
| 07:18 | 07:19:56 (80 giây) | `recovered` |
| 11:10 | 11:10:39 (21 giây) | `restarted` — kiểm chứng đạt ngay |
| 13:19 | 13:19:53 (52 giây) | `recovered` |
| 15:10 | 15:11:16 (75 giây) | `recovered` |
| 18:19 | 18:19:31 (13 giây) | `restarted` — kiểm chứng đạt ngay |
| 19:09 | 19:10:38 (57 giây) | `recovered` |

Trong khung giờ chủ động (06:30–21:30) ngày 07/12 có 6 lần rớt:
07:18, 11:10, 13:19, 15:10, 18:19, 19:09. Ngoài khung giờ có 3 lần:
00:59, 03:07, 04:54. Khoảng cách giữa các lần rớt dao động từ 50 phút
tới gần 4 giờ, trung bình khoảng 2 giờ — đúng như file 04 đã ghi
("listener rớt mã 1006, ~2 giờ/lần").

Ngày 04/12 có một đợt chập chờn riêng lúc 00:00–00:19: listener đóng
mở liên tục, 8 trong 20 dòng `down` thuộc đợt này, watchdog chạm giới
hạn "tối đa 3 lần restart trong 30 phút" và tạm ngưng restart (6 sự
kiện `rate_limited` trong ngày). 12 lần rớt còn lại trong ngày 04/12
là các cặp rớt → hồi phục sạch, lúc 00:57, 02:58, 05:13, 07:14, 09:16,
12:48, 14:37, 17:04, 19:19, 21:15, 22:18, 23:24.

### Nguyên nhân — [CHƯA XÁC MINH]

Nguyên nhân gốc **chưa điều tra ra**. Những gì đã kiểm chứng được:

1. **Tiến trình chưa bao giờ chết vì lỗi code.** Toàn bộ file bẫy
   crash (286 dòng, từ 01/12 tới 07/12) không có dòng
   `uncaughtException` / `unhandledRejection` nào, không có lần thoát
   nào với mã khác 0.
2. **5 trong 9 lần rớt ngày 07/12 có dòng bẫy SIGTERM** (00:59, 07:18,
   13:19, 18:19, 19:09) — tiến trình nhận lệnh dừng từ bên ngoài rồi
   thoát sạch mã 0. Trong 4 lần kiểm chứng chi tiết, lệnh SIGTERM tới
   **cùng một giây** với lúc listener Zalo rớt mã 1006 (ví dụ
   07:17:49 rớt listener → 07:17:50 nhận SIGTERM; 13:18:03 rớt →
   13:18:03 nhận SIGTERM).
3. **4 trong 9 lần rớt ngày 07/12 không để lại dòng bẫy nào**
   (03:07, 04:54, 11:10, 15:10) — tiến trình chết mà không kịp ghi
   lại gì. Ngày 04/12 và 05/12 toàn bộ các lần rớt đều không để lại
   dòng bẫy nào.
4. **Người gửi lệnh SIGTERM chưa tìm ra.** Đã loại trừ: watchdog
   (nó chỉ restart sau khi đã báo `down`, tức khoảng 50 giây sau khi
   tiến trình chết); thư viện zca-js (không có code nào gửi tín hiệu
   dừng); code sidecar (không có chỗ nào tự gửi SIGTERM cho chính
   mình); không có systemd timer hay cron nào khác restart service.
   Nhật ký hệ thống (journal) cả ngày 07/12 chỉ có đúng 1 dòng
   "Started zalo-sidecar.service" (lúc 19:09:41, do watchdog
   restart), không ghi lại lệnh dừng nào cho các lần rớt kia.

### Cách khắc phục đã áp dụng

Không làm gì thêm ngoài việc để watchdog tự xử: systemd
(`Restart=always`, chờ 10 giây rồi chạy lại) + watchdog kiểm tra mỗi
phút. Mọi lần rớt đều tự hồi phục trong khoảng 1–2,5 phút, phiên đăng
nhập không mất, không cần quét QR.

### Cách phòng tránh

Chưa có — vì chưa tìm ra nguyên nhân gốc. Muốn phòng tránh phải điều
tra trước: vì sao tiến trình nhận SIGTERM đúng lúc listener rớt mã
1006, và vì sao có những lần chết không để lại dấu vết. Đây là việc
điều tra riêng, chưa duyệt, chưa làm.

### Trạng thái

**Đang theo dõi — chưa điều tra ra nguyên nhân gốc.** Hệ thống vẫn
rớt đều khoảng 2 giờ/lần và vẫn tự hồi phục. Đây là lỗi gây khó chịu
nhất hiện nay, nhưng chưa từng làm mất phiên hay mất tin nhắn (tin
nhắn trong lúc rớt sẽ vào lại khi listener nối lại).

---

## Lỗi 2 — Watchdog báo `restart_failed` giả (kiểm chứng quá nhanh)

### Triệu chứng

Sau khi watchdog khởi động lại sidecar, nó ghi `restart_failed` với
nội dung kiểu "started, logged-in, but health not ok:
zalo.status=logged-in, listener=starting" hoặc "/api/status
unreachable". Khoảng 1 phút sau, watchdog lại ghi `recovered` — sidecar
vẫn lên bình thường, không cần làm gì thêm. Báo lỗi là giả: restart
không thất bại, chỉ là watchdog kiểm tra quá sớm.

### Thời gian / bằng chứng

- 07/12: 6 lần `restart_failed`, 7 lần `recovered`. Ví dụ:
  19:09:41 `down` → 19:09:53 `restart_failed` → 19:10:38 `recovered`
  (57 giây sau).
- 06/12: 10 lần `restart_failed` / 10 lần `recovered`.
- 05/12: 5 / 5. 04/12: 7 / 9.

### Nguyên nhân — đã xác minh

Cửa sổ kiểm chứng của watchdog quá ngắn: file `zalo-watchdog.py` đặt
`RESTART_VERIFY_WAIT_SECS = 12` (chờ 12 giây sau khi restart rồi kiểm
tra), trong khi sidecar khởi động lạnh + nối lại listener Zalo mất
khoảng 40–60 giây. Lúc watchdog kiểm tra ở giây thứ 12, listener còn
đang ở trạng thái `starting` nên nó kết luận sai là restart thất bại.
Đây là điểm yếu thiết kế đã biết (xem mục 7.1).

### Cách khắc phục đã áp dụng

Không làm gì — cứ chờ khoảng 1 phút, sidecar tự lên. **Đừng khởi
động lại bằng tay thêm** khi thấy `restart_failed`, vì restart chồng
lên có thể làm rối (giết chết tiến trình vừa mới chạy lên).

### Cách phòng tránh — đề xuất, [CHƯA ĐƯỢC DUYỆT]

Tăng cửa sổ kiểm chứng sau restart từ 12 giây lên 60–90 giây để khớp
với thời gian khởi động lạnh thật. Đây là đề xuất sửa code, chưa duyệt,
chưa sửa.

### Trạng thái

**Đã hiểu rõ nguyên nhân, đang theo dõi.** Lỗi này chỉ gây báo động
giả, không làm sidecar hỏng thêm.

---

## Lỗi 3 — Phiên đăng nhập chập chờn ngày 07/12 (20:19–20:20), tự hồi phục không cần QR

### Triệu chứng

Watchdog báo `down` 2 lần liên tiếp với `needsRelogin=true (session
dead, QR needed)` — tức nó tưởng phiên đăng nhập đã chết và cần quét
mã QR mới. Chưa đầy 1 phút sau, sidecar tự khỏe lại (`recovered`
20:20:45) mà không cần quét QR, không cần khởi động lại.

### Thời gian / bằng chứng

- 20:18:03 — log sidecar ghi listener mất kết nối mã 3003
  (`KICKOUT_BY_WORKER`): "Zalo listener mất kết nối (mã 3003:
  KICKOUT_BY_WORKER)".
- 20:18:06 — listener nối lại được ("Zalo listener đã kết nối"), cùng
  một tiến trình (không restart).
- 20:19:00 và 20:20:00 — watchdog báo `down`, chi tiết
  `needsRelogin=true`, kiểm tra lại sau 15 giây vẫn `true`.
- 20:20:45 — watchdog ghi `recovered`, `needsRelogin=false`, đăng
  nhập bình thường, listener đã nối.
- Tiền lệ: ngày 11/11 cũng có 6 lần `needs_relogin` liên tiếp
  (09:16:04–09:22:22) rồi tự `recovered` lúc 09:23:03, không cần QR.
  Đây là lần thứ 2 gặp hiện tượng này.

### Nguyên nhân

- Mã 3003 là mã "bị đá khỏi phiên" trong code sidecar
  (`bot-handler.js`: mã 3000 = phiên khác mở, mã 3003 = bị đá). Khi
  nhận mã này, code tự đánh dấu `needsRelogin=true`.
- Vì sao Zalo đá phiên khỏi máy lúc 20:18:03: **[CHƯA XÁC MINH]**.
- Vì sao `needsRelogin` tự hết sau khoảng 2 phút mà không cần quét
  QR: **[CHƯA XÁC MINH]** — chỉ biết phiên cũ vẫn còn hiệu lực nên
  listener nối lại được bằng phiên đã lưu.

### Cách khắc phục đã áp dụng

Không quét QR, không khởi động lại — chỉ chờ và kiểm tra lại sau 2–5
phút. Lúc đầu đã báo với chủ nhân là "cần quét QR", sau khi sidecar
tự hồi phục đã báo lại là "không cần quét nữa, bỏ qua hướng dẫn cũ".

### Cách phòng tránh

Chưa có. Bài học rút ra: khi thấy `needsRelogin=true`, **đừng vội
quét QR ngay** — chờ 2–5 phút xem nó có tự hết không (đã tự hết cả 2
lần gặp). Nếu sau 5 phút vẫn `needsRelogin=true` thì mới quét QR theo
file 02.

### Trạng thái

**Đã tự hồi phục, đang theo dõi.** Lần thứ 2 gặp; chưa biết vì sao
Zalo đá phiên.

---

## Lỗi 4 — Mã QR 18005 "không hợp lệ hoặc đã hết hạn" (ngày 07/12, khoảng 11:08)

### Triệu chứng

Chủ nhân quét một mã QR đăng nhập Zalo thì Zalo báo lỗi 18005: "Mã QR
đăng nhập không hợp lệ hoặc đã hết hạn."

### Thời gian / bằng chứng

- Sidecar trên VM này **không sinh mã QR nào** trong khung 09:00–
  11:10 ngày 07/12: không có sự kiện QR / đăng nhập / đăng nhập lại
  nào trong log sidecar, không có file QR mới. Phiên đăng nhập từ
  03/12 vẫn còn hiệu lực (`needsRelogin=false`), tin nhắn vẫn chạy
  bình thường tới 11:09–11:10.
- Kết luận: mã QR đã quét **không phải** mã của sidecar này. Sidecar
  này không bị đăng xuất và không cần quét lại.

### Nguyên nhân — [CHƯA XÁC MINH] cái nào đúng

Các khả năng (chưa xác định được cái nào đúng vì không rõ mã QR đó
lấy từ đâu):

1. Quét mã đã hết hạn — mã QR đăng nhập của Zalo chỉ sống khoảng 1
   phút, quét chậm là hết hạn.
2. Quét ảnh chụp màn hình cũ, hoặc tab đăng nhập cũ đã mở từ lâu.
3. Quét nhầm mã QR cá nhân (mã để người khác kết bạn) thay vì mã QR
   đăng nhập.
4. Mã QR của sidecar khác (ví dụ sidecar của Minh Tuấn — xem Lỗi 5).

Câu hỏi còn bỏ ngỏ: mã QR đó là mã Zalo Web trên laptop của chủ nhân,
hay mã của sidecar Minh Tuấn? **[CHƯA XÁC MINH]**.

### Cách khắc phục đã áp dụng

Đã giải thích cho chủ nhân: tải lại trang đăng nhập để lấy mã mới rồi
quét ngay trong vòng 1 phút. Nếu mã đó là của sidecar người khác thì
người đó phải tự quét bằng điện thoại của họ — chủ nhân quét hộ sẽ
đăng nhập nhầm tài khoản của mình vào máy của người khác. Chi tiết
cách xử lý mã QR hết hạn xem thêm file 07 và file 02.

### Trạng thái

**Đã trả lời chủ nhân, còn 1 câu hỏi chưa rõ** (mã QR đó thuộc về đâu).

---

## Lỗi 5 — Minh Tuấn deploy báo "Nó vẫn báo thế" (ngày 07/12, 15:49)

### Triệu chứng

Minh Tuấn nhắn "Nó vẫn báo thế" lúc 15:49:35, sau khi chủ nhân gửi
repo `timaivn/zalo-bot-museai` và dặn Tuấn để Muse của Tuấn tự fetch
repo về và deploy theo hướng dẫn. Câu nhắn không kèm ảnh chụp màn
hình hay nội dung lỗi cụ thể.

### Thời gian / bằng chứng

- Sáng 07/12: chủ nhân gửi repo, Tuấn nói sẽ thử ngay.
- 15:37:48: chủ nhân hỏi "Thử được chưa."
- 15:49:35: Tuấn trả lời "Nó vẫn báo thế".

### Nguyên nhân — [CHƯA XÁC ĐỊNH]

**Nội dung lỗi chính xác chưa xác định được.** Chỉ có một câu nhắn
ngắn, không có ảnh chụp, không có dòng lỗi. Không đoán lỗi là gì.

### Cách khắc phục đã áp dụng

Đã nhắn lại nhờ Tuấn chụp ảnh màn hình lỗi gửi qua để xem đúng lỗi
gì rồi mới xử lý tiếp. Hướng dẫn deploy nhiều tài khoản xem file 07.

### Trạng thái

**Đang chờ Tuấn gửi ảnh chụp / nội dung lỗi cụ thể.** Chưa xử lý
được vì chưa biết lỗi là gì.

---

## Lỗi 6 — Đồng bộ thư mục thất bại ngày 01/12 (phiên chết từ 30/11 mà không ai biết)

### Triệu chứng

Script đồng bộ danh bạ (`sync-directory.mjs`) chạy lúc 06:10 ngày
01/12 thì thoát lỗi: `Error: Không lấy được user_id từ /api/status`.
Sidecar lúc đó trả về `status: idle`, user null, listener None, cổng
cầu nối 3873 không nghe. Đồng bộ không ghi gì vào cơ sở dữ liệu
(đúng thiết kế fail-closed — thà không đồng bộ còn hơn ghi dữ liệu
sai). Danh bạ trong `zalo.sqlite` còn nguyên, sửa lần cuối 30/11
lúc 16:38.

### Thời gian / bằng chứng

- Phiên đăng nhập chết từ khoảng **16:27 ngày 30/11**: watchdog ghi
  `needsRelogin=true (session dead, QR needed)`. Lần cuối xác nhận
  khỏe là 14:36 ngày 30/11 (`recovered`).
- Ngày 01/12, watchdog ghi: `down` 1159 lần, `restart_failed` 121
  lần, `needs_relogin` 88 lần, `rate_limited` 948 lần (bị chặn bởi
  giới hạn 3 lần restart/30 phút), chỉ `recovered` 3 lần và
  `restarted` 1 lần. Tiến trình cứ chạy lên rồi lại idle — khởi động
  lại không sửa được vì phiên đã chết, chỉ có quét QR mới sửa được.
- File bẫy crash ngày 01/12: 155 dòng (khoảng 77 lần thoát), tất cả
  đều là SIGTERM + thoát sạch mã 0, không có lỗi code.
- Đã sửa bằng cách đăng nhập lại bằng QR ngày 03/12 lúc 22:51:53.
  Đồng bộ thư mục ngày 07/12 lúc 06:10 chạy tốt: exit 0, thêm 1353
  người dùng, 614 nhóm (tổng 2658 người dùng, 619 nhóm).

### Nguyên nhân

- Phiên Zalo hết hạn từ 30/11 mà không ai phát hiện sớm — sidecar
  vẫn chạy nhưng ở trạng thái idle, "điếc" hoàn toàn (không listener,
  không user). Vì sao phiên hết hạn lúc đó: **[CHƯA XÁC MINH]**.
- Cảnh báo `needsRelogin` đã có từ 16:27 ngày 30/11 nhưng phải tới
  03/12 mới quét QR lại.

### Cách khắc phục đã áp dụng

Quét mã QR đăng nhập lại ngày 03/12 (xem file 02). Không cần sửa
code, không mất dữ liệu (fail-closed đã giữ nguyên file cũ).

### Cách phòng tránh

- Kiểm tra trạng thái sidecar mỗi sáng (xem file 01, mục kiểm tra):
  `zalo.status` phải là `logged-in`, listener phải là `connected`.
- **Đừng bỏ qua cảnh báo `needsRelogin=true`** — đó là dấu hiệu phiên
  đã chết, khởi động lại không sửa được, chỉ quét QR mới sửa được.
- Xem thêm mục 7.3: đề xuất kiểm tra phiên thật sau mỗi lần restart
  thay vì chỉ tin trường `needsRelogin`.

### Trạng thái

**Đã xử lý xong.** Phiên mới từ 03/12 vẫn còn hiệu lực tới 07/12;
đồng bộ 07/12 chạy tốt.

---

## Lỗi 7 — Gửi file lần 1 chỉ có chữ, file không tới (ngày 08/12, 13:02)

### Triệu chứng

Gửi file `thu-ngo-vast.docx` (575 KB) kèm caption lên nhóm Tesst.
Chỉ tin chữ tới nhóm, file không tới. Adapter báo lỗi "cầu nối không
trả lời lệnh invoke trong 60s".

### Thời gian / bằng chứng

- 13:02:47 — tin chữ tới nhóm (msg `8574523503233`, `is_self=1`,
  `msg_type` `webchat` trong kho).
- Không có dòng `share.file` nào trong kho sau lần gửi này; chủ nhân
  xác nhận trên điện thoại lúc 13:21: "Nó mới gửi tin nhắn text".
- Audit `sendMessage` của cầu nối kẹt ở trạng thái `attempted`.
- Lệnh invoke chỉ tới được cầu nối lúc 13:02:45 — muộn ~58s sau khi
  gọi, chỉ còn ~2s cho phần tải file lên.

### Nguyên nhân

zca-js gửi file kèm caption thành 2 tin: chữ trước, file sau. Tin chữ
gửi xong lúc 13:02:47; phần tải file lên chưa kịp hoàn thành thì
adapter hết 60s chờ và cắt kết nối. Vì sao lệnh invoke tới cầu nối
muộn ~58s: **[CHƯA XÁC MINH]** — cầu nối chậm; sidecar rớt tiếp lúc
13:09 (lần rớt thứ 7 trong ngày, xem Lỗi 1); backfill nhóm đang chạy
có thể góp phần.

### Cách khắc phục đã áp dụng

Hotfix timeout (vẫn v1.9, commit `de4c88ef`, đẩy GitHub + đồng bộ
live 13:31): adapter chờ 180s cho lệnh gửi file (thêm log `invoke_ms`),
client chờ 240s cho 4 tool gửi file. Gửi lại cùng file lúc 13:32:
thành công trong 5,1 giây (invoke 4,7s); kho ghi đủ 2 tin 13:32:42–43:
tin chữ msg `8574610408759` + tin file `share.file` msg
`8574610576170` ("thu-ngo-vast.docx" + link tải Zalo).

### Cách phòng tránh

Gửi file được chờ tới 180s thay vì 60s. Khi gửi file mà adapter báo
hết giờ chờ thì kiểm tra kho tin trước khi gửi lại (xem file 10 mục 4)
— đừng gửi lại ngay.

### Trạng thái

**Đã sửa và đã kiểm chứng gửi lại thành công.** Nguyên nhân gốc của
~58s chậm invoke vẫn **[CHƯA XÁC MINH]**.

---

## Lỗi 8 — `settings.test.mjs` reset công tắc `send_file` về TẮT (ngày 08/12, 13:26:56)

### Triệu chứng

Công tắc "Gửi file/ảnh qua Zalo" mà chủ nhân đã bật lúc 12:58:27 tự
dưng tắt. Bước gửi lại file bị chặn vì tool từ chối khi công tắc tắt.

### Thời gian / bằng chứng

- 12:58:27 — chủ nhân bật công tắc trên dashboard (`send_file` =
  `"on"`).
- 13:26:56 — cả 3 khóa settings (`auto_ai_chat`/`hitl`/`send_file`)
  đều có `updated_at_ms` lúc này, đúng lúc chạy `settings.test.mjs`
  trong đợt hotfix; `send_file` bị ghi đè về `"off"`.
- Kiểm chứng độc lập: `zalo_get_settings` trả `send_file` `"off"` sau
  khi test chạy.

### Nguyên nhân — đã xác minh

Test 4 của `settings.test.mjs` ghi cả 3 khóa vào kho settings SQLite
**thật** rồi khôi phục về giá trị mặc định an toàn (off/on/off) thay
vì khôi phục đúng giá trị cũ. Test viết vào kho thật, không phải kho
tạm.

### Cách khắc phục đã áp dụng

Chủ nhân duyệt bật lại 13:32; bật lại qua `zalo_set_settings`, kiểm
chứng `send_file` = `"on"` rồi mới gửi lại file (xem Lỗi 7 — gửi lại
thành công 13:32).

### Cách phòng tránh

**Không chạy `settings.test.mjs` khi đang có toggle nào do người dùng
bật.** Việc còn lại (chưa làm): sửa test để snapshot + khôi phục đúng
giá trị cũ thay vì mặc định.

### Trạng thái

**Đã bật lại và gửi lại thành công. Việc sửa test vẫn còn lại, chưa
làm.**

---

## 7 — Ba điểm yếu thiết kế đã biết (đề xuất sửa — [CHƯA ĐƯỢC DUYỆT])

Ba điểm dưới đây không phải lỗi vừa xảy ra một lần, mà là điểm yếu
trong cách hệ thống đang làm việc — đã biết từ quá trình vận hành,
nhưng **chưa duyệt sửa, chưa sửa code nào**. Ghi lại đây để lúc duyệt
sửa thì có đủ căn cứ.

> **Cập nhật 08/12/2026:** 7.1 và 7.2 đã được duyệt sửa (trong gói nâng cấp
> phương án B, duyệt 06:56) và đã sửa xong — xem ghi chú ở từng mục dưới.
> 7.3 vẫn chưa sửa.

### 7.1 Cửa sổ kiểm chứng của watchdog quá ngắn (12 giây)

- Bằng chứng: `zalo-watchdog.py` đặt `RESTART_VERIFY_WAIT_SECS = 12`,
  trong khi sidecar khởi động lạnh + nối listener mất 40–60 giây.
  Hậu quả là báo `restart_failed` giả (xem Lỗi 2).
- Đề xuất: tăng lên 60–90 giây.
- **Đã sửa 08/12/2026: tăng lên 60 giây** (cả bản repo `ops/zalo-watchdog.py`
  và bản live `hidden_files/`). Kiểm chứng: watchdog `--dry-run` OK.

- Bằng chứng: `zalo-watchdog.py` đặt `RESTART_VERIFY_WAIT_SECS = 12`,
  trong khi sidecar khởi động lạnh + nối listener mất 40–60 giây.
  Hậu quả là báo `restart_failed` giả (xem Lỗi 2).
- Đề xuất: tăng lên 60–90 giây.

### 7.2 Poll inbox không kiểm tra trạng thái Zalo thật

- Bằng chứng: `poll-inbox.py` chỉ kiểm tra `/api/health` có trả về
  HTTP 200 hay không (timeout 3 giây), không đọc nội dung trả về —
  không kiểm tra `zalo.status` hay trạng thái listener.
- Hậu quả: sidecar có thể đang "điếc" (mất listener, không nhận được
  tin) mà poll vẫn tưởng là ổn. Ngày 01/12, sidecar idle cả ngày mà
  poll vẫn chạy vì health vẫn trả 200.
- Đề xuất: poll kiểm tra thêm `zalo.status` phải là `logged-in` và
  listener phải là `connected`, giống tiêu chí "khỏe" của watchdog.
- **Đã sửa 08/12/2026:** `sidecar_ok()` trong `poll-inbox.py` giờ đọc nội dung
  `/api/health` và yêu cầu `zalo.status == logged-in` + listener `connected`
  (cả bản repo `ops/` và bản live). Kiểm chứng: chạy thử với state tạm,
  `sidecar_ok: true`, 0 match, 0 held.

### 7.3 Sau khi restart, sidecar có thể chạy mà không có phiên trong khi `needsRelogin=false`

- Bằng chứng liên quan: sự cố ngày 01/12 (Lỗi 6) — sidecar chạy lên
  nhưng ở trạng thái idle, phiên đã chết từ hôm trước, mà trường
  `needsRelogin` có lúc vẫn báo `false`. Thêm nữa, hai lần chập chờn
  11/11 và 07/12 (Lỗi 3) cho thấy trường `needsRelogin` tự bật/tắt
  được — không đáng tin tuyệt đối.
- Hậu quả: chỉ nhìn `needsRelogin=false` thì tưởng phiên còn sống,
  trong khi thực tế sidecar đang chạy "chay" không có phiên.
- Đề xuất: sau mỗi lần restart, kiểm tra phiên thật bằng cách gọi
  `/api/status` và xem có `user_id` không, thay vì chỉ tin trường
  `needsRelogin`.

---

## 8 — Các dấu hiệu khác thấy trong log (ghi nhận, không phải lỗi riêng)

- **Listener rớt mã 1006:** 38 lần trong log sidecar hiện tại (từ
  06/12 tới 07/12), 302 lần trong file log xoay vòng (từ 26/11 tới
  06/12). Thường tự nối lại được sau khoảng 1 phút (ví dụ 06/12 lúc
  08:22:27 UTC rớt → 08:23:23 UTC nối lại xong bằng phiên đã lưu).
  Đây là triệu chứng của Lỗi 1, không phải lỗi riêng.
- **"Tin nhắn không rút được chữ, msgType=chat.undo":** tin nhắn thu
  hồi (undo) không rút được chữ nên sidecar ghi log ồn — ví dụ ngày
  07/12 lúc 19:10:15–19:10:28 có 8 dòng liên tiếp. Không ảnh hưởng tới
  việc nhận tin thường. Ghi nhận, không cần xử lý.
- **Cảnh báo "Không tìm thấy HERMES_HOME":** bình thường — hệ thống
  đã bỏ Hermes từ đầu, không phải lỗi.
- **`health=degraded` khi idle là bình thường** (xem file 04): tín
  hiệu sống thật là listener `connected`.

---

## Nguồn kiểm chứng

- Log watchdog:
  `~/workspace/goals/zalo-connection-maintenance/hidden_files/zalo-watchdog-health.log`
  (đếm trực tiếp từng ngày 04–07/12 và 01/12).
- Log sidecar: `logs/sidecar.log` (giờ UTC) và bẫy crash
  `logs/sidecar-crash.log` trong repo `2anh-zalo-bot`.
- Code đã đọc: `server.js` (bẫy crash, xử lý tín hiệu SIGTERM),
  `bot-handler.js` (mã 3000/3003, tự mở lại listener),
  `zalo-watchdog.py` (các hằng số 15 giây / 12 giây / 3 lần / 30 phút),
  `poll-inbox.py` (chỉ kiểm tra HTTP 200).
- Nhật ký hệ thống: `journalctl -u zalo-sidecar` ngày 07/12 (chỉ 1
  dòng "Started", không ghi lệnh dừng).
- Ghi chú trong ngày 01/12 và 07/12 (`~/memory/2026-12-01.md`,
  `~/memory/2026-12-07.md`): vụ đồng bộ thất bại 01/12, vụ mã QR
  18005, vụ `needsRelogin` 20:19–20:20, vụ Minh Tuấn deploy.
- Service systemd: `zalo-sidecar.service` (`Restart=always`,
  `RestartSec=10`, `StartLimitIntervalSec=120`, `StartLimitBurst=5`,
  `TimeoutStopSec=15`, `KillMode=control-group`, `MemoryMax=1G`).
