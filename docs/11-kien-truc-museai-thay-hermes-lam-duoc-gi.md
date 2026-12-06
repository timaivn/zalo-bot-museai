# 11 — Kiến trúc MuseAI thay Hermes làm được gì
## (Kiểm chứng lại theo tài liệu repo + tools thật trên VM)

> Viết ngày 2026-11-09 ~07:10 +07, theo yêu cầu kiểm tra lại toàn bộ
> chức năng. File này KHÔNG thay file 02 (bản đồ kiến trúc) hay file 10
> (tài liệu tools) — nó kiểm chứng lại chúng bằng tài liệu repo và lệnh
> thật, rồi trả lời một câu hỏi duy nhất: **MuseAI thay Hermes thì làm
> được tới đâu?**
>
> **Cách kiểm chứng:** tài liệu đọc từ bản clone local
> (`~/workspace/tools/repos/2anh-zalo-bot/`, commit
> `9ab55105c83487588e66b55f0ef66894224250a7`, v2.66.1, fork của
> luonghaianh1208, MIT) — chính là repo GitHub
> `timaivn/2anh-zalo-bot` user đưa, nên không cần fetch GitHub (tài liệu
> local đã đủ). Mọi khẳng định về trạng thái trên VM đều đo bằng lệnh
> thật lúc 07:02–07:08 09/11/2026, ghi rõ lệnh và giờ đo; chỗ nào chưa
> kiểm chứng thì ghi `[CHƯA KIỂM CHỨNG]`.
>
> **Quy tắc an toàn của file này:** chỉ ghi TÊN khoá cấu hình, không ghi
> GIÁ TRỊ nào (không token, không cookie/phiên, không ID giọng nói,
> không OTP, không UID). Chỗ nào cần giá trị thật thì file ghi rõ "lấy
> ở đâu".

## 1. Repo nói bot làm được gì (theo README + docs của repo)

### 1.1 Ý tưởng gốc

Zalo không có API bot cho tài khoản cá nhân. Hai thư viện Zalo viết
bằng Python đều không dùng được (`zlapi` đã dừng, máy chủ đăng nhập
bị gỡ; `zca-py` còn Alpha). Còn `zca-js` đang được bảo trì, có 149 API
— nhưng là JavaScript, trong khi plugin Hermes viết bằng Python. Nên
repo giữ `zca-js` làm lớp Zalo (sidecar Node) và nối sang Python qua
WebSocket cục bộ:

```
Zalo ⇄ sidecar zca-js (Node) ⇄ WebSocket ⇄ plugin Python ⇄ Hermes Agent
```

Nhắn Zalo là nói chuyện với **chính con agent Hermes** đang chạy trên
máy chủ nhân — đủ tools, memory, skills và cron — ngang hàng Telegram,
Discord, Slack. Đó là điểm khác với chatbot riêng: bot không có não
riêng, nó là mặt tiền Zalo của Hermes.

### 1.2 Những gì README hứa (đã đọc README.md 850 dòng + docs/superpowers)

- **Đăng nhập:** QR qua trình duyệt, không nhập mật khẩu; lưu phiên,
  khởi động lại máy không phải quét lại; tự nối lại khi mất kết nối
  (2 → 5 → 10 → 30 → 60 giây).
- **Phân quyền hai lớp:** chia toolset `zalo_owner`/`zalo_public` chỉ
  giấu công cụ khỏi danh sách; rào chắn thật là kiểm danh tính người
  gửi (`_owner_only` trong `tools.py`) ngay lúc gọi.
- **Thao tác nguy hiểm chỉ chủ nhân làm được:** thu hồi tin, đổi tên
  nhóm, đổi thành viên… Tuỳ chọn `ZALO_CONFIRM_DANGEROUS=true` thì
  agent trả một mã sáu ký tự, chủ nhân phải gửi đúng câu
  `XÁC NHẬN <MÃ>` trong 5 phút (mã khoá theo UID, cuộc trò chuyện,
  công cụ và đúng bộ tham số).
- **Bảo mật cầu nối:** WebSocket cục bộ chặn header `Origin` của trình
  duyệt, còn lại so token bằng `timingSafeEqual`.
- **Chống khoá tài khoản:** token bucket bắn liền 5 tin, giãn về
  20 tin/phút; ưu tiên câu trả lời hội thoại hơn thao tác hàng loạt.
- **Định dạng tin:** Markdown của Hermes dịch sang định dạng gốc Zalo
  (Zalo giới hạn 3000 đơn vị mã UTF-16 mỗi tin); quá nặng thì gửi lại
  dạng chữ thường, mất định dạng chứ không mất nội dung.
- **Phản ứng:** thả cảm xúc theo ngữ cảnh (55 icon), báo đã đọc, hiệu
  ứng đang soạn tin. Tính cách đặt ở `platform_hints.zalo` của Hermes.
- **Lịch sử:** mọi tin vào SQLite (giữ 365 ngày), mọi thao tác có tác
  động ghi vào `audit_log` (giữ 90 ngày).
