# 04 — Xử lý sự cố

Tìm đúng triệu chứng dưới đây rồi làm theo. Nếu làm theo mà vẫn không
được, dừng lại và nhờ Muse kiểm tra — đừng thử đi thử lại nhiều lần,
nhất là các bước liên quan tới đăng nhập và tài khoản.

**Nguyên tắc mới (từ tháng 12/2026): nhiều sự cố sidecar nay đã có
watchdog tự xử.** Nếu sidecar chỉ dừng rồi tự chạy lại trong 1–2 phút
thì đó là hoạt động bình thường của watchdog — không cần làm gì, chỉ
cần kiểm tra lại sau vài phút.

## 1. Sidecar dừng (không trả lời nữa)

**Dấu hiệu:** `curl http://127.0.0.1:3872/api/status` không trả về gì
(hoặc báo không kết nối được); dashboard báo mất kết nối tới sidecar.

**Trước hết — chờ 2 phút rồi kiểm tra lại.** Sidecar chạy bằng systemd
(`Restart=always`) và watchdog kiểm tra mỗi 1 phút: hầu hết các lần
dừng đều tự chạy lại trong khoảng 1–2 phút, không cần can thiệp.

**Nguyên nhân đã biết (điều tra 09–10/11):** hầu hết các lần dừng đều
bắt đầu bằng listener Zalo rớt mã 1006 (mất kết nối bất thường, không
lý do), rồi tiến trình chết theo — nhịp khoảng 2 giờ một lần trong ngày
09/11 (7 lần), có lúc listener tự nối lại được sau ~7 giây mà không cần
chạy lại. Đây là hành vi đã biết của sidecar + thư viện Zalo, **không
phải lỗi do người dùng gây ra**, và watchdog đã xử lý việc chạy lại.
Bẫy crash đã đặt trong code (`logs/sidecar-crash.log`) để ghi lại tín
hiệu/mã thoát mỗi lần dừng — nhờ Muse đọc file này khi cần chẩn đoán.

**Nếu sau 2–3 phút vẫn chưa chạy lại, kiểm tra theo thứ tự:**

1. Service còn không?
   ```
   systemctl status zalo-sidecar
   ```
   Nếu service dừng: `systemctl start zalo-sidecar`, rồi kiểm tra lại.
2. Cổng 3872 còn nghe không?
   ```
   ss -ltn | grep 3872
   ```
   Không có dòng nào nghĩa là cổng đã đóng.
3. Đọc 10 dòng cuối của log để biết lý do dừng:
   ```
   tail -n 10 ~/workspace/tools/repos/2anh-zalo-bot/logs/sidecar.log
   ```
   Và kiểm tra bẫy crash (nếu có):
   ```
   tail -n 10 ~/workspace/tools/repos/2anh-zalo-bot/logs/sidecar-crash.log
   ```

**Khởi động lại bằng tay (chỉ khi watchdog + systemd đều không chạy
lại được):**

```
systemctl restart zalo-sidecar
```

Rồi kiểm tra lại bằng 3 kiểm tra ở file 01 §6 (service, cổng,
`/api/status`). Nếu sidecar dừng ngay sau khi khởi động lại, đọc log
(`logs/sidecar-stdout.log` và `logs/sidecar.log`) và nhờ Muse xem —
đừng chạy lại nhiều lần.

**Lưu ý về máy ảo bị thay mới:** khi máy ảo bị thay mới, file service
trong hệ thống có thể bị mất theo — watchdog tự copy lại bản chính từ
thư mục home rồi bật lên (thời gian chết sau boot ~1–2 phút). Nếu sau
boot 5 phút sidecar vẫn chưa lên thì nhờ Muse kiểm tra watchdog.

**Trường hợp đã gặp thật (07/12/2026) — service mất VÀ không tự lên
lại:** triệu chứng là `systemctl status zalo-sidecar` báo "Unit could
not be found", dashboard báo ECONNREFUSED hàng giờ. Nguyên nhân không
phải VM thay mới đơn thuần: lần deploy cho tài khoản mới **chưa từng
đăng ký cron watchdog thành lịch thật** — file mô tả trong
`ops/crons/` không tự chạy, nên khi unit bị xoá không có ai cài lại.
Cách phân biệt với sidecar dừng thông thường: kiểm tra danh sách cron
đang hoạt động trên Muse của máy — không thấy job
`zalo-sidecar-watchdog` là đúng bệnh này. Cách chữa: chạy
`ops/install-sidecar-service.sh` để cài lại unit ngay, rồi đăng ký bổ
sung cron watchdog theo checklist ở file 01 §9 — chỉ cài lại unit mà
không đăng ký watchdog là chữa triệu chứng, lần thay VM sau sẽ tái
phát y hệt.

## 2. `/api/health` báo `degraded`

Chữ `degraded` (sức khoẻ giảm) **là bình thường** trong các trường hợp
sau — đừng coi đó là lỗi:

- Chưa đăng nhập Zalo: `zalo.status` là `idle`, `userId` là `null`.
- Chưa có Hermes gắn vào: `hermesAttached` là `false` (đúng, vì không
  dùng Hermes).
