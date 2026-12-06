# File 14 — Mở rộng adapter P1 (đọc sâu + lớp chặn gửi)

**Ngày làm:** 09/11/2026, khoảng 08:07–08:35 +07
**Theo:** file 12 §B P1 (kế hoạch đã duyệt 07:38) + file 13 §A2 (bản đồ hàm), §A3 (duyệt/audit), §A12 (chính sách DM)
**Trạng thái:** XONG phần đọc + lớp chặn. Công cụ gửi đã viết sẵn nhưng **ĐANG TẮT, chờ duyệt từng cái riêng**.

> Tiếng Việt đơn giản, viết cho người không biết code. Mọi con số dưới đây đều đo bằng lệnh thật, kèm giờ đo. Không có tin Zalo nào được gửi trong lúc làm P1 (chứng minh ở §4).

---

## 1. Tóm tắt một dòng

Adapter Zalo (`custom.zalo-sidecar`) từ **5 công cụ đọc lên 14 công cụ đọc**; đã dựng **lớp chặn gửi** (chỉ chủ nhân được gửi, chỉ nhóm trong danh sách cho phép, giữ nhịp như sidecar); code gửi chữ + gửi thoại đã viết sẵn nhưng **không mở** — muốn gửi thật phải duyệt riêng từng công cụ.

---

## 2. Đã làm gì

### 2.1. Lớp chặn gửi — làm TRƯỚC mọi thứ khác (file 13 §A12)

Vì cầu nối tin auth do client tự khai, và `ZALO_DM_POLICY=owner-only` hiện **không được thực thi ở đâu** trong stack đang chạy (lớp chặn DM thứ hai tắt vì không có `permissions.json`), adapter tự kiểm tra TRƯỚC mọi lệnh gửi. File mới: `bin/guard.mjs` trong thư mục connector.

Quy tắc chặn (khớp đúng số của sidecar):

| Kiểm tra | Quy tắc |
|---|---|
| Ai được gửi | Chỉ chủ nhân (UID trong `.env`, mục `ZALO_ALLOWED_USERS`) |
| Nhóm nào | Chỉ nhóm trong danh sách cho phép — mặc định **chỉ nhóm Tesst** (id `6387627562054942050`); đổi bằng biến môi trường `ZALO_SEND_GROUP_ALLOWLIST` |
| Nhắn riêng | Bot là tài khoản cá nhân của chính chủ nhân nên mọi DM đều là hội thoại riêng của chủ — qua kiểm tra thread, nhưng vẫn qua nhịp + chống nhắn dồn; mọi tin gửi thật vẫn cần duyệt đúng nội dung trước. Siết thêm bằng `ZALO_SEND_DM_ALLOWLIST` (khi đặt thì chỉ DM trong danh sách mới được gửi) |
| Nhịp gửi | Token bucket: 5 lượt dồn, nạp 1 lượt mỗi 3 giây (tối đa 20 tin/phút, khớp cầu nối) |
| Chống nhắn dồn | ≥6 lần gửi trong 15 giây → im 90 giây (khớp `ZALO_FLOOD_*` của sidecar) |

Lớp chặn **chỉ chặn GỬI, không chặn ĐỌC** — đọc không cần qua lớp này.

**Kiểm chứng lớp chặn (không gọi Zalo, chỉ test đơn vị):** file test tạm `/tmp/test-guard.mjs`, chạy bằng lệnh thật — **22/22 kiểm tra PASS**, gồm: người lạ bị chặn (`not_owner`), nhóm chưa duyệt bị chặn (`group_not_allowed`), DM của chủ nhân được qua, thiếu threadId/threadType sai bị chặn, hết 5 lượt dồn thì chặn (`rate_limited`), nạp lại 1 lượt sau 3 giây, gửi dồn 6 lượt trong 15 giây thì im 90 giây (`burst_quiet`), hết 90 giây gửi lại được, DM allowlist khi đặt thì chỉ DM trong danh sách mới qua.