- **Cài đặt:** `install:hermes` merge cấu hình không đè giá trị đã
  chỉnh tay; `doctor` kiểm 9 mục; `uninstall:hermes` chỉ xoá thư mục
  plugin, giữ `.env`, phiên Zalo và `config.yaml`.
- **Một bộ não duy nhất:** Hermes trả lời tất cả. Hermes chưa cắm thì
  bot nói thẳng là đang mất kết nối và mời nhắn lại sau — **không có
  đường dự phòng nào**. Bộ não Node gọi thẳng LLM trước đây đã bị bỏ
  (README nói rõ; `bot-handler.js:16` cũng ghi chú đường đó đã bỏ).
- **Dashboard gốc:** phiên chat + bảng phân quyền theo nhóm, insight
  nhóm (ai nhắn nhiều, bot trả lời bao nhiêu, tóm tắt chủ đề bằng AI),
  skill chuyên môn (soạn đề, giáo án…), sức khoẻ máy 24h, cảnh báo
  Telegram, cập nhật một chạm, dùng tốt trên điện thoại.
- **Hẹn giờ cho nhóm:** ai trong nhóm cũng nhờ bot hẹn giờ được
  (`zalo_group_cron`); job chạy chỉ cầm toolset `zalo_cron_member`
  (tra web, đọc web, đọc kho tài liệu, đọc lịch sử của chính nhóm đó),
  lặp tối đa 1 lần/ngày, mỗi người tối đa 3 việc, mỗi nhóm tối đa 10.
- **Kết bạn:** mặc định TẮT, bật bằng `ZALO_FRIEND_TOOLS=true`. Lập
  nhóm từ lời mời (kế hoạch giữ trong `data/friend-groups.json`, hết
  hạn 30 ngày; người đầu tiên đồng ý thì tạo nhóm ngay). Người lạ tự
  gửi lời mời thì bot không đồng ý, chỉ nhắn riêng báo chủ nhân (mỗi
  người tối đa 1 lần/12 giờ).
- **Kho tài liệu (RAG chỉ đọc), tra cứu Internet** (web, học thuật,
  thời tiết, tỷ giá, từ điển, tra loài — không cần khoá; bản bọc web
  chỉ cho URL công cộng, chặn loopback/dải riêng/`169.254.169.254`),
  **video** (xem thông tin, tải Full HD khi được yêu cầu),
  **sổ người quen** (nhớ/quên từng người), **studio** (soạn thảo, mẫu,
  ảnh, việc làm), **Fanpage Facebook** (đọc bài, bình luận, nháp,
  đăng).
- **Giọng nói VieNeu:** xem file 04 của run này (đã chốt không dùng
  trên VM vì RAM).

### 1.3 Mâu thuẫn số lượng tools — ĐÃ GIẢI QUYẾT

Ba chỗ trong repo nói ba con số khác nhau. Lần này đếm bằng script
trên **bảng đăng ký thật** (`TOOLS = [...]` trong
`hermes-plugin/zalo_tools/tools.py`, cộng kiểm chéo bằng số hàm xử lý):

| Nguồn | Con số nói | Đếm lại bằng script |
|---|---|---|
| README tiêu đề "**48 công cụ cho agent**" | 48 | — |
| README bảng phân quyền: chủ nhân 47 / người khác 15 | 47 / 15 | — |
| README bảng liệt kê công cụ (đếm tên trong bảng) | — | **62 công cụ thật** (66 tên trừ 4 tên toolset: `zalo_owner`, `zalo_public`, `zalo_cron`, `zalo_cron_member`) |
| `.env.example`: public 15, chủ nhân "31 công cụ owner cộng thêm 15 công cụ public" | 31 / 15 (tổng 46) | — |
| **Bảng đăng ký `TOOLS` trong `tools.py` (nguồn đúng nhất)** | — | **73 công cụ: 41 chủ nhân + 31 công khai + 1 chỉ-dùng-cho-cron (`zalo_group_history`)** |
| Số hàm xử lý `async def zalo_*` trong `tools.py` | — | **73 hàm — khớp đúng 73 công cụ** |

**Kết luận: con số đúng là 73 công cụ.** README nói 48 và
`.env.example` nói 31+15 đều đã cũ (lỗi thời so với code). Giải thích
hợp lý nhất cho số 48 (suy luận, chưa có bằng chứng trực tiếp):
47 ở bảng phân quyền + 1 công cụ chỉ-dùng-cho-cron
(`zalo_group_history`) = 48, đúng với thời điểm README được viết; code
sau đó tăng lên 73 mà README không cập nhật theo.

11 công cụ có trong code nhưng README không nhắc tới:
`zalo_add_poll_options`, `zalo_media`, `zalo_memory_forget`,
`zalo_memory_remember`, `zalo_reply_style`, `zalo_skill_list`,
`zalo_skill_read`, `zalo_studio`, `zalo_video_edit`, `zalo_video_ghep`,
`zalo_vote_poll`. Ngược lại, mọi công cụ thật mà README nhắc tới đều
có trong code (4 tên README nhắc mà code không có chỉ là tên toolset,
không phải công cụ).

