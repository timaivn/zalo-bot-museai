# 03 — Sử dụng dashboard MuseAI

Dashboard MuseAI là trang quản trị của bot Zalo, thay cho dashboard gốc
của repo (dashboard gốc không chạy được vì cần Hermes — xem file 01 §7).
Dashboard MuseAI là artifact fullstack `dashboard-zalo-bot`, đã pin lên
sidebar.

**Trạng thái: dashboard đã build xong 01:21 09/11 và đang chạy tốt
(06/12).** Giao diện thật và nút bấm thật đã kiểm chứng, kể cả phần sau
đăng nhập: trạng thái thật (đã đăng nhập, listener đang nghe, kho tin
hàng chục nghìn tin), danh sách nhóm thật, gửi tin thật đã thử 09/11.

> Số lượng action của dashboard: **32 action** (đếm từ source
> `server/src/actions.ts`, 06/12/2026: 14 core + 16 đợt-2 + 2 cài đặt).
> Con số 34 từng xuất hiện trong một lần kiểm tra artifact là đếm nhầm —
> đã đếm lại từ source.

## 1. Mở dashboard

Mở artifact `dashboard-zalo-bot` trên sidebar của MuseAI. Không có link
công khai — chỉ người dùng mở được từ tài khoản của mình.

## 2. Các mục trong dashboard

### 2.1 Trạng thái tổng quan

- Trạng thái sidecar: `idle` (chưa đăng nhập), `qr-pending` (đang chờ
  quét mã), `logged-in` (đã đăng nhập).
- Tài khoản đã đăng nhập hay chưa (tên + UID khi đã đăng nhập).
- Số tin nhắn đã lưu trong SQLite, bridge có client nào gắn không.
- RAM khả dụng và thời gian sidecar đã chạy.
- Dữ liệu làm mới tự động mỗi vài giây.

Hiện tại (đã đăng nhập): trạng thái `logged-in`, listener `connected`,
kho tin hàng chục nghìn tin, `health=degraded` là **bình thường khi idle**
(không có client cầu nối) — xem file 04 §2.

### 2.2 Tài khoản Zalo (đăng nhập QR)

Xem file 02 — mục này là nơi tạo mã QR, quét mã bằng điện thoại,
xem trạng thái đăng nhập và đăng xuất (có xác nhận trước khi đăng xuất).
Khi chưa đăng nhập, mục này đặt lên đầu dashboard. Hiện đã đăng nhập
nên mục này chỉ hiện thông tin tài khoản.

### 2.3 Nhóm & bạn bè

- Danh sách nhóm bot đang ở trong (tên nhóm, số thành viên) — đã xem
  được danh sách thật (hàng trăm nhóm).
- Bấm vào một nhóm để xem thành viên trong nhóm đó.
- Danh sách bạn bè và nhóm đã ghim.

Dữ liệu lấy từ sidecar qua các API `/control/groups`,
`/control/group-members`, `/control/friends`, `/control/pinned-threads`.
Chưa đăng nhập thì các danh sách này trống — đó là đúng.

### 2.4 Gửi tin

- Chọn nhóm hoặc người nhận, nhập nội dung, xem trước rồi bấm gửi.
- Tin chữ tối đa **2000 ký tự** (giới hạn của sidecar, ghi trong code).
- Chỉ gửi khi người dùng **bấm nút gửi trong dashboard**. Dashboard
  không tự gửi tin.
- **Đã gửi tin thật:** ngày 09/11 đã gửi thử 1 tin chữ + 1 tin thoại
  vào nhóm Tesst (nhóm + nội dung đã duyệt trước, Q4) và kiểm chứng độc
  lập qua lịch sử nhóm — cả hai đều tới nơi (V6/V10 PASS). Ngoài 2 tin
  thử đó, **không gửi tin thật nào khác** nếu chưa duyệt.
- Tin thoại: gửi file .aac (giọng native chính + Piper dự phòng) — đã
  gửi thử thật và Zalo đã nhận (lịch sử nhóm ghi tin kiểu voice).
- **Luật cứng P3.2 (adapter v1.7):** mọi lệnh gửi phải kèm bằng chứng đã
  đọc lịch sử đúng thread trong 2 giờ qua; chưa đọc thì lệnh gửi bị từ
  chối, không gửi.

### 2.5 Phân quyền & bảo vệ

Mục này hiển thị cấu hình hiện tại (một số mục nay cho sửa qua công tắc
cài đặt — xem §2.8):

- `ZALO_ALLOWED_USERS`: **đã điền UID chủ nhân** (xem file 02 §5). Bot
  đã phân biệt được ai là chủ.
- `ZALO_DM_POLICY=owner-only`: tin nhắn riêng chỉ chủ nhân được dùng.
- `ZALO_GROUP_REPLY_ONLY_TAGGED=true`: trong nhóm, bot chỉ trả lời khi
  được tag.
- Giới hạn tốc độ: gửi dồn 5 tin, 6 tin trong 15 giây thì bot im 90 giây.
- Lớp chặn gửi của adapter: chỉ chủ nhân được gửi; nhóm chỉ gửi vào nhóm
  trong allowlist (mặc định chỉ nhóm Tesst).
- Không có nút kết bạn / tạo nhóm / đổi tên nhóm thật trong dashboard
  nếu chưa duyệt riêng từng việc (xem file 05 §5).

### 2.6 Giọng nói

Hiển thị cấu hình giọng nói của bot:

- Tuyến chính: giọng native MuseAI (giọng VI nam mặc định).
- Tuyến dự phòng: Piper local (offline).
- Định dạng tin thoại: file `.aac`, mono, 24 kHz; tin thoại nên ngắn
  (dưới ~30 giây — giới hạn chính xác của Zalo `[CHƯA KIỂM CHỨNG]`).
- VieNeu không dùng (RAM không đủ).
- Đã test thật cả hai đường giọng ra file .aac và gửi thử tin thoại
  thật ngày 09/11 (xem file 04 trong thư mục ideas).

### 2.7 Nhật ký & sức khoẻ máy chủ

- Các dòng log mới nhất của sidecar (`logs/sidecar.log`).
- RAM khả dụng, cổng đang nghe (3872; cổng 3873 chỉ mở sau khi đăng nhập
  — hiện cả hai đều nghe).
- Trạng thái cơ sở dữ liệu SQLite (sẵn sàng hay không, bao nhiêu tin).

### 2.8 Công tắc tự động & hàng chờ duyệt (mới, P3.9 + P3.3, adapter v1.7)

- **Công tắc Auto AI chat / HITL** (`zalo_get_settings` /
  `zalo_set_settings`): mặc định an toàn là **Auto OFF, HITL ON** —
  bot không tự trả lời tin nhắn; mọi bản trả lời do AI soạn phải có
  người duyệt trước khi gửi. Chỉ bật Auto khi đã duyệt riêng.
- **Hàng chờ duyệt nháp** (`zalo_create/list/claim/decide/
  expire_pending_replies`): bản nháp chờ duyệt nằm trong hàng chờ,
  có người nhận duyệt / từ chối / để hết hạn. Không có nháp nào tự gửi.
- **Tìm KB** (`zalo_search_kb`): bot trả lời câu hỏi BĐS Ecopark từ KB
  Markdown (giá rao, khu/tòa, quy trình xem nhà) — mục nào không khớp
  thì trả cờ "chưa có căn cứ", không tự bịa. KB chỉ ghi giá rao / ngân
  sách tìm (tháng 11/2026), **không phải giá chốt**.

## 3. Quy tắc an toàn riêng của dashboard

- **Token đăng nhập sidecar chỉ ở phía máy chủ.** Dashboard gọi API
  sidecar qua máy chủ của nó; trình duyệt không bao giờ thấy token,
  giao diện không hiển thị token. Token đọc từ `.env` của sidecar lúc
  chạy, không ghi ra file hay log.
- **Không dùng dữ liệu mẫu giả làm dữ liệu thật.** Chưa đăng nhập thì
  hiện rõ "chưa đăng nhập", số liệu 0 thì ghi 0, không bịa tên nhóm
  hay tin nhắn mẫu.
- **Không hỏi, không lưu mật khẩu Zalo hay OTP.** Đăng nhập chỉ bằng QR.
- **Không chia sẻ công khai.** Dashboard này không có link công khai.

## Nguồn kiểm chứng

- `../docs/06-thiet-ke-dashboard-zalo-bot-museai.md`
  §2–§5 (7 mục dashboard, bảng API, quy tắc an toàn, phong cách playground).
- `../docs/04-thiet-ke-thay-the-vieneu-bang-native-piper.md`
  §2 (test thật hai đường giọng ra file .aac) và §5 (giới hạn tin thoại).
- `../docs/08-kiem-thu-gui.md`
  (gửi thử tin chữ + thoại thật vào nhóm Tesst 09/11, V6/V10 PASS).
- `../docs/14-mo-rong-adapter-p1.md`
  và `15-tra-loi-pham-vi-hep-p2.md` (mở rộng adapter, tra cứu công khai).
- `../adapter/CONNECTOR.md`
  (v1.7, 54 công cụ, P3.2/P3.3/P3.4/P3.9).
- `https://github.com/timaivn/2anh-zalo-bot/blob/main/control-api.js` dòng 82–93
  (`/control/send`: threadId phải là số, threadType 0 hoặc 1, text
  tối đa 2000 ký tự).
- Kiểm tra live 06/12/2026: artifact render tốt, đã đăng nhập, listener
  `connected`, kho tin hàng chục nghìn tin.

## Đã sửa so với bản 09/11

- Đầu file: bỏ "phần sau đăng nhập vẫn `[CHƯA KIỂM CHỨNG]`" — đã kiểm
  chứng thật (trạng thái, nhóm, gửi tin).
- §2.1: trạng thái hiện tại từ `idle`/0 tin → `logged-in`, listener
  `connected`, kho tin hàng chục nghìn tin; thêm chú thích
  `health=degraded` bình thường khi idle.
- §2.3: "chưa đăng nhập thì trống" giữ nguyên, thêm ghi chú đã xem được
  danh sách nhóm thật.
- §2.4: "chưa gửi tin thật nào / Q4 chưa duyệt" → **đã gửi thử 1 tin
  chữ + 1 tin thoại vào nhóm Tesst 09/11 (V6/V10 PASS)**; tin thoại nay
  đã gửi được (trước đây "chưa có nút gửi / `[CHƯA KIỂM CHỨNG]`"); thêm
  luật cứng P3.2 (đọc lịch sử thread trong 2 giờ trước khi gửi).
- §2.5: `ZALO_ALLOWED_USERS` nay đã điền UID; thêm lớp chặn gửi của
  adapter (chỉ chủ nhân, allowlist mặc định chỉ Tesst).
- Thêm §2.8 mới: công tắc Auto OFF/HITL ON (P3.9), hàng chờ duyệt nháp
  (P3.3), tìm KB BĐS (P3.4).
- §3: thêm dòng token đọc từ `.env` lúc chạy, không ghi ra file/log.
