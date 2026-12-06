# 10 — Tài liệu đầy đủ về tools Zalo (sidecar + cầu nối + adapter + dashboard)

> Viết ngày 2026-11-09, sau khi Phase 5 xong. Đây là tài liệu tham khảo
> đầy đủ nhất về bộ tools Zalo đang chạy trên VM này — đọc một file này
> là đủ để hiểu và dùng được toàn bộ, không cần mò lại code.
>
> **Quy tắc an toàn của file này:** chỉ ghi TÊN các khoá cấu hình, không
> ghi GIÁ TRỊ nào (không token, không cookie, không phiên đăng nhập,
> không ID giọng nói, không OTP). Chỗ nào cần giá trị thật thì file ghi
> rõ "lấy ở đâu", người đọc tự lấy lúc chạy. Số liệu trong file đều là
> số đo thật tới 06:55 09/11/2026; chỗ nào chưa kiểm chứng thì ghi rõ
> `[CHƯA KIỂM CHỨNG]`. **Cập nhật 12:33–12:39 09/11: §5 adapter lên
> v1.3 (23 công cụ, thêm `zalo_find_user_by_name`), §6 dashboard lên
> v4 (5 tab, 12 action), §12 tra nhanh đã sửa theo.**
>
> Ngôn ngữ: tiếng Việt đơn giản, cho người không biết code. Thuật ngữ
> kỹ thuật giữ nguyên tên tiếng Anh trong code để tra cứu được.

## 0. Bộ tools này là gì, dùng để làm gì

Bot Zalo này KHÔNG phải tài khoản Zalo chính thức dành cho doanh nghiệp
(Official Account). Nó là **tài khoản Zalo cá nhân của bạn (Tuấn Phong)**
được nối vào MuseAI bằng một chương trình trung gian gọi là **sidecar**.
Muse nói chuyện với sidecar, sidecar nói chuyện với Zalo.

Bộ tools gồm 7 lớp, xếp từ ngoài vào trong:

| # | Lớp | Cái gì | Dùng để làm gì |
|---|---|---|---|
| 1 | Sidecar | Chương trình Node `server.js` | Nối Zalo, giữ phiên đăng nhập, giữ kho tin |
| 2 | Control API | HTTP `127.0.0.1:3872/control/*` | Dashboard và script gọi: đăng nhập QR, gửi tin, xem nhóm/bạn bè |
| 3 | Cầu WebSocket | WS `127.0.0.1:3873` | Muse (qua adapter) gọi hàm Zalo trực tiếp: gửi, đọc, tra cứu |
| 4 | Adapter MCP | Connector `custom.zalo-sidecar` | Muse gọi 23 công cụ qua dòng lệnh (15 đọc + 1 gửi chữ đã duyệt + 7 tra cứu công khai) |
| 5 | Dashboard | Artifact `dashboard-zalo-bot` | Bạn mở trên trình duyệt: xem, tìm, gửi tin bằng tay |
| 6 | Giọng nói | Native TTS + Piper → file `.aac` | Làm tin thoại rồi gửi qua cầu nối |
| 7 | Cron poll | `zalo-inbox-poll` mỗi 2 phút | Đưa tin mới tag bot / nhắn riêng về cho bạn |

Những thứ KHÔNG có trong bộ tools này (đừng tìm): Hermes Agent (không
cài), VieNeu (RAM không đủ), công cụ gửi thoại trong adapter (vẫn tắt —
gửi chữ `zalo_send_text` đã mở riêng 08:25 09/11, qua lớp chặn gửi, mỗi
tin vẫn cần duyệt đúng nội dung trước),
trả lời tự động (chưa làm — tin về chỉ được báo cho bạn, bạn duyệt
rồi mới trả lời).

## 1. Toàn cảnh — các mảnh nối với nhau như thế nào

```
Bạn (trên trình duyệt / trong chat với Muse)
  │  mở dashboard / nhắn với Muse
  ▼
MuseAI (VM này)
  │  adapter MCP custom.zalo-sidecar (chỉ đọc)
  │  dashboard artifact dashboard-zalo-bot (gửi bằng tay, có xác nhận)
  │  cron zalo-inbox-poll (mỗi 2 phút)
  ▼
Sidecar 2anh-zalo-bot (~/workspace/tools/repos/2anh-zalo-bot/, node server.js)
  │  HTTP 127.0.0.1:3872 — Control API + /api/status + /api/health
  │  WS   127.0.0.1:3873 — cầu hermes-bridge.js
  │  SQLite data/zalo.sqlite — kho tin + nhật ký
  ▼
Thư viện zca-js (không chính thức — Zalo không phát hành, dùng kiểu
giả làm trình duyệt; có rủi ro khoá tài khoản, xem §11)
  ▼
Zalo — tài khoản cá nhân Tuấn Phong (đăng nhập bằng QR lúc 01:23 09/11)
```

Cổng đang dùng (đều chỉ nghe trên máy này, `127.0.0.1`, không mở ra
ngoài):

| Cổng | Cái gì nghe | Ai gọi |
|---|---|---|
| 3872 | Sidecar HTTP | Dashboard, adapter (đọc trạng thái), script |
| 3873 | Cầu WebSocket | Adapter, lệnh gửi thoại |
| 3880 | Dashboard gốc của repo | KHÔNG DÙNG — bắt buộc có Hermes (`dashboard/lib/paths.js:5`), trên VM này không có Hermes nên không chạy được |

Tài khoản bot: **cá nhân** (bạn chọn lúc 00:59 09/11, ngược khuyến
nghị dùng tài khoản phụ). Hệ quả: nếu tài khoản bị khoá thì mất luôn
tài khoản chính; một tài khoản chỉ có một listener — khi bot chạy thì
không mở tab chat.zalo.me cùng tài khoản, hai bên sẽ đá nhau.

## 2. Lớp 1 — Sidecar (chương trình chính)

### 2.1 Sidecar là gì

File `server.js` trong `~/workspace/tools/repos/2anh-zalo-bot/` (repo
`2anh-zalo-bot`, commit `9ab55105c83487588e66b55f0ef66894224250a7`,
bản v2.66.1, fork của luonghaianh1208, giấy phép MIT). Chạy bằng
Node.js v24.22.1, `npm ci` cài 88 gói trong 4 giây, thư mục repo 30M.
Bản sửa duy nhất của run này so với repo gốc: file
`scripts/proxy-preload.js` (dẫn đường nghe tin qua proxy egress cho
riêng host `*.zalo.me` / `*.zadn.vn`) + 1 dòng import ở đầu
`server.js` + gói `https-proxy-agent` 9.1.0. **Chưa commit/push** —
thay đổi vẫn chỉ nằm trên máy này.

### 2.2 Khởi động / dừng / kiểm tra

Khởi động (chạy trong thư mục repo, chạy nền, phiên tự khôi phục từ
`data/session.json`):

```
cd ~/workspace/tools/repos/2anh-zalo-bot
setsid nohup node server.js > /tmp/zalo-sidecar.log 2>&1 < /dev/null &
```

Kiểm tra đang chạy không:

```
curl -s -m 10 http://127.0.0.1:3872/api/health
```

Dừng (theo rollback ở file 09 §3): tìm tiến trình `node server.js`
rồi dừng; file PID nằm ở `data/sidecar.pid`. Muốn đăng xuất hẳn thì
bấm Đăng xuất trong dashboard (xoá phiên phía sidecar).