Riêng danh sách **công khai**: README liệt kê 15 tên, nhưng code đăng
ký **31** công cụ ở `TOOLSET_PUBLIC` (thêm cả video, skill, học thuật,
thời tiết, tỷ giá, từ điển, tra loài… mà README không kể vào nhóm
công khai). Ai dựa vào README để cho người lạ dùng bot sẽ **thiếu**
16 công cụ mà code thật sự mở cho họ — và ngược lại, ai tưởng chỉ có
15 thì đánh giá sai bề mặt tấn công.

> Ghi chú để parent quyết: file 02 của run này ghi "số công cụ repo
> đăng ký thật CHƯA XÁC MINH" — nay đã xác minh xong (73). File 02
> cần cập nhật, nhưng task này cấm sửa file khác nên chỉ ghi ở đây.

## 2. Trên VM MuseAI hiện có gì thật (đo bằng lệnh thật 07:02–07:08 09/11)

> Mỗi hàng ghi rõ: trạng thái lúc đo + bằng chứng + giờ đo + lệnh đã
> dùng. "Đang chạy" nghĩa là đã đo được lúc đó, không phải cam kết
> chạy mãi — sidecar hiện chạy bằng tay, VM thay mới là chết theo
> (đã xảy ra 04:40 09/11, khởi động lại tay 06:21).