- **Đã đăng nhập nhưng đang idle:** không có client cầu nối nào đang
  gắn (`attachedClients: 0`) thì health vẫn báo `degraded` — đây là
  trạng thái bình thường lúc rảnh, đã ghi rõ trên dashboard.

**Tín hiệu sống thật là listener `connected`** (trong `/api/health`
hoặc trên dashboard), không phải chữ `degraded`/`ok` ở trường health.

Sau khi đăng nhập xong mà có dấu hiệu khác thường, kiểm tra thêm các
trường trong kết quả `/api/health`:

- `zalo.needsRelogin: true` → phiên đã hết hạn, quét mã QR lại (file 02 §6).
- `zalo.status` không phải `logged-in` / listener không `connected` →
  chờ watchdog chạy lại (§1), rồi kiểm tra lại sau 2–3 phút.
- `lastError` có nội dung → ghi lại nguyên văn lỗi rồi nhờ Muse xem.
- `database.ready: false` → file SQLite có vấn đề, đừng xoá file khi
  chưa hỏi Muse (xoá là mất lịch sử).

## 3. Mã QR hết hạn / quét không được

- Mã QR của Zalo có hạn dùng. Hết hạn thì tạo mã mới (nút trong dashboard
  MuseAI, hoặc agent gọi lại `/control/qr/start`).
- Theo plan: tạo lại tối đa **1 lần** rồi báo lại, không tạo lại nhiều
  lần liên tục.
- Kiểm tra lại 3 điều trước khi tạo lại:
  1. Quét bằng **đúng tài khoản cá nhân** đã chọn (không phải tài khoản khác).
  2. Điện thoại có mạng, app Zalo đang đăng nhập tài khoản đó.
  3. Sidecar vẫn đang chạy (kiểm tra §1) — sidecar dừng thì không tạo
     được mã mới.
- Chỉ quét lại khi thật sự mất phiên (`needsRelogin: true`). Sidecar
  dừng rồi chạy lại **không** làm mất phiên (file 02 §6).

## 4. Mất phiên đăng nhập

**Dấu hiệu:** trước đó đã đăng nhập, giờ `/api/status` lại về `idle`,
hoặc `/api/health` báo `zalo.needsRelogin: true`.

**Nguyên nhân có thể:** phiên trong `data/session.json` hết hạn, Zalo
đá phiên (ví dụ: đăng nhập Zalo ở nơi khác, hoặc mở tab chat.zalo.me
cùng tài khoản — xem file 05), file phiên bị xoá.

**Cách xử lý:** quét mã QR lại từ đầu (file 02). Code của repo tự dỡ
phiên cũ khi quét mã mới, không cần xoá tay file `session.json`.
**Không xoá file `session.json` khi chưa hỏi Muse** — đó là chìa khoá
của tài khoản (xem file 05).

**Phân biệt với sidecar dừng:** sidecar dừng thì `/api/status` không
trả lời gì cả (lỗi kết nối); mất phiên thì API vẫn trả lời nhưng trạng
thái là `idle` / `needsRelogin: true`. Hai trường hợp xử lý khác nhau
— đừng quét QR lại chỉ vì sidecar đang dừng (§1).

## 5. RAM thấp / máy chạy chậm

Kiểm tra:

```
free -h
```

Lúc ~01:19 ngày 2026-11-09, máy còn **928 Mi RAM khả dụng** — sidecar
chạy nhẹ, không đáng kể. Service systemd giới hạn RAM sidecar ở 1 GB
(`MemoryMax=1G`).

- Đừng bật VieNeu: VieNeu cần máy còn khoảng **10 GB RAM trống**,
  máy này không bao giờ đủ. Đây là kết luận đã có bằng chứng, không
  phải lỗi tạm thời.
- Nếu RAM khả dụng xuống dưới ~200 Mi thì sidecar có thể chạy chậm
  hoặc bị hệ thống tắt — kiểm tra `free -h` rồi nhờ Muse xem tiến
  trình nào đang chiếm RAM.

## 6. Tài khoản Zalo bị khoá / bị hạn chế

**Tình trạng: `[CHƯA KIỂM CHỨNG]` — chưa từng xảy ra, chưa có dấu hiệu
thật để mô tả.** Bot dùng thư viện không chính thức (zca-js) nên rủi
ro này có thật, và vì bot dùng tài khoản cá nhân nên hậu quả là mất
luôn tài khoản chính.

Nếu Zalo báo tài khoản bị khoá hoặc hạn chế:

1. **Dừng sidecar ngay** (`systemctl stop zalo-sidecar` trong thư
   mục repo — hoặc nhờ Muse dừng) — đừng để bot tiếp tục chạy.
2. **Không quét mã QR lại nhiều lần**, không thử đăng nhập bằng tài
   khoản khác khi chưa hỏi.
3. Ghi lại nguyên văn thông báo của Zalo (chụp màn hình hoặc copy chữ)
   rồi nhờ Muse kiểm tra log sidecar (`logs/sidecar.log`).

## 7. Gửi tin bị lỗi

