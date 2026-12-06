# ZaUI whitelist + token — danh sách component được dùng + luật cấm

Nguồn: `~/workspace/miniapp-zalo/kien-thuc-xay-dung-miniapp/03-uiux-zaui-thiet-ke.md`
(tra cứu 2026-11-28) + file hợp nhất §5.3 / §10.2a (30/11/2026).

## 1. Whitelist — 34 mục được xuất ra từ `zmp-ui@1.11.15-2`

Danh sách này đọc từ file xuất khẩu `index.d.ts` của gói `zmp-ui@1.11.15-2`
(phát hành 14/10/2026, tra cứu 2026-11-28) — nguồn thứ cấp (code đã phát
hành), không phải tài liệu chính thức của Zalo, vì trang tài liệu ZaUI
chính thức (`docs.zalo.me/docs/za-ui/`) **không mở được** ngày 2026-11-28.
Props đầy đủ từng component vẫn **CHƯA XÁC MINH** (chỉ đọc được danh sách
tên + props của 4 component Modal/Sheet/Button/Input từ gói cũ
`zmp-zaui@1.0.0` — chưa chắc khớp bản hiện tại).

**Chỉ dùng 34 mục này** (cộng 3 hook):

```
App, Button, Icon, List, Input, Avatar, Modal, Sheet, Tabs, Page,
ZMPRouter, AnimationRoutes, Text, Box, Checkbox, Radio, Switch,
Progress, Spinner, Slider, Header, Select, SnackbarProvider, Picker,
DatePicker, BottomNavigation, Swiper, ImageViewer, Stack, ZBox,
Center, Cluster, Grid, Calendar
```

Hook dùng kèm: `useTheme` (lấy/đổi giao diện sáng-tối), `useNavigate`
(chuyển trang), `useSnackbar` (hiện thông báo ngắn). Cộng các hàm chuyển
trang của `react-router-dom` (`Route`, `useLocation`, `useParams`,
`useSearchParams`, `useRouteError`).

11 component có bằng chứng từ tài liệu chính thức (Tutorial Coffee Shop
Bước 2) — dùng được chắc chắn hơn cả: xem file 03 §1.3a.

## 2. Danh sách CẤM / chưa xác minh — không dùng khi chưa xác minh

| Component | Vì sao chưa dùng |
|---|---|
| `portal`, `trigger` | Có trong gói (35 thư mục) nhưng **không thấy xuất ra** trong `index.d.ts` — **CHƯA XÁC MINH** có dùng được không, hay chỉ là bộ phận nội bộ của gói |
| `ProductPicker`, `DisplayPrice` | Chỉ có bằng chứng từ Tutorial Coffee Shop — **CHƯA XÁC MINH** nằm trong gói nào |
| Header / BottomNavigation tự chế | **Cấm** — dùng `Header` / `BottomNavigation` của ZaUI, không tự chế bằng `<div>` |
| Modal / Dropdown / DatePicker tự chế | **Cấm** — dùng `Modal` / `Sheet` / `Select` / `DatePicker` của ZaUI |
| Component ngoài 2 danh sách trên | Hỏi người viết code trước khi đưa vào thiết kế |

Phiên bản mới hơn: `1.12.0-beta.1` là beta — **CHƯA XÁC MINH**, không dùng
cho production. Gói `zaui-tokens` riêng ("ZaUI Components Tokens", 0.1.8,
cập nhật 21/11/2024) có thật trên npm nhưng nội dung + cách dùng chính thức
**CHƯA XÁC MINH**; token dùng trong thực tế đã đọc được từ `zaui.less` của
`zmp-ui` (§3 dưới đây).

## 3. Token màu — đọc từ file `zaui.less` đã phát hành

File `zaui.less` đi kèm gói `zmp-ui@1.11.15-2` là bảng token đặt tên sẵn
(màu/chữ/bóng đổ) — designer chọn tên trong bảng, không tự bịa mã hex.

