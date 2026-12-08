# 09 — Nâng cấp adapter lên full quyền gửi (phương án B)

Ngày làm: 08/12/2026. User duyệt phương án B lúc 06:55, duyệt gói thực hiện lúc
06:56. Chưa push lên GitHub — file trong repo này đang chờ duyệt push riêng.

## Phương án B nghĩa là gì (nói đơn giản)

Trước đây Muse chỉ được gửi tin vào **nhóm Tesst** (nhóm kiểm thử). Từ nay Muse
được gửi vào **mọi nhóm và mọi tin nhắn riêng** trên Zalo của chủ nhân.

Giữ nguyên, không đổi:

- **Mọi tin gửi thật vẫn cần chủ nhân duyệt đúng nội dung trước.** Không có tin
  nào tự gửi.
- Chỉ chủ nhân được gửi (người khác không gửi được qua adapter).
- Nhịp gửi: 5 tin dồn, 20 tin/phút; gửi dồn 6 tin/15 giây thì im 90 giây.
- Luật đọc lịch sử trước khi gửi (P3.2): phải đọc lịch sử đúng thread qua
  adapter trong 2 giờ qua, nếu không lệnh gửi bị chặn.

## Đã mở thêm những gì (adapter v1.7 → v1.8, 54 → 79 công cụ)

25 công cụ mới, chia theo nhóm:

- **Quản lý nhóm (13):** đổi tên nhóm, thêm thành viên, xóa thành viên, thêm/bớt
  phó nhóm, xem + duyệt thành viên đang chờ vào nhóm, bật/tắt link mời vào nhóm,
  xem chi tiết link nhóm, tạo nhóm mới, mời một người vào nhiều nhóm, vào nhóm
  bằng link.
- **Poll / ghi chú (3):** khóa poll, thêm lựa chọn vào poll, tạo ghi chú trong nhóm.
- **Gửi (4):** gửi sticker, gửi link, chuyển tiếp tin nhắn, xem tin nhắn cloud.
- **Hồ sơ (2):** đổi tiểu sử tài khoản, đổi trạng thái hoạt động (online/bận…).
- **Kết bạn (1):** chấp nhận lời mời kết bạn.
- **Đọc live (1):** đọc lịch sử nhóm trực tiếp qua cầu nối.
- **Thu hồi tin (1):** thu hồi tin đã gửi qua Control API `/recall`.

Các hàm nguy hiểm trong nhóm này bắt buộc `confirmed=true` (duyệt từng lần):
đổi tên nhóm, thêm/xóa thành viên, thêm/bớt phó nhóm, duyệt thành viên chờ,
bật/tắt link nhóm, tạo nhóm, mời vào nhiều nhóm, vào nhóm bằng link, khóa poll,
đổi tiểu sử, đổi trạng thái. Tạo nhóm và mời một người vào nhiều nhóm vẫn duyệt
từng lần như mọi tin gửi.

## Đã sửa 2 điểm yếu nền trước khi mở rộng (guides/08 mục 7.1/7.2)

- **7.1 — Watchdog kiểm chứng quá nhanh:** `RESTART_VERIFY_WAIT_SECS` tăng từ
  12 giây lên **60 giây** trong `ops/zalo-watchdog.py` (cả bản repo và bản live),
  vì sidecar khởi động lạnh + nối listener mất 40–60 giây. Hết báo
  `restart_failed` giả do kiểm chứng sớm.
- **7.2 — Poll chỉ kiểm tra HTTP 200:** `ops/poll-inbox.py` giờ kiểm tra thêm
  `zalo.status == logged-in` + listener `connected`. Sidecar "điếc" (mất
  listener mà HTTP vẫn trả 200) sẽ bị phát hiện, không tưởng là ổn nữa.
- **7.3 chưa sửa:** sau restart, sidecar có thể chạy không phiên trong khi
  `needsRelogin=false`. Vẫn cần kiểm tra phiên thật bằng `/api/status` có
  `user_id` không.

## Những gì KHÔNG mở (vẫn đóng)

- **Tầng 2 (nguy hiểm):** giải tán nhóm, chặn người, hủy kết bạn, xóa hội
  thoại/tin nhắn, chức năng tiền bạc. Muốn mở phải duyệt riêng từng cái.
