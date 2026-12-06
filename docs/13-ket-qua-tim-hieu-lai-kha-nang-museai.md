# 13 — Kết quả tìm hiểu lại khả năng MuseAI (§A của kế hoạch đã duyệt)

> Viết ngày 2026-11-09 ~08:00 +07. Kiểm chứng 07:40–07:55 +07 bởi 4 trợ lý
> chạy song song + parent đối chiếu lại 2 điểm (xem §0.2). Kế hoạch file 12
> ĐÃ ĐƯỢC USER DUYỆT lúc 07:38 09/11 — file này chỉ là KẾT QUẢ TÌM HIỂU,
> không phải thực thi nâng cấp: không sửa code, không gửi tin, không đổi
> cron, không commit trong lúc làm §A.
>
> **Cách đọc kết quả mỗi mục:** ĐÃ RÕ = đã có bằng chứng trực tiếp (doc/lệnh
> đo); MỘT PHẦN = đã rõ một phần, phần còn lại ghi rõ chưa rõ cái gì;
> CHƯA RÕ = chưa có bằng chứng. Chỗ nào chưa kiểm chứng thì ghi
> `[CHƯA KIỂM CHỨNG]`, không ghi "chạy được" khi chưa thử.
>
> **Quy tắc an toàn của file này:** chỉ ghi TÊN khoá cấu hình, không ghi
> GIÁ TRỊ nào (không token, không cookie/phiên, không ID giọng nói,
> không OTP, không UID, không ID nhóm/dòng tin dài). ID nhóm Tesst đã có
> sẵn trong file 08/10 nên file này chỉ gọi tên "nhóm Tesst".

## §0. Tóm tắt — 12 mục một trang

| Mục | Câu hỏi ngắn | Kết quả | Kết luận một dòng |
|---|---|---|---|
| A1 | Nghe tin ngay khi tới? | **ĐÃ RÕ** (không có đường đẩy); **MỘT PHẦN** (cron 1 phút chưa thử) | Không có push. Trễ tối thiểu đã chứng minh: 2 phút (cron). Hook poll 5 giây+ chỉ là poll nhanh hơn, chưa thử. |
| A2 | 48 hàm WS + 24 đường API gọi được tới đâu? | **MỘT PHẦN** | Bản đồ đủ từ code; live: 3/4 hàm đọc WS OK, `getGroupChatHistory` lỗi 2/2 lần; 7/7 đường GET Control API 200. Hàm ghi chưa thử (cần duyệt riêng). |
| A3 | Duyệt từng tin gửi + audit? | **MỘT PHẦN** | Cơ chế duyệt chung đã rõ theo doc; thẻ duyệt cho công cụ gửi MCP thì CHƯA KIỂM CHỨNG live. Audit đã rõ: 13 cột, cặp attempted→succeeded, nhưng không lưu nội dung tin và không lưu ai duyệt. |
| A4 | Nhớ theo từng người? | **MỘT PHẦN** | Đã rõ cấu trúc hai phía + chỗ lệch lớn nhất: Muse không có trường UID và không có scope theo nhóm/DM. Cơ chế lưu thật của memory Muse CHƯA XÁC MINH (chính skill ghi-nho cũng tự ghi vậy). |
| A5 | Giọng riêng cho Zalo? | **ĐÃ RÕ** | Muse không có giọng riêng theo kênh. Bỏ công cụ `zalo_reply_style` khỏi P4; nhúng đoạn giọng đã duyệt vào prompt cron + CONNECTOR.md. |
| A6 | Hẹn giờ cho nhóm? | **ĐÃ RÕ** giới hạn; **CHƯA RÕ** nội dung bộ quét prompt | Giới hạn gốc đã đối chiếu code (3/người, 10/nhóm, tối thiểu 1 lần/ngày...). Muse không có quota/scanner/toolset-pinning — P3 phải cài lại bằng tay. Bộ quét `_scan_cron_prompt` thuộc Hermes core, không có trong repo. |
| A7 | Dashboard nâng cấp? | **MỘT PHẦN** | Insight số liệu + sức khoẻ 24h + Telegram làm được *nếu* máy chủ artifact đủ quyền (chưa kiểm chứng hết); cập nhật một chạm KHÔNG làm được → đổi thành "báo bản mới, duyệt rồi cập nhật tay". |
| A8 | Tự chạy lại 24/7? | **ĐÃ RÕ** (systemd: không; cron: sống qua VM thay mới); **MỘT PHẦN** (tự bật lại chưa chứng minh) | Dùng cron watchdog (phát hiện + báo + log), không dùng systemd. Không hứa "tự chạy lại 24/7" cho tới khi thử spawn-từ-cron thành công. |
| A9 | Mở cho người lạ? | **MỘT PHẦN** | Bảng 31 công cụ: 11 được mở, 9 mở hẹp/chỉ sau, 11 cấm mở. yt-dlp KHÔNG CÓ trên VM nên nhóm video hiện không chạy được. Chi phí tiền thật chưa đo. |
| A10 | Giới hạn giọng/thoại? | **MỘT PHẦN** | Native tổng hợp được ~26 giây/lần không lỗi; chi phí/hạn mức native vẫn CHƯA KIỂM CHỨNG; Zalo nhận tối đa bao lâu CHƯA RÕ; nghe sau khi link hết hạn CHƯA RÕ (cần nghe bằng tai sau hạn). |
| A11 | Kết bạn + lập nhóm? | **ĐÃ RÕ** giới hạn trong code; **CHƯA RÕ** ngưỡng khoá thật của Zalo | Công tắc `ZALO_FRIEND_TOOLS` đang TẮT ở cả hai lớp. Phần kết bạn của P6 PHẢI DỪNG cho tới khi có tài khoản phụ. |
| A12 | Chính sách DM áp dụng ra sao? | **ĐÃ RÕ** | `permissions.json` KHÔNG TỒN TẠI; lớp chặn DM thứ hai đang TẮT; `ZALO_DM_POLICY=owner-only` hiện KHÔNG ĐƯỢC THỰC THI Ở ĐÂU trong stack đang chạy. Bridge auth do client tự khai — token là ranh giới duy nhất. |

### §0.1. Hai điểm sửa file 12 phát hiện trong lúc làm §A

1. **Số công cụ nguy hiểm: 15, không phải 14.** File 12 §B P5 ghi "14 công cụ
   nguy hiểm". Parent đếm lại trực tiếp từ `DANGEROUS_TOOL_NAMES` trong
   `tools.py` (dòng 4357) ngày 09/11: **15 công cụ** (gồm cả `zalo_undo`).
   Lưu ý: con số 16 ở tầng cầu WS (bảng A2) là danh sách khác — cầu đếm
   riêng `enableGroupLink`/`disableGroupLink`, `addGroupDeputy`/
   `removeGroupDeputy`, `addUserToGroup`/`removeUserFromGroup` thành từng
   hàm, còn Python gộp thành 1 công cụ mỗi cặp. P5 phải dùng con số 15
   (tầng công cụ Python) khi duyệt.
2. **`getGroupChatHistory` lỗi khi gọi live.** File 12 giả định lịch sử
   nhóm đọc được qua cầu. Thử live 2/2 lần đều lỗi `ZcaApiError` phía
   Zalo/zca-js (không phải lỗi quyền — auth owner đã qua). P1 **không được
   hứa "đọc lịch sử live qua cầu"** cho tới khi tìm ra nguyên nhân; đường
   vòng đang chạy được là lệnh cầu `history` (đọc SQLite).

### §0.2. Số liệu nền lúc làm §A (đo 07:40–07:55 +07 09/11)

Sidecar đang chạy (khởi động lại tay 07:13 sau khi dừng 07:11), logged-in,
listener `connected`, kho **71 tin / 8 cuộc trò chuyện** lúc 07:42, audit 6
dòng, backfill type 0: 3 trang / 1 tin, type 1: 7 trang / 19 tin, cầu WS
0 client, adapter đúng 5 công cụ đọc (kiểm chứng lại bằng `list-tools`),
dashboard `dashboard-zalo-bot` đúng 7 action (parent kiểm chứng lại bằng
`artifact.list_actions` lúc ~08:00: getoverview, getqrstate, startqrlogin,
listdirectory, getgroupmembers, sendmessage, logout).

---

## A1. Có đường nào để Muse "nghe" tin Zalo ngay khi tin tới không?

**Câu hỏi gốc:** Ngoài cron poll mỗi 2 phút, có cơ chế gần-thời-gian-thực
nào không? (a) Hook có nhận sự kiện từ file SQLite đổi hay WebSocket
không? (b) Cron chạy nhanh nhất mỗi mấy phút? (c) Có API nào để tiến
trình local kích hoạt một lượt chạy của Muse không?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc
`~/docs/scheduling-and-watching.md`, `~/docs/chat/scheduling-and-watching.md`;
`hooks.list` (kèm disabled); schema công cụ `hooks.add`; `cron.list`
(37 lịch); định nghĩa cron `zalo-inbox-poll` (`interval@2m`); grep
`webhook` trong `~/docs/`.

**Kết quả: ĐÃ RÕ — không có đường đẩy; MỘT PHẦN — cron 1 phút chưa rõ;
ĐÃ RÕ — không có API kích hoạt từ local.**

- **(a) Hook — chỉ là poll nhanh hơn, không phải sự kiện đẩy.**
  `~/docs/scheduling-and-watching.md`: *"Scheduled checks run at regular
  intervals you set, not continuously… Nothing keeps watching between
  checks… The same is true for event-based automations: they also work by
  polling, not live streams."* Và: *"Never promise detection 'the moment
  it happens.'"* `~/docs/chat/scheduling-and-watching.md`: *"Hooks run
  lightweight polling scripts and wake an agent on a relevant condition…
  Both mechanisms poll. Changes can be missed between checks, and
  schedules can run late. They do not provide continuous observation or
  block source events."* Schema `hooks.add`: `poll_interval_secs` tối
  thiểu **5 giây**, tối đa 604800, mặc định 60. Script Bash dưới
  `~/hooks/scripts/`, chạy *"without secrets or connector credentials"*,
  dùng *"public endpoints or local data"*, kết thúc bằng một lệnh `silent`
  hoặc `wake`. Không có nguồn sự kiện nào dạng "file thay đổi" hay
  "WebSocket" — script tự đọc dữ liệu rồi tự quyết định wake. Thực trạng
  lúc kiểm tra: `hooks.list` (kèm disabled) trả **0 hook**; thư mục
  `~/hooks/scripts/` và `~/hooks/state/` đều trống. Hệ quả: về lý thuyết
  có thể viết hook poll file SQLite mỗi 5–30 giây (đọc local data được
  phép) rồi wake agent — nhưng đó vẫn là **poll, không phải push**: độ trễ
  = chu kỳ poll + thời gian khởi động worker agent sau wake, cả hai đều
  **chưa đo**. Không có bằng chứng nào cho "vài giây" như Hermes gateway.
- **(b) Cron nhanh nhất — chưa thử cron 1 phút.** Định nghĩa cron đang
  chạy `zalo-inbox-poll`: `kind: interval`, `every: 2m`, timezone
  `Asia/Ho_Chi_Minh`, `timeout_secs: 300`, owner
  `goal:zalo-connection-maintenance`. `cron.list` lúc kiểm tra: **37
  lịch**, nhanh nhất trong số đó chính là `zalo-inbox-poll` 2 phút; không
  có cron nào chạy 1 phút. Cron hệ thống nhanh nhất là `heartbeat` 30
  phút. Schema `cron.add`: `every` theo pattern `^\d+\s*[smh]$` — về mặt
  cú pháp chấp nhận cả `1m` (thậm chí `1s`), và tài liệu không nêu giới
  hạn tối thiểu nào cho interval. Nhưng
  `~/docs/scheduling-and-watching.md` nói rõ: *"Timing is loose: the
  check fires around its scheduled time, give or take minutes, and
  sometimes early."* — tức ngay cả cron 1 phút cũng không đảm bảo chạy
  đúng mỗi phút. **Chưa thử tạo cron 1 phút** (theo đúng yêu cầu nhiệm vụ:
  tuyệt đối không tạo cron test). Vì vậy "cron 1 phút có chạy được và có
  ổn định không" là **CHƯA RÕ**, chỉ biết cú pháp cho phép và tài liệu
  cảnh báo giờ giấc lỏng ± phút.