| Token | Giá trị (sáng / tối) | Dùng cho |
|---|---|---|
| `--zaui-light-color-primary` / dark | `#006af5` / `#006af5` | Màu chính — nút chính, link, mục tab đang chọn |
| Chữ trên nền màu chính | `#ffffff` / `#ffffff` | Chữ trên nút chính |
| Chữ chính | `#141415` / `#f4f5f6` | Chữ nội dung chính |
| Nền trang (body) | `#e9ebed` / `#000000e6` | Nền trang |
| Thành công | `#34b764` | Icon thành công, trạng thái OK |
| Lỗi / nguy hiểm | `#dc1f18` | Chữ lỗi, nút nguy hiểm (bấm: `#a51712`) |
| Cảnh báo | `#e8ba02` | Trạng thái cảnh báo |
| Nút phụ xanh | nền `#d6e9ff`, chữ `#006af5` | Nút phụ (bản tối: nền `#03316d`, chữ `#8fc1ff`) |
| Nút phụ trung tính | nền `#e9ebed`, chữ `#141415` | Nút phụ (bản tối khác — xem `zaui.less`) |
| Nút bị vô hiệu hóa | nền `#d6d9dc`, chữ `#b9bdc1` (tối: nền `#36383a`, chữ `#53575a`) | Nút mờ khi chưa đủ điều kiện bấm |
| Ô nhập | viền thường `#b9bdc1`, khi chạm `#006af5`; chữ lỗi `#dc1f18` | Input |
| Checkbox / Radio đã chọn | nền `#006af5`, tick trắng | Ô chọn |
| Switch bật / tắt | `#006af5` / `#b9bdc1`, tay gạt trắng | Công tắc gạt |
| BottomNavigation | chữ thường `#767a7f`, mục đang chọn `#006af5` (tối: `#52a0ff`) | Tab bar |
| Spinner | viền `#d6d9dc`, chấm xoay `#006af5` | Vòng xoay chờ |
| Progress | phần xong `#006af5`, nền `#ffffff` | Thanh tiến độ |
| Snackbar | đủ 7 trạng thái: mặc định, success, info (`#52a0ff`), error, warning, download, disconnect/connect | Thông báo ngắn |

Dark mode: 2 bộ token sáng/tối + cơ chế `body[zaui-theme="dark"]` + hook
`useTheme`. Khi nào tự bật, có bắt buộc không thì **CHƯA XÁC MINH** trong
tài liệu thiết kế chính thức.

## 4. Luật cấm về màu — không gán chéo hệ mã

- **Mâu thuẫn token màu — CHƯA XÁC MINH, project chốt bằng ADR:** token màu
  thật trong code VLST là **`#0369a1`**, khác `#006af5` trong brief ZaUI.
  Mỗi project chốt token màu chính của mình bằng ADR riêng (ghi rõ nguồn
  token + ngày chốt), không copy token của project khác sang.
- Mã NL300/NL700/NL500/BL300/GL300/OL300/RL300 trong Design Guidelines có
  hex **CHƯA XÁC MINH** (chỉ thể hiện bằng hình ảnh) — không tự gán hex từ
  bảng `zaui.less` cho các mã này.
- Mã xanh `#0068ff` (đo từ website Zalo, nguồn thứ cấp) khác `#006af5`
  (token ZaUI) — không gộp hai số này. Làm Mini App thì dùng `#006af5`
  theo token ZaUI.
- Muốn đổi màu chủ đạo (vd xanh ZaUI sang màu thương hiệu của quán):
  đổi token `--zaui-light-color-primary` (nhờ người làm code) hoặc dùng
  tính năng đổi màu trong Zalo Mini App Studio — không sửa mã hex rải rác
  từng màn hình.
- Cỡ chữ: các mức 20/18/16/15/14/12/10 pt, phông nhất quán với phông hệ
  thống chạy Zalo. Tỉ lệ tương phản tối thiểu (vd 4.5:1) mà Zalo yêu cầu
  (nếu có) vẫn **CHƯA XÁC MINH**.

## 5. Luật layout + trạng thái

- Bottom bar ≤ 4 tab; nút "+" giữa có tính vào 4 tab không thì **CHƯA
  XÁC MINH**.
- Safe-area: tôn trọng Zalo Header + `safe-area-inset-top/bottom` trên
  iOS/Zalo; không đặt button/thông tin dưới menu cố định góc trên bên phải
  của Zalo. Quy cách safe-area chính thức bằng văn bản **CHƯA XÁC MINH** —
  kiểm tra trên điện thoại thật, ghi 1 dòng safe-area đã kiểm tra trên máy
  nào vào mỗi màn hình trong SCREENS.md.
- Ma trận 5 trạng thái cho mọi màn hình: loading / empty / error / success /
  offline. Màn hình trống (Empty) **không có chuẩn Zalo** — tự thiết kế,
  ghi rõ trong SCREENS.md. Trong gói `zmp-ui` cũng **không có component
  nào tên "empty"**.
- Trạng thái vô hiệu hóa (disabled) có token riêng — nút mờ đi khi chưa đủ
  điều kiện bấm là hành vi đã có sẵn trong ZaUI, không tự vẽ kiểu mờ khác.
- Kiểm tra trên cả Android + iOS (nút "trở lại" Android ở góc trên bên
  trái, iOS vuốt từ mép trái).
