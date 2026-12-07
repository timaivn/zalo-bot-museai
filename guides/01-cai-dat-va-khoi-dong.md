# 01 — Cài đặt và khởi động sidecar

Sidecar là chương trình giữ phiên Zalo, gửi/nhận tin và lưu lịch sử.
File này ghi lại đúng các bước đã làm thật ngày 2026-11-09, cộng với cách
sidecar đang chạy hiện nay (systemd + watchdog, từ tháng 12/2026).

## 1. Máy cần có gì trước

| Thứ | Yêu cầu | Máy này đang có (đo ngày 2026-11-09) |
|---|---|---|
| Node.js | Bản 22 trở lên | **v24.22.1** — đạt |
| npm | Đi kèm Node | **10.9.4** |
| Ổ đĩa trống | Vài trăm MB là đủ | **136 GB trống** |
| RAM trống | Sidecar nhẹ, chỉ cần vài trăm MB | **928 Mi khả dụng** (lúc ~01:19) |
| Hermes Agent | **KHÔNG CẦN** cho hướng MuseAI | Không có trên máy — đúng như thiết kế |

## 2. Clone repo về máy

Repo nằm tại `~/workspace/tools/repos/2anh-zalo-bot/`.

Lệnh đã chạy (ngày 2026-11-09 01:01):

```
git clone https://github.com/timaivn/2anh-zalo-bot ~/workspace/tools/repos/2anh-zalo-bot
```

Kết quả: thành công. Commit `9ab55105c83487588e66b55f0ef66894224250a7`,
ngày 2026-11-03, bản **v2.66.1**. Thư mục repo nặng **30 MB** sau khi cài gói.

Lưu ý: phải clone đúng địa chỉ `timaivn/2anh-zalo-bot` (địa chỉ do người
dùng đưa). Bản hướng dẫn trong repo có ví dụ dùng địa chỉ gốc khác —
không dùng địa chỉ đó.

## 3. Cài các gói cần thiết

Trong thư mục repo, chạy:

```
npm ci
```

Kết quả thật: `added 88 packages in 4s`, thoát mã 0 (thành công).
Cảnh báo duy nhất: gói `crypto-js@4.2.0` đã ngừng phát triển — đây là
gói của thư viện `zca-js` trong repo, không phải do chúng ta chọn, cứ
để vậy, không sửa.

## 4. Tạo file `.env` (file chứa bí mật)

File `.env` nằm trong thư mục repo. Nó có **15 dòng khóa**: 14 khóa
bắt đầu bằng `ZALO_` và 1 khóa `ZCA_PORT`. Quyền file là **0600**
(chỉ chủ file đọc được). Nội dung token **không bao giờ** ghi ra
chat hay file tài liệu — ở đây chỉ ghi là "đã tạo".

Các khóa chính (tên khóa, không phải giá trị):

- `ZALO_BRIDGE_PORT=3873` — cổng cầu WebSocket nối với "bộ não".
- `ZALO_BRIDGE_TOKEN` — token ngẫu nhiên 64 ký tự hex, sinh bằng
  crypto lúc tạo file. Token này dùng để xác thực các lệnh điều khiển.
- `ZCA_PORT=3872` — cổng web + API điều khiển của sidecar.
- `ZALO_DASHBOARD_PORT=3880` — cổng dashboard gốc của repo (không dùng
  được vì cần Hermes, xem §7).
- `ZALO_GROUP_REPLY_ONLY_TAGGED=true` — trong nhóm, bot chỉ trả lời
  khi được tag.
- `ZALO_DM_POLICY=owner-only` — tin nhắn riêng chỉ chủ nhân được dùng.
- `ZALO_ALLOW_ALL_USERS=false` — không cho mọi người dùng công cụ.
- `ZALO_CONFIRM_DANGEROUS=false` — thao tác nguy hiểm cần xác nhận.
- 5 khóa giới hạn tốc độ / chống nhắn dồn (mặc định của repo):
  gửi dồn 5 tin, giãn 3 giây, chờ tối đa 20 giây; 6 tin trong 15 giây
  thì bot im 90 giây.

Hai thứ để trống lúc đầu, nay **đã điền xong**:

- `ZALO_ALLOWED_USERS` — **đã điền UID chủ nhân** sau khi đăng nhập
  xong và lấy UID (xem file 02 §5). Lúc mới cài (09/11) còn để trống.
- `HERMES_HOME` — không đặt, vì không có Hermes.

**Không chạy `npm run install:hermes`** (không có Hermes để cài vào)
và **không bật VieNeu** (RAM không đủ — xem file 04 trong thư mục ideas
và §6 dưới đây).

## 5. Khởi động sidecar — nay chạy bằng systemd (từ 06/12)

**Cách cũ (09/11, chỉ còn giá trị tham khảo):** chạy tay bằng lệnh
`setsid nohup node server.js ...` — tiến trình tách khỏi cửa sổ lệnh,
PID ghi vào `data/sidecar.pid`. Cách này **không còn dùng nữa**.