- **(c) API kích hoạt lượt chạy — không có.** Grep `webhook` trong
  `~/docs/` không trả kết quả nào về cổng vào cho tiến trình local. Cách
  duy nhất được ghi trong tài liệu để chạy ngay là `cron.run` (*"To run it
  now, use `cron.run`"*) — đó là lệnh gọi của agent, không phải HTTP
  endpoint/webhook mà sidecar/daemon có thể gọi. Không tìm thấy tài liệu
  nào về daemon gọi ngược vào Muse.

**Kết luận → ảnh hưởng phase:** **Không có đường đẩy gần-thời-gian-thực.**
Thiết kế P2 phải theo kiểu poll, đúng như §0 của file 12 đã dự báo. Độ trễ
tối thiểu đã chứng minh được hiện tại là **2 phút** (cron đang chạy); đường
nhanh hơn duy nhất còn mở là **hook poll SQLite** (tối thiểu 5 giây theo
schema) — nhưng chưa từng thử, độ trễ wake agent chưa đo, và vẫn có thể bỏ
lọt tin đổi chiều giữa hai lần poll. P2 không được thiết kế như thể có
gateway luôn chạy. Nếu user cần trả lời trong vài giây thì kế hoạch này
không đáp ứng được.

---

## A2. Mặt bằng hàm của sidecar: 48 hàm cầu WS + 24 đường Control API gọi được tới đâu?

**Câu hỏi gốc:** Từng hàm trong danh sách trắng WS và từng đường Control API
thực sự chạy được không, cần tham số gì, trả về gì, lỗi ra sao? (Đặc biệt
các hàm chưa từng gọi: poll, reminder, quản trị nhóm, kết bạn, ghim, phản
ứng.)

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc code
`hermes-bridge.js` (1.332 dòng: `ALLOWED_METHODS`, `FRIEND_METHODS`, giao
thức JSON, khối auth qua `authorizeBridgeCommand`, `safeResult` cắt 200
mục), `control-api.js` (192 dòng, đủ 24 đường), `zalo-policy.js` (168 dòng:
phân loại public/owner, dangerous, `dmDenial`),
`node_modules/zca-js/dist/apis/*.d.ts` (chữ ký hàm); đếm bằng script:
`ALLOWED_METHODS` = **48** (khớp file 12), `FRIEND_METHODS` = 2,
`router.get/post` trong control-api.js = **24**. Thử live WS 07:42–07:43
(script node ở `/tmp`, đã xoá sau khi chạy; token + UID chủ đọc từ `.env`
lúc chạy, không in ra): nối `ws://127.0.0.1:3873/?token=…`, chờ `hello`,
`ping` 10 giây, `invoke` với auth owner trên nhóm Tesst. Thử live Control
API 07:44–07:46 bằng curl 7 đường GET với Bearer token (đọc từ `.env` lúc
chạy).

**Kết quả thử live WS (4 hàm đọc + ping + history):**

| Thử | Kết quả |
|---|---|
| Nối WS + `hello` | OK — `hello` trả `self` với các khoá `user_id, display_name, avatar` |
| `ping` | OK — trả `pong`. Lưu ý: `pong` **không echo `reqId`** (lần thử đầu waiter treo 15 giây vì chờ `reqId`; không phải lỗi cầu) |
| `getAllFriends` | OK — `safeResult` cắt còn 200 mục, `total: 1354`, `truncated: true` |
| `getGroupInfo` (nhóm Tesst) | OK — `gridInfoMap` có mục Tesst, đầy đủ khoá (groupId, name, memberIds, adminIds, totalMember, setting…) |
| `getGroupChatHistory` (Tesst, count 5) | LỖI — `ok: false`, lỗi chung "Thao tác Zalo thất bại; xem health/audit để tra mã lỗi" |
| `getGroupChatHistory` (Tesst, không count — thử lại) | LỖI y hệt. Log sidecar `logs/sidecar.log` 07:43:08 +07 ghi `ERROR [bridge] lỗi khi chạy lệnh: ZcaApiError` → **lỗi phía Zalo/zca-js, không phải lỗi phân quyền/auth** (auth owner đã qua; nếu sai quyền sẽ báo `owner_required`) |
| `getUserInfo` (UID chủ) | OK — trả các khoá `unchanged_profiles, phonebook_version, changed_profiles` |
| Lệnh cầu `history` (đọc SQLite, không gọi Zalo) | OK — `count: 2` tin trong kho cho nhóm Tesst |

**Kết quả thử live Control API (7 đường GET, đều HTTP 200):**

| Đường | Kết quả |
|---|---|
| `GET /control/health` | 200 — snapshot health đầy đủ |
| `GET /control/groups` | 200 — 609 nhóm. **Chậm ~25 giây** (lần gọi live, không phải cache tức thì) |
| `GET /control/friends` | 200 — 1.354 bạn |
| `GET /control/pinned-threads` | 200 — 2 hội thoại ghim |
| `GET /control/board?groupId=` (nhóm Tesst) | 200 — `{pins, notes, polls}` |
| `GET /control/friend-requests` | 200 — 0 lời mời đang chờ |
| `GET /control/chat-info?threadId=&threadType=1` (nhóm Tesst) | 200 — `{name, avatar, members, desc}` |

**Bảng 48 hàm WS (`invoke`, trong `ALLOWED_METHODS`)** — ký hiệu: **Đ** =
đọc, **G** = ghi; vai trò theo `zalo-policy.js`: `P` = public (người ngoài
cùng thread cũng gọi được), `O` = chỉ chủ; ⚠ = dangerous (cầu đòi
`auth.confirmed === true`, bất kể `.env` đặt `ZALO_CONFIRM_DANGEROUS=false`).

| # | Hàm | Đ/G | Vai trò | Đã thử live? | Ghi chú |
|---|---|---|---|---|---|
| 1 | `sendMessage` | G | P | Chưa | Gửi chữ (dịch Markdown → style Zalo, chia chunk); đường gửi chính |
| 2 | `sendVoice` | G | P | Chưa | Gửi tin thoại (đã làm tay qua Control API 06:27, chưa qua cầu) |
| 3 | `sendSticker` | G | P | Chưa | Gửi sticker |
| 4 | `sendLink` | G | P | Chưa | Gửi link |
| 5 | `uploadAttachment` | G | P | Chưa | Gửi ảnh/tệp đính kèm |
| 6 | `forwardMessage` | G | O | Chưa | Chuyển tiếp tin |
| 7 | `getGroupChatHistory` | Đ | O | **Đã thử — LỖI** | Lỗi `ZcaApiError` 2/2 lần (xem trên) |
| 8 | `getGroupMembersInfo` | Đ | O | Chưa | Hồ sơ theo UID thành viên |
| 9 | `getGroupInfo` | Đ | O | **Đã thử — OK** | Trả `gridInfoMap` |
| 10 | `getAllGroups` | Đ | O | Chưa | Theo file 12: chỉ trả `{version, gridVerMap}` |
| 11 | `getAllFriends` | Đ | O | **Đã thử — OK** | Trả 1.354 bạn, `safeResult` cắt 200 |
| 12 | `getUserInfo` | Đ | O | **Đã thử — OK** | Trả `changed/unchanged_profiles` |
| 13 | `findUser` | Đ | O | Chưa | Tìm theo số điện thoại |
| 14 | `findUserByUsername` | Đ | O | Chưa | Tìm theo username |
| 15 | `fetchAccountInfo` | Đ | O | Chưa | Hồ sơ tài khoản bot |
| 16 | `searchSticker` | Đ | P | Chưa | Tìm sticker theo từ khoá |
| 17 | `getStickersDetail` | Đ | P | Chưa | Chi tiết sticker theo id |
| 18 | `getListReminder` | Đ | P | Chưa | Danh sách nhắc hẹn |
| 19 | `getPollDetail` | Đ | O | Chưa | Chi tiết bình chọn |
| 20 | `getPendingGroupMembers` | Đ | O | Chưa | Người đang xin vào nhóm |
| 21 | `getGroupLinkDetail` | Đ | O | Chưa | Chi tiết link mời vào nhóm |
| 22 | `createPoll` | G | O | Chưa | Tạo bình chọn |
| 23 | `lockPoll` ⚠ | G | O | Chưa | Khoá bình chọn |
| 24 | `votePoll` | G | O | Chưa | Bỏ phiếu |
| 25 | `addPollOptions` | G | O | Chưa | Thêm lựa chọn cho poll |
| 26 | `createNote` | G | O | Chưa | Tạo ghi chú nhóm |
| 27 | `createReminder` | G | P | Chưa | Tạo nhắc hẹn |
| 28 | `removeReminder` | G | P | Chưa | Xoá nhắc hẹn |
| 29 | `changeGroupName` ⚠ | G | O | Chưa | Đổi tên nhóm thật |
| 30 | `addUserToGroup` ⚠ | G | O | Chưa | Thêm người vào nhóm |
| 31 | `removeUserFromGroup` ⚠ | G | O | Chưa | Xoá người khỏi nhóm |
| 32 | `addGroupDeputy` ⚠ | G | O | Chưa | Thêm phó nhóm |
| 33 | `removeGroupDeputy` ⚠ | G | O | Chưa | Gỡ phó nhóm |
| 34 | `reviewPendingMemberRequest` ⚠ | G | O | Chưa | Duyệt/từ chối người xin vào |
| 35 | `enableGroupLink` ⚠ | G | O | Chưa | Bật link mời vào nhóm |
| 36 | `disableGroupLink` ⚠ | G | O | Chưa | Tắt link mời vào nhóm |
| 37 | `createGroup` ⚠ | G | O | Chưa | Tạo nhóm mới |
| 38 | `inviteUserToGroups` ⚠ | G | O | Chưa | Mời người vào nhiều nhóm |
| 39 | `joinGroupLink` ⚠ | G | O | Chưa | Vào nhóm bằng link |
| 40 | `updateProfileBio` ⚠ | G | O | Chưa | Đổi tiểu sử tài khoản bot |
| 41 | `updateActiveStatus` ⚠ | G | O | Chưa | Đổi trạng thái tài khoản bot |
| 42 | `setPinnedConversations` ⚠ | G | O | Chưa | Ghim/bỏ ghim hội thoại |
| 43 | `setMute` ⚠ | G | O | Chưa | Tắt/bật tiếng hội thoại |
| 44 | `sendSeenEvent` | G | — | Chưa | Báo đã xem — **không có trong phân loại policy**: gọi qua `invoke` sẽ bị `command_denied`; phải dùng lệnh cầu riêng `seen` |
| 45 | `sendTypingEvent` | G | — | Chưa | Báo đang nhập — như trên, dùng lệnh cầu `typing` |
| 46 | `addReaction` | G | — | Chưa | Thả cảm xúc — như trên, dùng lệnh cầu `reaction` |
| 47 | `sendFriendRequest` | G | O | Chưa | Kết bạn — **đóng thêm 1 lớp**: cầu kiểm `friendToolsEnabled()` trước, `.env` hiện không có khoá `ZALO_FRIEND_TOOLS` nên đang tắt |
| 48 | `acceptFriendRequest` | G | O | Chưa | Đồng ý kết bạn — cùng công tắc `ZALO_FRIEND_TOOLS` như trên |

Ngoài 48 hàm `invoke`, cầu còn **13 loại lệnh riêng** (không qua `invoke`):
`ping` (đã thử — OK), `send`, `typing`, `reaction`, `seen`,
`ack_message`, `history` (**đã thử — OK**, đọc SQLite, nhóm Tesst có 2
tin), `history_range` (chỉ chủ), `history_search` (public, cùng thread),
`group_members` (public), `undo` (chỉ chủ, thu hồi tin bot),
`welcome_config` (chỉ chủ), `friend_group` (chỉ chủ). 11/13 loại này
**chưa thử live**.

**Bảng 24 đường Control API (`/control/*`, đều đòi `Bearer` token; lỗi
auth → 401, lỗi validate → 400, lỗi Zalo → 502):**

| # | Đường | Đ/G | Đã thử live? | Tham số chính / ghi chú |
|---|---|---|---|---|
| 1 | `GET /health` | Đ | **Đã thử — 200** | Không tham số; snapshot health |
| 2 | `GET /qr` | Đ | Chưa | Trạng thái QR; nếu phiên chết thì không báo `logged-in` |
| 3 | `GET /groups` | Đ | **Đã thử — 200** | 609 nhóm; chậm ~25 giây |
| 4 | `GET /group-members?groupId=` | Đ | Chưa | groupId số; cache 10 phút/nhóm ở server.js |
| 5 | `GET /friends?fresh=1` | Đ | **Đã thử — 200** | 1.354 bạn |
| 6 | `GET /friend-requests` | Đ | **Đã thử — 200** | 0 lời mời đang chờ |
| 7 | `GET /reminders?threadId=&threadType=` | Đ | Chưa | Lời nhắc của 1 hội thoại |
| 8 | `GET /chat-info?threadId=&threadType=` | Đ | **Đã thử — 200** | Nhóm Tesst: `{name, avatar, members, desc}` |
| 9 | `GET /pinned-threads` | Đ | **Đã thử — 200** | 2 hội thoại ghim |
| 10 | `GET /board?groupId=` | Đ | **Đã thử — 200** | `{pins, notes, polls}` |
| 11 | `GET /broadcasts` | Đ | Chưa | Danh sách đợt gửi hàng loạt |
| 12 | `POST /qr/start` | G | Chưa | Bắt đầu phiên QR mới |
| 13 | `POST /logout` | G | Chưa | Đăng xuất Zalo (dỡ phiên) |
| 14 | `POST /send` | G | Chưa | `{threadId, threadType, text ≤2000, actor, quote?, mentions?}` — **không kiểm tra DM/allowlist**, chỉ kiểm token + actor là chuỗi ≤64 ký tự |
| 15 | `POST /login-code` | G | Chưa | `{zaloUid, code 6 số, actor}` — gửi mã dashboard **vào DM của UID bất kỳ** qua `sendSystemNotice(remember:false)` |
| 16 | `POST /send-file` | G | Chưa | Chỉ nhận tệp nằm trong outbox của dashboard |
| 17 | `POST /recall` | G | Chưa | Thu hồi tin do chính bot gửi (`msgId`+`cliMsgId`) |
| 18 | `POST /broadcasts` | G | Chưa | Tạo đợt gửi hàng loạt (tệp đính kèm phải ở `outbox/broadcast/<mã>/`) |
| 19 | `POST /broadcasts/:id/:action` | G | Chưa | `pause`/`resume`/`cancel` |
| 20 | `POST /friend-requests/answer` | G | Chưa | `{uid, accept, actor}` — đồng ý/từ chối kết bạn |
| 21 | `POST /avatars` | G | Chưa | `{uids[] ≤200}` — lấy avatar (đọc nhưng dùng POST vì body danh sách) |
| 22 | `POST /group-avatars` | G | Chưa | `{ids[] ≤200}` — avatar nhóm |
| 23 | `POST /pin-thread` | G | Chưa | `{threadId, threadType, pinned, actor}` |
| 24 | `POST /reminders/remove` | G | Chưa | `{reminderId, threadId, threadType, actor}` |

**Kết quả: MỘT PHẦN.**
- **ĐÃ RÕ:** bản đồ 48+24 đầy đủ từ code (tên, đọc/ghi, vai trò
  public/owner, dangerous, tham số); giao thức WS (JSON frame,
  `hello`/`ack`/`pong`, auth tự khai trong `auth`); 7/7 đường GET Control
  API đã thử đều 200 với dạng trả về đã ghi; 3/4 hàm đọc WS đã thử chạy
  được.
- **CHƯA RÕ / CẦN LÀM TIẾP:** (1) `getGroupChatHistory` lỗi
  `ZcaApiError` 2/2 lần — chưa biết là do Zalo chặn endpoint này với tài
  khoản này, do tham số, hay do thời điểm; **P1 không được hứa "đọc lịch
  sử live qua cầu" cho tới khi tìm ra nguyên nhân** — đường vòng đang chạy
  được là lệnh cầu `history` (SQLite). (2) 44 hàm WS + 13 đường POST
  Control API + 11 loại lệnh cầu khác **chưa thử live** (đúng — hàm ghi cần
  duyệt riêng từng hàm trên nhóm Tesst). (3) 3 hàm lịch sự
  (`sendSeenEvent`/`sendTypingEvent`/`addReaction`) có trong allowlist
  nhưng **không gọi được qua `invoke`** (policy trả `command_denied`) —
  chỉ gọi được qua lệnh cầu riêng; P1 phải dùng đúng đường đó. (4)
  `GET /control/groups` chậm ~25 giây — P1/P7 dùng đường này cần tính tới
  độ trễ/timeout.

**Kết luận → ảnh hưởng phase:** **P1** — bản đồ đã đủ để chọn công cụ đọc
(ưu tiên `getAllFriends`/`getGroupInfo`/`getUserInfo` đã kiểm chứng; lịch
sử dùng `history` SQLite thay vì `getGroupChatHistory` cho tới khi sửa
được); công cụ ghi phải duyệt từng cái, dangerous cần `confirmed=true`.
**P2** — trả lời hẹp dùng được ngay các hàm đọc đã thử; `history` SQLite đủ
cho ngữ cảnh nhóm Tesst. **P5** — poll/reminder/quản trị nhóm đều là hàm ghi
chưa thử live, phải thử từng cái trên nhóm Tesst sau duyệt riêng. **P6** —
kết bạn đang tắt 2 lớp (thiếu `ZALO_FRIEND_TOOLS` +
`friendToolsEnabled()`), đúng như thiết kế.

---

## A3. Gửi tin qua adapter: duyệt từng tin bằng cách nào, audit ghi ra sao?

**Câu hỏi gốc:** Khi adapter có công cụ gửi, mỗi lần gửi thật sẽ được duyệt
bằng cơ chế nào (thẻ phê duyệt của Muse? xác nhận trong dashboard? mã 6 ký
tự như repo gốc?), và audit ghi lại những gì để tra cứu sau?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc
`~/docs/privacy-and-credentials.md` (mục Permissions),
`~/docs/connectors.md` (phần Action permissions), `~/docs/muse.md`;
`permissions.list_active`; `CONNECTOR.md` của adapter + `bin/server.mjs` +
`bin/client.py`; `audit_log` hiện có (SQLite chỉ đọc) + `zalo-store.js`
(`beginAudit`/`finishAudit`); `DANGEROUS_TOOL_NAMES` trong `tools.py`.

**Kết quả: MỘT PHẦN — cơ chế duyệt chung của Muse đã rõ theo tài liệu,
nhưng áp dụng cho công cụ gửi MCP Zalo thì CHƯA RÕ (chưa từng quan sát);
audit ĐÃ RÕ.**

### Cơ chế duyệt của Muse (theo tài liệu)

- `~/docs/privacy-and-credentials.md` (mục Permissions): *"Ordinary tasks
  the user asked for usually need no approval. Sensitive or state-changing
  actions (logging in, purchases, posting) do… Email and message sends also
  require approval unless covered by one of the scoped allowances below."*
  Messenger được phép cho từng cuộc trò chuyện; *"A scheduled task or
  artifact that sends mail or messages can be given a lasting allow that
  covers only that one task or artifact."* Ngược lại: *"Some sends and
  posts never get one and ask every time, even from a scheduled task or
  artifact, including Threads posts and messages, Facebook posts, comments,
  and Page posts, and Messenger sends outside a conversation allowed
  above."*
- **Zalo không được nêu tên ở bất cứ đâu** trong các danh sách trên — không
  thuộc nhóm "luôn hỏi mỗi lần" mà cũng không thuộc nhóm "được lasting
  allow". `~/docs/connectors.md`: quyền từng hành động theo `Ask` (cần
  duyệt) / `Deny` (chặn), *"Defaults do not establish the user's current
  settings"*.
- `~/docs/muse.md`: *"When the user approves an action, the app shows the
  approval card… The agent cannot see or describe the card's layout,
  buttons, or wording."*
- Kiểm chứng trạng thái hiện tại: `permissions.list_active` lúc ~07:5x
  **không có grant nào cho Zalo / custom.zalo-sidecar** (chỉ thấy Gmail
  send, Browser, Tailscale, network rules cho các host Zalo). Tức hiện
  không tồn tại "lasting allow" nào cho gửi Zalo.

### Điểm mấu chốt: hiện chưa có gì để duyệt

- `CONNECTOR.md` của adapter: *"Thêm nó chưa tạo công cụ mới cho model và
  chưa chạy daemon nào. Nối connector vào Muse app là bước riêng (chưa làm
  trong v0 này)."* Adapter hiện chỉ là CLI chạy qua `muse.exec`.