- **Gửi hàng loạt** (`/broadcasts`): 1 tin gửi tới nhiều người cùng lúc — dễ bị
  Zalo coi là spam, khóa tính năng.
- **Tự gửi:** không có code nào tự gửi tin. Muốn bot tự trả lời vẫn phải viết
  code mới + duyệt danh mục an toàn riêng.

## Giới hạn đã biết (đừng hứa hơn)

- **Thu hồi tin cần mã tin:** lệnh `send` của cầu nối KHÔNG trả `msgId`, nên
  tool thu hồi bắt buộc người dùng cung cấp cả `msgId` VÀ `cliMsgId` (chữ số,
  lấy từ tin thô trong lịch sử). Chỉ thu hồi được tin của chính tài khoản này;
  người nhận có thể đã đọc trước.
- **Đọc lịch sử nhóm live vẫn lỗi phía Zalo:** tool `zalo_get_group_chat_history`
  gọi live lỗi 2/2 lần ngày 08/12 ("Thao tác Zalo thất bại") dù sidecar đang
  đăng nhập + listener đã nối — giống `zalo_find_user_by_username`. Giữ tool,
  đọc lịch sử chính vẫn qua kho SQLite.
- **Chấp nhận kết bạn cần công tắc:** `.env` sidecar phải bật
  `ZALO_FRIEND_TOOLS=true` (đã bật từ 11/11/2026).

## Allowlist gửi thay đổi thế nào

- Trước: `ZALO_SEND_GROUP_ALLOWLIST` không đặt trong `.env` → mặc định chỉ
  nhóm Tesst (`6387627562054942050`).
- Nay: đã thêm đúng 1 dòng `ZALO_SEND_GROUP_ALLOWLIST=*` vào `.env` sidecar.
  Guard (`bin/guard.mjs`) hiểu `*` = mọi nhóm đều qua. DM vốn đã mở hết
  (không đặt `ZALO_SEND_DM_ALLOWLIST`).
- Đổi lại phạm vi khác (ví dụ chỉ một số nhóm) vẫn cần duyệt riêng.

## Kiểm chứng đã làm ngày 08/12 (không gửi tin thật nào)

- `list-tools`: đúng **79 công cụ** (staging + live).
- Test đơn vị live **99/99 PASS**: `context-guard` 8/8, `group-tools` 29/29 (mới),
  `interactions` 24/24, `kb` 11/11, `pending` 10/10, `settings` 8/8, `guard` 9/9
  (mới — gồm allowlist `*`). `node --check` PASS 11 file `.mjs`.
- Guard `*` test riêng 6/6 PASS.
- Gọi thử chỉ-đọc: `zalo_get_status` trả logged-in (Tuấn Phong);
  `zalo_get_pending_group_members` nhóm Tesst trả `{"users": null}`.
- Sidecar sau restart 07:08: logged-in, listener connected, `needsRelogin=false`.

## Cách test gửi thật (cần duyệt riêng từng nội dung)

1. Chủ nhân duyệt đúng nội dung tin + đúng nhóm nhận (bắt đầu bằng nhóm Tesst).
2. Agent gọi `zalo_reply_context` (hoặc `zalo_get_history`) của đúng thread trước
   (luật P3.2), rồi mới gọi lệnh gửi.
3. Kiểm chứng bằng cách đọc lại lịch sử thread trong kho SQLite — `call-tool`
   không trả `msgId`.
4. Test thu hồi: chỉ thử với tin vừa gửi trong nhóm Tesst, cần `msgId` +
   `cliMsgId` lấy từ tin thô trong lịch sử.

## 2 điểm lệch phát hiện khi review (chưa sửa)

- Sidecar live vẫn chạy `zca-js` **2.3.0** trong khi guide 06 nói đã lên 2.4
  (không có thư mục `vendor/` — bước build 2.4 chưa từng làm trên VM này).
- Script mới `ops/install-sidecar-service.sh` mặc định đọc bản chính của unit
  tại `~/workspace/zalo-bot-museai/ops-state/` — thư mục này không tồn tại.
  Bản chính thật ở `hidden_files/zalo-sidecar.service` (giống hệt bản trong
  `/etc`). Chạy script không tham số sẽ lỗi; gọi kèm tham số đường dẫn thật
  hoặc tạo thư mục ops-state rồi copy unit vào.
