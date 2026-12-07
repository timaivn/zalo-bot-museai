# 06 — Triển khai cho nhiều tài khoản Zalo (mỗi VM một tài khoản)

> Viết cho người không biết code. Mọi bước dưới đây đã kiểm chứng trên VM
> đầu tiên (tài khoản Tuấn Phong, chạy từ 09/11/2026, phiên đăng nhập từ
> 03/12/2026 vẫn còn hiệu lực tới 07/12/2026).

## Nguyên tắc vàng: code thì chung, cấu hình thì riêng

Code trong repo này **không gắn với tài khoản nào cả** — cùng một bộ code
chạy được cho bao nhiêu tài khoản cũng được. Cái làm nên "tài khoản này"
chỉ có 3 thứ, đều nằm ngoài code:

| Thứ | Nằm ở đâu | Ghi chú |
|---|---|---|
| Bridge token (mật khẩu riêng giữa sidecar và adapter) | `.env` trong thư mục sidecar | Mỗi tài khoản một token riêng, sinh ngẫu nhiên |
| UID chủ nhân | `ZALO_ALLOWED_USERS` trong `.env` | Dãy số dài 17–21 chữ số, không phải số điện thoại |
| Phiên đăng nhập Zalo | `data/session.json` trong thư mục sidecar | Tạo ra bằng cách quét QR lần đầu |

Vì vậy triển khai tài khoản thứ hai **không sửa một dòng code nào** — chỉ
làm lại 5 bước dưới đây trên VM mới, bằng tài khoản Zalo mới.

**Một VM = một tài khoản Zalo.** Mỗi sidecar chỉ giữ được một phiên đăng
nhập. Muốn 2 tài khoản trên cùng một VM thì phải chạy 2 sidecar với 2 cổng
khác nhau — việc nâng cao, không nên làm nếu không biết code.

## 5 bước cho mỗi tài khoản mới

### Bước 1 — Clone code về VM mới

Trên VM mới, lấy 2 repo (giống hệt VM đầu tiên, không sửa gì):

```bash
git clone https://github.com/timaivn/2anh-zalo-bot
git clone https://github.com/timaivn/zalo-bot-museai
```

Cài dependency cho sidecar theo README của nó, rồi cài adapter:

```bash
cd zalo-bot-museai/adapter && npm install   # chỉ 1 dependency: ws
```

### Bước 2 — Tạo `.env` mới (không copy `.env` máy cũ sang)

Trong thư mục sidecar trên VM mới, chạy script có sẵn trong repo này:

```bash
bash zalo-bot-museai/ops/setup-new-account.sh /đường/dẫn/tới/2anh-zalo-bot
```

Script chỉ làm 3 việc, đều ở trên máy đó, không gửi gì đi đâu:

1. Sinh bridge token mới bằng `openssl rand -hex 32` (64 ký tự hex).
2. Hỏi UID Zalo của chủ tài khoản mới rồi ghi vào `ZALO_ALLOWED_USERS`.
3. Ghi file `.env` mới (quyền 0600 — chỉ chủ máy đọc được), kèm các giá
   trị mặc định: cổng bridge 3873, cổng dashboard 3872, `ZALO_DM_POLICY=
   owner-only`, chỉ trả lời nhóm khi được tag.

Script từ chối ghi đè nếu `.env` đã tồn tại (tránh ghi đè nhầm phiên đang
chạy); muốn làm lại thì xóa `.env` cũ trước rồi chạy lại. Nó cũng báo
ngay nếu cổng 3872/3873 trên VM mới đã bị chiếm.

Làm tay cũng được (không dùng script): copy `.env.example` ở gốc repo này
thành `.env` trong thư mục sidecar rồi điền token + UID — xem chi tiết
trong file mẫu, phần (A). **Không bao giờ copy file `.env` của VM cũ.**

### Bước 3 — Quét QR bằng điện thoại của chủ tài khoản mới

1. Chạy sidecar trên VM mới (systemd: copy `ops/zalo-sidecar.service`
   thành unit, đổi `WorkingDirectory` thành thư mục sidecar trên VM mới,
   rồi `systemctl enable --now zalo-sidecar`).
2. Mở dashboard → tab Tổng quan → bắt đầu đăng nhập QR.
3. **Chủ tài khoản mới quét mã bằng điện thoại của chính người đó.**
   Quét bằng điện thoại người khác thì sidecar sẽ đăng nhập nhầm tài
   khoản của người quét.
4. Kiểm tra: dashboard hiện đúng tên tài khoản mới + `listener connected`.
   Kiểm tra bằng lệnh: `curl http://127.0.0.1:3872/api/health` phải trả
   `logged-in` và `userId` đúng UID mới.

> **Mã QR hết hạn rất nhanh (lỗi 18005).** Mã QR đăng nhập của Zalo chỉ
> sống khoảng 1 phút rồi tự đổi mã mới. Nếu quét mà báo "Mã QR đăng nhập
> không hợp lệ hoặc đã hết hạn (18005)" thì chỉ cần tải lại trang đăng
> nhập để lấy mã mới rồi quét ngay trong vài giây. Đừng quét mã trong ảnh
> chụp màn hình hay tab mở từ lâu.