| # | Thành phần | Trạng thái lúc đo | Bằng chứng + giờ đo |
|---|---|---|---|
| 1 | Sidecar (Node, cổng HTTP 3872 + WS 3873) | **Đang chạy** | `ps aux \| grep server.js`: 1 tiến trình Node (`node server.js`), khởi động lại 06:21 sau VM thay mới. `curl 127.0.0.1:3872/api/status` ~07:03: `loggedIn: true`, `hermesAttached: false`, `mode: waiting-for-hermes`. `curl …/api/health`: `status: degraded`, listener `connected`, `needsRelogin: false`, `bridge.attachedClients: 0`, `heartbeatAgeMs: null`, DB ready, `messageCount: 46`, `auditCount: 6`, `lastOutboundAtMs: 1794181983471` (= 06:53:03 +07, tin "test" gửi qua dashboard — xem §4.3), `lastInboundAtMs: null`, `lastError: null`. |
| 2 | Đăng nhập Zalo (tài khoản cá nhân Tuấn Phong) | **Đã đăng nhập** | `/api/status` 01:23 09/11: logged-in (quét QR trên dashboard); kiểm chứng lại 07:03: vẫn `loggedIn: true`, `needsRelogin: false`. Phiên lưu ở `data/session.json` — khởi động lại 06:21 tự đăng nhập lại, không cần quét lại. |
| 3 | Listener (nghe tin Zalo về) | **Đã nối, ổn định** | `/api/health` 07:03: listener `connected`. Lỗi `write EPROTO` lúc 01:23 đã sửa xong 01:42 bằng file `scripts/proxy-preload.js` (chỉ cho host `*.zalo.me`, `*.zadn.vn` đi qua proxy egress). Bằng chứng tin về thật: tin Gia Bảo 06:56 vào kho ngay; tin user gửi từ điện thoại 06:55–06:56 cũng vào kho ngay (listener bắt được cả tin mình gửi). |
| 4 | Kho tin SQLite (`data/zalo.sqlite`) | **46 tin, 7 cuộc trò chuyện** | Đếm bằng `sqlite3` chế độ chỉ đọc (`mode=ro`) lúc ~07:05: 46 tin = 20 tin backfill + 26 tin live; 10 tin nhắn riêng + 36 tin nhóm. Backfill type 0: 2 trang, 1 tin chèn; type 1: 6 trang, 19 tin chèn (tổng 20 tin backfill). Audit: 6 dòng = 3 lần gửi × 2 dòng (attempted + succeeded). |
| 5 | Nhóm Zalo | **609 nhóm** | `GET /control/groups` đã kiểm chứng nhiều lần (01:32, 01:37, 01:45, 06:22): 609 nhóm. Lưu ý: số thành viên API trả **không đáng tin** (nhóm tên 3 người báo 1). Nhóm kiểm thử Tesst: đúng 1 kết quả, id `6387627562054942050` (kiểm chứng 06:22). |
| 6 | Adapter chỉ-đọc `custom.zalo-sidecar` | **Chạy, đúng 5 công cụ đọc, KHÔNG có gửi** | `client.py list-tools` lúc ~07:04 trả đúng 5: `zalo_get_status`, `zalo_get_account_info`, `zalo_list_groups` (609 nhóm, có query + limit), `zalo_get_group_members`, `zalo_get_history`. Gọi thẳng server `tools/call` tên gửi cũng trả `isError: true` (kiểm chứng 01:37). Không cần bước connect/OAuth riêng (connector local stdio đọc token từ `.env` lúc chạy). |
| 7 | Dashboard artifact `dashboard-zalo-bot` | **v2 đang live, 7 action, chưa chia sẻ công khai** | `artifact.inspect` lúc ~07:04: v2 live (v1 create), `share.shared: false`. 7 action máy chủ: getoverview, getqrstate, startqrlogin, listdirectory, getgroupmembers, sendmessage, logout. Máy chủ chạy bằng Node.js trên VM, gọi sidecar `127.0.0.1:3872` bằng `node:http`; bridge token chỉ phía máy chủ. 4 tab (Tổng quan / Hội thoại / Gửi tin / Hệ thống), search bar, phân trang 10 mục, "Truy cập nhanh" = đã ghim + tối đa 8 hội thoại vừa thao tác. **Giới hạn thật:** không có mốc "active gần nhất" theo từng hội thoại nên dashboard ghi rõ là không làm được, thay vì bịa. |
| 8 | Gửi thử tin chữ (Phase 4) | **Xong, V6 PASS 06:23** | `POST /control/send` vào nhóm Tesst, HTTP 200, `ok: true`, msgId `8467074534396`. Kiểm chứng độc lập trong lịch sử nhóm: đúng msgId/nội dung/người gửi Tuấn Phong, `source: "live"`. |
| 9 | Gửi thử tin thoại (Phase 4) | **Xong, V10 PASS 06:27** | Giọng native (VI nam) → MP3 45.157 byte → **.aac 52.437 byte, 5,68 giây, mono 24 kHz** (ffprobe kiểm chứng lại ~07:06: codec aac, 24000 Hz, 1 kênh, 5.683304s). File: `~/workspace/ideas/2anh-zalo-bot-deploy-va-tich-hop-museai/voice-test-tesst.aac`. Gửi qua cầu WS `sendVoice` với link công khai của file (msgId `8467080356792`); lịch sử nhóm Tesst ghi `chat.voice`, đúng msgId, `source: "live"`. **Nghe thử bằng tai trong nhóm Tesst là bước xác nhận cuối — máy này không có app Zalo** [CHƯA KIỂM CHỨNG]. |
| 10 | Cron `zalo-inbox-poll` (Phase 5) | **Đang bật, chạy tốt** | `cron.status` + `cron.runs` lúc ~07:05: cron bật, 5 lượt gần nhất đều succeeded (06:55, 06:57, 06:59, 07:01, 07:03 +07); lượt 06:57 báo 2 DM mới từ Gia Bảo; các lượt khác im lặng (0 tin khớp) đúng thiết kế. Lượt tiếp theo 07:05:20. Phạm vi: tin tag bot trong nhóm Tesst + DM nhắn riêng tới chủ nhân; chống trùng bằng msg_id + watermark; chống nhắn dồn 6 tin/15s → chỉ chuyển tin đầu, im 90s, chủ nhân miễn. Script: `~/workspace/goals/zalo-connection-maintenance/hidden_files/poll-inbox.py` (đọc SQLite chỉ đọc). |
| 11 | Cấu hình `.env` của repo | **16 khoá** | Đếm tên khoá bằng script lúc ~07:10: **16 khoá** (15 `ZALO_*` + `ZCA_PORT`), đúng danh sách file 10 §10. Mẫu `.env.example` có 28 tên khoá `ZALO_*` (đếm lại bằng script lúc 07:10 — con số "27" trong hồ sơ run trước là sai 1) — tức có **13 khoá mẫu chưa dùng** trong `.env` thật (xem §3.3). |
| 12 | Control API của sidecar | **24 đường** | Đếm từ `control-api.js` lúc ~07:05: **24 đường** `/control/*` (đăng nhập QR, trạng thái, sức khoẻ, nhóm, thành viên, lịch sử, gửi tin, gửi thoại, thu hồi, đổi tên, quản trị nhóm, bạn bè, lời mời, polling, DM rules…). Xem chi tiết file 10. |
| 13 | Cầu nối WebSocket (hermes-bridge.js) | **48 hàm trong danh sách trắng** | Đọc `hermes-bridge.js` lúc ~07:06: `ALLOWED_METHODS` = **48 hàm** (nhóm/khối, thành viên, lời mời, bạn bè, tìm người, lịch sử, nhóm, tin nhắn, gửi thoại, phản ứng, danh sách ghim, đánh dấu đã đọc, nhóm ghim, cuộc trò chuyện, polling, thông tin cá nhân, hồ sơ bạn bè). `FRIEND_METHODS` = `sendFriendRequest`, `acceptFriendRequest` (mặc định đóng). **Con số 48 này TRÙNG SỐ 48 của README nhưng là thứ hoàn toàn khác — đừng nhầm.** |
| 14 | Repo local | **Chưa commit/push thay đổi** | `git status` lúc ~07:06: AGENTS.md modified, server.js +3 dòng, package.json +1, package-lock cập nhật; CONTEXT.md + docs-museai/ + scripts/proxy-preload.js chưa được theo dõi. **Chưa commit/push gì** — user chưa yêu cầu. |

### 2.1 Hai điểm lạ cần chú ý (chưa có kết luận)

- **`health.status: degraded` trong khi mọi thứ chạy** (~07:03):
  listener `connected`, DB ready, không lỗi. Suy luận hợp lý nhất
  (chưa chứng minh): trạng thái "degraded" vì không có client cầu nối
  nào đang nối (`bridge.attachedClients: 0`, `heartbeatAgeMs: null`)
  — tức Hermes chưa bao giờ gắn vào, nên sidecar tự đánh là chưa
  đủ. Tương tự, `lastInboundAtMs: null` dù tin về liên tục — field này
  dường như chỉ đếm tin đẩy qua cầu nối khi có client, không đếm tin
  listener ghi vào kho. **Cả hai đều là suy luận, chưa chứng minh
  bằng code** [CHƯA KIỂM CHỨNG].