**Sidecar chạy bằng tay, KHÔNG tự chạy lại.** VM bị thay mới khoảng
04:40 09/11 thì sidecar chết theo; đã khởi động lại bằng tay lúc
06:21, phiên còn nguyên, listener nối lại trong ~1 giây. Tự chạy lại
24/7 (systemd/cron) là quyết định riêng, chưa duyệt.

### 2.3 Trạng thái và sức khoẻ (không cần token)

`GET /api/status` — trả `status` (`idle` / `logged-in`), `user`
(tên hiển thị + UID), `hermesAttached` (có client cầu nối đang nối
không), `mode` (`hermes-agent` / `waiting-for-hermes`).

`GET /api/health` — trả toàn bộ ảnh chụp sức khoẻ: trạng thái Zalo,
listener (`connected` / `closed`), số tin trong kho, số dòng nhật
ký, lưu lượng vào/ra gần nhất (`lastInboundAtMs` /
`lastOutboundAtMs`), nhịp tim cầu nối, và mục `authorization`
(`ownerConfigured`: đã cấu hình UID chủ nhân chưa).

Ví dụ đã đo thật 06:27 09/11: `logged-in`, listener `connected`,
kho 24 tin, audit 4 dòng. Lưu ý: phiên bị Zalo đá vẫn có thể mang
nhãn `logged-in` — `/control/qr` đã xử lý riêng trường hợp này
(xem §3).

### 2.4 File dữ liệu của sidecar (đừng động vào khi nó đang chạy)

| File / thư mục | Gì trong đó | Ghi chú |
|---|---|---|
| `data/session.json` | Phiên đăng nhập đầy đủ (cookie + imei + userAgent) | **Chìa khoá tài khoản — không bao giờ copy/in/gửi đi.** 4.079 byte lúc đăng nhập 01:23 |
| `data/zalo.sqlite` (+ `-wal`, `-shm`) | Kho tin + nhật ký audit | Tin giữ 365 ngày, audit 90 ngày. Đang ở chế độ WAL — sao chép phải kèm cả file `-wal`/`-shm`, không thì bản sao trống (đã gặp thật lúc test poll) |
| `data/sidecar.pid` | PID tiến trình đang chạy | Để dừng đúng tiến trình |
| `.env` | Cấu hình (quyền 0600) | 16 khoá, xem §9 — chỉ ghi tên khoá, không ghi giá trị |
| `logs/` | Log chạy | Log đêm 08→09/11 dừng ở 02:24 (listener rớt rồi VM thay mới) |

### 2.5 Listener — đường nghe tin về (đã sửa 01:42)

Listener là phần của thư viện zca-js luôn nghe tin mới từ Zalo
(host socket thật `ws1-msg.chat.zalo.me`). Sau đăng nhập, listener
nối lỗi 5+ lần (`write EPROTO... wrong version number`, đóng mã
1006) vì thư viện `ws` nối thẳng không qua proxy, mà VM không có
đường ra Internet trực tiếp (chỉ qua proxy egress
`hatch-egress-proxy:3128`). Đã sửa bằng `scripts/proxy-preload.js`
(chỉ host `*.zalo.me` / `*.zadn.vn`), listener `connected`, ổn định.
Lần nối đầu sau sửa chậm ~4,5 phút; các lần sau nối trong ~1 giây.

Bằng chứng listener bắt được tin trực tiếp: tin bạn gửi từ điện
thoại lúc 06:33 09/11 đã có trong kho ngay sau đó. Tin của người
khác về qua listener vẫn `[CHƯA KIỂM CHỨNG]` (chưa có ai khác nhắn
vào nhóm kiểm thử).

Backfill (tải tin cũ khi khởi động): chạy được, 5 trang lúc 06:21 (đo lại 07:10 là 6 trang, vẫn **19 tin cũ**)
đã vào kho (trước đó 0 tin khi listener còn lỗi).

## 3. Lớp 2 — Control API (HTTP 3872, đường `/control/*`)

### 3.1 Quy tắc chung

- Mọi đường `/control/*` đều đòi header `Authorization: Bearer <token>`,
  token lấy từ `.env` (khoá `ZALO_BRIDGE_TOKEN`). Nghe ở `127.0.0.1`
  KHÔNG phải là xác thực — mọi tiến trình trên máy đều gọi được nên
  token là lớp bảo vệ duy nhất. So sánh token bằng `timingSafeEqual`.
- Trả lời luôn dạng JSON: thành công `{ ok: true, ...kết quả }`, lỗi
  `{ ok: false, error: "..." }`. Lỗi sai dữ liệu đầu vào → HTTP 400;
  lỗi do Zalo/sidecar → HTTP 502; thiếu/sai token → HTTP 401.
- Mọi thao tác ghi (gửi, kết bạn, đổi ghim...) đều đòi trường `actor`
  (chuỗi không rỗng, tối đa 64 ký tự — tên người làm, để ghi nhật ký
  audit). Dashboard dùng actor `dashboard`; Muse dùng `museai`.
- `threadId` phải là dãy số; `threadType` chỉ nhận 0 (nhắn riêng)
  hoặc 1 (nhóm). Tin chữ tối đa 2000 ký tự (`MAX_TEXT`).
- Gắn tag (mentions): tối đa 30 tag, chỉ ở nhóm; mỗi tag phải trỏ
  đúng một đoạn bắt đầu bằng `@` trong nội dung, và nội dung phải
  được cắt khoảng trắng hai đầu trước khi gửi (không thì lệch vị trí).

### 3.2 Bảng đầy đủ các đường