> Lưu ý nhỏ trong lúc test: lần chạy đầu lộ 2 lỗi của **file test** (không phải lỗi của lớp chặn) — kịch bản dồn 6 lượt cách nhau 3 giây không nằm gọn trong cửa sổ 15 giây, và một biến dùng trước khi khai báo. Cả hai đã sửa trong file test, lớp chặn không đổi.

### 2.2. Công cụ đọc mới — 9 công cụ

| # | Công cụ mới | Làm gì | Đường gọi |
|---|---|---|---|
| 1 | `zalo_find_user` | Tìm người theo số điện thoại | Cầu nối `findUser` |
| 2 | `zalo_find_user_by_username` | Tìm người theo username | Cầu nối `findUserByUsername` |
| 3 | `zalo_get_user_info` | Xem hồ sơ theo UID (1 hoặc nhiều, tối đa 100) | Cầu nối `getUserInfo` |
| 4 | `zalo_list_friends` | Liệt kê bạn bè (tối đa 200/lần) | Cầu nối `getAllFriends` |
| 5 | `zalo_get_group_info` | Xem thông tin live của một nhóm | Cầu nối `getGroupInfo` |
| 6 | `zalo_search_stickers` | Tìm sticker theo từ khoá | Cầu nối `searchSticker` |
| 7 | `zalo_get_sticker_detail` | Xem chi tiết sticker theo id | Cầu nối `getStickersDetail` |
| 8 | `zalo_get_history_range` | Đọc lịch sử trong một khoảng thời gian | Kho SQLite của sidecar |
| 9 | `zalo_search_history` | Tìm trong lịch sử một hội thoại (theo nội dung / tên người gửi) | Kho SQLite của sidecar |

**Không thêm 2 thứ đã tính trong kế hoạch:**

- `fetchAccountInfo` **không** thêm thành công cụ riêng — đã có sẵn trong `zalo_get_account_info`, thêm nữa chỉ trùng lặp.
- `getGroupChatHistory` (đọc lịch sử live qua cầu nối) **không** thêm — gọi live lỗi 2/2 lần (`ZcaApiError` phía Zalo, xem file 13 §A2). Lịch sử đọc qua kho SQLite đang chạy được thì giữ đường đó.

### 2.3. Công cụ gửi — viết sẵn, KHÔNG mở

Đã viết sẵn trong `bin/server.mjs` (danh sách `SEND_TOOLS_DISABLED` + hàm `runSendTool`):

| Công cụ | Làm gì | Trạng thái |
|---|---|---|
| `zalo_send_text` | Gửi tin chữ (qua lệnh `send` của cầu nối) | **ĐANG TẮT — chờ duyệt riêng** |
| `zalo_send_voice` | Gửi tin thoại (qua `invoke sendVoice`; voiceUrl phải là link công khai tới file .aac — đường làm tay đã chứng minh ở V10) | **ĐANG TẮT — chờ duyệt riêng** |

Không đăng ký vào danh sách công cụ: `tools/list` chỉ trả 14 công cụ đọc; `tools/call` với tên gửi trả lỗi "đang tắt (P1)"; `bin/client.py` cũng chặn tên ngoài allowlist đọc trước khi chạy server. Muốn mở một công cụ gửi: duyệt riêng đúng tên công cụ + đúng nhiệm vụ, rồi mới thêm tên vào `TOOLS` (server) + `ALLOWED_TOOLS` (client). Mở công cụ không phải là chạy nó — mỗi tin gửi thật vẫn cần duyệt đúng nội dung trước, và lớp chặn (§2.1) vẫn kiểm tra trước mỗi lần gửi.

**Hạn chế đã biết của lệnh gửi:** lệnh `send` của cầu nối trả ack ok nhưng **KHÔNG trả msgId** — muốn thu hồi tin đã gửi phải lấy msgId từ nơi khác (chưa có cách trong adapter; xem §6).

### 2.4. File đã sửa