- **Một tin "test" gửi qua dashboard lúc 06:53:03** tới một DM
  (thread…33835 — nay đã rõ là DM của **Thanh Hiếu**), loại
  `dashboard_send`/`system_notice`, audit 2 dòng. Tin này không có
  trong hồ sơ run trước đó — **user đã xác nhận lúc 07:20: đúng là
  bạn tự gửi thử qua dashboard.** Đã rõ, không còn là câu hỏi mở.

### 2.2 Mâu thuẫn nhỏ với file 10 (ghi để parent quyết, không tự sửa)

- File 10 §2.5 ghi backfill "5 trang" — nay đo lại type 1 là **6
  trang** (tăng thêm 1 trang sau đó). Số liệu chỉ cũ đi, không sai
  bản chất.
- `CONNECTOR.md` của adapter còn vài dòng trạng thái cũ (listener lỗi
  lúc 01:23, kho 0 tin) — trạng thái mới nhất ở file 10 và
  `progress.md`, chưa sửa file đó.
- Hồ sơ run trước ghi mẫu `.env.example` có "27 khoá `ZALO_*`" —
  đếm lại bằng script lúc 07:10 ra **28 tên khoá** (sai 1). Và số khoá
  mẫu chưa dùng là **13**, không phải 11. Đã sửa đúng ở bảng §2 hàng
  11 và §3.3 dưới đây.

## 3. Kiến trúc MuseAI thay Hermes

### 3.1 Sơ đồ chữ — bên MuseAI hiện tại

```
Zalo (tài khoản cá nhân Tuấn Phong)
   ⇄  Listener zca-js trong sidecar (đã sửa: đi qua proxy egress)
   →  SQLite data/zalo.sqlite (kho tin, 46 tin lúc 07:05)
   →  Control API 127.0.0.1:3872 (24 đường, Bearer token)
         ├→ Dashboard artifact "dashboard-zalo-bot" (7 action)
         │     → user bấm QR / xem nhóm / gửi tin (cần xác nhận)
         ├→ Adapter MCP custom.zalo-sidecar (5 công cụ CHỈ ĐỌC)
         │     → MuseAI đọc trạng thái / nhóm / thành viên / lịch sử
         └→ Cron zalo-inbox-poll, mỗi 2 phút
               → đọc kho SQLite (chỉ đọc) → báo tin tag/DM vào chat chính
MuseAI (bộ não) — KHÔNG có gateway luôn chạy; chỉ làm việc khi được
gọi (chat với user, cron, hoặc adapter). Không tự trả lời Zalo.
```

Điểm khác lớn nhất so với sơ đồ gốc của repo:

```
Repo gốc:   Zalo ⇄ sidecar ⇄ WS 3873 ⇄ plugin Python ⇄ Hermes (luôn chạy)
MuseAI nay: Zalo ⇄ sidecar ⇄ HTTP 3872 ⇄ dashboard / adapter / cron ⇄ MuseAI (gọi khi cần)
```

**Cầu nối WebSocket 3873 vẫn chạy trong sidecar, nhưng không ai dùng:**
`/api/health` lúc 07:03 ghi `bridge.attachedClients: 0`,
`heartbeatAgeMs: null` — adapter MuseAI nói chuyện với sidecar qua
HTTP Control API, không qua WS. Cầu WS chỉ có ý nghĩa khi Hermes gắn
vào, mà Hermes không được cài. Đây cũng là lý do hợp lý nhất cho
`status: degraded` (xem §2.1).

### 3.2 Bảng đối chiếu từng mảnh Hermes → thay bằng gì bên MuseAI