| Đường | Cách gọi | Để làm gì | Ghi chú |
|---|---|---|---|
| `GET /control/health` | Không tham số | Xem sức khoẻ sidecar (giống `/api/health`) | Cần token (khác `/api/health` không cần token) |
| `POST /control/qr/start` | Không body | Bắt đầu tạo mã QR đăng nhập | Sau đó lấy ảnh QR ở `/control/qr` |
| `GET /control/qr` | Không tham số | Lấy trạng thái + ảnh QR hiện tại | Nếu phiên bị Zalo đá mà vẫn mang nhãn `logged-in` thì trả về `idle` (không báo đăng nhập sai) |
| `POST /control/logout` | Không body | Đăng xuất, xoá phiên | Dùng khi muốn dừng hẳn (rollback) |
| `POST /control/send` | JSON: `threadId`, `threadType`, `text`, `actor`, `quote?`, `mentions?` | Gửi 1 tin chữ | Đã dùng thật 06:23 09/11 vào nhóm Tesst, HTTP 200, `msgId: 8467074534396`. `quote` chỉ nhận tin chữ (cần `msgId`, `cliMsgId`, `uidFrom`, `content`, `ts`, `isSelf`) |
| `POST /control/login-code` | JSON: `zaloUid`, `code` (đúng 6 số), `actor` | Đăng nhập bằng mã 6 số | Dùng khi Zalo hỏi mã thay vì QR |
| `GET /control/groups` | Không tham số | Liệt kê toàn bộ nhóm | Đã đo thật: **609 nhóm**. Tên nhóm không copy vào file (dữ liệu riêng) |
| `POST /control/send-file` | JSON: `threadId`, `threadType`, `path`, `actor` | Gửi ảnh/tệp | Chỉ nhận tệp nằm trong thư mục tạm của dashboard (`outboxDir`) — không bao giờ gửi một đường dẫn tuỳ ý trên máy |
| `POST /control/recall` | JSON: `threadId`, `threadType`, `msgId`, `cliMsgId`, `actor` | Thu hồi tin do chính bot gửi | Bot tự kiểm đúng là tin của mình mới cho thu hồi |
| `GET /control/group-members?groupId=<id>` | Query `groupId` | Xem thành viên 1 nhóm | Trả `id` + `displayName` từng người. Lưu ý: số thành viên API trả không đáng tin (nhóm tên 3 người báo 1) |
| `GET /control/broadcasts` | Không tham số | Liệt kê các đợt gửi hàng loạt | Chỉ có khi sidecar bật broadcasts |
| `POST /control/broadcasts` | JSON: `text`, `targets`, `pace`, `file?`, `actor` | Tạo 1 đợt gửi hàng loạt | Tệp đính kèm phải nằm đúng `outbox/broadcast/<mã>/`, bị xoá khi đợt kết thúc |
| `POST /control/broadcasts/:id/:action` | `action` = `pause` / `resume` / `cancel` | Tạm dừng / tiếp tục / huỷ 1 đợt | — |
| `GET /control/friends?fresh=1` | Query `fresh=1` để tải mới | Liệt kê bạn bè | Đã đo thật: **1.354 bạn bè**. Không `fresh` thì lấy bản đã lưu |
| `GET /control/friend-requests` | Không tham số | Liệt kê lời mời kết bạn đang chờ | Đã đo thật 06:31 09/11: 0 lời mời |
| `POST /control/friend-requests/answer` | JSON: `uid`, `accept` (đồng ý hay không), `actor` | Trả lời 1 lời mời kết bạn | Ghi actor để audit có tên người làm |
| `GET /control/reminders?threadId&threadType` | Query thread | Xem lời nhắc trong 1 hội thoại | — |
| `GET /control/chat-info?threadId&threadType` | Query thread | Thông tin 1 hội thoại (đầu khung + bảng thông tin) | Chỉ đọc |
| `POST /control/avatars` | JSON: `uids` (tối đa 200 UID) | Lấy ảnh đại diện nhiều người | — |
| `POST /control/group-avatars` | JSON: `ids` (tối đa 200 nhóm) | Lấy ảnh đại diện nhiều nhóm | — |
| `GET /control/pinned-threads` | Không tham số | Liệt kê hội thoại đã ghim | Đã đo thật 06:31 09/11: 0 mục |
| `POST /control/pin-thread` | JSON: `threadId`, `threadType`, `pinned`, `actor` | Ghim / bỏ ghim 1 hội thoại | — |
| `GET /control/board?groupId=` | Query `groupId` (để trống = tất cả) | Bảng tin của 1 nhóm / toàn bộ | Đã đo thật 06:31 09/11: 0 mục |
| `POST /control/reminders/remove` | JSON: `reminderId`, `threadId`, `threadType`, `actor` | Xoá 1 lời nhắc | — |

### 3.3 Ví dụ gọi thật (chép đúng mẫu này, thay `<TOKEN>` bằng token trong `.env`)

Gửi 1 tin chữ vào nhóm (đã chạy thật 06:23 09/11):

```
curl -s -X POST http://127.0.0.1:3872/control/send \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"threadId": "6387627562054942050", "threadType": 1,
       "text": "Xin chào, đây là tin kiểm thử từ bot Zalo MuseAI. Bạn bỏ qua tin này nhé.",
       "actor": "museai"}'
```

Trả về khi thành công: `{"ok": true, "result": {"message": {"msgId": "8467074534396"}, "attachment": []}}`.

Liệt kê nhóm:

```
curl -s http://127.0.0.1:3872/control/groups -H "Authorization: Bearer <TOKEN>"
```

Xem thành viên 1 nhóm:

```
curl -s "http://127.0.0.1:3872/control/group-members?groupId=6387627562054942050" \
  -H "Authorization: Bearer <TOKEN>"
```

### 3.4 Giới hạn đã biết của Control API

- Không có đường nào trả "trạng thái cầu nối" riêng — đọc qua
  `/api/status` + `/api/health` (xem §2.3).
- `GET /control/groups` trả danh sách nhóm thật, nhưng lệnh cầu nối
  `getAllGroups` chỉ trả `{version, gridVerMap}` (xem §4.4) — hai
  đường khác nhau, đừng nhầm.
- Một lần gọi `/control/groups` đầu tiên bị đóng socket thoáng qua,
  gọi lại ngay thì được — lỗi thoáng qua, chưa rõ nguyên nhân.

## 4. Lớp 3 — Cầu WebSocket (cổng 3873, giao thức Hermes)

### 4.1 Nối như thế nào

- Địa chỉ: `ws://127.0.0.1:3873/?token=<token>` (token trong query).
  Cầu chỉ mở SAU khi đăng nhập (`server.js:184`).
- Vừa nối xong, phía sidecar gửi `{ type: "hello", self: {...} }`
  (hồ sơ tài khoản bot). Client phải gửi `ping` mỗi 10 giây — không
  ping thì bị đóng sau ~15 giây (kiểm tra heartbeat mỗi 15 giây).
- Số client nối cùng lúc không giới hạn (một `Set` trong code),
  nhưng nối vào cầu làm `isHermesAttached()` thành `true`: bot nội
  bộ của sidecar nhường quyền trả lời cho client cầu nối.

### 4.2 Các loại tin nhắn qua cầu

| Hướng | `type` | Để làm gì |
|---|---|---|
| Sidecar → client | `hello` | Chào khi vừa nối, kèm hồ sơ bot |
| Sidecar → client | `message` | Tin mới về (tin nhắn, tin thoại, ảnh...) — adapter v0 chỉ đếm, chưa đưa vào công cụ nào |
| Sidecar → client | `ack` | Kết quả 1 lệnh: `{ type: "ack", reqId, ok, msgId?, error?, result? }` |
| Client → sidecar | `send` | Gửi tin chữ: `{ reqId, threadId, threadType, text, quote? }` |
| Client → sidecar | `typing` / `reaction` | Hiện "đang nhập" / thả cảm xúc |
| Client → sidecar | `ping` | Giữ kết nối (mỗi 10 giây) |
| Client → sidecar | `invoke` | Gọi 1 hàm zca-js trong danh sách cho phép (xem §4.3) |

Lệnh `invoke` có dạng:

```
{ "type": "invoke", "reqId": "mcp-1",
  "auth": { "actorUid": "<UID chủ nhân trong .env>",
            "actorRole": "owner",
            "sourceThreadId": "<id hội thoại>",
            "sourceThreadType": 1 },
  "method": "sendVoice",
  "args": [{ "voiceUrl": "<link công khai tới file .aac>", "ttl": 0 },
           "<id hội thoại>", 1] }
```

Khối `auth` là phân quyền của cầu nối (`zalo-policy.js`): lệnh đọc
cần `actorUid` là chủ nhân + `actorRole: "owner"`. Lệnh gửi đi qua
thêm nhịp giới hạn + nhật ký audit, và được ghi `lastOutboundAtMs`
vào sức khoẻ.

### 4.3 Danh sách trắng các hàm được gọi qua `invoke` (không phải đen)

Thư viện zca-js có 149 hàm, trong đó nhiều hàm đủ sức làm khoá tài
khoản (gửi lời mời kết bạn hàng loạt, chặn người, giải tán nhóm)
hoặc chạm tới tiền bạc (thẻ ngân hàng, catalog bán hàng). Cầu nối
chỉ mở từng hàm khi thật sự cần — danh sách trắng trong
`hermes-bridge.js`:

- **Gửi nội dung:** `sendMessage`, `sendVoice`, `sendSticker`,
  `sendLink`, `uploadAttachment`, `forwardMessage`
- **Đọc ngữ cảnh:** `getGroupChatHistory`, `getGroupMembersInfo`,
  `getGroupInfo`, `getAllGroups`, `getAllFriends`, `getUserInfo`,
  `findUser`, `findUserByUsername`, `fetchAccountInfo`,
  `searchSticker`, `getStickersDetail`
- **Tính năng riêng của Zalo:** `createPoll`, `getPollDetail`,
  `lockPoll`, `votePoll`, `addPollOptions`, `createNote`,
  `createReminder`, `getListReminder`, `removeReminder`
- **Quản trị nhóm:** `changeGroupName`, `addUserToGroup`,
  `removeUserFromGroup`, `addGroupDeputy`, `removeGroupDeputy`,
  `getPendingGroupMembers`, `reviewPendingMemberRequest`,
  `enableGroupLink`, `disableGroupLink`, `createGroup`,
  `inviteUserToGroups`, `getGroupLinkDetail`, `joinGroupLink`
- **Hồ sơ của chính tài khoản bot:** `updateProfileBio`,
  `updateActiveStatus`
- **Quản lý hội thoại:** `setPinnedConversations`, `setMute`
- **Lịch sự:** `sendSeenEvent`, `sendTypingEvent`, `addReaction`
- **Kết bạn — mặc định ĐÓNG:** `sendFriendRequest`,
  `acceptFriendRequest` (chỉ chạy khi bật `ZALO_FRIEND_TOOLS`,
  vì gửi hàng loạt dễ bị Zalo khoá tính năng)

Hàm ngoài danh sách này: cầu nối trả lỗi `zca-js không có hàm ...`.
Riêng `sendVoice` đã dùng thật 06:27 09/11 (xem §7).

### 4.4 Những điểm dễ nhầm của cầu nối

- `getAllGroups` qua cầu nối chỉ trả `{version, gridVerMap}` (609
  mục) chứ KHÔNG phải danh sách nhóm — muốn danh sách thì đọc qua
  HTTP `GET /control/groups`.
- `getGroupMembersInfo` nhận ID THÀNH VIÊN, không nhận ID nhóm —
  muốn xem thành viên nhóm thì hỏi `getGroupInfo` trước.
- Kết quả dài (toàn bộ bạn bè, lịch sử nhóm) bị cắt bớt trước khi
  trả về (tối đa 200 mục) để khỏi tốn bộ nhớ.
- Nhịp gửi của cầu nối: bắn liền tối đa 5 tin, sau đó giãn về
  20 tin/phút. Chống nhắn dồn riêng (file `dm-rules.js` là lớp chặn
  thứ hai cho tin nhắn riêng): 6 tin trong 15 giây → im 90 giây.

## 5. Lớp 4 — Adapter MCP `custom.zalo-sidecar` (v1.3 — 23 công cụ, cập nhật 12:33 09/11)

### 5.1 Adapter là gì

Một connector riêng của Muse (stdio MCP server) nối Muse với sidecar
đang chạy trên máy này. Không có tài khoản mới, không API key, không
OAuth: token cầu nối + UID chủ nhân đọc từ `.env` của repo lúc chạy,
chỉ nằm trong tiến trình server, không bao giờ ghi ra file hay log.
Đổi repo thì đổi bằng biến môi trường `ZALO_SIDECAR_DIR`.

Vị trí: `~/workspace/custom-connectors/custom.zalo-sidecar/` —
`CONNECTOR.md` (230 dòng), `connector.yaml`, `bin/server.mjs`
(1.060 dòng, Node + ws 8.22.2), `bin/client.py` (225 dòng),
`bin/guard.mjs` (110 dòng, lớp chặn gửi), `bin/lookup.mjs`
(755 dòng, 7 công cụ tra cứu công khai).

Đường nối duy nhất:

```
Muse → python3 bin/client.py (mỗi lần gọi spawn mới: node bin/server.mjs)
     → WS ws://127.0.0.1:3873/?token=... (cầu nối)
     → HTTP GET 127.0.0.1:3872/api/status + /api/health (không token)
     → sidecar → Zalo
```

Mỗi lần gọi `client.py` là một phiên mới: nối cầu, gọi một lệnh,
ngắt. Không có daemon chạy nền, không lưu trạng thái trong client.
Hết 90 giây không trả lời thì lỗi, không gọi lại tự động. Server hỏi
ngược lại trong lúc gọi thì không bao giờ trả lời tự động — lệnh lỗi,
người dùng quyết định.

### 5.2 Cách gọi

```
python3 ~/workspace/custom-connectors/custom.zalo-sidecar/bin/client.py list-tools
python3 ~/workspace/custom-connectors/custom.zalo-sidecar/bin/client.py call-tool \
  --name <tên công cụ> --arguments-file <đường dẫn file JSON>
```

Tham số là một JSON object trong file.

### 5.3 Toàn bộ 23 công cụ (kiểm chứng bằng lệnh thật; cập nhật 12:33 09/11)

**15 công cụ đọc** — trạng thái, nhóm, bạn bè, lịch sử:

| Công cụ | Tham số | Trả về gì | Ghi chú |
|---|---|---|---|
| `zalo_get_status` | (không cần) | Trạng thái + sức khoẻ sidecar | Lúc kiểm chứng: `logged-in`, health `degraded`, listener `closed` (lúc đó listener còn lỗi), cầu nối 1 client, heartbeat 22–24ms, kho 0 tin, chủ nhân đã cấu hình |
| `zalo_get_account_info` | (không cần) | Hồ sơ tài khoản bot | Gọi qua cầu nối `invoke fetchAccountInfo` |
| `zalo_list_groups` | `{"query": "<tên>", "limit": 50}` (limit mặc định 50) | Danh sách nhóm: id/tên/số thành viên | Đã đo thật: **609 nhóm**. `query` tìm theo tên. Đọc qua HTTP Control API, không qua cầu nối (vì `getAllGroups` chỉ trả `{version, gridVerMap}`, xem §4.4) |
| `zalo_get_group_members` | `{"threadId": "<id nhóm>"}` | Tổng số, trưởng nhóm, danh sách thành viên kèm tên hiển thị | Đã kiểm chứng với nhóm 2 người |
| `zalo_get_history` | `{"threadId": "<id>", "threadType": 1, "count": 5}` (0 = nhắn riêng, 1 = nhóm; count 1–100) | Tin trong hội thoại + trạng thái backfill | Lúc kiểm chứng kho 0 tin nên trả `count: 0`. Sau đó đã kiểm chứng với tin thật: lịch sử nhóm Tesst hiện 2 tin (1 chữ + 1 thoại), đúng msgId, `source: "live"` |
| `zalo_find_user` | `{"phone": "<số điện thoại>"}` | Hồ sơ người dùng theo số điện thoại | Đã kiểm chứng (P1) |
| `zalo_find_user_by_username` | `{"username": "<username>"}` | Hồ sơ người dùng theo username | **Lỗi phía Zalo 2/2 lần** (`ZcaApiError`, giống `getGroupChatHistory`) — giữ công cụ nhưng không hứa tìm được bằng username |
| `zalo_get_user_info` | `{"userId": "<UID>"}` hoặc `{"userIds": ["<UID>", ...]}` (tối đa 100) | Hồ sơ theo UID: `displayName` (tên gợi nhớ/alias), `zaloName` (tên hiển thị), username, số điện thoại, avatar | Đã kiểm chứng (P1) |
| `zalo_list_friends` | `{"count": 50, "page": 0}` (count 1–200) | Danh sách bạn bè: `name` (alias), `zaloName` (tên hiển thị), UID | Đã đo thật: **1.354 bạn**. Cầu nối cắt 200 mục/trang |
| `zalo_find_user_by_name` | `{"query": "<tên>", "limit": 10}` (limit 1–20) | Bạn bè khớp tên — đối chiếu cả alias (`name`) lẫn tên hiển thị (`zaloName`), không phân biệt dấu/hoa-thường, khớp một phần cũng được; trả UID + cả hai tên + trường nào khớp (`alias`/`display`/`both`) | **Mới thêm 12:33 09/11 (v1.3).** Đọc 1 lần qua HTTP Control API `/control/friends`. Đã kiểm chứng: "Darling" → Thanh Hiếu (`alias`); "Thanh Hieu" không dấu → Thanh Hiếu (`display`); "Hoang Tuan" → "Benh Vien Anh Hoàng Tuấn" (`alias`). Dùng để tìm đúng người trước khi gửi tin |
| `zalo_get_group_info` | `{"threadId": "<id nhóm>"}` | Thông tin live của một nhóm (tên, thành viên, trưởng/phó, cài đặt) | Đã kiểm chứng (P1) |
| `zalo_search_stickers` | `{"keyword": "<từ khoá>", "limit": 10}` | Sticker theo từ khoá | Đã kiểm chứng (P1) |
| `zalo_get_sticker_detail` | `{"stickerIds": <id>}` hoặc danh sách id (tối đa 100) | Chi tiết sticker theo id | Đã kiểm chứng (P1) |
| `zalo_get_history_range` | `{"threadId", "threadType", "sinceMs", "untilMs", "limit"}` | Lịch sử theo khoảng thời gian, đọc từ kho SQLite (không gọi live) | Đã kiểm chứng (P1) |
| `zalo_search_history` | `{"threadId", "threadType", "query", "sender", "limit"}` | Tìm trong lịch sử một hội thoại (theo nội dung và/hoặc tên người gửi) | Đã kiểm chứng (P1) |

**1 công cụ gửi chữ — ĐÃ MỞ 08:25 09/11 (duyệt riêng của user):**

| Công cụ | Tham số | Ghi chú |
|---|---|---|
| `zalo_send_text` | `{"threadId", "threadType", "text"}` (tối đa 2.000 ký tự) | Qua lệnh `send` của cầu nối + lớp chặn `guard.mjs` (chỉ chủ nhân được gửi; nhóm chỉ nhóm trong danh sách cho phép, mặc định chỉ nhóm Tesst; nhịp 5 burst → 20 tin/phút; chống nhắn dồn 6 tin/15 giây → im 90 giây). Mở công cụ KHÔNG phải duyệt gửi tin nào — mỗi tin gửi thật vẫn cần user duyệt đúng nội dung trước. Lệnh `send` không trả msgId nên chưa thu hồi được tin đã gửi qua adapter |

**7 công cụ tra cứu công khai (P2, chỉ đọc, không cần đăng nhập Zalo):**

| Công cụ | Để làm gì | Nguồn |
|---|---|---|
| `zalo_web_search` | Tìm kiếm web | Bing là đường chính (DuckDuckGo bị chặn bot từ VM này; tra truy vấn tiếng Việt ngắn hơi kém, nên hỏi cụ thể) |
| `zalo_web_read` | Đọc nội dung văn bản của trang web công khai | Tối đa 5 trang |
| `zalo_academic_search` | Tìm bài báo khoa học, PDF mở, trích dẫn | PubMed, Crossref, OpenAlex, arXiv, Europe PMC, CORE |
| `zalo_weather` | Thời tiết hiện tại + dự báo | Open-Meteo; tham số đúng là `place`, vd. "Ha Noi" |
| `zalo_exchange_rate` | Quy đổi tiền tệ | Currency-api (1 USD = 25.592,21 VND lúc đo); Frankfurter không có VND |
| `zalo_dictionary` | Tra từ điển | Free Dictionary, Wiktionary |
| `zalo_species` | Tra loài sinh vật | iNaturalist + GBIF |

### 5.4 Công cụ gửi: chữ đã mở, thoại vẫn TẮT (kiểm chứng 2 lớp)

- Gửi chữ `zalo_send_text` đã mở 08:25 09/11 sau khi user duyệt riêng trên widget. Kiểm chứng lúc mở (không gửi tin nào): `list-tools` = 15 công cụ; gọi gửi chữ tới nhóm chưa duyệt → từ chối `guard: group_not_allowed`; gọi gửi thoại → client từ chối (exit 2). Audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin.
- Gửi thoại `zalo_send_voice` vẫn TẮT, chưa duyệt: `tools/list` không trả nó, `tools/call` không gọi được nó (xem `SEND_TOOLS_DISABLED` trong server.mjs).
- 3 công cụ tạo file (`zalo_make_file`, `zalo_pdf`, `zalo_media`) đã viết sẵn nhưng đang TẮT, mỗi cái cần duyệt riêng: `make_file` chạy được 4/5 định dạng (pptx thiếu `python-pptx`), `zalo_pdf` chưa chạy được (thiếu `pymupdf` + `pdf2docx`), `zalo_media` chưa có code chạy được.
- Client `bin/client.py` chặn thêm bằng allowlist đúng 23 tên trước khi spawn server. Gửi thật trong run này lúc đầu đi bằng Control API (`/control/send`) và cầu nối trực tiếp (`sendVoice`), không qua adapter — adapter v0 cố ý giữ chỉ-đọc, tới v1.1 mới mở gửi chữ.

### 5.5 Chưa có trong adapter v1.3

- Gửi thoại (`zalo_send_voice`) và 3 công cụ tạo file (xem §5.4) — mỗi cái cần duyệt riêng.
- Tin mới về qua cầu nối (`message` frames): server chỉ đếm, chưa đưa vào công cụ nào — chiều tin về do cron poll Phase 5 đảm nhiệm (xem §8), không phải adapter.
- Lịch sử chỉ có tin đã lưu trong kho SQLite: tin cũ tải được hay không tuỳ backfill/listeners (xem §2.5).
- Adapter không khởi động sidecar: cầu nối đóng thì lệnh lỗi rõ ràng, không tự sửa. Sidecar chạy bằng tay (xem §2.2) — từ P7 (12:01 09/11) có cron watchdog tự khởi động lại (xem file 16).

## 6. Lớp 5 — Dashboard MuseAI (`dashboard-zalo-bot`)

### 6.1 Dashboard là gì

Artifact fullstack (chạy thật, có máy chủ Node.js trên VM, cùng máy
với sidecar) — KHÔNG phải trang HTML tĩnh. Bản tĩnh không dùng được:
nó chạy trên trình duyệt của bạn nên `127.0.0.1` là máy bạn, không tới
được sidecar, và không giữ kín được token. Máy chủ của dashboard gọi
`127.0.0.1:3872` bằng `node:http`; bridge token chỉ nằm phía máy chủ.
Đã ghim lên sidebar, chưa chia sẻ công khai.