**Cách hiện tại:** sidecar chạy dưới dạng systemd service tên
`zalo-sidecar` (cài ngày 06/12), tự động chạy lại khi dừng hoặc khi máy
khởi động lại (`Restart=always`, giới hạn RAM 1 GB). Kiểm tra nhanh:

```
systemctl status zalo-sidecar
```

- Muốn dừng hẳn để bảo trì: `systemctl stop zalo-sidecar` (nhờ Muse
  làm, đừng tự dừng khi chưa hỏi — watchdog sẽ khởi động lại sidecar
  nếu nó thấy service dừng ngoài ý muốn).
- Muốn chạy lại sau khi sửa `.env`: `systemctl restart zalo-sidecar`.
- Bản chính của file service lưu trong thư mục goal
  (`hidden_files/zalo-sidecar.service`); watchdog tự copy lại vào hệ
  thống nếu bản đó bị mất (xem file 04 §1).

Sau khi sửa `.env` thì khởi động lại sidecar để nó đọc lại file mới.
Việc sidecar có tự đọc lại `.env` khi đang chạy hay không là
`[CHƯA KIỂM CHỨNG]` — cứ khởi động lại cho chắc.

## 6. Kiểm tra sidecar có đang chạy không

Chạy 3 kiểm tra sau (kết quả mẫu đo lúc sidecar đang chạy tốt):

**a. Service còn chạy không:**

```
systemctl is-active zalo-sidecar
```

Kết quả kỳ vọng: `active`.

**b. Cổng 3872 có đang nghe không:**

```
ss -ltn | grep 3872
```

Kết quả: `LISTEN ... 127.0.0.1:3872` — đang nghe, chỉ trên máy này
(không mở ra ngoài mạng).

**c. Hỏi trạng thái qua web nội bộ:**

```
curl http://127.0.0.1:3872/api/status
```

Khi đã đăng nhập, kết quả dạng: `"status": "logged-in"` và `"user"`
có tên hiển thị thay vì `null` (lúc chưa đăng nhập thì là `idle` /
`user: null`).

```
curl http://127.0.0.1:3872/api/health
```

Khi đã đăng nhập và đang chạy tốt: `zalo.status` là `logged-in`,
`zalo.userId` và `zalo.displayName` có giá trị, `database.ready: true`,
`messageCount` là số tin đã lưu (hàng chục nghìn tin tới 06/12).
Chữ `degraded` ở trường sức khoẻ là **bình thường khi idle** (không có
client cầu nối nào đang gắn) — tín hiệu sống thật là listener
`connected`, xem file 04 §2.

**d. Đọc log khởi động** (`logs/sidecar.log`):

```
[boot] chưa có phiên — cần quét QR
ZCA UI running at http://127.0.0.1:3872
```

là log của lần khởi động đầu tiên (09/11). Khi đã đăng nhập, log sẽ
ghi phiên đã lưu và listener đang nghe thay vì "chưa có phiên".

**Lưu ý về cổng 3873:** cổng cầu WebSocket (3873) **chỉ mở sau khi
đăng nhập Zalo xong**. Code `server.js` chỉ gọi `startHermesBridge`
sau khi đăng nhập thành công. Vì vậy lúc chưa đăng nhập, kiểm tra
cổng sẽ chỉ thấy 3872 — đó là đúng, không phải lỗi. Hiện tại đã đăng
nhập nên cả 3872 và 3873 đều đang nghe.

## 7. Hai thứ KHÔNG chạy được (và vì sao không phải lỗi)

**a. Công cụ `doctor` của repo — FAIL.**

```
npm run doctor
```

Kết quả: exit 1, một dòng duy nhất —
`[FAIL] hermes-layout - Không tự tìm thấy Hermes Agent`.
Đọc code (`scripts/hermes-install-lib.js`, dòng 724–741): doctor dừng
ngay sau check đầu tiên nếu không tìm thấy Hermes; 8 check còn lại
không bao giờ chạy. "Doctor đủ 9 mục" chỉ có nghĩa khi có Hermes.
Với hướng MuseAI (không Hermes), doctor FAIL là **đúng như dự kiến**,
không phải lỗi cài đặt. Đừng chạy lại nhiều lần để "cho xanh".
Kiểm chứng thay thế là 3 kiểm tra ở §6.

**b. Dashboard gốc của repo (cổng 3880) — KHÔNG chạy được.**

Đã thử 3 lần (đúng giới hạn của plan, không thử lần 4):

1. Chạy nền `node dashboard/server.js`: không nghe cổng 3880.
2. Chạy trực tiếp: thoát ngay, mã 1.
3. Đọc code tìm nguyên nhân: `dashboard/lib/paths.js:5` bắt buộc phải
   có `HERMES_HOME`, không có thì ném lỗi và thoát.

Dashboard gốc lưu mọi dữ liệu dưới `<HERMES_HOME>/zalo/dashboard/`
và đọc `config.yaml`, `.env`, `state.db` của Hermes — không có Hermes
thì không chạy được. **Đừng chạy `npm run dashboard`.** Dùng dashboard
MuseAI thay thế (xem file 02 và 03).

## 8. Dừng sidecar

Khi cần dừng để bảo trì (ví dụ: sửa `.env` rồi khởi động lại):