| Mảnh Hermes (theo repo) | Thay bằng gì bên MuseAI | Trạng thái |
|---|---|---|
| **Gateway Hermes** — lõi agent luôn chạy, nhận tin từ mọi kênh | Chính MuseAI (agent) — nhưng chỉ làm việc khi được gọi (chat/cron/adapter), không có tiến trình luôn chạy để nhận tin Zalo | **Một phần** — não có, tai nghe liên tục thì chưa |
| **Plugin Python `hermes-plugin/zalo`** (gateway + toolsets) | Không cài, không chạy được trên MuseAI (nó import `gateway.config` / `gateway.platforms.base` của Hermes). Thay bằng adapter MCP `custom.zalo-sidecar` (Node stdio) + script poll của cron | **Một phần** — chỉ 5 công cụ đọc, xem §3.2 chi tiết |
| **Toolset `zalo_owner` — 41 công cụ chủ nhân** (gửi, thu hồi, đổi tên nhóm, quản trị, poll, video, studio, fanpage…) | Adapter chỉ có 5 công cụ đọc (trong đó 0 công cụ gửi). Gửi tin thật chỉ làm được bằng tay qua dashboard artifact hoặc gọi thẳng Control API — đã kiểm chứng 2 lần (tin chữ + tin thoại vào nhóm Tesst). 41 công cụ owner còn lại chưa có đường nào gọi từ MuseAI | **Một phần rất nhỏ** — đọc được, gửi phải làm tay từng lần |
| **Toolset `zalo_public` — 31 công cụ cho người khác** (tra web, video, skill, thời tiết, tỷ giá, từ điển, tra loài…) | Không có gì mở cho người lạ. Không có trả lời tự động nên 31 công cụ này chưa từng được ai gọi | **Chưa làm** |
| **Toolset `zalo_cron` — 1 công cụ (`zalo_group_history`)** | Không có trong adapter | **Chưa làm** |
| **Toolset `zalo_cron_member` — 5 công cụ hẹn giờ cho nhóm** (tra web, đọc web, đọc kho tài liệu, đọc lịch sử nhóm) | Không có. Cron duy nhất hiện tại là `zalo-inbox-poll` (báo tin về), không phải hẹn giờ trả lời trong nhóm | **Chưa làm** |
| **`zalo_memory`** — nhớ/quên từng người (`zalo_memory_remember` / `zalo_memory_forget`) | Trí nhớ MuseAI có sẵn (skill `ghi-nho`, đã cài), nhưng **chưa nối** với Zalo: chưa có cơ chế nhớ từng người nhắn Zalo, chưa có sổ người quen Zalo | **Một phần** — trí nhớ chung có, trí nhớ theo từng người Zalo thì chưa |
| **`zalo_reply_style`** — đặt giọng trả lời riêng cho Zalo | Không có. MuseAI trả lời bằng giọng chung của mình; khi soạn tin gửi tay thì user duyệt đúng nội dung | **Chưa làm** |
| **Dashboard gốc** (cần `HERMES_HOME`, cổng 3880) | Dashboard artifact `dashboard-zalo-bot` v2 (fullstack, 4 tab, 7 action) — đã thay thế. Có: QR đăng nhập, tổng quan, hội thoại + search + phân trang, gửi tin có xác nhận, xem thành viên, đăng xuất. Chưa có: insight nhóm bằng AI, sức khoẻ máy 24h, cảnh báo Telegram, cập nhật một chạm, skill chuyên môn | **Xong ở mức thay thế** (phần cốt lõi), các tính năng phụ chưa có |
| **VieNeu (giọng nói)** | Không dùng (VM RAM ~537Mi–1Gi, VieNeu cần ~10GB). Thay bằng **giọng native chính + Piper dự phòng** (file 04) — đã kiểm chứng tới .aac và gửi thử thành công | **Xong** (theo hướng đã chốt, không phải VieNeu) |
| **Doctor / install / uninstall của repo** | Không dùng. Cài đặt làm tay theo file 05; doctor FAIL đúng như thiết kế (nó kiểm Hermes, mà Hermes không có); dashboard gốc FAIL 3 lần rồi bỏ | **Không làm** (theo thiết kế đã duyệt) |
| **Chống khoá tài khoản** (token bucket 5 → 20 tin/phút; chống nhắn dồn 6/15s → im 90s; DM rules) | Vẫn chạy trong sidecar (không thuộc Hermes). Cron poll cũng có chống nhắn dồn riêng (chỉ chuyển tin đầu, im 90s) | **Xong** — phần này không cần Hermes |
| **Kho SQLite + audit log** (365 ngày / 90 ngày) | Vẫn chạy trong sidecar, không đổi | **Xong** |
| **Kết bạn / lập nhóm từ lời mời** (`ZALO_FRIEND_TOOLS`, mặc định tắt) | Khoá này **không có** trong `.env` thật (xem §3.3) — tức tính năng đang tắt theo mặc định. Chưa có đường nào gọi từ MuseAI | **Chưa làm** (đang tắt) |

### 3.3 13 khoá mẫu chưa dùng — vì sao chưa dùng

Đối chiếu tên khoá `.env.example` (28 tên) với `.env` thật (15 tên)
bằng script lúc 07:10. 13 khoá chỉ có trong mẫu:

| Khoá mẫu chưa dùng | Vì sao chưa dùng |
|---|---|
| `ZALO_BRIDGE_URL` | URL WS để plugin Hermes cắm vào — không có Hermes nên không cần |
| `ZALO_HOME_CHANNEL`, `ZALO_HOME_CHANNEL_NAME` | Nơi nhận kết quả hẹn giờ của Hermes — không có Hermes |
| `ZALO_KB_DIR`, `ZALO_KB_ALLOWED_ROOTS`, `ZALO_KB_PUBLIC_DIRS` | Kho tài liệu RAG của plugin Hermes — chưa có kho này bên MuseAI |
| `ZALO_MODEL_DEFAULT`, `ZALO_MODEL_CHOICES` | Chọn model cho Hermes — không có Hermes |
| `ZALO_PEOPLE_FILE` | Sổ người quen của plugin Hermes — chưa có (xem `zalo_memory` ở §3.2) |
| `ZALO_PUBLIC_MCP` | Cổng MCP công khai của plugin — không có plugin |
| `ZALO_ASSISTANT_RESTART_CMD`, `ZALO_SIDECAR_RESTART_CMD` | Lệnh tự khởi động lại — chưa có cơ chế tự chạy lại (xem §4.2) |
| `ZALO_FRIEND_TOOLS` | Bật công cụ kết bạn — **mặc định tắt**, chưa ai duyệt bật |