| File | Thay đổi |
|---|---|
| `bin/server.mjs` | v0.1.0 → **v0.2.0**; 5 → 14 công cụ đọc; thêm registry gửi đang tắt + hàm `runSendTool` (chưa được gọi từ đâu) |
| `bin/guard.mjs` | **Mới** — lớp chặn gửi |
| `bin/client.py` | Allowlist 5 → 14 tên đọc; docstring cập nhật v1 |
| `connector.yaml` | Mô tả v0 → v1 (14 công cụ đọc, gửi đang tắt) |
| `CONNECTOR.md` | Viết lại: sửa các dòng trạng thái cũ (listener lỗi 01:23, kho 0 tin — nay sidecar chạy ổn, kho ~90 tin), thêm 9 công cụ mới + lớp chặn + cách mở gửi |
| `14-mo-rong-adapter-p1.md` | File này |

**Không đụng tới:** sidecar (`server.js`), `.env`, repo 2anh (không commit/push gì). Chỉ sửa code adapter trong `~/workspace/custom-connectors/custom.zalo-sidecar/` + `CONNECTOR.md` + file này.

---

## 3. Kiểm chứng bằng lệnh thật (giờ đo 09/11/2026)

**Baseline lúc 08:08:** sidecar `logged-in`, listener `connected`, kho **90 tin**, audit 6 dòng. `list-tools` đúng 14 công cụ, không có công cụ gửi.

### 3.1. Từng công cụ đọc mới (mỗi cái một lần gọi thật)

| Công cụ | Cách thử | Kết quả |
|---|---|---|
| `zalo_find_user` | Tìm bằng số điện thoại của chính chủ nhân | ✅ Trả đúng hồ sơ (tên Tuấn Phong) |
| `zalo_find_user_by_username` | Tìm bằng username của chủ nhân, rồi của một người bạn | ⚠️ **Gọi được nhưng Zalo trả lỗi 2/2 lần** (`ZcaApiError` trong log sidecar, giống `getGroupChatHistory`). Đường gọi đã đúng, lỗi ở phía Zalo/zca-js. Công cụ vẫn giữ trong adapter nhưng **chưa hứa tìm được bằng username** — cần theo dõi |
| `zalo_get_user_info` | Xem hồ sơ bằng UID chủ nhân | ✅ Trả đúng hồ sơ |
| `zalo_list_friends` | Liệt kê 5 bạn đầu | ✅ Trả 5 bạn, có username + tên hiển thị |
| `zalo_get_group_info` | Xem nhóm Tesst | ✅ Trả đúng (tên Tesst, 3 thành viên, trưởng nhóm, cài đặt) |
| `zalo_search_stickers` | Tìm "ok", giới hạn 5 | ✅ Trả 5 sticker kèm id |
| `zalo_get_sticker_detail` | Xem chi tiết 1 sticker từ kết quả trên | ✅ Trả đủ (url ảnh, số khung, thời lượng) |
| `zalo_get_history_range` | Nhóm Tesst, 24 giờ qua | ✅ Trả đúng 2 tin kiểm thử (chữ 06:23 + thoại 06:27) |
| `zalo_search_history` | Nhóm Tesst, tìm từ "kiểm thử" | ✅ Trả đúng 1 tin (đã quét 2 tin) |

**Kết quả: 8/9 công cụ mới chạy đúng ngay; 1 công cụ (`find_user_by_username`) bị lỗi phía Zalo 2/2 lần.**

### 3.2. 5 công cụ cũ — kiểm chứng lại sau khi sửa

| Công cụ | Kết quả |
|---|---|
| `zalo_get_status` | ✅ `logged-in`, listener `connected` |
| `zalo_get_account_info` | ✅ Trả hồ sơ thật |
| `zalo_list_groups` | ✅ 609 nhóm; tìm "Tesst" ra đúng 1 nhóm |
| `zalo_get_history` | ✅ Nhóm Tesst: 2 tin kiểm thử, đúng msgId |
| `zalo_get_group_members` | ✅ Nhóm Tesst: 3 thành viên, đúng trưởng nhóm |