Nếu bấm gửi trong dashboard mà tin không đi, kiểm tra các giới hạn
của sidecar (ghi trong code `control-api.js`) và của adapter:

- `threadId` phải là **số** (ID nhóm/người nhận dạng số).
- `threadType` chỉ nhận **0 hoặc 1**.
- Nội dung tin chữ tối đa **2000 ký tự** — dài hơn sẽ bị từ chối.
- Gửi dồn quá nhanh sẽ bị giãn nhịp (5 tin dồn, rồi chờ) hoặc bị im
  90 giây nếu gửi 6 tin trong 15 giây — chờ rồi gửi lại, đừng bấm
  gửi liên tục.
- Nhóm/người nhận **không nằm trong allowlist** (mặc định chỉ nhóm
  Tesst) → lệnh gửi bị lớp chặn từ chối, không gửi. Muốn gửi sang nhóm
  khác phải duyệt mở rộng allowlist riêng (xem file 05).
- Lệnh gửi qua adapter mà **chưa đọc lịch sử đúng thread trong 2 giờ
  qua** (luật P3.2) → bị từ chối với lỗi `guard: context_not_read`.
  Đọc lịch sử thread đó trước rồi gửi lại.
- Tin gửi đi nhưng người nhận không thấy: kiểm tra lại lịch sử nhóm
  qua adapter (`zalo_get_history`) để đối chiếu msgId — cách kiểm chứng
  đã dùng khi gửi thử 09/11.

## 8. Dashboard MuseAI mở không được

- Dashboard đã build xong 01:21 ngày 2026-11-09 (artifact
  `dashboard-zalo-bot`, pin sidebar) và đang chạy tốt (06/12). Nếu mở
  không được thì kiểm tra artifact còn tồn tại không, rồi kiểm tra
  sidecar theo §1.
- Dashboard gốc của repo ở cổng 3880 **không phải** đường này — nó
  không chạy được vì cần Hermes (file 01 §7). Đừng mở cổng 3880.
- Dashboard báo mất kết nối tới sidecar → kiểm tra sidecar theo §1
  (thường chỉ là sidecar đang được watchdog chạy lại, chờ 2 phút rồi
  tải lại trang).
- Dashboard hiện `health=degraded` nhưng listener `connected` → bình
  thường khi idle, không phải lỗi (xem §2).

## Nguồn kiểm chứng

- `../docs/05-cai-dat-va-doctor.md`
  §5 (trạng thái sidecar lúc chạy), §9 (sidecar không tự chạy lại —
  nay đã đổi, xem file 01 §9).
- `../docs/plan.md`
  Phase 2 (tạo lại QR tối đa 1 lần).
- `../docs/01-kiem-ke-tools-va-vm.md`
  §3 (RAM 537 Mi, VieNeu cần ~10 GB).
- `../docs/progress.md`
  (09–10/11: 12 lần sidecar dừng, nhịp rớt listener 1006 ~2 giờ, bẫy
  crash 1 + 2, watchdog cài lại unit sau khi máy bị thay mới).
- `../docs/16-dashboard-va-tu-chay-lai-24-7-p7.md`
  (watchdog, systemd, cron chạy nền).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/control-api.js` dòng 82–93
  (giới hạn gửi tin) và dòng 37–39 (xác thực Bearer).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/qr-login.js`
  (phiên cũ bị đá thì tự dỡ phiên để quét mã mới).
- Kiểm tra live 06/12/2026: service `zalo-sidecar` active, listener
  `connected`, health `degraded` khi idle là bình thường.

## Đã sửa so với bản 09/11

- Thêm nguyên tắc mở đầu: watchdog tự xử nhiều sự cố — chờ 2 phút
  trước khi can thiệp.
- §1: viết lại toàn bộ — từ "chạy tay, dừng là mất, tự chạy lại chưa
  duyệt" thành "systemd + watchdog 1 phút, tự chạy lại trong 1–2 phút";
  thêm nguyên nhân đã biết (listener rớt mã 1006, nhịp ~2 giờ), bẫy
  crash, và trường hợp máy ảo bị thay mới (watchdog cài lại unit).
- §2: thêm trường hợp `degraded` khi đã đăng nhập nhưng idle (0 client
  cầu nối) là bình thường; thêm quy tắc "tín hiệu sống thật là listener
  `connected`".
- §3: thêm lưu ý chỉ quét lại khi thật sự mất phiên.
- §4: thêm cách phân biệt sidecar dừng (không trả lời) với mất phiên
  (`idle` / `needsRelogin`).
- §5: thêm giới hạn RAM 1 GB của service systemd.
- §6: dừng sidecar bằng `systemctl stop` thay cho `kill`.
- §7: thêm 3 lý do mới khiến gửi tin bị từ chối — allowlist nhóm,
  luật P3.2 (chưa đọc lịch sử thread trong 2 giờ), và cách đối chiếu
  msgId qua lịch sử nhóm.
- §8: thêm trường hợp dashboard báo mất kết nối chỉ vì sidecar đang
  được chạy lại, và trường hợp `degraded` + `connected`.