Kết luận: 12/13 khoá thuộc về phía Hermes (không tồn tại thì không
dùng là đúng); chỉ `ZALO_FRIEND_TOOLS` là tính năng của sidecar đang
tắt theo mặc định và chờ quyết định riêng.

## 4. MuseAI làm được gì vs chưa làm được

### 4.1 Làm được — kèm bằng chứng

1. **Nghe tin Zalo về theo thời gian thực.** Listener đã nối ổn
   định; tin Gia Bảo 06:56 và tin user gửi từ điện thoại 06:55–06:56
   vào kho ngay. Bằng chứng: kho 46 tin lúc 07:05 (đếm bằng SQLite
   chỉ đọc), cron 06:57 báo đúng 2 DM mới của Gia Bảo.
2. **Đọc trạng thái, nhóm, thành viên, lịch sử qua adapter.**
   5 công cụ đọc đã kiểm chứng bằng `client.py list-tools` lúc
   ~07:04; `zalo_list_groups` trả 609 nhóm.
3. **Gửi 1 tin chữ + 1 tin thoại vào nhóm kiểm thử Tesst** (đúng nội
   dung user duyệt, đã kiểm chứng trong lịch sử nhóm, msgId
   `8467074534396` và `8467080356792`). Tin thoại: giọng native VI
   nam → .aac 52.437 byte, 5,68s, mono 24 kHz (ffprobe ~07:06).
   Lưu ý: gửi qua dashboard/Control API, **không phải qua adapter**
   (adapter không có công cụ gửi).
4. **Báo tin tag/DM về chat chính mỗi 2 phút.** Cron
   `zalo-inbox-poll` đang bật; 5 lượt gần nhất đều succeeded
   (06:55–07:03); lượt 06:57 báo đúng 2 DM Gia Bảo; chống trùng và
   chống nhắn dồn đã kiểm chứng bằng test tổng hợp (3 khớp, 6 giữ,
   chạy lần 2 ra 0).
5. **Quản lý bằng dashboard thật.** Artifact `dashboard-zalo-bot`
   v2: QR đăng nhập, xem nhóm, gửi tin có xác nhận, đăng xuất
   (7 action, kiểm chứng qua `artifact.inspect` ~07:04).
6. **Giữ phiên đăng nhập qua khởi động lại.** VM thay mới 04:40,
   sidecar khởi động lại tay 06:21 tự đăng nhập lại từ session,
   không cần quét QR lại.
7. **Chống khoá tài khoản ở mức sidecar.** Token bucket + chống nhắn
   dồn + DM rules vẫn chạy (đọc code `rate-limiter.js`,
   `dashboard/lib/settings.js`, `dm-rules.js` — xem file 10).

### 4.2 Chưa làm được — kèm lý do

1. **Trả lời tự động.** Không có gateway luôn chạy; không có ai nghe
   tin mới và trả lời ngay. Muốn trả lời phải có người (user hoặc
   cron) kích hoạt. Đây là thiếu sót lớn nhất so với repo gốc — bot
   gốc trả lời được vì Hermes luôn chạy.
2. **Gửi tin qua adapter (MCP).** Adapter v0 chỉ có đọc. Muốn MuseAI
   tự gửi phải thêm công cụ gửi vào adapter + user duyệt riêng từng
   lần gửi (theo quy tắc đứng: tin thật cần duyệt đúng nội dung).
3. **Các hàm cầu nối chưa mở:** poll (bình chọn), reminder (nhắc
   hẹn), quản trị nhóm (đổi tên, thêm/xoá thành viên, thu hồi tin),
   kết bạn, tạo nhóm, ghim, phản ứng… — sidecar có sẵn 48 hàm trong
   danh sách trắng WS + 24 đường Control API, nhưng adapter chỉ mở
   5 hàm đọc. Mở thêm hàm nào cũng là quyết định riêng (nhất là các
   hàm có tác động: thu hồi, đổi tên, quản trị).
4. **Memory theo từng người nhắn Zalo.** Skill `ghi-nho` nhớ chung
   cho user, chưa có sổ người quen Zalo (`ZALO_PEOPLE_FILE` chưa
   dùng), chưa nhớ ai đã hỏi gì trong nhóm nào.
5. **Hẹn giờ trả lời trong nhóm** (ai cũng nhờ bot hẹn giờ được,
   toolset `zalo_cron_member`). Cron hiện tại chỉ báo tin về, không
   hẹn giờ làm việc trong nhóm.
6. **Tự chạy lại 24/7.** Sidecar chạy bằng tay; VM thay mới là chết
   theo (đã xảy ra 04:40 09/11). Tự chạy lại bằng systemd/cron là
   phê duyệt riêng, chưa có. Tương tự, dashboard artifact chạy trên
   hạ tầng MuseAI nên không phụ thuộc VM, nhưng sidecar thì có.