**5/5 công cụ cũ vẫn hoạt động sau khi sửa.**

### 3.3. Cú pháp

`node --check bin/server.mjs` + `node --check bin/guard.mjs` + `python3 -m py_compile bin/client.py` — đều PASS.

---

## 4. Chứng minh KHÔNG gửi tin nào trong lúc làm P1

Ba lớp kiểm chứng, đều bằng lệnh thật sau khi làm xong:

1. **Client chặn trước khi chạy:** gọi `client.py call-tool --name zalo_send_text` → bị từ chối ngay (exit 2, chưa nối server).
2. **Server chặn khi gọi thẳng:** gửi 2 lệnh `tools/call` trực tiếp tới server (bỏ qua client) với `zalo_send_text` và `zalo_send_voice` → cả hai đều trả `isError: true` ("đang tắt (P1)"). Tên lạ (`zalo_send_message`) cũng trả lỗi "không tồn tại".
3. **Kho tin không đổi:** audit vẫn **6 dòng**, nhóm Tesst vẫn **2 tin**, tổng kho vẫn **90 tin**, dòng audit cuối cùng vẫn là `dashboard_send` lúc 06:53 (tin "test" user tự gửi thử). Sidecar sau kiểm chứng vẫn `logged-in`, listener `connected`, log cầu nối chỉ có nối/ngắt sạch.

---

## 5. Adapter bây giờ có gì (tổng kết)

- **14 công cụ đọc** (5 cũ + 9 mới), liệt kê ở §2.2 + §3.2.
- **2 công cụ gửi đã viết sẵn nhưng đang tắt** (`zalo_send_text`, `zalo_send_voice`) — chờ duyệt riêng từng cái.
- **Lớp chặn gửi** (`bin/guard.mjs`) đã dựng + test đơn vị 22/22 PASS.
- **Chưa có:** gửi sticker/link/file đính kèm, chuyển tiếp, thu hồi, `typing`/`reaction`/`seen` (3 hàm này không gọi được qua `invoke` — phải dùng lệnh cầu riêng), lệnh `invoke` chung, tin mới về qua cầu nối (chiều tin về vẫn là cron poll Phase 5).

---

## 6. Còn thiếu / cần quyết tiếp

1. **`zalo_find_user_by_username` lỗi phía Zalo 2/2 lần** — giống `getGroupChatHistory`. Công cụ đã đúng đường gọi; lỗi ở Zalo/zca-js. Chưa hứa tìm được bằng username; thử lại sau hoặc chấp nhận chỉ tìm bằng số điện thoại + UID.
2. **Công cụ gửi chờ duyệt từng cái:** `zalo_send_text` (gửi chữ) và `zalo_send_voice` (gửi thoại) — duyệt cái nào thì mở cái đó, vẫn qua lớp chặn + duyệt đúng nội dung từng tin.
3. **Lệnh gửi không trả msgId** — muốn thu hồi tin đã gửi cần lấy msgId từ nơi khác; chưa có cách trong adapter (P2 trở đi mới tính).
4. **Lịch sử chỉ đọc từ kho SQLite** — tin cũ hơn thời điểm listener bắt đầu có thể thiếu nếu chưa backfill; `getGroupChatHistory` live không dùng được.
5. **Sidecar vẫn chạy tay** — VM thay mới thì phải khởi động lại thủ công (phiên tự khôi phục, đã kiểm chứng 06:21 và 07:13). Tự chạy lại 24/7 là phê duyệt riêng, chưa có (file 13 §A8).

---

## 7. Quét secret

Đã quét file này sau khi viết xong: **PASS — không có bridge token, cookie/session, ID giọng nói, OTP, hay UID người khác** (số dài duy nhất trong file là id nhóm Tesst đã duyệt làm nhóm kiểm thử; UID chủ nhân chỉ được nhắc bằng chữ "UID trong `.env`", không ghi số).