- `bin/server.mjs`: `TOOLS` chỉ có đúng 5 công cụ đọc; `tools/call` với tên
  khác trả `isError: true` ("công cụ không tồn tại trong adapter v0
  (chỉ-đọc)"). `bin/client.py`: `ALLOWED_TOOLS` đúng 5 tên đọc, từ chối
  trước khi spawn server. CONNECTOR.md xác nhận gửi bị chặn 2 lớp và đã
  kiểm chứng.
- Vì vậy câu hỏi "thẻ duyệt có chặn từng lần gọi công cụ gửi MCP không" là
  **CHƯA KIỂM CHỨNG live** — chưa từng quan sát thẻ duyệt cho công cụ gửi
  MCP nào, và cũng chưa có công cụ gửi nào để quan sát. Không thể kết luận
  từ tài liệu rằng thẻ duyệt sẽ bật cho mỗi lần gửi Zalo, hay một lần Allow
  sẽ bao phủ các lần sau.

### Cơ chế xác nhận phía repo gốc (để đối chiếu, không phải cơ chế Muse)

- `DANGEROUS_TOOL_NAMES` trong `tools.py` gồm **15 công cụ** (parent đếm
  lại trực tiếp ngày 09/11 — xem §0.1: khoá poll, ghim, tắt tiếng, thu
  hồi, đổi tên nhóm, thêm/xoá thành viên, phó nhóm, duyệt thành viên, tạo
  nhóm, mời vào nhóm, link nhóm, vào nhóm bằng link, đổi bio, đổi trạng
  thái, lập nhóm từ lời mời). **Gửi tin thường (send voice/sticker/link/
  file…) không nằm trong danh sách này** — repo gốc chỉ chặn gửi bằng
  owner-only + policy, không cần mã.
- Mã 6 ký tự (`XÁC NHẬN <MÃ>`, pattern `^[A-F0-9]{6}$`) chỉ bật khi
  `ZALO_CONFIRM_DANGEROUS=true`; docstring trong code ghi rõ **mặc định
  là tắt** (*"mặc định: không"*).

### Audit — ĐÃ RÕ (đọc SQLite chỉ đọc + code ghi audit)

- Schema `audit_log` (13 cột, `PRAGMA table_info`): `id`, `request_id`,
  `account_id`, `actor_uid`, `actor_role`, `action`, `category`,
  `thread_id`, `thread_type`, `status`, `target_summary`, `error`,
  `created_at_ms`.
- Cơ chế ghi (`zalo-store.js`, `beginAudit`/`finishAudit`): mỗi thao tác
  ghi **2 dòng** cùng `request_id` — dòng đầu `status='attempted'`, dòng
  sau `status='succeeded'` hoặc `'failed'` (dòng sau mang `error` nếu lỗi;
  `finishAudit` từ chối nếu đã có dòng kết thúc). 6 dòng hiện có = **3
  thao tác** (2 lần gửi dashboard + 1 lần gửi thoại thử), mỗi thao tác một
  cặp attempted/succeeded.
- **Mỗi lần gửi sẽ ghi:** ai làm (`actor_uid`, `actor_role` — ví dụ `owner`
  / `dashboard`), làm gì (`action`, `category` = `send`), ở đâu
  (`thread_id`, `thread_type`), kết quả (`status`, `error`), lúc nào
  (`created_at_ms`), và `target_summary` dạng JSON chỉ chứa loại lệnh/
  phương thức + định danh hội thoại.
- **Giới hạn quan trọng:** `target_summary` trong cả 6 dòng hiện có
  **không chứa nội dung tin nhắn** — audit chứng minh được ai gửi, gửi đâu,
  khi nào, thành hay bại, nhưng **không chứng minh được đã gửi đúng nội
  dung gì**. Audit cũng không có trường nào ghi "ai đã duyệt lần gửi này".
  (Ngoài ra có `dashboard/lib/audit-cleaner.js` xoá dòng audit cũ theo hạn
  lưu — audit không tồn tại vĩnh viễn.)

**Kết luận → ảnh hưởng P1–P3:** P1 **không được giả định** thẻ duyệt của
Muse sẽ chặn từng lần gửi qua adapter. Hai phương án an toàn: (1) giữ gửi
ở dashboard (người bấm tay, đã có audit + đã kiểm chứng Q4), hoặc (2)
trước khi mở công cụ gửi trong adapter, thử nghiệm trên môi trường test để
quan sát thẻ duyệt có bật cho mỗi lần gọi không và lasting allow có áp dụng
không — hiện chưa có bằng chứng nào cho cả hai. Quy tắc đứng của run ("mọi
tin thật cần duyệt đúng nội dung trước") hiện chỉ được thực thi bằng quy
trình tay + dashboard, chưa có lớp chặn kỹ thuật nào phía Muse được kiểm
chứng. Thiết kế audit cho công cụ gửi mới nên tái dùng đúng mẫu
`beginAudit`/`finishAudit` (cặp attempted → succeeded/failed), và nếu muốn
tra cứu "đã gửi đúng nội dung duyệt chưa" thì phải bổ sung thêm (ví dụ hash
nội dung) vì `target_summary` hiện tại không lưu nội dung.

---

## A4. Trí nhớ theo từng người Zalo: nối skill `ghi-nho` như thế nào?

**Câu hỏi gốc:** Làm sao để bot nhớ từng người nhắn Zalo (ai là ai, đã hỏi
gì, thích gì, đã nhờ gì) mà không trộn với trí nhớ chung của user, và ai
được xem/xoá trí nhớ đó?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc toàn bộ
`~/workspace/custom-skills/ghi-nho/SKILL.md` +
`references/luong-grill-va-quy-tac-ghi-nho.md`; đọc 3 file hồ sơ
`~/memory/people/gia-bao.md`, `minh-tuan.md`, `chu-phong.md`; đọc toàn bộ
`hermes-plugin/zalo_tools/people.py` + `memory_store.py` + handler
`zalo_memory_*`/`zalo_remember_person` trong `tools.py`.

**Kết quả: MỘT PHẦN** — đã rõ cấu trúc hai phía và chỗ khớp/chỗ lệch; chưa
rõ cơ chế lưu thật của memory Muse (chính skill `ghi-nho` cũng ghi là
CHƯA XÁC MINH).

### A4.1 — Skill `ghi-nho`

- **Lưu ở đâu:** skill KHÔNG chỉ ra một file/DB cụ thể. Nó ghi vào "trí
  nhớ" của Muse qua luồng grill 2 vòng + confirm, và tự thừa nhận trong
  mục "Giới hạn và rào cản trung thực": *"Cách memory của Muse lưu và nhắc
  lại trí nhớ trong thực tế CHƯA XÁC MINH… skill này chỉ mô tả luồng làm
  việc… KHÔNG hứa… memory hệ thống sẽ lưu đúng 100% hay tìm lại được trong
  mọi trường hợp."* Thực tế có hai nơi lưu nhìn thấy được: `~/MEMORY.md` +
  `~/memory/*.md` (trí nhớ bền vững, do main agent quản) và file hồ sơ
  `~/memory/people/*.md`. Skill không ghi trực tiếp vào file nào — việc ghi
  là do agent thực hiện sau confirm.
- **Phân biệt user vs khách:** skill tách cứng hai đối tượng — end-user
  (nhớ về chính mình) và sale (nhớ về từng khách, gắn với đúng một tên
  khách). Quy tắc: *"Trí nhớ của end-user và trí nhớ của sale KHÔNG BAO
  GIỜ trộn lẫn… không dùng thông tin khách để suy đoán về end-user… không
  chia sẻ trí nhớ của người này cho người khác."* Khi nhắc lại thông tin
  khách thì chỉ nói về đúng khách đó.
- **Trường UID/nguồn/kênh:** KHÔNG CÓ. Skill chỉ ghi 4 trường khi ghi nhớ:
  nhớ điều gì, về ai (bằng **tên**, không phải UID), lâu dài hay tạm thời,
  để làm gì (tự dùng hay tư vấn cho khách). Không có trường UID Zalo,
  không có trường nguồn (nhóm nào/DM nào), không có trường kênh
  (Zalo/chat chính). Đây là lỗ hổng chính so với repo gốc (xem bảng dưới).
- **Quy tắc không ghi:** KHÔNG BAO GIỜ ghi mật khẩu, mã OTP, số thẻ, số
  tài khoản, mã số cá nhân — gặp yêu cầu này thì TỪ CHỐI ngay, không mở
  luồng grill, không ghi nhớ. Không tự suy đoán sở thích user chưa nói;
  không tự sửa trí nhớ khi nguồn ngoài mâu thuẫn (phải hỏi user trước); ghi
  chú tạm (vd. địa chỉ giao hàng một lần) không được giữ thành trí nhớ lâu
  dài.

### A4.2 — Mẫu hồ sơ `~/memory/people/`

| File | Trường có sẵn | Ghi chú |
|---|---|---|
| `gia-bao.md` | frontmatter `display_name/first_name/last_name/summary/rank/updated` + mục Facts / History / The relationship / In common / Open threads / Strengthening | Không có UID Zalo, không có thread ID, không có trường scope. Nội dung: nhắn Zalo 09/11 về nhóm làm aff + đưa repo lên MuseAI; quan hệ chưa xác định. |
| `minh-tuan.md` | Không có frontmatter; chỉ có gạch đầu dòng | Thread DM Zalo được ghi **trong câu văn** (không phải trường có cấu trúc). Ghi rõ người giới thiệu repo; quan hệ chưa nói rõ, không suy đoán. |
| `chu-phong.md` | frontmatter đầy đủ như Gia Bảo + Facts/History/relationship/In common/Open threads/Strengthening | Không có UID, không có kênh liên lạc. Nội dung ngoài Zalo (pickleball). |

Kết luận mẫu: hồ sơ Muse là **văn bản tự do theo tên người**, không có khoá
UID, không có scope theo nhóm/DM, không có `updated_by`.

### A4.3 — Repo gốc: `people.py` + `memory_store.py` + handler trong `tools.py`

**Sổ người quen (`people.py`, JSON, không phải SQLite):**
- File: biến môi trường `ZALO_PEOPLE_FILE`, mặc định
  `<HERMES_HOME>/zalo/people.json`. Tối đa 5.000 người.
- Mỗi mục keyed by **UID Zalo** (chuỗi số), gồm: `name` (tối đa 80 ký tự),
  `note` (tối đa 400 ký tự), `fields` (dict tối đa 12 khoá, mỗi giá trị tối
  đa 120 ký tự), `scopes` (`{fields: {tên-trường: [nơi]}, note: [nơi]}`,
  nơi là `g:<groupId>` hoặc `u:<uid>`, `"*"` = chủ bot cho dùng mọi nơi),
  `updated_at` (epoch), `updated_by` (UID người ghi).
- Quy tắc scope là điểm mạnh nhất: mục chỉ được dùng lại ở đúng nơi nó
  được nói ra (hoặc DM riêng của chính người đó); mục cũ chưa có scope thì
  chỉ hiện trong DM riêng. `visible_profile()` lọc theo scope; `full=true`
  chỉ khi chủ nhân nhắn riêng với bot.
- Ranh giới ghi trong docstring: hồ sơ là **lời tự khai, không phải danh
  tính đã xác thực** — chỉ dùng để xưng hô/hiểu ngữ cảnh, **không bao giờ
  dùng để cấp quyền** (quyền chỉ dựa vào danh sách UID chủ nhân cho phép).

**Trí nhớ dài hạn (`memory_store.py`, OpenViking trên cùng máy):**
- Phạm vi lấy từ turn (ContextVar, không từ tham số model): nhóm →
  `zalo-g-<id>`, DM → `zalo-u-<uid>`. Ghi = một file
  `memories/preferences/mem_owner_<12 ký tự hex>.md` qua OpenViking API
  loopback (chỉ chạy khi `memory.provider: zalo_memory`, không trên
  Windows, không khi có khoá API gửi đi). Giới hạn: mỗi lần nhớ tối đa
  1.000 ký tự; quên tối đa 5 mục/lần, phải tìm trước bằng `query` (≥2 ký
  tự) rồi xoá đúng URI trong đúng kho — một URI ngoài kho thì từ chối cả
  lô.
- Handler `zalo_memory_remember` / `zalo_memory_forget` là **OWNER-only**
  (`TOOLSET_OWNER`).

**Quyền ở handler `tools.py`:**
- `zalo_remember_person` / `zalo_recall_person` là PUBLIC nhưng **người
  thường chỉ ghi/xem hồ sơ của chính mình** (`target != sender` và không
  phải chủ → lỗi "chỉ ghi/xem được hồ sơ của chính mình"); chủ nhân ghi hộ
  được cho người khác. Trả về chỉ phần `visible_profile` ở scope hiện tại.
- `zalo_list_people` / `zalo_forget_person` là **OWNER-only**.

### A4.4 — Bảng đối chiếu repo gốc → nơi lưu tương đương bên Muse

| Trường repo gốc | Repo lưu ở đâu | Tương đương bên Muse | Khớp? |
|---|---|---|---|
| UID Zalo (khoá chính của sổ) | Key của `people.json` | **Không có** — hồ sơ `~/memory/people/*.md` keyed by tên/slug, không có trường UID | ❌ LỆCH — cần thêm trường UID vào hồ sơ (P4 phải quyết định có ghi UID vào file people không; lưu ý UID là định danh cá nhân, không ghi vào chat/file công khai) |
| `name` (≤80) | `people.json[name]` | `display_name` / `first_name` / `last_name` (frontmatter) | ✅ Khớp |
| `note` (≤400) | `people.json[note]` | `summary` (frontmatter) + mục Facts | ✅ Khớp (Muse không giới hạn 400 ký tự — cần đặt trần riêng) |
| `fields` (≤12 khoá, ≤120 ký tự/giá trị) | `people.json[fields]` | Không có dict có cấu trúc — chỉ có gạch đầu dòng tự do trong Facts | ⚠️ MỘT PHẦN — P4 cần quy ước: fields → gạch đầu dòng `Trường: giá trị` trong Facts, hoặc thêm frontmatter `fields:` |
| `scopes` (`g:`/`u:`/`"*"`) | `people.json[scopes]` | **Không có** — hồ sơ Muse không ghi "điều này nói ở nhóm nào" | ❌ LỆCH — lỗ hổng riêng tư lớn nhất: không có scope thì bot có thể nhắc lại điều người A nói ở nhóm X cho người B ở nhóm Y. P4 phải thêm cơ chế scope (vd. ghi `nguồn: nhóm Tesst / DM` vào từng fact) hoặc chấp nhận chỉ nhớ cho chủ nhân dùng |
| `updated_at` (epoch) | `people.json[updated_at]` | `updated:` (ngày, dạng chuỗi, trong frontmatter) | ⚠️ MỘT PHẦN — có ngày nhưng không có giờ, không chuẩn epoch |
| `updated_by` (UID người ghi) | `people.json[updated_by]` | **Không có** | ❌ LỆCH |
| Trí nhớ dài hạn theo cuộc trò chuyện (`zalo-g-`/`zalo-u-`, file `mem_owner_*.md` trên OpenViking) | OpenViking loopback | `MEMORY.md` / `~/memory/*.md` + skill `ghi-nho` (4 trường: nhớ gì / về ai / lâu dài hay tạm / để làm gì) | ⚠️ MỘT PHẦN — Muse không có scope theo thread, không có giới hạn 1.000 ký tự/lần nhớ, và cơ chế lưu CHƯA XÁC MINH (theo chính skill). Cần quy ước nhãn "nhớ từ Zalo — nhóm/DM, ngày" trong mỗi mục |
| Không ghi mật khẩu/OTP/thẻ | (quy tắc skill + code) | Skill `ghi-nho` TỪ CHỐI ngay khi được yêu cầu ghi những thứ này | ✅ Khớp |
| Phân biệt trí nhớ user vs trí nhớ về người khác | Sổ people (về người khác) tách khỏi `memories/USER.md` (của chủ nhân) | Skill tách end-user vs sale/khách; file people tách khỏi `MEMORY.md` của user | ✅ Khớp về nguyên tắc |
| Ai xem/xoá | Chủ nhân xem đủ (full); người thường chỉ xem/ghi chính mình; list/forget chỉ chủ nhân | Chưa có quy tắc — file people hiện ai đọc cũng thấy đủ; chưa có cơ chế "người lạ chỉ xem chính mình" | ❌ CHƯA CÓ — P4 phải quyết: ai được xem/xoá hồ sơ về một người, user xoá bằng cách nào (nói "quên giúp…" → skill xoá) |

**Chưa rõ (A4):** (1) Cơ chế lưu thật của memory Muse — skill tự ghi
CHƯA XÁC MINH, chưa có test chứng minh ghi hôm nay thì tuần sau tìm lại
được. (2) Có nên ghi UID Zalo vào file people không (quyết định riêng tư,
thuộc §D4). (3) Người lạ có được nhớ mặc định không — repo gốc: có (tự
khai, có scope), nhưng P4 của file 12 đề xuất mặc định KHÔNG; cần user
quyết.

**Kết luận → ảnh hưởng P4:** Trí nhớ làm được ở mức "nhớ cho chủ nhân
dùng" ngay (file people + MEMORY.md + skill `ghi-nho` đã có), nhưng
**chưa làm được đúng như repo gốc** nếu thiếu 3 thứ: trường UID, trường
scope theo nhóm/DM, và kiểm UID tại điểm gọi cho remember/recall. Nếu P4
làm mà không có scope thì phải chấp nhận rủi ro lộ thông tin nhóm này sang
nhóm khác, hoặc giới hạn P4 chỉ nhớ cho chủ nhân (đúng phương án dự phòng
trong file 12 §D4). Cần user quyết §D4 trước: nhớ gì, nhớ người lạ không,
ai xem/xoá, và có ghi UID vào file people không. Ngoài ra cần một test
chứng minh memory Muse lưu/tìm lại được (skill tự ghi CHƯA XÁC MINH).

---

## A5. Phong cách trả lời riêng cho Zalo (`zalo_reply_style`)?

**Câu hỏi gốc:** Repo gốc cho đặt giọng trả lời riêng cho Zalo. Bên Muse,
giọng trả lời đặt ở đâu, có giữ riêng theo kênh (Zalo khác chat chính)
được không, và ai được đổi?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc handler
`zalo_reply_style` + `reply_style.py` trong repo gốc; đọc `~/SOUL.md`;
grep `style|persona|channel` trong `~/docs/` (20 file).

**Kết quả: ĐÃ RÕ** — kết luận là Muse **không có cơ chế giọng riêng theo
kênh**; style cho Zalo chỉ đặt được bằng cách nhúng vào prompt của
cron/adapter/skill (văn bản hướng dẫn), không phải cài đặt hệ thống.

### A5.1 — Repo gốc: handler + `reply_style.py`

- **Lưu ở đâu:** file JSON `<HERMES_HOME>/zalo/reply-style.json` (hàm
  `path()` trong `reply_style.py`; dashboard sửa qua
  `dashboard/lib/reply-style.js`). Ghi nguyên tử (file tạm rồi thay thế).
  Đây là **cài đặt, không phải trí nhớ** (docstring ghi rõ).
- **Áp dụng khi nào:** hook `pre_llm_call` — chỉ khi `platform == "zalo"`
  thì đính **một dòng tóm tắt ngắn** vào tin của lượt (kèm giờ hiện tại).
  Dòng này được lưu cùng tin trong lịch sử nên phải giữ thật ngắn.
- **Style mặc định (`DEFAULTS`):** tự xưng "em", gọi chủ nhân "anh/chị",
  gọi người khác "anh/chị", giọng `friendly` (lựa chọn: friendly / playful
  / formal), độ dài `medium` (short / medium / detailed), emoji `few`
  (none / few / many), màu chữ đỏ/xanh lá/cam/vàng, mức tô màu `normal`
  (none / few / normal), mẫu tên file `name_time` (name_time / name_date /
  name), lời dặn thêm `extra` tối đa 500 ký tự, `auto_lookup` (tự tra web
  trước khi trả lời) mặc định bật. Giới hạn: tên ≤20–30 ký tự, `extra`
  ≤500 ký tự; giá trị sai ở chế độ strict → lỗi.
- **Ai được đổi:** công cụ `zalo_reply_style` thuộc `TOOLSET_OWNER` (đăng
  ký ở `tools.py` dòng ~3754) → chỉ chủ nhân, bọc `_owner_only` + xác
  nhận hành động. Gọi không tham số = xem cài đặt hiện tại; chỉ truyền mục
  cần đổi. Docstring trong schema nhấn mạnh: đổi giọng thì đổi Ở ĐÂY, KHÔNG
  ghi vào trí nhớ.
- **Ghi chú thêm:** `AGENTS.md` của repo gốc cũng dặn: tone và hành vi
  nhóm phải hỏi từng khách (không tự bịa), mặc định an toàn là không tự
  giới thiệu khi vào nhóm mới, chỉ trả lời khi được tag.

### A5.2 — Bên Muse: `SOUL.md` + grep `~/docs/`

- `~/SOUL.md` là **một persona duy nhất, toàn cục**: "genuinely helpful,
  not performatively helpful", có chính kiến, resourceful, khách trong nhà
  người dùng, prompt coach nhẹ nhàng. Không có mục nào về giọng theo kênh,
  không có trường style theo kênh, không có cơ chế chuyển persona theo
  nguồn tin.
- Grep `style|persona|channel` trong `~/docs/` (20 file): **không tìm thấy
  cơ chế "giọng theo kênh" nào**. Điểm duy nhất liên quan là
  `~/docs/data-handling.md`: *"When the user messages you from a channel,
  it's the same you, the same memory, the same access and the same
  connected apps. A channel is a way to reach you, not a way for you to
  read their conversations there."* — tức kênh chỉ là đường vào, không đổi
  persona/giọng. `~/docs/muse.md` cũng ghi tên/persona/mối quan hệ với user
  không đổi theo chủ đề.
- **Không có** file cấu hình style riêng cho adapter/skill/cron trong hệ
  thống Muse; không có hook `pre_llm_call` tương đương mà adapter có thể
  móc vào.

### A5.3 — Kết luận A5

- **Dùng chung giọng Muse.** Không giữ được style riêng theo kênh ở tầng
  hệ thống. Muốn bot trả lời Zalo khác giọng chat chính thì chỉ có cách
  **nhúng hướng dẫn giọng bằng văn bản** vào đúng nơi chạy lượt Zalo đó:
  (a) prompt/instructions của cron `zalo-inbox-poll` (lượt trả lời tự động
  chạy qua cron), (b) `CONNECTOR.md`/mô tả công cụ của adapter (hướng dẫn
  agent khi gọi công cụ Zalo), hoặc (c) một skill chuyên trả lời Zalo (quy
  ước giọng trong `SKILL.md`). Cả ba đều là "lời dặn trong prompt", không
  phải cài đặt có kiểm chặt (không có enum tone/length/emoji, không có giới
  hạn ký tự tự động, không có `extra` 500 ký tự, không có tô màu chữ — Muse
  không tô màu chữ trong tin Zalo). Ai đổi được: chỉ user (sửa prompt/cron/
  skill), không có công cụ `zalo_reply_style` cho chủ nhân tự đổi bằng câu
  chat.
- **Đề xuất: bỏ công cụ `zalo_reply_style` khỏi P4** (đúng như file 12 §A5
  dự kiến) — vì không có nơi lưu/không có hook áp dụng/không có kiểm chặt;
  thay bằng một đoạn "giọng trả lời Zalo" cố định trong prompt của cron
  trả lời + trong `CONNECTOR.md` của adapter, do user duyệt văn bản đó một
  lần. Nếu sau này Muse có cơ chế persona theo kênh thì mới làm lại công
  cụ này.
- **Thử giọng mẫu (chưa gửi lên Zalo, chỉ mẫu trong file này):** cùng một
  nội dung "nhắc lịch họp", giọng mặc định của Muse (trung tính, đầy đủ)
  so với giọng Zalo đề xuất (ngắn, thân thiện, tự xưng "em"): mẫu Zalo —
  *"Em nhắc anh/chị: họp nhóm lúc 9h sáng mai nhé."* Việc đổi giọng chỉ
  là đổi câu chữ trong prompt, không có gì đảm bảo hệ thống giữ nó riêng
  cho Zalo.
- **Chưa rõ (A5):** liệu prompt của cron có đủ sức giữ giọng ổn định qua
  nhiều lượt không (chưa thử chạy thật qua cron); và màu chữ/tên file theo
  mẫu (`file_name: name_time`) không áp dụng được bên Muse (Muse không đặt
  tên file theo style này khi gửi qua Zalo).

**Kết luận → ảnh hưởng P4:** bỏ `zalo_reply_style` khỏi P4; thay bằng đoạn
giọng Zalo duyệt sẵn, nhúng vào prompt cron trả lời + `CONNECTOR.md`
adapter. Không có tô màu chữ, không có mẫu tên file, không có enum kiểm
chặt. Ai đổi giọng = user sửa prompt (không có công cụ cho chủ nhân tự đổi
bằng câu chat).

---

## A6. Hẹn giờ cho nhóm (`zalo_group_cron`): thay bằng cron của Muse như thế nào?

**Câu hỏi gốc:** Repo gốc cho thành viên nhóm tự tạo việc hẹn giờ (tối đa 3
việc/người, 10 việc/nhóm, lặp tối đa 1 lần/ngày, prompt tối đa 1000 ký tự,
tên tối đa 80 ký tự — đã đối chiếu code `tools.py:2900-2904`). Bên Muse, ai
tạo được cron, cron chạy prompt của thành viên nhóm thì kiểm soát ra sao
(prompt có thể chứa lệnh ẩn, từ khoá đe doạ — repo gốc quét bằng
`_scan_cron_prompt`)?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc `_group_cron_create`
(dòng 2989–3080) + `_scan_cron_prompt` (import dòng 3023, gọi dòng 3026)
trong `tools.py`; test trong `test_zalo_adapter.py` (dòng 2942, 3026);
`find` toàn máy tìm `cronjob_tools.py`; đọc cơ chế cron của Muse (tài liệu
scheduling + cron `zalo-inbox-poll` đang chạy); `cron.list` (37 lịch).
**Không tạo cron test** (theo đúng yêu cầu nhiệm vụ).

**Kết quả: ĐÃ RÕ — giới hạn + cơ chế repo gốc; CHƯA RÕ — nội dung bộ quét
`_scan_cron_prompt`; MỘT PHẦN — phía Muse không có cơ chế tương đương sẵn
có.**

### Giới hạn repo gốc — ĐÃ RÕ (`tools.py`, dòng ~2900–2904 + hàm `_group_cron_create` dòng 2989–3080)

| Giới hạn | Giá trị trong code |
|---|---|
| Prompt tối đa | `GROUP_CRON_PROMPT_MAX = 1000` ký tự |
| Tên tối đa | `GROUP_CRON_NAME_MAX = 80` ký tự (không đặt tên thì lấy 40 ký tự đầu của prompt) |
| Lặp tối thiểu | `GROUP_CRON_MIN_GAP_MINUTES = 1440` (1 lần/ngày); interval < 1440 phút bị từ chối với thông báo "việc hẹn giờ của nhóm chỉ được lặp tối đa 1 lần mỗi ngày" |
| Tối đa / người | `GROUP_CRON_PER_CREATOR = 3` việc đang bật (chỉ áp cho người không phải chủ) |
| Tối đa / nhóm | `GROUP_CRON_PER_GROUP = 10` việc đang bật |
| Kiểm tra khoảng lặp | đo khoảng ngắn nhất trong 20 lần chạy tới (`GROUP_CRON_LOOKAHEAD = 20`), nên `0 9,10 * * *` vẫn bị chặn dù có lần cách 23 giờ |

Các lớp kiểm soát khác trong `_group_cron_create`:
- Lịch: `once` phải là thời điểm tương lai; `interval` ≥ 1440 phút; biểu
  thức cron 5 trường, chỉ nhận số, `*`, `,`, `-`, `/` và tên tháng/thứ
  tiếng Anh — **chặn `R` (ngẫu nhiên), `H`, `L`, `W`, `#`** vì các ký hiệu
  này lách được giới hạn 1 lần/ngày (ghi rõ trong comment code; test xác
  nhận `every 30m`, `every 12h`, `*/30 * * * *`, `R 9 * * *` đều bị từ
  chối).
- Tên người tạo được khử ký tự ẩn: `_sanitize_cron_creator_name` bỏ ký tự
  Unicode category "Cf" (zero-width, bidi, BOM), gộp khoảng trắng, cắt
  ≤ 60 ký tự — vì tên hiển thị Zalo do thành viên tự đặt.
- Quét prompt **trên chuỗi đã ghép** (header kèm tên người tạo + prompt
  người dùng), không chỉ phần người dùng gõ; nếu không import được bộ quét
  thì **từ chối tạo**, không bỏ qua.
- Job tạo ra: `deliver=f"zalo:{group}"` (chỉ gửi vào chính nhóm đó),
  `origin.zalo_scope="group"`, `enabled_toolsets=[TOOLSET_CRON_MEMBER,
  "no_mcp"]`. Toolset `zalo_cron_member` = đúng 5 công cụ:
  `zalo_web_search`, `zalo_web_read`, `zalo_kb_list`, `zalo_kb_read`,
  `zalo_group_history` — *"không terminal, không đọc tệp, không MCP,
  không nhắm hội thoại khác"* (comment trong `define_cron_member_toolset`).
- `zalo_group_cron` (wrapper): chỉ dùng trong nhóm; **job cron không được
  tự tạo/xem/xoá việc hẹn giờ khác** (`turn.get("cron_job_id")` → từ
  chối). Xoá: chỉ người tạo hoặc chủ nhân được xoá; việc của chủ nhân chỉ
  chủ nhân xoá. List: thấy việc của nhóm mình, việc của chủ nhân chỉ hiện
  là có mà không lộ nội dung.

### `_scan_cron_prompt` quét/chặn cái gì — CHƯA RÕ

- Trong toàn bộ repo, `_scan_cron_prompt` **chỉ xuất hiện ở 3 chỗ**:
  `import` trong `tools.py:3023`, lời gọi `tools.py:3026`, và 2 test trong
  `test_zalo_adapter.py` (dòng 2942, 3026) — trong đó test chỉ mock nó trả
  về `"Blocked: threat"`. Hàm này thuộc **Hermes core
  (`tools.cronjob_tools`)**, không có trong repo 2anh-zalo-bot; lệnh `find`
  toàn máy cũng không thấy file `cronjob_tools.py` nào.
- Chỉ biết được: nhận chuỗi prompt đã ghép, trả `""` = qua, trả chuỗi thông
  báo = chặn. **Không biết danh sách từ khoá, mẫu lệnh ẩn hay quy tắc nào
  nó quét.** File 12 nói "quét bằng `_scan_cron_prompt`" nhưng nội dung
  quét là chưa kiểm chứng được từ repo này — cần đọc Hermes core mới biết.
  Comment trong code còn ghi Hermes **quét lại đúng chuỗi đã ghép ở mọi lần
  chạy** của job, nên tên người tạo không qua quét lúc tạo thì job vẫn bị
  chặn ở mọi lần chạy sau.

### Đối chiếu với cron của Muse — MỘT PHẦN

- **Ai tạo cron:** chỉ agent tạo cho user qua `cron.add` (cần `owner` là
  `goal:<slug>` hoặc tracked item; job id ổn định, có thể update/remove/
  run-on-demand qua `cron.run`). **Thành viên nhóm Zalo không có đường nào
  tự tạo cron Muse trực tiếp** — prompt của họ phải đi qua agent/user rồi
  agent mới gọi `cron.add`. Đây là khác biệt kiến trúc: repo gốc cho member
  tự tạo, bên Muse mọi job nhóm đều phải qua một lớp trung gian (poll cron
  hoặc handler) do user kiểm soát.
- **Cron có chạy prompt do người ngoài viết không:** về mặt kỹ thuật, body
  của cron Muse là văn bản agent viết lúc tạo job — nếu nhúng nguyên prompt
  của thành viên vào body thì lần chạy sau agent sẽ thực thi nó. Không có
  cơ chế nào trong `cron.add` quét prompt, giới hạn 1000 ký tự, đếm quota 3
  việc/người hay 10 việc/nhóm. **Mọi giới hạn của repo gốc đều phải viết
  lại bằng tay** trong lớp tạo job của P3 (kiểm tra độ dài, đếm job đang
  bật, kiểm tra lịch ≥ 1 ngày/lần) — Muse không làm hộ.
- **Giới hạn số cron:** không tìm thấy giới hạn số lượng cron trong tài
  liệu đã đọc (`cron.list` hiện có 37 lịch, gồm 24 lịch hệ thống
  feed-pulse). Không có giới hạn "mỗi người/mỗi nhóm" nào phía Muse.
- **Giới hạn toolset khi job chạy:** Hermes ghim
  `enabled_toolsets=[zalo_cron_member, no_mcp]` ở mức hệ thống. Bên Muse
  **không có cơ chế tương đương** được ghi trong tài liệu — việc "job chỉ
  được dùng 5 công cụ" chỉ có thể ghi bằng lời trong body của job (chỉ
  dẫn), không phải ràng buộc kỹ thuật. Đây là lớp bảo vệ yếu hơn hẳn phía
  Hermes và P3 phải ghi rõ.
- **Lịch lặp:** Muse có `daily`/`weekly`/`interval` — lịch 1 lần/ngày của
  member làm được bằng `daily`, nhưng floor 1440 phút là quy tắc của repo,
  không phải của Muse; `interval` của Muse cho phép cả `1m` về mặt cú pháp
  (xem A1), nên P3 phải tự chặn lịch dày hơn 1 ngày.

**Kết luận → ảnh hưởng P3:** Giữ nguyên các con số giới hạn của repo gốc
(3/người, 10/nhóm, tối thiểu 1 lần/ngày, prompt ≤ 1000, tên ≤ 80) là khả
thi, nhưng **toàn bộ phải cài lại bằng tay** trong P3 — Muse không có sẵn
quota, scanner hay toolset-pinning. Việc lớn nhất còn mở là **bộ quét
prompt**: nội dung `_scan_cron_prompt` chưa rõ (Hermes core, không có trong
repo), nên P3 chưa thể chốt "quét cái gì" mà chỉ biết nguyên tắc phải quét
(chuỗi đã ghép gồm tên người tạo + prompt, quét cả lúc tạo và mỗi lần chạy,
thiếu bộ quét thì từ chối tạo). Nếu không lấy được bộ quét gốc thì P3 cần
thiết kế bộ quét riêng và duyệt riêng danh sách chặn đó.

---

## A7. Dashboard nâng cấp: insight AI + cảnh báo Telegram + cập nhật một chạm làm được không?

**Câu hỏi gốc:** Dashboard gốc có insight nhóm bằng AI (ai nhắn nhiều, bot
trả lời bao nhiêu, tóm tắt chủ đề), sức khoẻ máy 24h, cảnh báo Telegram,
cập nhật một chạm, skill chuyên môn. Bên dashboard artifact
`dashboard-zalo-bot` (fullstack, máy chủ Node trên VM) làm được những gì
trong số đó, cái gì không?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc code dashboard gốc:
`dashboard/lib/insight.js`, `insight-ai.js`, `telegram.js`, `watchdog.js`,
`health-history.js`, `host-metrics.js`, `maintenance.js` (hàm `updateBot`),
`scripts/self-update-lib.js`, `member-skills.js`,
`hermes-plugin/zalo_tools/insight_ai.py`; đọc `~/docs/spaces.md` +
`~/docs/artifacts.md` về artifact fullstack; parent kiểm chứng lại
`artifact.list_actions` cho `dashboard-zalo-bot` lúc ~08:00 (đúng 7 action:
getoverview, getqrstate, startqrlogin, listdirectory, getgroupmembers,
sendmessage, logout); kiểm tra schema SQLite chỉ đọc (bảng `messages` có đủ
`timestamp_ms`, `sender_name`, `sender_uid`, `is_self`, `msg_type`,
`thread_type`, `thread_id`; 71 tin lúc 07:42). Lưu ý: subagent điều tra
không có `artifact.inspect` trong phiên của nó nên không inspect sâu được
máy chủ artifact — phần này ghi rõ bên dưới là chưa kiểm chứng hết.

**Kết quả từng tính năng:**

| Tính năng gốc | Kết luận | Bằng chứng |
|---|---|---|
| Insight số liệu (ai nhắn nhiều, bot trả lời bao nhiêu, theo ngày/giờ/loại tin) | **ĐÃ RÕ — làm được** (về dữ liệu) | `insight.js`: đếm từ SQLite — top 10 người (tên mới nhất theo `sender_name`), tin/ngày, bot (`is_self`), heatmap 7×24, loại text/photo/file/link/sticker/voice. Kho hiện tại đủ trường. Điều kiện: dashboard bên Muse phải đọc được cùng file SQLite / gọi được Control API của sidecar — máy chủ artifact đã gọi được sidecar qua loopback (dashboard đang hiển thị trạng thái live thật qua `getoverview`), còn đọc trực tiếp file SQLite thì chưa kiểm chứng. |
| Tóm tắt chủ đề bằng AI | **MỘT PHẦN** | Gốc không dùng model riêng: `insight_ai.py` dùng `ctx.llm` của Hermes (chính model gateway), qua hàng đợi file `requests/<id>.json` → `results/<id>.json`, chờ tối đa 3 phút, một yêu cầu một lúc, trần mặc định 10 lần/ngày (`ZALO_INSIGHT_DAILY`, tối đa 100, 0 = tắt), transcript ≤ 30.000 ký tự, đầu ra ≤ 1.200 token, đầu ra JSON `{topics ≤6, mood, open_questions ≤5}`. Bên Muse tương đương là chính Muse tóm tắt (qua cron/agent), không phải "gọi model X" — nhưng cơ chế nào để dashboard bấm nút rồi Muse tóm tắt thì **chưa rõ** (cần biết artifact fullstack có spawn được agent task không). |
| Sức khoẻ máy 24h | **ĐÃ RÕ về gốc; MỘT PHẦN về Muse** | Gốc: `health-history.js` 1 điểm/phút `[t, cpu, ram, disk]`, ~1440 điểm ≈ 40 KB, lưu file quyền 600; `host-metrics.js` chỉ dùng `node:os` + `fs.statfsSync`, không chạy lệnh shell; `watchdog.js` ngưỡng: đĩa >90% (báo ở lần đo thứ 2 liên tiếp), RAM >90% suốt 5 phút, CPU >90% suốt 10 phút, nhắc lại sau 6 giờ, báo hồi phục. Bên Muse: làm được **chỉ nếu** máy chủ Node của artifact chạy trên cùng VM và đọc được cùng số đo — chưa kiểm chứng. |
| Cảnh báo Telegram | **ĐÃ RÕ — làm được nếu có token + máy chủ gọi được Telegram** | `telegram.js`: cần **bot token** lấy từ @BotFather (định dạng số:`...`, kiểm tra bằng `getMe`, **không được trùng token bot Telegram của trợ lý**), lưu trong file JSON của dashboard; mỗi người nối bằng link `t.me/<bot>?start=<mã>` (mã hết hạn 10 phút), dashboard poll `getUpdates` để map username → chat ID; gửi bằng `sendMessage` tới `https://api.telegram.org`. **Không tạo token trong lần này.** Ai cấp: user tạo bot ở @BotFather rồi dán token vào dashboard (quyền admin); ai lưu: file cấu hình dashboard (gốc dùng quyền 600). Còn thiếu: chưa biết artifact fullstack có fetch được ra ngoài (`api.telegram.org`) không — cùng câu hỏi mở như trên. Phương án dự phòng nếu artifact không gọi được: cron Muse gửi cảnh báo bằng kênh khác (chưa có connector Telegram nào được xác nhận). |
| Cập nhật một chạm | **ĐÃ RÕ — bên Muse KHÔNG có tương đương tự động; chỉ làm được "báo có bản mới"** | Gốc (`maintenance.js` `updateBot` + `scripts/self-update.js`): chỉ cập nhật lên đúng bản mới nhất trên GitHub (so tag), sao lưu trước, rồi `git checkout <tag>` (bản cài git) hoặc tải tarball GitHub đè lên (giữ `.env`, `data/`), `npm ci` nếu lock đổi, chạy bộ cài của mã mới, khởi động lại; trên Linux + systemd thì chạy qua `systemd-run` để không bị giết cùng dashboard. Bên Muse: code repo nằm trong `~/workspace` — mọi `git checkout` / `npm ci` / khởi động lại đều là thay đổi code, **cần duyệt riêng từng lần, không tự động** (đúng như §B P7 đã ghi: "chỉ báo có bản mới, user duyệt rồi mới cập nhật"). Thêm nữa: `systemd-run` không dùng được trên VM này (xem A8). |
| Skill chuyên môn cho thành viên | **MỘT PHẦN** | Gốc: `member-skills.js` — dashboard ghi allowlist `member-skills.json`, có danh sách cấm (gồm opencode, computer-use, browser-skill, apify… — skill riêng tư/vận hành không bao giờ mở). Bên Muse: quyết định "skill nào được lộ cho thành viên" là quyết định chính sách riêng, chưa phải việc của dashboard. |

**Trạng thái A7: MỘT PHẦN.** Dữ liệu, ngưỡng, cơ chế Telegram và cập nhật
đều đã rõ từ code gốc. **Chưa rõ duy nhất nhưng quyết định:** máy chủ Node
của artifact fullstack `dashboard-zalo-bot` có (a) đọc được file SQLite /
gọi được sidecar `127.0.0.1:3872`, (b) fetch ra ngoài (Telegram), (c) spawn
agent task để tóm tắt AI không. Đã rõ (a) một nửa: máy chủ artifact gọi
được sidecar qua loopback (dashboard đang hiển thị trạng thái live thật);
đọc trực tiếp file SQLite, fetch ra ngoài và spawn agent vẫn chưa kiểm
chứng. Tài liệu `spaces.md`/`artifacts.md` chỉ nói "tạo bằng
`create_web_fullstack`", không mô tả khả năng máy chủ.

**Kết luận → ảnh hưởng P7:** chốt được danh sách: insight số liệu + sức
khoẻ 24h + Telegram (khi có token) là làm được *nếu* artifact server đủ
quyền; tóm tắt AI làm được bằng Muse nhưng cần cơ chế kích hoạt rõ ràng
(cron/agent thay vì nút dashboard, nếu nút không gọi được agent); "cập nhật
một chạm" đổi thành "báo bản mới, duyệt rồi mới cập nhật tay".

---

## A8. Tự chạy lại 24/7: systemd / watchdog / cron giữ sidecar sống như thế nào?

**Câu hỏi gốc:** Sidecar hiện chạy bằng tay, VM thay mới là chết (đã xảy ra
04:40 09/11, dừng 07:11, khởi động lại tay 07:13). Cơ chế tự chạy lại nào
dùng được trên VM này (systemd user unit? cron watchdog mỗi phút kiểm tra
`/api/health` rồi khởi động lại? cái gì sống sót qua VM thay mới, cái gì
không)?

**Đã kiểm chứng bằng gì (07:40–07:42 +07):** `systemctl --user status` và
`systemctl --user list-units --type=service`; `cron.status` + `cron.runs`
cho `zalo-inbox-poll` và `mypodcast-daily-0630`; file state
`zalo-inbox-poll-state.json` (giờ sửa đổi); `ps aux`; `curl
http://127.0.0.1:3872/api/health` (07:42). **Không viết file script
watchdog** (theo đúng yêu cầu nhiệm vụ — chỉ mô tả thiết kế).

**Kết quả:**
- systemd user unit: **ĐÃ RÕ — KHÔNG dùng được.** Cả hai lệnh đều trả
  `Failed to connect to bus: No medium found`. **VM này không có systemd
  user bus.** Giống tiền lệ ComfyUI trên bvpt03 chạy tay (unit đã dừng,
  không tự bật lại).
- Cron Muse sống qua VM thay mới: **ĐÃ RÕ — có.** Bằng chứng là
  `mypodcast-daily-0630` (cron tạo từ 28/10, tức **trước** lần VM thay mới
  ~04:40 09/11): lượt chạy gần nhất 06:53:39 09/11 `succeeded`, lượt tiếp
  10/11 06:30. Lưu ý: `zalo-inbox-poll` được tạo lúc 06:53, tức *sau* lần
  thay VM, nên riêng nó không chứng minh được điều này — bằng chứng đến từ
  cron cũ hơn. Một quan sát chưa giải thích: lượt `mypodcast-daily-0630`
  chạy 06:53:39 trong khi lịch là 06:30 (chậm ~23 phút, có thể do VM vừa
  thay mới đang hồi phục — chưa chứng minh nguyên nhân).
- Sidecar / tiến trình tay: **ĐÃ RÕ — KHÔNG sống qua VM thay mới.** Đã xảy
  ra 04:40 và 07:11; lần nào cũng phải khởi động lại tay (`node
  server.js`). `cron.status` cho `zalo-inbox-poll`: enabled, chạy gần nhất
  07:39:48 +07 `succeeded`, lượt tiếp 07:41:20; 10 lượt gần nhất (07:21–
  07:39) đều `succeeded`, 0 lỗi liên tiếp. File state sửa đổi lần cuối
  07:39:34 +07, `sidecar_ok: true`. `ps aux`: sidecar đang chạy `node
  server.js`, khởi động 07:13 +07 (khởi động tay, khớp lịch sử dừng 07:11
  → chạy lại tay 07:13). `curl /api/health` (07:42): trả JSON —
  `status: "degraded"` (do cầu WS 0 client, là trạng thái đã biết, không
  phải lỗi), Zalo `logged-in`, listener `connected`, database ready, 71
  tin, 6 dòng audit. Endpoint sức khoẻ hoạt động, dùng được cho watchdog.

**Thiết kế watchdog (chỉ mô tả, KHÔNG viết file):** một cron Muse chạy mỗi
1 phút, gọi `GET http://127.0.0.1:3872/api/health`; coi là hỏng nếu (a)
không nối được, hoặc (b) `zalo.status` khác `logged-in`, hoặc (c) `listener`
khác `connected` trong 2 lần kiểm tra liên tiếp (tránh báo giả khi listener
tự nối lại); khi hỏng thì ghi 1 dòng log vào `hidden_files/` của goal + báo
user 1 lần (nhắc lại tối đa mỗi 6 giờ, theo mẫu `watchdog.js` gốc: ngưỡng
sidecar 2 phút, listener 10 phút, nhắc 6 giờ, báo hồi phục khi chạy lại);
khi chạy lại thì báo hồi phục. **Phần khởi động lại vẫn là tay** cho tới
khi chứng minh được khác — chưa rõ một lượt chạy cron có thể spawn tiến
trình `node server.js` sống sót sau khi lượt chạy kết thúc hay không; đó là
thử nghiệm cần làm riêng (chưa làm), không được giả định.

**Trạng thái A8: ĐÃ RÕ** về systemd (không được) và cron (sống qua VM thay
mới). **MỘT PHẦN** về tự khởi động lại: watchdog kiểu cron chỉ làm được
*phát hiện + báo*, chưa chứng minh được *tự bật lại*.

**Kết luận → ảnh hưởng P7:** chốt dùng **cron watchdog (phát hiện + báo +
log)**, không dùng systemd; runbook "VM thay mới → khởi động lại sidecar
tay" vẫn bắt buộc; không hứa "tự chạy lại 24/7" cho tới khi thử nghiệm
spawn-từ-cron thành công.

---

## A9. Mở cho người lạ (public): bề mặt tấn công và chi phí là gì?

**Câu hỏi gốc:** 31 công cụ công khai của repo gốc cho người lạ dùng (tra
web, video, skill, kho tài liệu...). Bên Muse, mỗi công cụ đó tốn gì (gọi
model? gọi web? tải video?), người lạ lạm dụng thì chặn bằng gì (giới hạn
theo người? theo nhóm? theo ngày?), và có công cụ nào TUYỆT ĐỐI không mở
cho người lạ không?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc `toolsets_for_source()`
(`adapter.py:1908`), `_owner_only()` (`tools.py:4513`),
`guard_member_tool_call()` (`tools.py` ~4748, hook `pre_tool_call`),
`define_platform_composite()`, `CRON_MEMBER_TOOLS`; đọc đầu file + hằng số
giới hạn của `academic.py`, `open_data.py`, `media.py`, `file_maker.py`;
lệnh kiểm tra: `which yt-dlp` (không có), `yt-dlp --version` (không có),
`python3 -c "import yt_dlp"` (ModuleNotFoundError),
`python3 -c "import youtube_transcript_api"` (ModuleNotFoundError),
`which ffmpeg` (có, `/usr/bin/ffmpeg`). Không tải video thật, không gọi API
tốn phí, không mở công cụ public nào với vai trò người ngoài (chỉ đọc
code).

**Kết quả: MỘT PHẦN** — đã rõ danh sách 31 công cụ, cơ chế chặn 3 lớp của
repo gốc, và chi phí/cơ chế tương đương bên Muse cho từng nhóm; chưa rõ chi
phí tiền thật (model/web đều chưa có bảng giá đo được trong lần này) và chưa
thử gọi công cụ public nào với vai trò người ngoài (đúng phạm vi: chỉ đọc
code, không mở thật).

### A9.1 — Repo gốc chặn người lạ như thế nào (đọc code, không chỉ giấu khỏi danh sách)

Ba lớp, lớp sau là rào chắn thật nếu lớp trước lọt:

1. **Giấu khỏi danh sách — `toolsets_for_source()` (`adapter.py:1908`):**
   chủ nhân nhận `[hermes-zalo, kanban, video_gen, zalo_owner,
   zalo_public]`; người ngoài chỉ nhận `[zalo_public]`. Docstring tự nhận:
   bộ lõi Hermes kéo theo `terminal`, `read_file`, `write_file`,
   `browser_*` — ai được dùng là chạy được lệnh shell và đọc mọi tệp trên
   máy chủ, nên người ngoài chỉ được `zalo_public`.
2. **Chặn thật lúc gọi — `_owner_only()` (`tools.py:4513`):** bọc mọi công
   cụ `TOOLSET_OWNER` trong `register_tools()`; kiểm tra `turn.is_owner`
   ngay tại điểm thực thi, không phải chủ → trả lỗi "công cụ này chỉ chủ
   nhân dùng được". Docstring: *"Đây mới là rào chắn thật. Việc chia
   toolset chỉ giấu công cụ khỏi danh sách — mà Hermes lại tự bật mọi
   toolset của plugin trừ khi bị tắt tường minh, nên không thể trông cậy
   vào nó một mình."*
3. **Chặn tại hook gọi công cụ — `guard_member_tool_call()` (`tools.py`
   ~4748, hook `pre_tool_call`):** lượt không phải của riêng chủ nhân chỉ
   được gọi công cụ trong `_PUBLIC_TOOL_NAMES` (+ `tool_search`/
   `tool_describe` chỉ đọc, + MCP nào chủ nhân mở tường minh qua
   `ZALO_PUBLIC_MCP` dạng glob, mặc định KHÔNG mở). Ngoài ra
   `_tool_off_block` chặn công cụ thuộc tính năng đang tắt ở nhóm/DM đó,
   `_feature_block` tương tự. Lý do hook này tồn tại (ghi trong code):
   Hermes "đóng băng" danh sách công cụ theo phiên — phiên nhóm do chủ nhân
   mở trước thì lượt sau của bất kỳ ai cũng được cấp lại `terminal`,
   `read_file`, `vision_analyze`…; chặn tại điểm thực thi thì dù công cụ
   lọt vào danh sách, người ngoài gọi vẫn không chạy được. Thêm nữa:
   `define_platform_composite()` phải định nghĩa tường minh toolset
   `hermes-zalo` để loại `kanban`, vì nếu không Hermes tự sinh toolset
   chứa kanban cho MỌI người nhắn — đây là đường vòng qua
   `toolsets_for_source()` đã từng làm bảng công việc riêng của chủ nhân
   thành đọc/ghi công khai.
- **Bổ sung:** công cụ nguy hiểm bọc thêm `_confirmed_action` (mã xác nhận
  6 ký tự, theo file 12 §B P5); `zalo_group_cron` khoá cứng các trường
  nguy hiểm của job, job chỉ được dùng toolset `zalo_cron_member` gồm đúng
  5 công cụ (`zalo_web_search`, `zalo_web_read`, `zalo_kb_list`,
  `zalo_kb_read`, `zalo_group_history`).

**Hệ quả cho Muse:** adapter Muse hiện chỉ có allowlist 5 công cụ đọc
trong `client.py` (theo file 12 §E1) — đó mới chỉ là lớp 1 (giấu/không cho
gọi). P6 bắt buộc phải có lớp 2+3 tương đương: kiểm UID người gửi tại điểm
thực thi trong adapter + khoá phạm vi thread, vì chỉ giấu tên công cụ khỏi
danh sách là không đủ (bài học kanban của repo gốc).

### A9.2 — Cơ chế/chi phí tương đương bên Muse (đã kiểm tra sự tồn tại, không tải/không gọi tốn phí)

- **Tra web:** repo `zalo_web_search` ủy thác cho công cụ lõi `web_search`
  của Hermes (tối đa 10 kết quả, thử lại 2 lần); `zalo_web_read` tối đa 5
  URL, trang tối đa 3 MB, văn bản tối đa 60.000 ký tự, chặn URL nội bộ
  (SSRF-safe client). Bên Muse: `browser.search` (có sẵn, có vertical
  `news/sports/weather/finance/datetime`) + `browser.open` (đọc trang).
  Chi phí: mỗi lượt gọi tốn model + lượt tìm kiếm web; chưa đo được giá
  tiền.
- **Học thuật:** repo `academic.py` gọi trực tiếp API cố định, không khoá:
  PubMed/NCBI E-utilities (tối đa ~3 yêu cầu/giây/IP, không khoá),
  Crossref, OpenAlex, CORE, DOAJ, PMC; tối đa 10 kết quả, tóm tắt tối đa
  2.500 ký tự. Bên Muse: không có connector học thuật nào; tương đương là
  `browser.search`/`browser.open` gọi cùng các API công khai đó qua code —
  chưa có sẵn, phải viết. Chi phí: web, miễn phí nhưng có rate limit theo
  IP (NCBI 3/giây chung cho cả bot).
- **Thời tiết / tỷ giá / từ điển / loài:** repo `open_data.py` gọi API miễn
  phí cố định: Open-Meteo (thời tiết, tối đa 7 ngày), Frankfurter/
  Currency-api (tỷ giá; Frankfurter không có VND), Free Dictionary/
  Wiktionary, iNaturalist/GBIF. Bên Muse: `browser.search` vertical
  `weather` (thời tiết) và `finance` (tỷ giá) có sẵn; từ điển/loài qua
  `browser.search`/`browser.open` chung. Chi phí: web, miễn phí.
- **Video:** repo `media.py` dùng **yt-dlp** (chỉ nhận link thuộc danh sách
  nền tảng: YouTube/TikTok/Facebook…, tắt bộ trích `generic`), dò thử `-J`
  trước khi tải, từ chối livestream/playlist/kênh/video không rõ thời
  lượng/tệp quá nặng; giới hạn thành viên: video tối đa **300 MB / 20
  phút**, timeout info 120s, tải 900s, transcript tối đa 40.000 ký tự; STT
  tối đa 20 phút (thành viên) / 40 phút (chủ), audio tối đa 150 MB.
  **Bên Muse: yt-dlp KHÔNG CÓ** — `which yt-dlp` không thấy,
  `python3 -c "import yt_dlp"` lỗi ModuleNotFoundError,
  `youtube_transcript_api` cũng không có; chỉ có `ffmpeg`
  (`/usr/bin/ffmpeg`). Muốn có video download/ghep/edit thì phải cài thêm
  (cần duyệt riêng + chỗ lưu + giới hạn dung lượng). Chi phí nếu mở: tải
  file (băng thông + ổ đĩa VM) + CPU encode + bản quyền (video tải về rồi
  gửi lại).
- **Kho tài liệu / skill:** repo `zalo_kb_list/read` chỉ đọc trong thư mục
  `ZALO_KB_DIR` (cấu hình qua secret/env, chưa cấu hình thì lỗi "chưa cấu
  hình kho tài liệu"), liệt kê tối đa 200 file/lần hiện; `zalo_skill_list/
  read` chỉ đọc skill chủ bot mở tường minh (`member_skills.py`). Bên Muse:
  kho tài liệu tương đương là một thư mục trong workspace (chưa chọn —
  thuộc §D3); skill tương đương là `~/workspace/custom-skills/` (đọc file).
  Chi phí: đọc file, rẻ; rủi ro chính là **lộ tài liệu/skill nội bộ**,
  không phải tiền.
- **Gửi file / tạo file / PDF / media / studio:** repo `file_maker.py` chỉ
  nhận nội dung (Markdown/slide/bảng), không đọc file trên máy, không tải
  ảnh, không chạy lệnh; trần: nội dung tối đa 30.000 ký tự, tối đa 40
  slide, 15 gạch/slide, 5 sheet, 2.000 dòng, 30 cột. Bên Muse: tạo file qua
  artifact/documents skill + ghi workspace; gửi qua sidecar. Chi phí:
  CPU/ổ đĩa + model (soạn nội dung); studio (slides/docs/exams/video/ảnh)
  là nặng nhất.
- **Gửi thoại / sticker / link:** thoại = TTS native (chính) + Piper (dự
  phòng) ra `.aac` — chi phí native CHƯA KIỂM CHỨNG (thuộc A10, không thuộc
  mục này); sticker/link rẻ (gọi API Zalo), rủi ro là gửi nhầm nhóm / link
  độc hại.
- **Nhắc việc / hẹn giờ nhóm:** repo qua hàm cầu sidecar + Control API; bên
  Muse cron đã có sẵn (cron `zalo-inbox-poll` mỗi 2 phút đang chạy là bằng
  chứng) — nhưng **người lạ tự tạo cron** thì không có cơ chế tương đương:
  mỗi cron Muse hiện do user/agent tạo, cần duyệt; chưa có cơ chế quét
  prompt (`_scan_cron_prompt`) bên Muse.
- **Nhớ/xem hồ sơ người quen:** đọc/ghi file, rẻ; rủi ro là riêng tư (xem
  A4), không phải tiền.
- **Lịch sử / thành viên nhóm:** đọc SQLite sidecar, rẻ; rủi ro là lộ lịch
  sử nhóm này sang nhóm khác (repo khoá theo đúng thread hiện tại).

### A9.3 — Bảng 31 công cụ public: tốn gì / giới hạn đề xuất / cấm mở hay được mở

Giới hạn chống lạm dụng mặc định đề xuất theo file 12 §B P6 (chưa duyệt —
vẫn là đề xuất, cần user chốt ở §D6): **mỗi người lạ tối đa 10 lần
gọi/ngày, mỗi nhóm tối đa 50 lần/ngày**; vượt thì bot im lặng + báo chủ
nhân. Giới hạn riêng trong bảng dưới là trần kỹ thuật của repo gốc (đã đọc
trong code) hoặc trần cần đặt thêm bên Muse. "Tốn" ghi theo 4 loại: model
(mỗi lượt gọi chạy trong một lượt Muse), web (tìm kiếm/đọc trang/API), tải
file (băng thông + ổ đĩa), CPU/đĩa (tạo file/encode).

| # | Công cụ public (31) | Tốn gì | Giới hạn đề xuất | Mở hay cấm |
|---|---|---|---|---|
| 1 | `zalo_group_cron` | Model + cron Muse (job chạy lặp) | Giữ trần gốc: tối đa 3 việc/người, 10 việc/nhóm, lặp tối đa 1 lần/ngày, prompt ≤1.000 ký tự, tên ≤80 ký tự; job chỉ dùng 5 công cụ cron_member; prompt phải quét lệnh ẩn trước khi tạo | ⚠️ CHỈ MỞ SAU — cần cơ chế quét prompt + duyệt tạo cron; chưa có thì CẤM |
| 2 | `zalo_send_file` | Model + tải file + gửi Zalo | Chỉ gửi file bot vừa tạo hoặc file trong thư mục cho phép; mỗi lần gửi cần duyệt (như P1); giới hạn dung lượng/file | 🔴 CẤM MỞ TỰ DO — file 12 §C đã cảnh báo: PUBLIC trong code ≠ người lạ được gọi; gửi file là thao tác gửi, không phải tra cứu |
| 3 | `zalo_make_file` | Model + CPU/đĩa (tạo docx/pptx/xlsx/pdf/md) | Trần gốc: nội dung ≤30.000 ký tự, ≤40 slide, ≤2.000 dòng; tối đa 2 file/người/ngày | 🔴 CẤM MỞ cho người lạ (chỉ chủ nhân/P2); nặng + tốn tài nguyên |
| 4 | `zalo_pdf` | Model + CPU/đĩa | Như make_file; chỉ xử lý file người đó vừa gửi trong đúng thread | 🔴 CẤM MỞ cho người lạ |
| 5 | `zalo_studio` | Model + CPU/đĩa nặng (slides/docs/exams/video/ảnh) | Không đặt trần được nếu chưa biết máy chịu nổi bao nhiêu | 🔴 CẤM MỞ — nặng nhất trong 31 công cụ; chỉ xem xét sau khi có đo tải |
| 6 | `zalo_media` | Model + web/tải (đọc Google Docs công khai, trang web, video) | Trang ≤3 MB, văn bản ≤60.000 ký tự; chỉ URL công cộng | ⚠️ MỞ HẸP — chỉ phần đọc trang/Google Docs; phần video đi theo dòng video (cấm, xem #26–29) |
| 7 | `zalo_send_voice` | Model + TTS (native/Piper, chi phí CHƯA KIỂM CHỨNG) | Chỉ dùng làm cách trả lời (không phải công cụ gọi trực tiếp); câu trả lời thoại ngắn; mặc định trả lời bằng chữ | ⚠️ MỞ HẸP — chỉ khi P2 bước 2b được duyệt; không cho người lạ gọi thẳng để bắt bot đọc dài |
| 8 | `zalo_send_sticker` | Rẻ (gọi API Zalo) | Chỉ sticker trong bộ cho phép; giới hạn số lần/ngày theo trần chung | 🟢 ĐƯỢC MỞ (rủi ro thấp, chỉ gửi nhầm nhóm — khoá thread sẽ chặn) |
| 9 | `zalo_send_link` | Rẻ (gọi API Zalo) | Chỉ link do bot tự tra được (kết quả tìm kiếm), không gửi link người lạ đưa tuỳ ý; chặn URL nội bộ | ⚠️ MỞ HẸP — nguy cơ spam link độc hại |
| 10 | `zalo_thread_history` | Đọc SQLite, rẻ | Chỉ đúng thread hiện tại, tối đa 40 tin, 7 ngày mặc định (tối đa 30 ngày); không đọc nhóm khác | ⚠️ MỞ HẸP — chỉ trong đúng thread, đúng người hỏi |
| 11 | `zalo_group_members` | Đọc live/API, rẻ | Chỉ nhóm hiện tại | 🟢 ĐƯỢC MỞ (danh sách thành viên vốn nhìn thấy trong Zalo) |
| 12 | `zalo_create_reminder` | Cron/sidecar, rẻ | Nhắc chỉ trong đúng thread, tối đa 3 nhắc/người (theo trần tương tự group_cron); không nhắc người khác | 🟢 ĐƯỢC MỞ (với trần) |
| 13 | `zalo_list_reminders` | Đọc, rẻ | Chỉ nhắc của chính người hỏi trong đúng thread | 🟢 ĐƯỢC MỞ |
| 14 | `zalo_remove_reminder` | Rẻ | Chỉ xoá nhắc của chính mình | 🟢 ĐƯỢC MỞ |
| 15 | `zalo_kb_list` | Đọc file, rẻ | Chỉ hiện 200 file/lần; kho phải là thư mục công khai-an toàn (chưa chọn — §D3) | ⚠️ MỞ HẸP — chỉ sau khi chốt kho tài liệu nào được lộ; kho nội bộ thì CẤM |
| 16 | `zalo_kb_read` | Đọc file, rẻ + model (tóm tắt) | Chỉ file trong kho đã chốt; giới hạn độ dài đọc/lần | 🔴 CẤM cho tới khi chốt kho — lộ nội dung tài liệu nội bộ là rủi ro chính |
| 17 | `zalo_skill_list` | Đọc file, rẻ | Chỉ liệt kê skill chủ bot mở tường minh cho thành viên | ⚠️ MỞ HẸP — mặc định danh sách rỗng (repo gốc: chưa mở skill nào thì trả rỗng) |
| 18 | `zalo_skill_read` | Đọc file, rẻ | Chỉ skill đã mở + chỉ file cho phép; không đọc skill nội bộ | 🔴 CẤM cho tới khi có danh sách skill được mở tường minh |
| 19 | `zalo_web_search` | Model + web search | Tối đa 10 kết quả/lần; trần 10 lần/người/ngày (trần chung P6) | 🟢 ĐƯỢC MỞ — công cụ tra cứu cốt lõi, rủi ro thấp nhất |
| 20 | `zalo_web_read` | Model + web (tải trang) | Tối đa 5 URL/lần, trang ≤3 MB, văn bản ≤60.000 ký tự; chỉ URL công cộng, chặn IP nội bộ/LAN | 🟢 ĐƯỢC MỞ (với chặn SSRF — bên Muse phải kiểm URL trước khi đọc) |
| 21 | `zalo_academic_search` | Model + web (API PubMed/Crossref/OpenAlex/CORE/DOAJ miễn phí) | Tối đa 10 kết quả; NCBI ≤3 yêu cầu/giây/IP chung cho cả bot — cần nhịp chung, không giới hạn theo người là đủ | 🟢 ĐƯỢC MỞ — nhưng bên Muse chưa có code gọi các API này, phải viết mới |
| 22 | `zalo_weather` | Web (Open-Meteo miễn phí, ≤7 ngày) | Trần chung P6 | 🟢 ĐƯỢC MỞ (rủi ro thấp) |
| 23 | `zalo_exchange_rate` | Web (Frankfurter/Currency-api miễn phí) | Trần chung P6; lưu ý Frankfurter không có VND, cặp có VND đi Currency-api | 🟢 ĐƯỢC MỞ (rủi ro thấp; ghi rõ nguồn + thời điểm tỷ giá) |
| 24 | `zalo_dictionary` | Web (Free Dictionary/Wiktionary miễn phí) | Trần chung P6 | 🟢 ĐƯỢC MỞ (rủi ro thấp) |
| 25 | `zalo_species` | Web (iNaturalist/GBIF miễn phí) | Trần chung P6 | 🟢 ĐƯỢC MỞ (rủi ro thấp) |
| 26 | `zalo_video_info` | Web (yt-dlp `-J`, chưa tải file) | Chỉ link thuộc danh sách nền tảng; từ chối livestream/playlist/kênh | ⚠️ MỞ HẸP — nhưng **yt-dlp chưa có trên VM** nên hiện KHÔNG CHẠY ĐƯỢC; cần cài mới (duyệt riêng) |
| 27 | `zalo_video_ghep` | Tải file + CPU encode + ổ đĩa | Trần gốc: video ≤300 MB / ≤20 phút (thành viên) | 🔴 CẤM MỞ — nặng + bản quyền + yt-dlp chưa có |
| 28 | `zalo_video_edit` | Tải file + CPU encode + ổ đĩa | Như trên | 🔴 CẤM MỞ — nặng + bản quyền + yt-dlp chưa có |
| 29 | `zalo_video_download` | Tải file (băng thông + ổ đĩa, timeout 900s) | Trần gốc: ≤300 MB / ≤20 phút; tải xong gửi rồi xoá, không giữ | 🔴 CẤM MỞ — nặng + bản quyền + yt-dlp chưa có; chỉ xem xét cho chủ nhân sau |
| 30 | `zalo_remember_person` | Ghi file, rẻ | Repo gốc: người thường chỉ ghi cho chính mình; chủ nhân ghi hộ được | 🔴 CẤM MỞ cho người lạ bên Muse — vì Muse không có UID auth tại điểm gọi, mở ra là ai cũng gán nhãn sai cho người khác (nhiễm hồ sơ); chỉ mở khi có kiểm UID + scope (xem A4) |
| 31 | `zalo_recall_person` | Đọc file, rẻ | Repo gốc: chỉ xem chính mình (trừ chủ nhân xem đủ) + lọc theo scope | 🔴 CẤM MỞ cho người lạ bên Muse — chưa có scope thì lộ hồ sơ người này cho người khác; chỉ mở khi có kiểm UID + scope |

Tổng kết đếm: 🟢 được mở 11 (sticker, group_members, 3 reminder,
web_search, web_read, academic, weather, exchange_rate, dictionary,
species); ⚠️ mở hẹp/chỉ sau 9 (group_cron, media, send_voice, send_link,
thread_history, kb_list, skill_list, video_info, + send_file đã tính vào
nhóm cấm); 🔴 cấm mở 11 (send_file, make_file, pdf, studio, kb_read,
skill_read, 3 video tải/ghép/sửa, remember_person, recall_person). Lưu ý:
`zalo_send_file` tuy là PUBLIC trong code gốc nhưng file 12 §C đã ghi rõ
"PUBLIC ≠ người lạ được gọi" — xếp cấm mở tự do là đúng với cảnh báo đó.

**Chưa rõ (A9):** (1) Chi phí tiền thật của model/web trên mỗi lượt gọi
người lạ — chưa đo, không có bảng giá trong lần này. (2) Mức trần
10/người/ngày + 50/nhóm/ngày chỉ là đề xuất trong file 12, chưa được user
duyệt. (3) Chưa thử gọi công cụ public nào với vai trò người ngoài (đúng
phạm vi: chỉ đọc code, không mở thật).

**Kết luận → ảnh hưởng P6:** Danh sách mở/không mở đã có ở bảng trên: 11
được mở, 9 mở hẹp/chỉ sau, 11 cấm. P6 không được mở theo nhãn PUBLIC trong
code — phải kiểm từng công cụ với lớp chặn lúc gọi (bài học `_owner_only` +
`guard_member_tool_call` + vụ kanban lọt toolset). Ba việc chặn P6 cho tới
khi xong: (1) kiểm UID + khoá thread tại điểm thực thi trong adapter (lớp
2+3, không chỉ allowlist tên công cụ); (2) trần chống lạm dụng (đề xuất
10/người/ngày, 50/nhóm/ngày — cần duyệt §D6); (3) video: yt-dlp chưa có
trên VM nên toàn bộ nhóm video (info/ghep/edit/download) hiện không chạy
được — cài thêm cần duyệt riêng + chỗ lưu + trần 300 MB/20 phút. Kết bạn
không thuộc A9 (thuộc A11) nhưng nhắc lại: tài khoản đang dùng là tài khoản
cá nhân, P6 phần kết bạn DỪNG cho tới khi có tài khoản phụ hoặc user chấp
nhận rủi ro bằng văn bản (file 12 §D0/§D6). Thứ tự: P6 làm cuối như kế hoạch
(sau P1–P5) là đúng — vì nó cần adapter đã có kiểm quyền (P1), trả lời hẹp
đã chạy ổn (P2), và trí nhớ đã có scope (P4); nếu P4 chưa có scope thì
`remember/recall_person` phải ở lại nhóm cấm.

---

## A10. Giới hạn giọng nói và tin thoại: native tốn bao nhiêu, Zalo nhận dài bao nhiêu?

**Câu hỏi gốc:** Chi phí/giới hạn giọng native (vẫn [CHƯA KIỂM CHỨNG] từ
file 04); Zalo nhận tin thoại dài tối đa bao nhiêu giây/bao nhiêu byte;
link công khai hết hạn thì tin thoại cũ còn nghe được không?

**Đã kiểm chứng bằng gì (07:40–07:42 +07):** đọc toàn bộ
`/opt/muse/skills/spoken-audio/SKILL.md` +
`references/speech.md` (đọc lại trước khi dùng, theo yêu cầu);
`/opt/hatch/bin/tts --help` (07:40); tổng hợp thử 2 mẫu bằng giọng native
VI nam lúc 07:41 (ID giọng lấy trong registry
`~/workspace/mypodcast/config/voices_native_ids.json` — ID không ghi vào
file này, không ghi vào báo cáo); grep giới hạn trong
`node_modules/zca-js/.../sendVoice.js` (đọc toàn file) + `control-api.js` /
`server.js`.

**Kết quả: MỘT PHẦN.**
- **Tổng hợp thử:** câu ngắn (~5 giây, lời chào + hỏi nghe tin): **45.541
  byte MP3, ffprobe 5,688 giây, `ok: true`, giọng trả về đúng giọng yêu
  cầu (không bị thay thế), không lỗi.** Đoạn dài (~30 giây, nội dung thường
  ngày tự viết: pha cà phê, đi chợ, dọn góc làm việc — ~400 ký tự):
  **211.813 byte MP3, ffprobe 26,472 giây, `ok: true`, không lỗi xác thực /
  giới hạn.** Không gặp lỗi nên không có gì để dừng hay báo nguyên văn.
  Đối chiếu định dạng Zalo: câu ngắn convert bằng ffmpeg sang `.aac` mono
  24 kHz được **52.703 byte / 5,81 giây**, gần như trùng với file test V10
  (52.437 byte / 5,68 giây) — quy trình chuyển đổi đã khớp. (2 file âm
  thanh đo thử chỉ nằm ở `/tmp`, tạm, không đưa vào workspace.)
- **Help của CLI:** `/opt/hatch/bin/tts --help` chỉ liệt kê lệnh `speak` /
  `synthesize-script` và tham số (voice, language, format, speed 1–200,
  timeout mặc định 120 giây). **Không có thông tin chi phí, hạn mức hay độ
  dài tối đa nào trong help.**
- **Giới hạn trong code:** grep `node_modules/zca-js/.../sendVoice.js`
  (đọc toàn file): **không có giới hạn độ dài/dung lượng trong code** — chỉ
  làm `HEAD` lấy `content-length` rồi gửi `voiceUrl` + `fileSize` (msgType
  3). Grep `control-api.js` / `server.js` cũng không thấy giới hạn tin
  thoại nào. Giới hạn phía máy chủ Zalo (nếu có) là **chưa biết**.
- **Link hết hạn:** link `.aac` test hết hạn 2026-11-10T23:29:09Z — lúc
  kiểm tra (09/11 07:42) **chưa hết hạn nên không kiểm chứng được** "sau
  hạn còn nghe không". Cần nhờ thành viên nhóm Tesst bấm nghe thử **sau**
  thời điểm đó (bước xác nhận bằng tai còn mở từ V10).

**Trạng thái A10: MỘT PHẦN.** Đã rõ: native tổng hợp được ít nhất ~26
giây/lần gọi mà không lỗi, không bị thay giọng; chi phí/hạn mức native vẫn
**CHƯA KIỂM CHỨNG** (CLI không công bố, 2 lần gọi thành công không chứng
minh được hạn mức); độ dài tối đa Zalo nhận vẫn **CHƯA RÕ** (không có trong
code, chỉ đo được bằng gửi thử có duyệt); khả năng nghe sau khi link hết
hạn vẫn **CHƯA RÕ** (phải chờ qua hạn + nghe bằng tai).

**Kết luận → ảnh hưởng P1/P2:** đặt giới hạn tạm an toàn — câu trả lời bằng
thoại **tối đa ~30 giây/lần** (đã đo được 26,5 giây OK); chưa gửi thoại dài
60 giây khi chưa có duyệt + thử nghiệm riêng; **chưa bật trả lời thoại tự
động (P2 bước 2b)** cho tới khi (1) thử gửi 30 giây/60 giây vào nhóm Tesst
có duyệt, (2) có quyết định kho lưu file lâu dài thay cho link hết hạn sau
~1 ngày, (3) có kết quả nghe thử sau hạn 10/11 23:29Z.

---

## A11. Kết bạn + lập nhóm: Zalo khoá tới mức nào, thử bằng tài khoản nào?

**Câu hỏi gốc:** Repo gốc mặc định TẮT kết bạn (`ZALO_FRIEND_TOOLS` không
có trong `.env` thật) vì "gửi hàng loạt dễ bị Zalo khoá tính năng". Ngưỡng
khoá là gì, có cách nào thử an toàn không (tài khoản phụ? một lời mời một
lần?), và `zalo_friend_group` (lập nhóm từ lời mời, hết hạn 30 ngày) hoạt
động ra sao?

**Đã kiểm chứng bằng gì (07:40–07:42 +07):** đọc toàn bộ `zalo-friends.js`
+ handler `zalo_send_friend_request` / `zalo_accept_friend_request` /
`zalo_friend_group` trong `tools.py` (dòng 1462–1560, 3720–3844, 4355–4410,
4878–4895); kiểm tra `.env` thật (629 byte, quyền 0600):
`grep -c '^ZALO_FRIEND_TOOLS'` = **0 → KHÔNG có khoá này** (chỉ ghi
CÓ/KHÔNG, không ghi giá trị nào); kiểm tra `data/friend-groups.json`:
**không tồn tại** — chưa từng có kế hoạch kết-bạn-lập-nhóm nào được tạo.
**Không thử gửi lời mời kết bạn thật.**

**Kết quả — giới hạn trong code (đã đối chiếu, khớp với file 11 §1.2):**
- Công tắc 2 lớp: `ZALO_FRIEND_TOOLS` phải là `1/true/yes/on` thì 3 công
  cụ mới được đăng ký (`register_tools` bỏ qua khi tắt; sidecar kiểm lại
  công tắc này). Hiện tắt ở cả hai lớp vì khoá không có trong `.env`.
- Người lạ tự gửi lời mời: bot **không đồng ý**, chỉ nhắn riêng báo chủ
  nhân, **tối đa 1 lần/12 giờ cho mỗi người lạ**
  (`STRANGER_NOTICE_COOLDOWN_MS = 12h`, đã đối chiếu đúng) — và không chép
  lại lời nhắn của người lạ vào tin báo.
- Gửi lời mời dồn: cách nhau **1,5 giây/lời mời**, chú thích trong code:
  "gửi dồn dễ bị Zalo khoá tính năng kết bạn". **Ngưỡng khoá cụ thể của
  Zalo (mấy lời/ngày thì khoá) không có trong code** — đó là giới hạn phía
  máy chủ Zalo, không đo được nếu không liều thử.
- `zalo_friend_group` (lập nhóm từ lời mời): `create` cần `member_ids` (+
  tên), tên nhóm ≤100 ký tự, lời mời ≤150 ký tự, tối đa **50 thành viên/kế
  hoạch**; kế hoạch lưu trước vào `friend-groups.json` (sống qua khởi động
  lại); gửi lời mời chạy nền; người đầu tiên đồng ý → **tạo nhóm ngay**
  với họ + chủ bot, người đồng ý sau → thêm vào nhóm đó; kiểm tra lại mỗi
  10 phút phòng lỡ sự kiện; kế hoạch **hết hạn sau 30 ngày** (người chưa
  đồng ý được báo hết hạn); kế hoạch đã đóng giữ 60 ngày. `create` thuộc
  nhóm công cụ nguy hiểm (`DANGEROUS_TOOL_NAMES`) nên cần mã xác nhận 6 ký
  tự của chủ nhân; `list`/`cancel` thì không.
- `zalo_send_friend_request`: chỉ nhận `user_id` + lời nhắn (mặc định "Xin
  chào, mình kết bạn nhé!"); `zalo_accept_friend_request`: chỉ nhận
  `user_id`. Cả hai đều OWNER-only.

**Trạng thái A11: ĐÃ RÕ** về giới hạn trong code và trạng thái công tắc
(đang TẮT). **CHƯA RÕ** về ngưỡng khoá thật của Zalo — và không nên đo bằng
cách thử dồn.

**Kết luận → ảnh hưởng P6:** thử kết bạn an toàn chỉ có 2 cách: (1) **tài
khoản phụ** — gửi 1 lời mời duy nhất cho người quen đã biết trước, có
duyệt riêng, bật `ZALO_FRIEND_TOOLS` chỉ trong lúc thử rồi tắt; (2) nếu
không có tài khoản phụ thì **phần kết bạn của P6 PHẢI DỪNG** cho tới khi có
tài khoản phụ, vì hiện chỉ có tài khoản cá nhân của user (nguy cơ khoá tài
khoản chính là cao nhất). Chấp nhận lời mời của người lạ thì rủi ro thấp
hơn gửi hàng loạt, nhưng vẫn đổi danh sách bạn của tài khoản cá nhân nên
mỗi lần đồng ý vẫn cần duyệt riêng. `zalo_friend_group` chỉ thử sau khi đã
có tài khoản phụ + 1 lời mời test thành công.

---

## A12. Tin nhắn riêng (DM): chính sách `dm-rules.js` + `permissions.json` áp dụng ra sao bên Muse?

**Câu hỏi gốc:** Repo gốc có lớp chặn DM thứ hai ở sidecar (`dm-rules.js` +
`permissions.json`: `who` = owners/list/everyone, bật/tắt từng tính năng
web/files/voice/reminders/kb/people/academic/video/history theo người).
Hiện `.env` đặt `ZALO_DM_POLICY=owner-only`. Khi mở rộng adapter, chính
sách này nằm ở đâu (sidecar giữ, adapter kiểm lại, hay cả hai)?

**Đã kiểm chứng bằng gì (07:40–07:55 +07):** đọc hết `dm-rules.js` (120
dòng) và `hermes-plugin/zalo_tools/group_permissions.py` — phần DM:
`FEATURES`, `DM_FEATURES`, `_dm()`, `_load()`, `dm_settings()`,
`dm_allows()`, `dm_disabled_features()` — cùng
`hermes-plugin/zalo/adapter.py` `_dm_allowed()`/`_dm_rules()` (lớp 1 bên
Hermes) và `zalo-policy.js` `dmDenial()` + `authorizeBridgeCommand()` (lớp
2 bên cầu). Kiểm tra `permissions.json`: `find ~ -name
permissions.json` (trừ `node_modules`) + `ls` thư mục repo → **0 kết quả:
tệp không tồn tại trên VM**. Kiểm tra `.env`: chỉ có **15 khoá**, trong đó
có `ZALO_DM_POLICY=owner-only`, `ZALO_GROUP_REPLY_ONLY_TAGGED=true`,
`ZALO_ALLOW_ALL_USERS=false`, `ZALO_CONFIRM_DANGEROUS=false` — **không
có** `HERMES_HOME`, `ZALO_PERMISSIONS_FILE`, `ZALO_FRIEND_TOOLS`. Kiểm tra
log sidecar lúc khởi động: `logs/sidecar.log` có cảnh báo `[dm] Không có
HERMES_HOME hay ZALO_PERMISSIONS_FILE — lớp chặn thứ hai cho tin nhắn riêng
đang tắt; chỉ còn cài đặt của Hermes.` ở cả 2 lần khởi động gần nhất (06:21
và 07:13 +07). Kiểm tra adapter + poll script: `bin/server.mjs` (5 công cụ
đọc) + `client.py` (allowlist chặn tên ngoài 5 công cụ) + cron
`zalo-inbox-poll` + script `poll-inbox.py` (chỉ chuyển DM về cho chủ nhân,
chống nhắn dồn 6 tin/15 giây → im 90 giây) + `bot-handler.js` (định tuyến
tin tới khi không có Hermes). **Không làm** mục thử "gửi một lệnh DM từ
người không phải chủ (mô phỏng)" trong file 12 — đó là thử nghiệm ghi, cần
duyệt riêng; ghi rõ ở dưới là chưa thử.

### Hai bên khớp nhau thế nào (JS `dm-rules.js` ↔ Python `group_permissions.py`)

**Khớp gần như hoàn toàn về ngữ nghĩa:**

| Điểm | JS (`dm-rules.js`) | Python (`group_permissions.py`) | Khớp? |
|---|---|---|---|
| Tệp + phiên bản | `permissions.json`, `version === 1`, sai version/hỏng → `null` (không chặn thêm) | `_parse()` đòi `version == 1`, hỏng → `_load()` trả `{}` (mặc định, mọi tính năng bật) | ✅ Khớp (cùng fail-open) |
| `who` | `owners` \| `list` \| `everyone`; không chọn → `allowed: null` | `DM_WHO` như trên; `dm_allows()` trả `None` khi `who` chưa chọn | ✅ Khớp |
| 9 nút tính năng DM | `DM_FEATURE_KEYS = [web, files, voice, reminders, kb, people, academic, video, history]` | `DM_FEATURES` = 10 `FEATURES` trừ `groupCron` → đúng 9 nút trên | ✅ Khớp (groupCron không có nghĩa trong DM, cả hai đều loại) |
| Lớp gộp nút | Mặc định bật ← `dm.features` ← `people[uid].features`; người trong thư mục thì lấy nút thư mục thay cho `dm.features` | `dm_settings()`: mặc định bật ← `defaults`/`folder` ← `dm.features` ← `people[uid].features`; người trong thư mục: `defaults` ← thư mục (bỏ qua `dm.features`) | ✅ Khớp (cả hai đều bỏ qua `dm.features` khi người đã ở trong thư mục) |
| `people` | Khoá UID `/^\d{1,32}$/`, tên ≤80 ký tự; khoá lạ/sai kiểu bị bỏ | UID ascii số ≤32 ký tự; mục không đúng kiểu bị bỏ | ✅ Khớp |
| Chủ nhân | Không bao giờ bị chặn (bên gọi tự miễn trừ trước) | `dm_settings`/`dm_allows` ghi rõ "bên gọi tự miễn trừ chủ nhân" | ✅ Khớp |
| Đọc nóng | `createDmRules` đọc lại khi mtime/cỡ tệp đổi | `_load()` cache theo (mtime, cỡ, inode), đổi thì đọc lại | ✅ Khớp |
| Studio keys | `STUDIO_KEYS` 6 nút, thiếu khoá = TẮT; cầu không dùng, chỉ dashboard giữ lại | `_dm()` giữ mục `studio` riêng; `video_policy()`/quota riêng | ✅ Khớp về hiệu lực ở lớp DM (studio không bị chặn/bật bởi 9 nút DM) |

**Khác biệt nhỏ, không ảnh hưởng cổng DM:** Python còn có thêm
`tools.off` (tắt riêng từng công cụ với người ngoài) và quota studio (tối
đa 50) — JS không có hai thứ này ở lớp cầu. Python `permissions_path()`
còn fallback `~/.hermes/zalo/permissions.json` khi không có `HERMES_HOME`;
JS trả `null` luôn khi không có cả hai biến.

### `permissions.json` trên VM: **KHÔNG TỒN TẠI**

- Tìm toàn bộ `~` (trừ `node_modules`) và thư mục repo: 0 tệp.
  `.env` không đặt `HERMES_HOME` hay `ZALO_PERMISSIONS_FILE` nên
  `permissionsFileFromEnv()` trả `null`, `createDmRules({file: null})` trả
  hàm luôn trả `null`.
- Hệ quả: `dmDenial()` trong `zalo-policy.js` luôn trả `null` → **lớp chặn
  DM thứ hai ở sidecar đang TẮT hoàn toàn**, đúng như cảnh báo trong log
  khởi động sidecar.

### Sơ đồ "ai chặn DM ở đâu" (trạng thái thật lúc 07:40–07:55 +07, 09/11)

```
Người lạ DM tới tài khoản bot
  │ 1. bot-handler.js (sidecar, listener): KHÔNG trả lời tự động.
  │    - Có Hermes nối → forwardToHermes (không có Hermes trên VM này → nhánh này chết).
  │    - Không có Hermes → chỉ 2 ngoại lệ: lệnh "/sethome" (trả UID của chính người đó
  │      + hướng dẫn, vô hại) và câu báo "mất kết nối bộ não" (chỉ khi tin gọi đích danh
  │      bot; DM người lạ KHÔNG gọi bot vì isAddressedToBot(DM) = sender là owner).
  │    → Người lạ DM hiện tại KHÔNG nhận được câu trả lời nào từ sidecar.
  │ 2. Lớp 1 — Hermes adapter (_dm_allowed, adapter.py): KHÔNG TỒN TẠI trên VM (không có
  │    Hermes). Đây mới là nơi ZALO_DM_POLICY=owner-only được thực thi trong repo gốc
  │    (owner luôn được; người khác: theo permissions.json nếu có, nếu không thì
  │    policy == "open" mới được; lỗi đọc tệp → theo ZALO_DM_POLICY, không bao giờ rộng hơn).
  │ 3. Lớp 2 — sidecar bridge (zalo-policy.js dmDenial + dm-rules.js): TẮT (không có
  │    permissions.json; dmRules() luôn null). Nếu có tệp, nó sẽ chặn lệnh của lượt DM
  │    người ngoài (dm_not_allowed / feature_disabled) sau khi plugin kiểm tra.
  │ 4. Adapter MuseAI custom.zalo-sidecar v0: KHÔNG CÓ kiểm tra DM — nhưng cũng KHÔNG
  │    CÓ công cụ gửi nào (5 công cụ chỉ-đọc, client chặn tên ngoài allowlist) → không
  │    có gì để chặn, và không có gì để lọt.
  │ 5. Cron zalo-inbox-poll (poll-inbox.py): KHÔNG trả lời; chỉ CHUYỂN mọi DM không-phải-
  │    chủ về chat cho chủ nhân (theo đúng phạm vi đã duyệt) + chống nhắn dồn. Đây là
  │    hành vi "owner-only về phía nhận", nhưng KHÔNG PHẢI là một lớp kiểm tra policy —
  │    nó không phân biệt DM của ai, chỉ chuyển hết về cho chủ.
  │ 6. Control API (/control/send, /control/login-code): KHÔNG CÓ kiểm tra DM hay
  │    allowlist thread nào — ai có bridge token cũng gửi được tới bất kỳ threadId/
  │    threadType nào, kể cả DM người lạ. Chỉ có token + tên actor (chuỗi tự do) làm gate.
Kết luận: ZALO_DM_POLICY=owner-only hiện KHÔNG ĐƯỢC THỰC THI Ở BẤT KỲ ĐÂU trong
stack đang chạy — nó chỉ còn là một dòng trong .env.
```

### Lỗ hổng tiềm ẩn (đã xác nhận bằng code, chưa thử khai thác)

1. **Lớn nhất — bridge tin auth do client tự khai.** `authorizeBridgeCommand`
   chỉ kiểm tra `auth.actorUid/actorRole/sourceThreadId/sourceThreadType` do
   chính WS client gửi; token chỉ chứng thực "đây là client được phép nối",
   không chứng thực actor. Ai có bridge token cũng tự xưng `owner` được.
   Token là ranh giới duy nhất — không được lộ khỏi VM, và adapter tương lai
   **phải tự kiểm tra DM/owner trước khi gọi cầu**, không được trông chờ cầu
   kiểm hộ.
2. **Adapter mở công cụ gửi mà không kiểm tra DM → DM người lạ đi thẳng.**
   Trong `zalo-policy.js`, `sendMessage`/`sendVoice`/`sendSticker`/
   `sendLink`/`uploadAttachment` là **public side-effect**: lượt public chỉ
   cần `sameThread` (thread đích = thread nguồn) là qua; lớp `dmDenial` là
   thứ duy nhất chặn DM người lạ — mà nó đang tắt (dmRules null). Nếu P1/P2
   mở gửi qua WS mà không tự kiểm tra DM thì bot sẽ trả lời DM người lạ như
   trả lời chủ.
3. **Control API không có gate DM.** `/control/send` và `/control/login-code`
   (gửi mã vào DM của UID bất kỳ) đều không kiểm tra thread allowlist.
   Dashboard bấm tay thì chấp nhận được; **không được dùng Control API làm
   đường gửi tự động cho adapter** nếu không thêm lớp kiểm tra trước nó.
4. **Fail-open theo thiết kế gốc.** Cả hai bên đều "tệp hỏng/không có → mọi
   tính năng bật, không bao giờ làm bot im". Trên VM không có Hermes thì
   fail-open = không có chặn gì. P6 không được dựa vào "tệp sẽ chặn" khi tệp
   còn chưa tồn tại.
5. **Poll script chuyển mọi DM về cho chủ** (không phân biệt người gửi) —
   đúng thiết kế đã duyệt cho P2 bước tay, nhưng P2 bước tự động phải phân
   biệt DM chủ nhân vs DM người lạ trước khi tự trả lời, nếu không sẽ tự trả
   lời cả người lạ.
6. **`/sethome` là đường gửi tự động duy nhất tới người lạ còn sống**
   (bot-handler.js): bất kỳ ai DM `/sethome` cũng nhận được UID của chính họ
   + hướng dẫn thêm vào `.env` — vô hại (chỉ tiết lộ UID của chính người
   đó), nhưng cần biết nó tồn tại.

### A12 — Kết luận: **ĐÃ RÕ** (trừ 1 mục chưa thử)

- **ĐÃ RÕ:** hai bên JS/Python khớp nhau về ngữ nghĩa DM (bảng đối chiếu
  trên); `permissions.json` **không tồn tại**; lớp chặn thứ hai **đang tắt**
  (log sidecar xác nhận); `ZALO_DM_POLICY=owner-only` **không được thực thi
  ở đâu** trong stack đang chạy; adapter v0 **không có kiểm tra DM** (nhưng
  cũng không có công cụ gửi); sơ đồ chặn 6 lớp đã vẽ xong; 6 lỗ hổng tiềm ẩn
  đã liệt kê.
- **CHƯA RÕ / CHƯA THỬ:** mục (3) trong file 12 — thử gửi một lệnh DM từ
  người không phải chủ để xem lớp nào bắt — **chưa thử** (là thử nghiệm ghi,
  cần duyệt riêng; và hiện tại không có lớp nào để bắt ngoài bot-handler im
  lặng, nên kết quả dự kiến là "không lớp nào bắt" — cần thử thật khi P1 mở
  gửi).

**Kết luận → ảnh hưởng phase:** **P1** — trước khi mở bất kỳ công cụ gửi
nào, adapter phải tự kiểm tra owner/DM (theo `ZALO_ALLOWED_USERS` +
`ZALO_DM_POLICY=owner-only`); không được dựa vào bridge `dmRules` (đang
tắt) hay Control API `/send` (không có gate); cân nhắc tạo
`permissions.json` với `who: "owners"` + đặt `HERMES_HOME`/
`ZALO_PERMISSIONS_FILE` để bật lại lớp 2 trước khi mở gửi. **P2** — bước
tay (2a) an toàn vì poll chỉ chuyển về cho chủ + mọi câu trả lời đều duyệt
tay; bước tự động (2b) **không được tự trả lời DM người lạ** cho tới khi có
cổng DM thật. **P5** — các hàm dangerous đã có `confirmed=true` ở cầu, độc
lập với `.env`. **P6** — mở cho người lạ là phase rủi ro cao nhất chính vì
2 lỗ hổng (1) và (2): phải có `permissions.json` + kiểm tra ở adapter +
giới hạn theo người/nhóm trước khi mở; nếu chưa có thì P6 phải dừng ở phần
người lạ.

---

## §B. Bảng tóm tắt 12 mục — trạng thái + ảnh hưởng phase + việc còn mở

| Mục | Trạng thái | Ảnh hưởng phase chính | Việc còn mở lớn nhất |
|---|---|---|---|
| A1 | ĐÃ RÕ / MỘT PHẦN | P2 thiết kế theo kiểu poll, trễ tối thiểu 2 phút đã chứng minh | Thử hook poll SQLite (5–30 giây) + đo độ trễ wake; thử cron 1 phút (chưa thử) |
| A2 | MỘT PHẦN | P1 dùng hàm đọc đã kiểm chứng; lịch sử dùng SQLite, không dùng `getGroupChatHistory` | Tìm nguyên nhân `getGroupChatHistory` lỗi; thử từng hàm ghi trên nhóm Tesst sau duyệt riêng |
| A3 | MỘT PHẦN | P1 không giả định thẻ duyệt chặn từng lần gửi; giữ gửi ở dashboard hoặc thử nghiệm trên môi trường test trước | Quan sát thẻ duyệt cho công cụ gửi MCP (chưa từng có); bổ sung hash nội dung vào audit nếu cần tra cứu |
| A4 | MỘT PHẦN | P4 chỉ nhớ cho chủ nhân nếu chưa có UID + scope; cần test memory lưu/tìm lại được | Quyết §D4 (UID? scope? nhớ người lạ?); test persistence của memory Muse |
| A5 | ĐÃ RÕ | P4 bỏ `zalo_reply_style`; nhúng đoạn giọng đã duyệt vào prompt cron + CONNECTOR.md | Kiểm tra prompt cron giữ giọng ổn định qua nhiều lượt không (chưa thử) |
| A6 | ĐÃ RÕ / CHƯA RÕ | P3 cài lại toàn bộ giới hạn bằng tay; chưa chốt được "quét cái gì" | Lấy nội dung `_scan_cron_prompt` từ Hermes core, hoặc thiết kế bộ quét riêng và duyệt danh sách chặn |
| A7 | MỘT PHẦN | P7: insight + sức khoẻ + Telegram (khi có token) làm được nếu artifact đủ quyền; cập nhật một chạm → "báo bản mới, duyệt rồi cập nhật tay" | Kiểm chứng máy chủ artifact: đọc SQLite trực tiếp? fetch Telegram? spawn agent? |
| A8 | ĐÃ RÕ / MỘT PHẦN | P7 dùng cron watchdog (phát hiện + báo + log), không dùng systemd; runbook khởi động tay vẫn bắt buộc | Thử spawn `node server.js` từ lượt chạy cron (chưa chứng minh được) |
| A9 | MỘT PHẦN | P6: 11 được mở / 9 mở hẹp / 11 cấm; cần kiểm UID + khoá thread tại điểm thực thi; video chặn vì chưa có yt-dlp | Đo chi phí tiền thật mỗi lượt gọi; user chốt trần chống lạm dụng + danh sách mở |
| A10 | MỘT PHẦN | P1/P2: thoại tối đa ~30 giây/lần (tạm); chưa bật trả lời thoại tự động | Gửi thử thoại 30s/60s có duyệt; nghe thử sau khi link hết hạn 10/11 23:29Z; quyết kho lưu file lâu dài |
| A11 | ĐÃ RÕ / CHƯA RÕ | P6 phần kết bạn DỪNG cho tới khi có tài khoản phụ | Ngưỡng khoá thật của Zalo (không đo bằng cách thử dồn) |
| A12 | ĐÃ RÕ | P1/P2/P6: adapter phải tự kiểm tra owner/DM; cân nhắc tạo `permissions.json` (`who: "owners"`) để bật lại lớp 2 trước khi mở gửi | Thử lệnh DM từ người không phải chủ khi P1 mở gửi (cần duyệt riêng) |

---

## §C. Câu hỏi §D của file 12 — nay đã có đáp án gì, còn chờ user quyết gì?

| §D | Câu hỏi | §A đã trả lời được gì | Còn chờ user quyết |
|---|---|---|---|
| D0 | Tài khoản cá nhân hay phụ? | **Đã rõ thêm bằng chứng:** A11 (kết bạn dừng nếu không có tài khoản phụ), A12 (lớp chặn DM đang tắt — tài khoản cá nhân càng rủi ro khi mở rộng), A8 (VM thay mới vẫn phải khởi động tay). Điều kiện dừng của file 12 (P5 quản trị + toàn bộ P6 kết bạn dừng nếu không có tài khoản phụ) được xác nhận là cần thiết, không phải thận trọng thừa. | Chọn (a) chuyển phụ ngay, (b) giữ cá nhân + chấp nhận rủi ro, hay (c) giữ cá nhân cho P1–P4, chuyển phụ trước P5/P6. |
| D1 | Gửi qua adapter duyệt như thế nào? | **Một phần:** hiện không có lasting allow nào cho gửi Zalo (A3); thẻ duyệt cho công cụ gửi MCP chưa từng được quan sát — không được giả định nó chặn từng lần. Phương án an toàn đã rõ: giữ gửi ở dashboard, hoặc thử nghiệm trên môi trường test trước. Audit đã rõ (13 cột, cặp attempted→succeeded, không lưu nội dung/không lưu ai duyệt). | Mỗi tin gửi có cần duyệt đúng nội dung trước không? Gửi thoại tự động bật hay chỉ gửi chữ? |
| D2 | Bot tự trả lời hay chỉ duyệt tay? | **Một phần:** trễ tối thiểu đã chứng minh là 2 phút (A1); tự động qua poll là làm được, không phải vài giây. P2 bước tay (2a) an toàn ngay (A12). | Chọn (a) chỉ duyệt tay hay (b) tự động trong Tesst + DM có giới hạn? Giờ nào được tự động? Thoại tự động bật/tắt? Câu không chắc thì im lặng báo về hay trả lời thử? |
| D3 | Ai được hẹn giờ, giới hạn nào? | **Một phần:** giới hạn gốc đã đối chiếu code và phải cài lại bằng tay (A6); kho tài liệu và skill lộ ra vẫn chưa chọn; bộ quét prompt chưa rõ nội dung. | Giữ nguyên giới hạn gốc hay đổi? Kho tài liệu là thư mục nào? Skill nào được lộ cho thành viên? |
| D4 | Nhớ gì về từng người? | **Một phần:** bảng đối chiếu trường dữ liệu đã có (A4); lỗ hổng lớn nhất là không có UID + không có scope; cơ chế lưu memory Muse chưa xác minh. | Nhớ những gì? Có nhớ người lạ không? Ai xem/xoá, xoá bằng cách nào? Có ghi UID vào file people không? Câu chào thành viên mới là gì, chào ở nhóm nào? |
| D5 | Thao tác nguy hiểm nào được phép? | **Một phần:** danh sách nguy hiểm đã đếm lại = **15** (sửa file 12: 14 → 15); cơ chế xác nhận đã rõ (mã 6 ký tự mặc định tắt; cầu đòi `confirmed=true` bất kể `.env`). | Đổi tên nhóm / thêm-xoá thành viên / duyệt người xin vào: cho phép không? Xác nhận bằng mã 6 ký tự hay thẻ duyệt của Muse? Đổi bio/trạng thái bot có cho phép không? |
| D6 | Mở cho người lạ không, kết bạn không? | **Phần lớn đã rõ:** bảng 31 công cụ 11 mở / 9 mở hẹp / 11 cấm (A9); trần chống lạm dụng đề xuất 10/người/ngày, 50/nhóm/ngày (chưa duyệt); kết bạn chặn vì chưa có tài khoản phụ (A11); video chặn vì chưa có yt-dlp (A9). | Duyệt từng công cụ public theo bảng A9.3? Chốt trần chống lạm dụng? Bật kết bạn không, thử bằng tài khoản nào? Video có làm không, lưu ở đâu, giới hạn bao nhiêu? |
| D7 | 24/7 và Telegram? | **Một phần:** systemd KHÔNG dùng được; cron watchdog làm được phát hiện + báo + log (A8); tự bật lại chưa chứng minh. Telegram làm được nếu có token + artifact fetch được ra ngoài (chưa kiểm chứng fetch) (A7). | Có cho sidecar tự chạy lại không (chỉ còn phương án cron watchdog)? Cấp bot token + chat ID Telegram không? Dashboard có chia sẻ công khai không? |
| D8 | Ưu tiên phase nào trước? | **Không có bằng chứng mới** — thứ tự đề xuất P1 → P2 → P3 → P4 → P5 → P6 → P7 vẫn đứng. | User có muốn đổi thứ tự không (vd. cần hẹn giờ ngay thì P3 trước P2; cần 24/7 ngay thì P7 trước)? |

**Kết luận chung §C:** §A đã trả lời được phần "làm được tới đâu + bằng
chứng gì" cho cả 9 nhóm câu hỏi, nhưng **không có nhóm nào được trả lời
trọn vẹn tới mức không cần user quyết nữa** — vì hầu hết các đáp án còn lại
đều là lựa chọn về rủi ro/phạm vi (tài khoản, tự động hay duyệt tay, mở
cho người lạ hay không, trần bao nhiêu), không phải câu hỏi kỹ thuật. Nói
cách khác: §A dọn sạch phần "chưa biết", phần còn lại là phần "chưa chọn".

---

## §D. Việc còn mở / chưa kiểm chứng được (tổng hợp từ 12 mục)

1. **Hook poll SQLite + cron 1 phút (A1):** chưa thử tạo hook poll 5–30
   giây, chưa đo độ trễ wake agent, chưa thử cron 1 phút (cố ý không tạo
   cron test trong lần này).
2. **Nguyên nhân `getGroupChatHistory` lỗi (A2):** 2/2 lần lỗi
   `ZcaApiError` phía Zalo/zca-js — chưa biết do endpoint bị chặn với tài
   khoản này, do tham số, hay do thời điểm.
3. **Thẻ duyệt cho công cụ gửi MCP (A3):** chưa từng quan sát; chưa có công
   cụ gửi nào để quan sát.
4. **Cơ chế lưu thật của memory Muse (A4):** skill `ghi-nho` tự ghi CHƯA
   XÁC MINH; chưa có test chứng minh ghi hôm nay thì tuần sau tìm lại được.
5. **Giọng cron có giữ ổn định qua nhiều lượt không (A5):** chưa thử chạy
   thật qua cron.
6. **Nội dung `_scan_cron_prompt` (A6):** thuộc Hermes core, không có trong
   repo 2anh-zalo-bot; cần đọc Hermes core hoặc thiết kế bộ quét riêng.
7. **Khả năng máy chủ artifact (A7):** đọc trực tiếp file SQLite? fetch ra
   ngoài (Telegram)? spawn agent task để tóm tắt AI? — đều chưa kiểm chứng.
8. **Spawn `node server.js` từ lượt chạy cron (A8):** chưa chứng minh tiến
   trình có sống sót sau khi lượt chạy kết thúc không.
9. **Chi phí tiền thật mỗi lượt gọi người lạ (A9):** model/web chưa có bảng
   giá đo được; trần chống lạm dụng chưa được duyệt.
10. **Chi phí/hạn mức giọng native (A10):** CLI không công bố; 2 lần gọi
    thành công không chứng minh được hạn mức.
11. **Zalo nhận tin thoại tối đa bao lâu (A10):** không có trong code; chỉ
    đo được bằng gửi thử có duyệt (30s/60s).
12. **Nghe thử sau khi link hết hạn (A10):** link `.aac` test hết hạn
    2026-11-10T23:29:09Z; cần thành viên nhóm Tesst bấm nghe thử sau hạn
    (bước xác nhận bằng tai còn mở từ V10).
13. **Ngưỡng khoá thật của Zalo khi kết bạn dồn (A11):** không có trong
    code; không đo bằng cách thử dồn.
14. **Lệnh DM từ người không phải chủ — lớp nào bắt (A12):** chưa thử (thử
    nghiệm ghi, cần duyệt riêng); kết quả dự kiến là "không lớp nào bắt".

---

## Nguồn và cách đo (để kiểm tra lại)

- File 12 (kế hoạch): `~/workspace/ideas/2anh-zalo-bot-deploy-va-tich-hop-museai/12-ke-hoach-nang-cap-zalo-tools-len-ngang-repo-goc.md`
  (§A A1–A12, §B P0–P7, §C bảng 73 tools, §D D0–D8).
- File 11 (đối chiếu Hermes→MuseAI) + file 10 (tài liệu tools) + file 02
  (bản đồ kiến trúc) cùng thư mục.
- Repo: `~/workspace/tools/repos/2anh-zalo-bot/` (commit 9ab55105,
  v2.66.1): `hermes-bridge.js`, `control-api.js`, `dm-rules.js`,
  `zalo-policy.js`, `zalo-friends.js`, `bot-handler.js`, `dashboard/lib/*`,
  `hermes-plugin/zalo_tools/tools.py` (bảng đăng ký, `DANGEROUS_TOOL_NAMES`,
  `_group_cron_create`, `_scan_cron_prompt`, `people.py`, `memory_store.py`,
  `reply_style.py`, `group_permissions.py`, `insight_ai.py`,
  `adapter.py`), `hermes-plugin/zalo/adapter.py`.
- Tài liệu Muse: `~/docs/scheduling-and-watching.md`,
  `~/docs/chat/scheduling-and-watching.md`,
  `~/docs/privacy-and-credentials.md`, `~/docs/connectors.md`,
  `~/docs/muse.md`, `~/docs/data-handling.md`, `~/docs/spaces.md`,
  `~/docs/artifacts.md`; `~/SOUL.md`.
- Skill: `~/workspace/custom-skills/ghi-nho/SKILL.md` (+ references),
  `/opt/muse/skills/spoken-audio/SKILL.md` (+ `references/speech.md`).
- Adapter: `~/workspace/custom-connectors/custom.zalo-sidecar/` (CONNECTOR.md,
  `bin/server.mjs`, `bin/client.py`).
- Trạng thái live lúc làm §A: `curl 127.0.0.1:3872/api/health` + `/api/status`,
  adapter `list-tools`, `artifact.list_actions` cho `dashboard-zalo-bot`,
  `hooks.list`, `cron.list`, `cron.status`/`cron.runs`,
  `permissions.list_active`, SQLite chỉ đọc (`mode=ro`), `systemctl --user
  status`, `which yt-dlp` / `python3 -c "import yt_dlp"`,
  `/opt/hatch/bin/tts --help` + 2 lần tổng hợp thử giọng native (file tạm
  ở `/tmp`, đã xoá sau khi đo), script WS thăm dò ở `/tmp` (đã xoá sau khi
  chạy).
- Giờ kiểm chứng: 07:40–07:55 +07, 09/11/2026. Người làm: 4 trợ lý chạy
  song song (A1+A3+A6; A2+A12; A4+A5+A9; A7+A8+A10+A11) + parent đối chiếu
  lại 2 điểm: đếm `DANGEROUS_TOOL_NAMES` = 15 và `artifact.list_actions`
  cho `dashboard-zalo-bot` = 7 action.