7. **Insight nhóm bằng AI, cảnh báo Telegram, cập nhật một chạm,
   skill chuyên môn** của dashboard gốc — chưa có bên dashboard mới.
8. **Nghe thử tin thoại bằng tai.** File .aac đã gửi và ghi nhận
   `chat.voice` trong lịch sử nhóm, nhưng chưa có thành viên nào xác
   nhận nghe được tiếng [CHƯA KIỂM CHỨNG].

### 4.3 Điểm mới phát hiện trong lúc kiểm chứng — ĐÃ RÕ

- **Tin "test" gửi qua dashboard lúc 06:53:03** tới DM của Thanh Hiếu
  (thread…33835), loại `dashboard_send`/`system_notice`. Không có
  trong hồ sơ run trước 06:55. **User đã xác nhận 07:20: đúng là bạn
  tự gửi thử qua dashboard.** Không cần điều tra thêm.

## 5. Những điểm cần quyết tiếp theo

Theo thứ tự đề xuất (mỗi việc cần duyệt riêng, duyệt gói tài liệu này
không phải duyệt các việc dưới đây):

1. **Trả lời Gia Bảo** — user đã tự trả lời trên điện thoại lúc 07:06
   ("a ko có, lên page facebook => tìm bài thôi á"), câu nháp đã soạn
   không cần gửi nữa. (Đã xong, không còn chờ.)
2. **Tìm người lạ "Benh vien Minh Tuấn"** — widget đã đưa 06:31
   (quét hết 609 nhóm chạy nền ~15 phút / user nói tên nhóm), user
   chưa chọn.
3. **Tin "test" 06:53** — user xác nhận 07:20 là bạn tự gửi thử.
   Đã rõ, xong.
4. **Có thêm công cụ gửi vào adapter không** — nếu có, gửi qua MCP
   thay vì làm tay qua dashboard; kèm quy tắc: mỗi tin thật vẫn cần
   duyệt đúng nội dung trước khi gửi. (Chưa duyệt.)
5. **Có mở thêm hàm cầu nối nào không** (poll, reminder, quản trị
   nhóm, phản ứng…) — mở theo từng hàm, hàm có tác động cần duyệt
   riêng. (Chưa duyệt.)
6. **Có bật kết bạn (`ZALO_FRIEND_TOOLS`) không** — mặc định đang
   tắt; bật là mở thêm bề mặt cho người lạ. (Chưa duyệt.)
7. **Tự chạy lại sidecar 24/7** (systemd/cron) để VM thay mới không
   làm chết bot — kèm ghi chú: phiên tự khôi phục đã kiểm chứng
   06:21. (Chưa duyệt.)
8. **Phase 6 handover** (file kết luận + khuyến nghị) — parent đã hỏi
   06:51, user chưa trả lời.
9. **Cập nhật file 02 + file 10** với các số liệu mới trong file này
   (73 công cụ, 28 khoá mẫu, 13 khoá chưa dùng, backfill 6 trang) —
   task này cấm sửa file khác, để parent quyết.
10. **Commit/push thay đổi repo** (proxy-preload, docs-museai,
    AGENTS.md) — user chưa yêu cầu.

---

## Nguồn và cách đo (để kiểm tra lại)

- Tài liệu repo đọc trực tiếp: `README.md` (850 dòng),
  `hermes-plugin/zalo_tools/tools.py` (bảng `TOOLS` + 73 hàm xử lý,
  đếm bằng script), `.env.example` (28 tên khoá `ZALO_*`, đếm bằng
  script lúc 07:10), `.env` thật (16 khoá, chỉ đếm tên),
  `control-api.js` (24 đường, đếm từ code),
  `hermes-bridge.js` (`ALLOWED_METHODS` 48 hàm, `FRIEND_METHODS` 2
  hàm), `dashboard/lib/paths.js` (bắt buộc `HERMES_HOME`),
  `zalo-store.js` (giữ tin 365 ngày, audit 90 ngày),
  `rate-limiter.js` (5 burst → 20/phút),
  `dashboard/lib/settings.js` (6/15/90),
  `hermes-plugin/zalo_tools/plugin.yaml` (đã đọc),
  `AGENTS.md` của repo (đã đọc), `docs/` của repo (đã xem danh sách).
- Trạng thái VM đo bằng lệnh thật lúc 07:02–07:10 09/11/2026:
  `curl 127.0.0.1:3872/api/status`, `curl …/api/health`,
  `ps aux | grep server.js`, `client.py list-tools`,
  `artifact.inspect` (dashboard-zalo-bot),
  `cron.status` + `cron.runs` (zalo-inbox-poll),
  `sqlite3 … mode=ro` (đếm tin), `ffprobe voice-test-tesst.aac`,
  `git status` (repo).
- Không fetch trang GitHub — tài liệu local đã đủ (repo local chính
  là `timaivn/2anh-zalo-bot`).
- Không gửi tin, không kết bạn/tạo nhóm/đổi tên, không commit/push,
  không sửa file nào khác trong lúc viết file này. File này đã quét
  secret sau khi viết (xem báo cáo cho parent).