```
systemctl stop zalo-sidecar
```

rồi chạy lại bằng `systemctl start zalo-sidecar` (hoặc `restart` gộp
cả hai). Kiểm tra lại bằng `curl http://127.0.0.1:3872/api/status` —
nếu không còn trả lời nữa nghĩa là đã dừng. **Không dùng lệnh dừng
mạnh (`kill -9`) trừ khi service không dừng được.** Lệnh cũ
`kill $(cat data/sidecar.pid)` chỉ dùng khi service systemd không có
mặt (máy chưa cài service) — hiện tại đã có service nên ưu tiên
`systemctl`.

## 9. Sidecar có tự chạy lại sau khi máy khởi động lại không?

**Có — từ 06/12.** Sidecar chạy bằng systemd service `zalo-sidecar`
(`Restart=always`, service được bật sẵn), cộng thêm **watchdog kiểm
tra mỗi 1 phút**: nếu sidecar dừng, watchdog khởi động lại trong
khoảng 1–2 phút. Nếu máy ảo bị thay mới và file service trong hệ thống
bị mất theo, watchdog tự copy lại bản chính từ thư mục home rồi bật
lên — thời gian chết sau boot khoảng 1–2 phút.

Lưu ý còn lại: listener Zalo thỉnh thoảng tự rớt (mã 1006, khoảng vài
giờ một lần) rồi sidecar dừng theo; watchdog đã xử lý việc chạy lại,
người dùng **không cần làm gì** — xem file 04 §1.

**⚠️ Điều kiện tiên quyết — deploy mới rất dễ sót (sự cố 07/12/2026):**
câu "watchdog tự cài lại unit" ở trên CHỈ đúng khi watchdog đã được
**đăng ký thành cron thật trên Muse của máy đó**. File mô tả
`ops/crons/zalo-sidecar-watchdog-1m.md` nằm trong repo không tự chạy —
một lần deploy cho tài khoản mới đã bỏ qua bước đăng ký này, và khi VM
bị thay mới xoá unit, sidecar chết hẳn nhiều giờ không ai dựng lại,
dashboard báo ECONNREFUSED tới khi kiểm tra thủ công. Checklist chốt
deploy, thiếu một mục là chưa xong:

1. Cài service bằng script `ops/install-sidecar-service.sh` (cài unit
   từ bản chính trong home + enable + kiểm chứng `/api/status`).
2. Đăng ký cron `zalo-sidecar-watchdog` theo file mô tả trong
   `ops/crons/` (nhớ bước bỏ qua khi sidecar đang chờ quét QR).
3. Mở danh sách cron đang hoạt động trên Muse của máy đích và xác
   nhận job watchdog có mặt + enabled; chờ lượt chạy đầu tiên yên lặng.

## Nguồn kiểm chứng

- `../docs/01-kiem-ke-tools-va-vm.md`
  (Node v24.22.1, npm 10.9.4, RAM 537 Mi lúc đó, ổ đĩa 136 GB trống).
- `../docs/05-cai-dat-va-doctor.md`
  (clone, `npm ci`, `.env`, doctor FAIL, dashboard FAIL, sidecar PASS).
- `../docs/16-dashboard-va-tu-chay-lai-24-7-p7.md`
  (kế hoạch tự chạy lại 24/7, watchdog, cron).
- `../docs/progress.md`
  (09–10/11: điều tra sidecar dừng, đặt bẫy crash; 06/12: service
  systemd `zalo-sidecar` đã cài, watchdog 1 phút).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/package.json` (script `start`
  = `node server.js`, script `dashboard` = `node dashboard/server.js`).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/scripts/hermes-install-lib.js`
  dòng 724–741 (doctor dừng sau check `hermes-layout`).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/dashboard/lib/paths.js` dòng 5
  (dashboard bắt buộc `HERMES_HOME`).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/server.js` dòng 184
  (`startHermesBridge` chỉ gọi sau khi đăng nhập).
- Kiểm tra live 06/12/2026: service `zalo-sidecar` enabled + active,
  `/api/health` trả `logged-in`, listener `connected`.

## Đã sửa so với bản 09/11

- §4: `ZALO_ALLOWED_USERS` nay đã điền UID chủ nhân (trước đây để trống).
- §5: khởi động tay bằng `nohup` → chạy bằng systemd service
  `zalo-sidecar` (cài 06/12); thêm lệnh `systemctl status/stop/start/restart`.
- §6: kiểm tra tiến trình bằng `pgrep` → kiểm tra service bằng
  `systemctl is-active`; kết quả mẫu cập nhật theo trạng thái đã đăng
  nhập (kho tin hàng chục nghìn tin, `degraded` bình thường khi idle).
- §8: dừng bằng `kill` → ưu tiên `systemctl stop`; `kill` chỉ còn là
  phương án khi service không có mặt.
- §9: "không tự chạy lại, chưa duyệt" → **đã tự chạy lại** (systemd +
  watchdog 1 phút, cài 06/12); thêm ghi chú watchdog tự cài lại file
  service khi máy bị thay mới và nhịp rớt listener 1006.