---

*Hết file 14. Bước tiếp theo (chờ user chọn): quyết §D của file 12 rồi làm P2 (trả lời phạm vi hẹp), hoặc duyệt mở từng công cụ gửi ở §2.3.*

## 5. Bổ sung 08:25 09/11 — `zalo_send_text` ĐÃ MỞ (duyệt riêng của user)
- User bấm "Mở gửi chữ (zalo_send_text)" trên widget. Đã thêm tên vào `TOOLS` (server.mjs v0.2.1) + `ALLOWED_TOOLS` (client.py) + cập nhật CONNECTOR.md lên v1.1. `zalo_send_voice` vẫn TẮT, chưa duyệt.
- Kiểm chứng sau khi mở (không gửi tin nào): `list-tools` = 15 công cụ (14 đọc + gửi chữ), không có gửi thoại; gọi gửi chữ tới nhóm chưa duyệt → từ chối `guard: group_not_allowed`; gọi gửi thoại → client từ chối (exit 2). Audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin — không có tin nào được gửi trong lúc mở công cụ.
- Nhắc lại: mở công cụ không phải duyệt gửi tin nào. Mỗi tin gửi thật vẫn cần user duyệt đúng nội dung trước.

## 6. Bổ sung 12:33 09/11 — `zalo_find_user_by_name` (tìm bạn theo tên, khớp cả alias lẫn tên hiển thị)
- User yêu cầu (đang mở dashboard, tab Gửi tin): "phần gửi tin, cần research tên người gửi theo cả alias/display name nữa".
- Vấn đề đã kiểm chứng: kho SQLite chỉ có bảng `messages` (không có bảng bạn bè) và chỉ lưu một `sender_name`; tìm người trước đây chỉ có theo số điện thoại (`zalo_find_user`) và theo username (`zalo_find_user_by_username`, đang lỗi phía Zalo 2/2). Nhưng dữ liệu alias CÓ sẵn ở sidecar: `/control/friends` trả 1.354 bạn, mỗi bạn có 2 trường tên — `name` (tên gợi nhớ/alias do chủ nhân đặt) và `zaloName` (tên hiển thị trên Zalo); chỉ 15/1.354 bạn có hai tên khác nhau (vd. "Pickerball Em Chiến Eco" vs "Chien Le Van", "Benh Vien Anh Hoàng Tuấn" vs "Hoàng Đình Tuấn"). `getUserInfo` cũng trả cả hai: `displayName` là alias ("Darling") và `zaloName` là tên hiển thị ("Thanh Hiếu").
- Đã thêm công cụ đọc mới `zalo_find_user_by_name` (server v0.2.3, connector v1.3): nhập `query` (+ `limit` 1–20, mặc định 10), đọc 1 lần qua HTTP Control API `/control/friends` (như `zalo_list_groups` đã làm, vì cầu nối `getAllFriends` cắt 200 mục/trang), khớp không phân biệt dấu/hoa-thường, khớp một phần tên cũng được, đối chiếu cả hai trường; trả về UID + cả hai tên + trường nào khớp (`alias`/`display`/`both`). Đã thêm vào `TOOLS` + case `runTool` + `ALLOWED_TOOLS` (client.py); cập nhật CONNECTOR.md + connector.yaml lên v1.3.
- Kiểm chứng live (không gửi tin nào): `list-tools` = 23 công cụ. "Darling" → Thanh Hiếu, matched `alias`. "Thanh Hieu" (không dấu) → Thanh Hiếu, matched `display`. "Hoang Tuan" → "Benh Vien Anh Hoàng Tuấn", matched `alias`. "Chien Le Van" → "Pickerball Em Chiến Eco", matched `display`.
- Tab Gửi tin của dashboard: phần tìm người nhận cũng cần khớp cả hai trường — đã giao cho bản sửa dashboard (artifact edit) riêng, xem tiến độ ở chat.