Lỗi đã sửa lúc build v1: runtime áp proxy egress cho cả loopback
khiến fetch tới sidecar bị reset → đã xoá biến proxy trong tiến trình
handler + dùng `node:http`.

### 6.2 Giao diện (bản v4, 12:39 09/11 — cập nhật 09/11)

5 tab dính trên cùng: **Tổng quan / Hội thoại / Gửi tin / Hệ thống / Insight**.
Desktop khung rộng, thống kê xếp 2–3 cột; mobile tab vừa đủ 4 cột,
không cuộn ngang. Tab Hội thoại có search bar (gõ không dấu cũng
khớp), chip lọc Nhóm / Bạn bè / Lời mời / Đã ghim, phân trang tăng
dần 10 mục + nút "Xem thêm". Mục "Truy cập nhanh" = hội thoại đã
ghim thật + tối đa 8 nhóm/người vừa thao tác trong dashboard (lưu
localStorage, ghi nhãn rõ).

Tab Gửi tin (sửa 12:39 09/11): ô tìm người nhận khớp cả tên gợi nhớ
(alias, trường `name`) lẫn tên hiển thị (trường `zaloName`), không
phân biệt dấu/hoa-thường, khớp một phần cũng được; khi hai tên khác
nhau thì hiện cả hai dạng "Darling (Thanh Hiếu)". Tab Insight (mới,
P7): top người gửi, tin theo ngày/loại, tin của bot, sức khoẻ 24h từ
log watchdog, kiểm tra bản mới (chỉ báo), trạng thái Telegram, tóm
tắt chủ đề AI (cron `zalo-insight-daily` chạy 06:00 hằng ngày mới có
file tóm tắt).

**Giới hạn thật: sidecar không có mốc hoạt động gần nhất theo từng
hội thoại nên "nhóm active gần nhất" thật không làm được** —
dashboard ghi rõ thay vì bịa.

### 6.3 12 action máy chủ của dashboard

| Action | Để làm gì |
|---|---|
| `getoverview` | Tổng quan: trạng thái, sức khoẻ, số liệu |
| `getqrstate` | Trạng thái QR đăng nhập |
| `startqrlogin` | Bắt đầu tạo mã QR |
| `listdirectory` | Liệt kê danh bạ (nhóm/bạn bè/lời mời/đã ghim) |
| `getgroupmembers` | Xem thành viên 1 nhóm |
| `sendmessage` | Gửi tin (xem §6.4) |
| `logout` | Đăng xuất |
| `getinsights` | Insight từ kho SQLite: top người gửi, tin theo ngày/loại, tin của bot, top hội thoại (mới, P7) |
| `gethealthhistory` | Sức khoẻ 24h từ log watchdog + trạng thái hiện tại (mới, P7) |
| `getupdatecheck` | Kiểm tra repo có bản mới không — chỉ báo, không tự cập nhật (mới, P7) |
| `gettelegramstatus` | Cảnh báo Telegram đã cấu hình/chưa nối chat hay chưa — không trả token/chat ID (mới, P7) |
| `getinsightsummary` | Đọc bản tóm tắt chủ đề AI do cron hằng ngày ghi; chưa có file thì báo chưa có (mới, P7) |

### 6.4 Luồng gửi tin trong dashboard

Xem trước → tích xác nhận → gửi + cảnh báo Q4 (chỉ gửi vào nhóm đã
duyệt, đúng nội dung đã duyệt). Đăng nhập: bạn tự bấm "Tạo mã QR"
trong dashboard và quét bằng tài khoản cá nhân (đã làm 01:23 09/11).

## 7. Lớp 6 — Giọng nói (tin thoại)

### 7.1 Thiết kế: native chính, Piper dự phòng

Giữ đúng hợp đồng của VieNeu trong repo (`synthesize_to_wav`), chỉ
đổi "bộ máy" bên trong:

- **Chính: giọng native MuseAI** — lệnh `/opt/hatch/bin/tts speak
  --language vi --format mp3 --output <file> --text "<câu>"`, giọng
  VI nam lấy từ registry
  `~/workspace/mypodcast/config/voices_native_ids.json` (chỉ dùng MÔ
  TẢ "Vietnamese confident", không ghi ID giọng ra file/chat).
  Chi phí/giới hạn native `[CHƯA XÁC MINH]`.
- **Dự phòng: Piper local** — `~/workspace/tools/venvs/piper/` +
  giọng `vi_VN-vais1000-medium`, xuất WAV rồi đổi sang `.aac`.
- **Không dùng:** Edge TTS, VieNeu (RAM không đủ), gọi gen-tts trên
  bvpt03 (cần duyệt riêng).
- Quy tắc: viết số/ngày sang dạng đọc trước khi tổng hợp; tin thoại
  giữ ngắn (giới hạn chính xác của Zalo `[CHƯA XÁC MINH]`).

### 7.2 Chuỗi đầy đủ (đã chạy thật)

```
chữ → TTS → MP3/WAV → ffmpeg → .aac (mono, 24 kHz) → link công khai
→ sidecar sendVoice qua cầu nối → Zalo
```