### Bước 4 — Trỏ adapter + đổi allowlist nhóm

- Copy thư mục `adapter/` sang VM mới, đặt làm connector
  `custom.zalo-sidecar` như VM đầu tiên.
- Đặt biến môi trường `ZALO_SIDECAR_DIR` trỏ tới thư mục sidecar trên VM
  mới (mặc định `~/workspace/tools/repos/2anh-zalo-bot` — giữ đúng đường
  này thì khỏi sửa gì). Adapter đọc `.env` trong thư mục đó mỗi lần chạy
  để lấy token + UID chủ nhân.
- **Đổi allowlist nhóm gửi tin.** Mặc định adapter chỉ cho gửi vào nhóm
  **Tesst** — mà nhóm Tesst là nhóm của tài khoản đầu tiên, tài khoản mới
  không có nhóm đó. Đặt `ZALO_SEND_GROUP_ALLOWLIST` trong `.env` thành ID
  nhóm kiểm thử của tài khoản mới (lấy ID nhóm trong dashboard, mục Danh
  bạ/nhóm). Để nguyên giá trị cũ thì adapter sẽ chặn mọi lệnh gửi với lỗi
  `guard: group_not_allowed`.

### Bước 5 — Cài cron vận hành trên VM mới

Copy 2 script `ops/poll-inbox.py` và `ops/zalo-watchdog.py` sang VM mới,
rồi tạo lại 2 cron theo định nghĩa trong `ops/crons/` (watchdog 1 phút,
poll inbox 2 phút; thêm directory-sync 06:10 và insight 06:00 nếu cần).
Cron không tự đi theo khi copy file — phải tạo lại trên VM mới.

Hai script mặc định đọc đúng đường dẫn `~/workspace/tools/repos/
2anh-zalo-bot` và health `http://127.0.0.1:3872/api/health` — giữ
nguyên đường dẫn và cổng mặc định thì không sửa gì. Đổi chỗ thì sửa bằng
biến môi trường `ZALO_POLL_DB` / `ZALO_WATCHDOG_REPO`.

## Checklist trước khi coi là xong (mỗi tài khoản)

- [ ] `.env` mới: token mới (64 ký tự hex), `ZALO_ALLOWED_USERS` đúng UID mới.
- [ ] Health trả `logged-in` + `listener connected` + đúng `userId` mới.
- [ ] `python3 adapter/bin/client.py list-tools` liệt kê đủ 54 công cụ.
- [ ] Allowlist nhóm đã đổi sang nhóm kiểm thử của tài khoản mới.
- [ ] Gửi thử 1 tin chữ vào nhóm kiểm thử, kiểm chứng tin tới nơi bằng
      lịch sử nhóm (không tin vào ack `null` — xem file 08).
- [ ] Cron watchdog + poll inbox đang chạy trên VM mới.
- [ ] Dashboard để ở chế độ mặc định an toàn: Auto AI chat OFF, HITL ON.

## Những thứ KHÔNG BAO GIỜ copy từ VM cũ sang VM mới

| Thứ | Vì sao không copy |
|---|---|
| `data/session.json` | Phiên đăng nhập của tài khoản cũ. Copy sang là đăng nhập nhầm tài khoản cũ. |
| `.env` | Chứa token + UID của tài khoản cũ. |
| `data/zalo.sqlite` | Kho tin nhắn của tài khoản cũ. VM mới tự tạo kho mới khi đăng nhập. |
| `docs-museai/` | Chứa UID, thread ID và tên thật của chủ tài khoản cũ — đã loại khỏi repo, đừng copy tay. |
| Bất kỳ file `.log`, `.bak`, `__pycache__` nào | Rác vận hành của máy cũ, không có giá trị triển khai. |

## Hỏi đáp nhanh

**Có cần fork riêng repo cho mỗi tài khoản không?**
Không. Tất cả tài khoản dùng chung một repo, một bộ code. Mỗi VM clone
cùng 2 repo về rồi cấu hình riêng bằng `.env` của nó.

**Hai tài khoản có thấy tin của nhau không?**
Không. Mỗi sidecar giữ phiên + kho SQLite riêng trên VM của nó; adapter
và dashboard trên VM nào chỉ đọc đúng sidecar trên VM đó (qua
`ZALO_SIDECAR_DIR` + cổng localhost).

**Đổi điện thoại / mất phiên thì sao?**
Quét QR lại trên chính VM đó (xem file 02). Phiên mới chỉ ảnh hưởng tài
khoản đó, các tài khoản khác không liên quan.

**Sidecar của tài khoản mới rớt liên tục thì sao?**
Để watchdog tự chạy lại (xem file 04). Rớt tiến trình không mất phiên —
phiên nằm trong `session.json`, khởi động lại là đăng nhập lại ngay.