Test cùng một câu tiếng Việt 00:34 09/11 ("Xin chào, tôi là trợ lý
AI trong nhóm Zalo. Tôi có thể giúp gì cho bạn?"):

| Đường | Kết quả |
|---|---|
| Piper `vi_VN-vais1000-medium` | WAV 155.180 byte, 3,52 giây → AAC 33.208 byte, 3,66 giây, 24 kHz mono, exit 0 |
| Native (giọng VI nam) | MP3 39.013 byte, 4,87 giây → AAC 45.107 byte, 5,02 giây, exit 0 |

Gửi thật 06:27 09/11 (câu kiểm thử nhóm Tesst): native → MP3 45.157
byte → **.aac 52.437 byte, 5,68 giây, mono 24 kHz** (ffprobe kiểm
chứng). Lệnh đổi sang `.aac`:

```
ffmpeg -y -v error -i voice-test-tesst.mp3 -ac 1 -ar 24000 -c:a aac voice-test-tesst.aac
```

### 7.3 Vì sao phải có link công khai

Hàm `sendVoice` của zca-js KHÔNG nhận file trên máy — nó nhận
`voiceUrl` (link http/https công cộng): nó gửi yêu cầu HEAD tới link
để lấy cỡ file, rồi gửi tin với `msgType: 3` kèm `voiceUrl`/`m4aUrl`
chính là link đó; máy Zalo và máy người nhận tải audio từ link.
Link dùng thật 06:27: file `.aac` đưa lên kho file của Muse
(`remote-storage upload-file`), hết hạn 10/11/2026 23:29 UTC — ai có
link cũng mở được; nội dung chỉ là câu kiểm thử. Gửi qua cầu nối
(`invoke sendVoice`, xem §4.2): ack `ok: true`, msgId
`8467080356792`; kiểm chứng trong lịch sử nhóm Tesst: tin kiểu
`chat.voice`, đúng msgId, người gửi Tuấn Phong, `source: "live"`.
Nghe thử bằng tai trong nhóm Tesst là bước xác nhận cuối (máy này
không có app Zalo).

## 8. Lớp 7 — Cron poll chiều tin về (Phase 5)

Cron `zalo-inbox-poll`, mỗi 2 phút, múi giờ Asia/Ho_Chi_Minh, chủ sở
hữu goal `zalo-connection-maintenance`. Đã tạo 06:51 09/11; lượt chạy
thử bằng tay chạy xong 06:51:49, trạng thái succeeded, không lỗi,
không báo gì (đúng thiết kế: 0 tin mới thì im lặng).

### 8.1 Script poll

`~/workspace/goals/zalo-connection-maintenance/hidden_files/poll-inbox.py`
+ state `zalo-inbox-poll-state.json` cùng thư mục. Đọc SQLite chỉ đọc
(`mode=ro`), không sửa adapter, không gửi gì.

Phạm vi đã duyệt (file 09): chỉ chuyển tin **tag bot (@Tuấn Phong)
trong nhóm Tesst** hoặc **tin nhắn riêng (DM) gửi tới chủ nhân**.
Không bao giờ chuyển tin của chính chủ nhân (`is_self=1`). Chống
trùng bằng msg_id + watermark. Chống nhắn dồn: một người (không phải
chủ nhân) gửi 6 tin trong 15 giây → chỉ chuyển tin đầu, im 90 giây.
"Diễn giải đã chốt: "tin của chủ nhân" hiểu theo file 09 §1 là tin
nhắn riêng gửi tới chủ nhân, không phải tin do chính chủ nhân gửi đi.

Chạy bằng tay để kiểm tra:

```
python3 ~/workspace/goals/zalo-connection-maintenance/hidden_files/poll-inbox.py
```

In ra JSON `{"matches": [...], "held": [...], "sidecar_ok": true,
"sidecar_status_changed": false}`. Lần đầu chạy (trước khi cron bắt
đầu) phải chạy với `--init` để đánh dấu toàn bộ tin hiện có là "đã
thấy" — không thì cron sẽ chuyển cả tin cũ. Đã `--init` 06:51 với 26
tin.

Kiểm chứng script bằng 13 tin giả trên bản sao DB: ra đúng 3 tin
khớp (tag trong Tesst, DM, tin đầu của đợt nhắn dồn), 6 tin nhắn dồn
bị giữ lại, loại đúng tin không tag, tin tag ở nhóm chưa duyệt, tin
của chính chủ nhân; chạy lần 2 ra 0 (chống trùng chạy đúng).

### 8.2 Cron làm gì mỗi 2 phút

1. Chạy script poll.
2. Có tin mới khớp → gửi MỘT tin nhắn trong chat này (chat chạy run
   deploy), liệt kê từng tin (ai gửi, ở đâu, lúc nào, đúng nội dung)
   và đề xuất soạn câu trả lời. KHÔNG trả lời trên Zalo, KHÔNG gửi
   gì lên Zalo.
3. Có tin bị giữ do nhắn dồn → nói ngắn gọn là có tin đã giữ lại
   90 giây.
4. Sidecar dừng (đổi trạng thái) → báo sidecar đang dừng, tin mới
   không về cho tới khi khởi động lại. Sidecar chạy lại → báo đã
   chạy lại.
5. Không có tin mới, trạng thái không đổi → im lặng, không nhắn gì.
6. Script lỗi (và lỗi khác lần trước) → báo lỗi một lần.

Dừng hẳn: theo rollback file 09 §3 — dừng cron `zalo-inbox-poll`,
dừng sidecar + đóng dashboard, muốn đăng xuất hẳn thì bấm Đăng xuất
trong dashboard; muốn gỡ repo thì xoá thư mục repo (cần duyệt riêng;
`.env` và phiên mất theo).

## 9. Cấu hình (`.env` — chỉ ghi TÊN khoá, không ghi giá trị)

File `~/workspace/tools/repos/2anh-zalo-bot/.env`, quyền 0600, tạo
09/11/2026, ban đầu 14 khoá, sau đăng nhập thêm UID chủ nhân thành
15 khoá `ZALO_*` + `ZCA_PORT`. Không commit, không đưa vào chat/file
khác.

| Khoá | Để làm gì |
|---|---|
| `ZCA_PORT` | Cổng HTTP sidecar (3872) |
| `ZALO_BRIDGE_PORT` | Cổng cầu WebSocket (3873) |
| `ZALO_BRIDGE_TOKEN` | Token duy nhất cho cả cầu nối lẫn Control API (64 ký tự hex ngẫu nhiên) |
| `ZALO_DASHBOARD_PORT` | Cổng dashboard gốc (3880, không dùng — xem §1) |
| `ZALO_DASHBOARD_URL` | URL dashboard gốc |
| `ZALO_ALLOWED_USERS` | UID chủ nhân (người được phép ra lệnh) |
| `ZALO_ALLOW_ALL_USERS` | Có cho mọi người dùng bot không (`false`) |
| `ZALO_GROUP_REPLY_ONLY_TAGGED` | Trong nhóm chỉ trả lời khi bị tag (`true`) |
| `ZALO_DM_POLICY` | Chính sách tin nhắn riêng (`owner-only`) |
| `ZALO_RATE_BURST` | Bắn liền tối đa 5 tin |
| `ZALO_RATE_INTERVAL_MS` | Nhịp giãn sau burst (3000ms) |
| `ZALO_RATE_MAX_WAIT_MS` | Chờ tối đa khi quá nhịp (20000ms) |
| `ZALO_FLOOD_THRESHOLD` | Ngưỡng nhắn dồn: 6 tin |
| `ZALO_FLOOD_WINDOW_S` | Cửa sổ nhắn dồn: 15 giây |
| `ZALO_FLOOD_MUTE_S` | Im sau nhắn dồn: 90 giây |
| `ZALO_CONFIRM_DANGEROUS` | Thao tác nguy hiểm có cần xác nhận không |

Các khoá `ZALO_FRIEND_TOOLS` (bật hàm kết bạn qua cầu nối) và
`ZALO_*` khác có thể có trong `.env.example` của repo nhưng không
nằm trong `.env` đang chạy thì không liệt kê ở đây.

## 10. Kho dữ liệu (SQLite `data/zalo.sqlite`)

| Bảng | Gì trong đó |
|---|---|
| `messages` | Tin nhắn: `msg_id`, `cli_msg_id`, `thread_id`, `thread_type` (0 = riêng, 1 = nhóm), `sender_uid`, `sender_name`, `text`, `msg_type` (`webchat` / `chat.voice` / `chat.photo`...), `timestamp_ms`, `is_self`, `source` (`live` / backfill) |
| `audit_log` | Nhật ký thao tác (ai làm gì, ở thread nào, thành công hay lỗi) |
| `recalled_heads` | Đầu mối tin đã thu hồi |
| `backfill_state` | Trạng thái tải tin cũ theo từng loại thread |

Giữ tin 365 ngày, audit 90 ngày. Số đo 06:51 09/11: 26 tin trong
kho (19 tin cũ từ backfill + tin kiểm thử + tin bạn nhắn từ điện
thoại).

Đọc kho chỉ-đọc (không bao giờ ghi trực tiếp khi sidecar đang chạy):

```
python3 -c "import sqlite3; con = sqlite3.connect('file:$ZALO_SIDECAR_DIR/data/zalo.sqlite?mode=ro', uri=True); print(con.execute('SELECT COUNT(*) FROM messages').fetchone())"
```

Lưu ý WAL (đã gặp thật): DB đang ở chế độ WAL, file chính
`zalo.sqlite` có thể cũ (02:24), dữ liệu mới nằm trong
`zalo.sqlite-wal` (461 KB lúc 06:43). Sao chép file phải kèm cả
`-wal`/`-shm`, hoặc dùng lệnh backup của sqlite — copy mỗi file
`.sqlite` sẽ được bản sao trống.

## 11. Giới hạn và những thứ KHÔNG có (đọc trước khi trách tools)

- **Không chính thức:** zca-js giả làm trình duyệt Zalo, Zalo không
  phát hành. Có rủi ro khoá tài khoản / khoá tính năng (nhất là gửi
  hàng loạt, kết bạn hàng loạt). Tài khoản bot là tài khoản cá nhân
  của bạn — rủi ro này đã nói rõ từ lúc chọn (00:59 09/11).
- **Một listener duy nhất:** một tài khoản chỉ nghe được ở một chỗ.
  Mở tab chat.zalo.me cùng tài khoản khi bot chạy sẽ làm listener
  dừng.
- **Sidecar chạy tay:** VM thay mới / khởi động lại là sidecar dừng;
  phải khởi động lại bằng tay (phiên tự khôi phục). Chưa có systemd
  / cron tự chạy lại.
- **Adapter chỉ đọc:** muốn gửi qua adapter phải làm thêm công cụ
  gửi + duyệt riêng. Hiện gửi thật đi bằng Control API và cầu nối
  trực tiếp, mỗi lần đều cần duyệt đúng nhóm + đúng nội dung.
- **Không trả lời tự động:** tin về chỉ được báo cho bạn; bot không
  tự trả lời ai.
- **Số thành viên nhóm API trả không đáng tin** (nhóm tên 3 người
  báo 1). Tên nhóm không copy vào file (dữ liệu riêng).
- **Dashboard gốc không chạy** (bắt buộc Hermes). Dashboard đang
  dùng là artifact MuseAI, chưa chia sẻ công khai.
- **`getAllGroups` qua cầu nối không trả danh sách nhóm** (chỉ trả
  `{version, gridVerMap}`) — lấy danh sách qua HTTP
  `GET /control/groups`.
- **Không có mốc "active gần nhất" theo từng hội thoại** — dashboard
  không bịa ra được.
- **Tin thoại cần link công khai** (xem §7.3) và file `.aac`; giới
  hạn độ dài / cỡ file của Zalo `[CHƯA XÁC MINH]`; nghe thử bằng tai
  là bước xác nhận cuối.
- **Số công cụ repo gốc CHƯA XÁC MINH:** README nói 48, file
  `.env.example` nói 31 chủ + 15 công khai, đếm thô ra 73 hàm
  `async def zalo_*` (gồm cả hàm phụ trợ nội bộ) — phải đọc bảng
  đăng ký toolset mới kết luận. Đừng trích con số nào trong 3 số
  trên như sự thật.
- **RAM VM ít** (~533Mi–1.0Gi khả dụng trong đêm): VieNeu cần ~10GB
  nên không dùng được; sidecar + adapter nhẹ nên chạy được.

## 12. Bảng tra nhanh — cần làm gì thì dùng tools nào

| Cần làm gì | Dùng tools nào | Lệnh / đường |
|---|---|---|
| Xem sidecar có chạy không, đã đăng nhập chưa | `/api/health`, `/api/status` | `curl -s http://127.0.0.1:3872/api/health` |
| Đăng nhập Zalo bằng QR | Dashboard, hoặc Control API | `POST /control/qr/start` rồi `GET /control/qr` |
| Gửi 1 tin chữ (đã duyệt) | Control API | `POST /control/send` (§3.3) |
| Gửi 1 tin thoại (đã duyệt) | Native TTS → `.aac` → link công khai → cầu nối `sendVoice` | Xem §7 |
| Tìm nhóm theo tên | Adapter | `zalo_list_groups` với `{"query": "..."}` |
| Xem thành viên 1 nhóm | Adapter / Control API | `zalo_get_group_members` / `GET /control/group-members?groupId=` |
| Đọc lịch sử 1 hội thoại | Adapter | `zalo_get_history` (§5.3) |
| Tìm 1 người trong bạn bè (theo tên, khớp cả alias lẫn tên hiển thị) | Adapter | `zalo_find_user_by_name` với `{"query": "..."}` — gõ không dấu cũng khớp (§5.3) |
| Tìm người lạ (chưa kết bạn) | Control API nhóm + kho tin | Quét thành viên các nhóm (`/control/group-members`) hoặc quét kho tin (§10); Zalo không cho tìm người lạ theo tên — cần biết nhóm hoặc số điện thoại |
| Xem tin mới tag bot / nhắn riêng | Cron poll | Tự động mỗi 2 phút; chạy tay bằng script poll (§8.1) |
| Thu hồi tin bot đã gửi | Control API | `POST /control/recall` |
| Xem bạn bè / lời mời / đã ghim | Dashboard tab Hội thoại, hoặc Control API | `GET /control/friends`, `/control/friend-requests`, `/control/pinned-threads` |
| Dừng hẳn mọi thứ | Rollback file 09 §3 | Dừng cron → dừng sidecar → đăng xuất trong dashboard |

## 13. Nguồn kiểm chứng + file liên quan

- Run này: `~/workspace/ideas/2anh-zalo-bot-deploy-va-tich-hop-museai/`
  — `plan.md` (đã duyệt 00:46 09/11), `checks.md` (V1–V10),
  `progress.md`, file 01–09 (kiểm kê, kiến trúc, VieNeu, giọng nói,
  cài đặt, dashboard, đăng nhập, adapter, gửi thử, chiều về).
  File này là file 10 — tài liệu tools đầy đủ.
- Code: `~/workspace/tools/repos/2anh-zalo-bot/` — `server.js`,
  `control-api.js`, `hermes-bridge.js`, `bot-handler.js`,
  `dm-rules.js`, `scripts/proxy-preload.js`, `docs-museai/` (bản sao
  13 file chạy, 1.695 dòng, đồng bộ 01:46 — file này sẽ đồng bộ sang
  sau).
- Adapter: `~/workspace/custom-connectors/custom.zalo-sidecar/`
  (`CONNECTOR.md`, `connector.yaml`, `bin/server.mjs`,
  `bin/client.py`). Lưu ý: `CONNECTOR.md` còn vài dòng trạng thái cũ
  (listener lỗi 01:23, kho 0 tin) — trạng thái mới nhất ở file này
  (§2.5, §5.3) và `progress.md`.
- Dashboard: artifact `dashboard-zalo-bot` (fullstack, đã ghim
  sidebar, chưa chia sẻ công khai).
- Hướng dẫn sử dụng: `~/workspace/tutor/zalo-bot-museAI/` (5 file,
  835 dòng, tiếng Việt đơn giản).
- Cron poll: script + state ở
  `~/workspace/goals/zalo-connection-maintenance/hidden_files/`;
  cron `zalo-inbox-poll` (mỗi 2 phút).
- Quy tắc nhà của repo (đọc trước khi sửa code trong repo):
  `~/workspace/tools/repos/2anh-zalo-bot/AGENTS.md` — phần bổ sung
  MuseAI (không in secret, không commit `.env`/`data/`/`logs/`,
  không tự gửi tin/kết bạn/tạo nhóm/đổi tên nhóm thật, mọi tin thật
  cần duyệt đúng nhóm + đúng nội dung trước).

*Hết file 10. Cập nhật lần cuối: 09/11/2026 ~06:55 +07.*
