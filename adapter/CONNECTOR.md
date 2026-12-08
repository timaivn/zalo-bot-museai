# Zalo Sidecar (custom.zalo-sidecar)

Adapter nối Muse với sidecar Zalo 2anh đang chạy trên máy này. v1.9 (08/12/2026):
80 công cụ — v1.8 (79) + 1 tool mới `zalo_send_file` (gửi 1 file bất kỳ đã có
sẵn trong `~/workspace`/`/tmp`, kèm caption) + công tắc `send_file` (khóa thứ 3
trong bảng `settings` SQLite, mặc định TẮT — khi TẮT chặn cả 4 tool gửi file;
bật/tắt trên dashboard artifact qua `zalo_get_settings`/`zalo_set_settings`).
v1.8 (08/12/2026, phương án B — user duyệt 06:56): 79 công cụ — v1.7 (54) + 25 tool mới: 13 quản lý
nhóm (`zalo_change_group_name`, `zalo_add/remove_user_to/from_group`,
`zalo_add/remove_group_deputy`, `zalo_get_pending_group_members`,
`zalo_review_pending_member`, `zalo_enable/disable_group_link`,
`zalo_get_group_link_detail`, `zalo_create_group`, `zalo_invite_user_to_groups`,
`zalo_join_group_link`), 3 poll/ghi chú (`zalo_lock_poll`, `zalo_add_poll_options`,
`zalo_create_note`), 4 gửi (`zalo_send_sticker`, `zalo_send_link`,
`zalo_forward_message`, `zalo_get_cloud_message`), 2 hồ sơ
(`zalo_update_profile_bio`, `zalo_update_active_status`), 1 chấp nhận kết bạn
(`zalo_accept_friend_request`), 1 đọc lịch sử nhóm live
(`zalo_get_group_chat_history`), 1 thu hồi tin (`zalo_recall_message` qua
Control API `/recall`). Hàm nguy hiểm trong nhóm này bắt buộc `confirmed=true`.
v1.7 (11/11/2026, đợt 3): 54 công cụ — v1.6 (46) + 8 tool mới: P3.4 `zalo_search_kb` (tìm KB
Markdown BĐS Ecopark), P3.9 `zalo_get_settings`/`zalo_set_settings` (3 toggle
Auto AI chat + HITL + Gui file/anh — `send_file` thêm 08/12/2026, mặc định TẮT), P3.3 5 tool hàng chờ duyệt nháp (`zalo_create/list/
claim/decide/expire_pending_replies`). P3.2: luật cứng — mọi lệnh gửi phải
kèm bằng chứng đã đọc lịch sử đúng thread trong 2 giờ qua (bảng
`context_reads`); chưa đọc → lỗi `guard: context_not_read`, không gửi.

Mở công cụ gửi không phải là chạy nó: mỗi tin gửi thật vẫn cần duyệt
đúng nội dung trước, và lớp chặn gửi (`bin/guard.mjs`) kiểm tra trước
mỗi lần gửi: chỉ chủ nhân được gửi, nhóm mở hết mọi nhóm từ 08/12/2026
(`ZALO_SEND_GROUP_ALLOWLIST=*`, phương án B; trước đó mặc định chỉ nhóm Tesst),
nhịp 5 burst → 20 tin/phút, chống
nhắn dồn 6 tin/15 giây → im 90 giây. KHÔNG mở tầng 2 (giải tán nhóm,
chặn/hủy kết bạn, xóa hội thoại, tiền bạc), KHÔNG gửi hàng loạt, KHÔNG tự gửi.

## Đã kiểm chứng — v1.8 (phương án B, 08/12/2026, bằng lệnh thật + test đơn vị)

- `list-tools`: đúng **79 công cụ** (54 + 25 mới, không trùng tên); đếm lại ở cả
  staging (qua bản copy + symlink `node_modules`, đã xóa sau khi xong) và live.
- Test đơn vị live **99/99 PASS, 0 FAIL**: `context-guard` 8/8, `group-tools`
  29/29 (mới), `interactions` 24/24, `kb` 11/11, `pending` 10/10, `settings`
  8/8, `guard` 9/9 (mới — gồm allowlist `*` mở hết nhóm, Tesst-only, DM mở/siết,
  nhịp burst). `node --check` PASS cho cả 11 file `.mjs`.
- Guard `*`: test riêng 6/6 PASS (nhóm lạ qua được với `*`, vẫn chặn
  `group_not_allowed` khi allowlist chỉ Tesst, người khác vẫn `not_owner`).
  `.env` sidecar đã thêm đúng 1 dòng `ZALO_SEND_GROUP_ALLOWLIST=*` (dòng 22);
  `ZALO_FRIEND_TOOLS=true` đã bật sẵn từ 11/11 nên tool chấp nhận kết bạn chạy được.

## Đã kiểm chứng — v1.9 (gửi file/ảnh + công tắc `send_file`, 08/12/2026, staging)

- `list-tools` (staging, symlink tạm `node_modules` từ bản live — đã xóa sau khi xong):
  đúng **80 công cụ**, có `zalo_send_file` + `zalo_get_settings`.
- Test đơn vị staging **111/113 PASS** (chạy lại toàn bộ): `guard` 9/9,
  `group-tools` 29/29, `pending` 10/10, `settings` 8/8 (đã sửa 3 test deepEqual
  cho key thứ 3 + test 4 ghi/khôi phục cả `send_file`), `send-file` 14/14 (mới),
  `kb` 11/11 (chạy với `ZALO_KB_DIR` thật — mặc định theo đường dẫn tương đối
  nên ở staging trả 0 mục, xem guides/10), `interactions` 23/24,
  `context-guard` 7/8. Hai FAIL còn lại đều là lỗi đường dẫn tương đối của
  staging, không phải hồi quy: `interactions` đọc `Reaction.d.ts` theo đường
  dẫn tương đối từ file test (bản live 24/24 PASS); `context-guard` test (e)
  FAIL giống hệt ở bản live — có từ trước, chưa sửa. `node --check` PASS cho
  các file `.mjs` đã sửa/mới (`send-file.mjs`, `server.mjs`, `settings.mjs`,
  `send-file.test.mjs`, `settings.test.mjs`).
- Gọi thử chỉ-đọc qua staging (không gửi tin nào): `zalo_get_settings` trả đủ
  3 key — `auto_ai_chat: "off"`, `hitl: "on"`, `send_file: "off"` (mặc định an
  toàn, `stored: true` cả 3 sau vòng ghi/khôi phục của test).
- Chưa gửi tin file/ảnh thật nào trong đợt này — test gửi thật (nhóm Tesst,
  sau khi bật công tắc) cần duyệt riêng.
- Sửa 2 điểm yếu nền (guides/08 mục 7.1/7.2): `RESTART_VERIFY_WAIT_SECS` 12 → 60
  giây trong `zalo-watchdog.py` (cả bản repo `ops/` và bản live); `poll-inbox.py`
  kiểm tra thêm `zalo.status == logged-in` + listener `connected`, không chỉ
  HTTP 200. Kiểm chứng: watchdog `--dry-run` OK (`logged-in, listener connected`);
  poll chạy thử với state tạm: `sidecar_ok: true`, 0 match, 0 held.
- Gọi thử chỉ-đọc qua live (không gửi tin nào): `zalo_get_status` trả `logged-in`,
  tài khoản Tuấn Phong, `hermesAttached: true`; `zalo_get_pending_group_members`
  nhóm Tesst trả `{"users": null}` (không ai chờ duyệt).
- `zalo_get_group_chat_history` gọi live **lỗi phía Zalo 2/2 lần** ("Thao tác Zalo
  thất bại") dù sidecar logged-in + listener connected — tool đã nối đúng (cầu nối
  nhận lệnh, gọi zca-js rồi Zalo trả lỗi), giống `zalo_find_user_by_username`.
  Giữ tool, không hứa đọc live được.
- **Giới hạn thu hồi tin:** lệnh `send` của cầu nối KHÔNG trả `msgId`, nên
  `zalo_recall_message` bắt buộc người dùng cung cấp cả `msgId` VÀ `cliMsgId`
  (chữ số, lấy từ tin thô trong lịch sử); chỉ thu hồi được tin của chính tài khoản
  này; người nhận có thể đã đọc trước.
- **Chưa test gửi thật:** không gửi bất kỳ tin nào trong đợt nâng cấp này (kể cả
  nhóm Tesst). Test gửi thật lên Tesst cần duyệt riêng từng nội dung.
- **2 điểm lệch phát hiện khi review (ghi lại, chưa sửa):** sidecar live vẫn chạy
  `zca-js` 2.3.0 trong khi guide 06 nói đã lên 2.4 (không có thư mục `vendor/` —
  bước build 2.4 chưa từng làm trên VM này); script mới `ops/install-sidecar-service.sh`
  mặc định đọc unit tại `~/workspace/zalo-bot-museai/ops-state/` — thư mục này
  không tồn tại, bản chính thật ở `hidden_files/zalo-sidecar.service` (giống hệt
  bản trong `/etc`).

## Đường nối duy nhất

```
Muse (máy này)
  │  python3 bin/client.py list-tools | call-tool
  ▼  mỗi lần gọi spawn mới: node bin/server.mjs (stdio MCP server)
server.mjs
  │  WebSocket ws://127.0.0.1:3873/?token=... (cầu hermes-bridge.js)
  │  HTTP GET 127.0.0.1:3872/api/status + /api/health (không token)
  ▼
sidecar Zalo (~/workspace/tools/repos/2anh-zalo-bot, node server.js)
  │  zca-js (thư viện không chính thức)
  ▼
Zalo — tài khoản cá nhân, đã đăng nhập 2026-11-09 01:23 +07
```

- Token cầu nối + UID chủ nhân đọc từ `.env` của repo lúc chạy
  (`ZALO_BRIDGE_TOKEN`, `ZALO_ALLOWED_USERS`). Đổi repo thì đổi
  bằng biến môi trường `ZALO_SIDECAR_DIR`.
- Cầu nối không giới hạn số client (một `Set` trong
  `hermes-bridge.js`), nhưng client không gửi `ping` sẽ bị đóng vì
  heartbeat cũ (kiểm tra mỗi 15 giây) — server này ping mỗi 10 giây.
- Nối vào cầu làm `isHermesAttached()` thành `true` trong lúc gọi:
  bot nội bộ của sidecar nhường quyền trả lời cho client cầu nối,
  đúng như thiết kế (adapter là "bộ não" thay Hermes).
- Mỗi lần gọi `client.py` là một phiên mới: nối cầu, gọi một lệnh,
  ngắt. Không có daemon chạy nền, không lưu trạng thái trong client.

## Đã kiểm chứng (v0: 2026-11-09 ~01:34–01:37 +07; v1: ~08:10–08:30 +07; v1.1: 08:25 +07; v1.2: ~10:15–10:35 +07, bằng lệnh thật)

- `list-tools` (v1.2): đúng 22 công cụ (14 đọc + `zalo_send_text` + 7 tra cứu); không có công cụ tạo file nào, không có `zalo_send_voice`.
- 7 công cụ tra cứu (v1.2, mỗi cái một lần gọi thật): `zalo_web_search` (Bing — "python programming language" ra đúng Python.org/Wikipedia; DDG lite bị chặn bot từ VM này, Mojeek 403, nên Bing là đường chính), `zalo_web_read` (example.com), `zalo_academic_search` (PubMed "vitamin D supplementation", 2 bài), `zalo_weather` (Hà Nội 18,2°C), `zalo_exchange_rate` (1 USD = 25.592,21 VND), `zalo_dictionary` ("hello"), `zalo_species` (Nelumbo nucifera).
- 3 công cụ tạo file vẫn bị chặn (v1.2): `client.py` từ chối cả 3 ngay (exit 2). Wrapper tạo file đã thử thật ra /tmp: md/docx/xlsx/pdf chạy được (python-docx, openpyxl, fpdf 2.9.0 có sẵn); pptx thiếu `python-pptx`; `zalo_pdf` thiếu `pymupdf`/`pdf2docx` (báo lỗi rõ tên thư viện thiếu). `zalo_media` không có code chạy được trong adapter (bản gốc dùng provider ảnh/video của Hermes).
- 15 công cụ cũ kiểm chứng lại sau khi sửa (v1.2): 15/15 vẫn hoạt động (trong đó `zalo_find_user_by_username` vẫn lỗi phía Zalo như ở P1; `zalo_find_user` không gọi lại live vì cần số điện thoại thật, code không đụng tới).
- Không có tin nào được gửi trong lúc làm P2: audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin.
- `zalo_send_text` đã mở nhưng CHƯA gửi tin nào: kiểm chứng lớp chặn bằng lệnh gọi tới nhóm chưa duyệt → từ chối `guard: group_not_allowed`, không gửi. Audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin sau khi mở.
- `zalo_send_voice` vẫn bị chặn 2 lớp: `client.py` từ chối ngay (exit 2); server cũng từ chối tên trong `SEND_TOOLS_DISABLED`.
- `zalo_get_status`: `logged-in`, health `degraded`, listener
  `connected`, kho tin ~90 tin (lúc đo v1), chủ nhân đã cấu hình.
- `zalo_get_account_info`: trả hồ sơ thật qua lệnh `invoke
  fetchAccountInfo` của cầu nối.
- `zalo_list_groups`: **609 nhóm**, mỗi nhóm có id/tên/số thành
  viên; tham số `query` tìm theo tên và `limit` (mặc định 50) đã
  kiểm chứng. Lưu ý: lệnh cầu nối `invoke getAllGroups` chỉ trả
  `{version, gridVerMap}` (609 mục) chứ không phải danh sách nhóm,
  nên công cụ này đọc qua HTTP Control API `GET /control/groups`
  (Bearer token, chỉ phía máy chủ).
- `zalo_get_group_members` (nhóm Tesst, 3 người): trả tổng số,
  trưởng nhóm, danh sách thành viên kèm tên hiển thị.
- `zalo_get_history` (nhóm Tesst): trả 2 tin kiểm thử (chữ 06:23 +
  thoại 06:27), đúng msgId, `isSelf: true`.
- Công cụ đọc mới (v1, mỗi cái một lần gọi thật trên nhóm Tesst
  hoặc hồ sơ của chính chủ nhân):
  - `zalo_find_user` (số điện thoại của chính chủ nhân): trả đúng hồ sơ.
  - `zalo_find_user_by_username`: **gọi được nhưng Zalo trả lỗi
    2/2 lần** (`ZcaApiError` trong log sidecar, giống
    `getGroupChatHistory`) — thử cả username của chủ nhân và của
    một người bạn. Đường gọi đã đúng, lỗi ở phía Zalo/zca-js; công
    cụ vẫn giữ trong adapter nhưng chưa hứa tìm được bằng username.
  - `zalo_get_user_info` (UID chủ nhân): trả đúng hồ sơ.
  - `zalo_list_friends` (count 5): trả 5 bạn đầu, có username +
    tên hiển thị (cầu nối cắt tối đa 200 mục/lần).
  - `zalo_get_group_info` (nhóm Tesst): trả đúng `gridInfoMap`
    (tên, 3 thành viên, trưởng nhóm, cài đặt).
  - `zalo_search_stickers` ("ok", limit 5): trả 5 sticker kèm id.
  - `zalo_get_sticker_detail` (id lấy từ kết quả trên): trả đủ chi
    tiết (url ảnh, số khung, thời lượng).
  - `zalo_get_history_range` (nhóm Tesst, 24 giờ qua): trả đúng 2
    tin kiểm thử, đọc từ kho SQLite.
  - `zalo_search_history` (nhóm Tesst, từ "kiểm thử"): trả đúng 1
    tin, `scanned: 2`.
- `fetchAccountInfo` KHÔNG thêm thành công cụ riêng: đã có sẵn
  trong `zalo_get_account_info`, thêm nữa chỉ trùng lặp.
- `getGroupChatHistory` live KHÔNG thêm: gọi live lỗi 2/2 lần
  (`ZcaApiError` phía Zalo, xem file 13 §A2). Lịch sử đọc qua kho
  SQLite (`zalo_get_history`, `zalo_get_history_range`,
  `zalo_search_history`).
- Gửi vẫn bị chặn 2 lớp ở v1 (trước khi `zalo_send_text` được mở
  08:25): `client.py` từ chối `zalo_send_text` ngay (exit 2, chưa nối
  server); gọi thẳng server bằng `tools/call` với `zalo_send_text`
  và `zalo_send_voice` đều trả `isError: true` ("đang tắt (P1)").
  Kiểm chứng xong: audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin — không
  có tin nào được gửi trong lúc làm P1.
- Lớp chặn gửi (`bin/guard.mjs`) kiểm chứng bằng test đơn vị
  (`node /tmp/test-guard.mjs`, 22/22 qua, không gọi Zalo): người
  lạ bị chặn (`not_owner`), nhóm chưa duyệt bị chặn
  (`group_not_allowed`), DM của chủ nhân được qua, hết token thì
  chặn (`rate_limited`), gửi dồn 6 tin/15 giây thì im 90 giây
  (`burst_quiet`), hết 90 giây gửi lại được.
- Sidecar sau các lần kiểm chứng vẫn `logged-in`, listener
  `connected`, log cầu nối chỉ có nối/ngắt sạch, không có lỗi mới
  do adapter.

## Client

```
python3 ~/workspace/custom-connectors/custom.zalo-sidecar/bin/client.py list-tools
python3 ~/workspace/custom-connectors/custom.zalo-sidecar/bin/client.py call-tool --name <tool> --arguments-file <path-to-json>
```

- Tham số là một JSON object trong file. `zalo_get_history` cần
  `{"threadId": "<id>", "threadType": 1, "count": 5}` (0 = nhắn
  riêng, 1 = nhóm; count 1–100). `zalo_get_group_members` cần
  `{"threadId": "<id>"}`. `zalo_list_groups` nhận thêm
  `{"query": "<tên>", "limit": 50}`. `zalo_get_history_range` cần
  `{"threadId", "threadType", "sinceMs", "untilMs", "cursor",
  "limit"}` (mốc thời gian dạng epoch ms). `zalo_search_history`
  cần `{"threadId", "threadType", "query", "sender", "sinceMs",
  "limit"}` (query hoặc sender bắt buộc phải có một cái).
- Hết 90 giây không trả lời thì lỗi, không gọi lại tự động.
- Server hỏi ngược lại trong lúc gọi thì không bao giờ trả lời tự
  động: lệnh lỗi, người dùng quyết định.

## Đã kiểm chứng — v1.7 (đợt 3, 2026-11-11 ~09:00–09:10 +07, bằng lệnh thật)

- `list-tools`: đúng **54 công cụ** (v1.6 + 8 tool mới, không trùng tên); `node --check` PASS cho cả 10 file `.mjs` (6 cũ + `kb`, `settings`, `pending`, `context-guard`); test đơn vị: `interactions.test.mjs` **24/24 PASS**, `kb.test.mjs` **11/11 PASS**, `settings.test.mjs` **8/8 PASS**, `pending.test.mjs` **10/10 PASS**, `context-guard.test.mjs` **8/8 PASS**; guard **13/13 PASS** (không đổi).
- **P3.1 đo Go/No-Go (chỉ đọc kho):** kho chỉ có ~2,2 ngày lịch sử (09/11 02:53 → 11/11 08:57), KHÔNG phải 30 ngày như plan tưởng. 3.772 tin (3.340 tin đến: 381 DM + 2.959 nhóm; 432 tin chủ nhân; 91 thread). % tin bot có thể tự trả lời an toàn: toàn kho **1,0%** (35/3.340), DM **8,4%** (32/381), theo danh mục nghiêm ngặt Q10 DM chỉ **2,6%** (10/381) — dưới ngưỡng GO 20% → **NO-GO cho tự gửi**. Mẫu 30 tin chấm tay: 93,3% (28/30), 0 lỗi false-safe. Hệ quả: toggle mặc định an toàn Auto OFF + HITL ON; không chặn build (HITL là lớp bảo vệ đúng hướng). File: `~/workspace/ideas/zalo-tools-src-review/p31-measurement.md`.
- **P3.9 toggle live:** `zalo_get_settings` trả `auto_ai_chat=off, hitl=on` (mặc định an toàn, đã lưu trong bảng `settings`). Dashboard chưa sửa — spec action trong `p39-dashboard-spec.md`, để parent giao builder sau; dashboard KHÔNG ghi thẳng SQLite.
- **P3.4 KB live:** `zalo_search_kb` với "thuê 2N" trả `grounded: true`, 5 mục, mục đầu KB-T02 "Thuê 2 ngủ giá bao nhiêu?" (6–10 triệu/tháng, ghi rõ "GIÁ RAO — không phải giá chốt", nguồn: nhóm CLB Tỷ Phú Ecopark 09–10/11/2026). 24 mục trong `~/workspace/goals/zalo-connection-maintenance/kb/` (4 file). KB chưa đăng ký vào bảng `kb_index` của repo (bảng này do code repo đọc — chưa quyết, ghi nợ).
- **P3.3 hàng chờ live:** `zalo_list_pending_replies` trả 0 mục (bảng `pending_replies` trống). Còn nợ: bước chuyển approved → sent (thuộc luồng gửi P3.2/P3.9); chưa có cron gọi expire định kỳ (đề xuất gộp cron 06:00).
- **P3.2 luật cứng live (KHÔNG gửi tin thật nào):** gọi `zalo_send_text` tới Tesst khi chưa đọc lịch sử → lỗi `guard: context_not_read`, `isError: true`, Tesst vẫn 14 tin (không gửi). Gọi `zalo_reply_context` Tesst sau đó → thành công, bảng `context_reads` ghi 1 dòng (msg_count 14, latest_msg_ms 1794298566879). **ĐỔI LUỒNG LÀM VIỆC: từ v1.7, trước mọi lần gửi phải gọi 1 tool đọc lịch sử qua adapter (`zalo_reply_context` / `zalo_get_history` / `zalo_get_history_range` / `zalo_search_history`) của đúng thread — đọc kho trực tiếp bằng SQL KHÔNG được ghi nhận.** Lần đọc có hiệu lực 2 giờ; có tin đến mới sau lần đọc → `context_stale`, phải đọc lại.
- **P3.8 báo cáo ngày (chỉ đọc kho + ghi file):** script `~/workspace/goals/zalo-connection-maintenance/hidden_files/daily-summary.py`, bảng `daily_summary`. Chạy thật 11/11: ngày 10/11 đủ = 1.809 tin (1.661 đến / 148 chủ gửi), chờ cuối ngày P0 50 / P1 16 / P2 2; đối chiếu SQL độc lập khớp. Chưa nối cron — đề xuất thêm 1 bước vào cron `zalo-insight-daily` 06:00 (xem báo cáo đợt 3). Lưu ý: P0 = 50 KHÔNG phải 50 việc gấp (50 thread đều có tin chưa trả lời từ 09/11, ngày backfill) — khi nối quy tắc giao chat Q8, chỉ giao P0 thuộc DM/nhóm đã duyệt hoặc thread từng có chủ trả lời.
- **P3.7 hàng đợi hồ sơ (chỉ đọc Zalo + ghi kho):** script `~/workspace/goals/zalo-connection-maintenance/hidden_files/refresh-profiles.py` (`--limit` mặc định 100, bạn bè trước), bảng `profile_refresh_queue` seed 1.353 bạn bè. Chạy thật 3/3 ok (1,2 giây/profile → 100 profile ≈ 2 phút). Chưa tạo cron — đề xuất hằng ngày 06:25 sau directory-sync 06:10. Lưu ý: 237 thành viên nhóm không phải bạn hiện KHÔNG nằm trong hàng đợi (cần quyết riêng nếu muốn seed thêm).
- Báo cáo đợt 3 đầy đủ: `~/workspace/ideas/zalo-tools-src-review/08-bao-cao-build-dot-3.md`.

## Đã kiểm chứng — v1.6 (mở 4 tool còn lại, 2026-11-11 ~08:06–08:12 +07, bằng lệnh thật)

- `list-tools`: đúng **46 công cụ** (22 đọc + gửi chữ + gửi thoại + kết bạn + 11 tương tác/nhắc việc/poll + 3 tạo file/gửi media + 7 tra cứu); `node --check` PASS cho cả 6 file `.mjs`; test đơn vị `bin/interactions.test.mjs` **24/24 PASS**; test đơn vị guard **13/13 PASS** (không đổi).
- Thư viện tạo file đã cài đủ: `pip3 install --user python-pptx pymupdf pdf2docx` — kiểm chứng wrapper thật (không gửi): `make_file.py` tạo pptx ✅ (29.874 byte), `pdf_tool.py` chuyển PDF→Word ✅ (36.769 byte). LƯU Ý PHỤ: pip nâng numpy lên 2.5.4, xung đột với scipy 1.11.4 (đòi numpy<1.28) — script nào dùng scipy trên VM có thể bị ảnh hưởng.
- Kiểm chứng đường từ chối (không gửi tin thật nào): 6 lần gọi sai tham số đều lỗi rõ bằng tiếng Việt TRƯỚC khi chạm cầu nối — voiceUrl không phải link, media thiếu file / ngoài ~/workspace / sai đuôi (.md), make_file sai format, pdf sai action. Không có tin nào được gửi trong lúc mở tool.
- Sửa nhỏ kèm theo: lỗi tham số (sai format/action) trước đây kèm dòng "tệp tạm giữ lại … đừng gửi lại" gây hiểu lầm; nay chỉ giữ thư mục tạm khi đã gọi cầu nối mà chưa xác nhận, còn lỗi tham số thì xoá thư mục tạm luôn — đã kiểm chứng (không còn thư mục tạm thừa sau lỗi format).
- **Chưa gửi thử thật lần nào:** gửi thoại / gửi file / gửi media thật vẫn cần duyệt riêng từng lần với đúng nội dung + đúng tệp + đúng thread.

## Đã kiểm chứng — v1.4 (đợt 1+2, 2026-11-10 ~14:43–15:00 +07, bằng lệnh thật)

- `list-tools`: đúng **41 công cụ** (22 đọc + `zalo_send_text` + 11 tương tác/nhắc việc/poll + 7 tra cứu); `node --check` PASS cho cả 6 file `.mjs` (`server`, `store`, `guard`, `sanitize`, `interactions`, `lookup`); test đơn vị `bin/interactions.test.mjs` **23/23 PASS**; test đơn vị guard viết lại **13/13 PASS** (file test cũ 22/22 đã mất theo VM, không trích dẫn nữa).
- P1.1 `zalo_reply_context` live: DM Thanh Hiếu đúng 15 tin, `unrepliedCount: 1`, Tesst 3 tin, `groupName: "Tesst"`; kèm `sanitize_counts` (P1.2). P1.6 `zalo_get_waiting_threads` live: **59 thread đang chờ** (P0 10 / P1 35 / P2 14). P1.7 `zalo_get_response_stats` live 7 ngày, 83 thread: replyRate 0.176, median 0.6 phút, p90 13.3 phút. P2.5 `zalo_get_thread_memory` live: Tesst tìm thấy (2 dòng test từ migration).
- P1.2 che PII live: `0912345678` → `085*****99`, `a@b.com` → `a***@b.com`; đếm đúng `sanitize_counts`. Lưu ý: nhãn hệ thống dạng `[cuộc gọi]` bị escape thành `［cuộc gọi]` (ký tự `[` đầu dòng luôn bị escape chống injection) — chỉ khác hình thức, nội dung giữ nguyên.
- P1.3 lọc tin vặt (trong `poll-inbox.py`): test trên bản sao kho — **208 match, 14 tin vặt lọc đúng 14/14, 0 false positive**, 0 held; chạy file thật exit 0, 0 match, state không đổi. Hạn chế: `ok` trần trả lời câu hỏi của chủ cũng bị lọc — để đợt sau.
- P1.5 bù tên thành viên (chạy thật, có backup `.backup` WAL-safe + integrity ok): **users +55 (1.539→1.594), `group_members` +278 (0→278)**, chạy lại 0/0/0 (idempotent). Đề xuất chưa quyết: thêm cột `display_name` cho `group_members`.
- P2.3 `zalo_list_reminders` live: **DM chạy được** (trả 1 nhắc việc thật "Tầm 10h nhé", reminderId `216172782257221193`); **nhóm Tesst lỗi `ZcaApiError` phía Zalo** khi bảng nhắc việc trống — mẫu lặp lại 3 lần (trước khi tạo: lỗi; sau khi tạo 1 mục: liệt kê được; sau khi xoá: lỗi lại). `zalo_get_poll` với pollId không tồn tại (1) cũng lỗi `ZcaApiError` — chưa phân biệt được "poll không có" hay "method hỏng" vì cầu nối nuốt chi tiết lỗi; kiểm chứng live cần một poll thật.
- **Test live reminder + poll trên Tesst (user duyệt 15:15, chạy 15:15–15:17 +07):** tạo nhắc việc ✅ (id `1099036817`, tiêu đề đúng); liệt kê được 1 lần ✅ (id trong danh sách `72057595136964753` khác id lúc tạo — hai tầng id); xoá ✅ (trả `""`, không lỗi) nhưng kiểm chứng lại bằng liệt kê thì lỗi `ZcaApiError` (khớp mẫu "bảng trống thì lỗi", nhiều khả năng đã xoá xong nhưng chưa có bằng chứng trực tiếp). Tạo poll ✅ (poll_id `1178785733`); đọc lại ✅; bầu chọn A ✅ (1 phiếu, voters = UID chủ nhân). Poll ở lại trong nhóm (không có tool xoá).
- Guard kiểm chứng live sau wiring: gọi `zalo_send_text` tới nhóm chưa duyệt → từ chối `guard: group_not_allowed`, không gửi.
- **Kiểm chứng live trên nhóm Tesst (user duyệt nội dung 14:59, chạy 15:00–15:06 +07):**
  - P2.1 quote: GỬI ĐƯỢC, kiểm chứng trong kho (msg `8472688642965`, 14:59:56). **User xác nhận trên điện thoại 15:07: tin hiện đúng phần trích dẫn phía trên.**
  - P2.1 tag tên: GỬI ĐƯỢC sau khi sửa lỗi (msg `8472703131824`, 15:03:09, tag @Thanh Hiếu theo UID đã tra). Lần gửi đầu (15:00:08) và gửi lại (15:01:41) đều trả ack `{"sent": null}` nhưng tin KHÔNG tới Zalo — nguyên nhân là bug B1 bên dưới. Tin chẩn đoán gửi chữ thường cùng nội dung (không kèm `mention`) thì tới ngay (msg `8472699458828`, 15:02:21) — nhóm Tesst hiện có 3 tin test trong lượt này.
  - P2.2 typing: ack `null`, không lỗi. Reaction HEART lên tin quote test: ack `null`, không lỗi; bảng `reactions` trong kho chỉ ghi reaction nhận được nên không có dòng kiểm chứng — **user xác nhận trên điện thoại 15:07: tim hiện đúng trên tin.**
  - P2.2 pin: ghim rồi bỏ ghim ngay, cả hai đều trả `""`, không lỗi (sau khi sửa lỗi B2). Mute 1h rồi bật lại ngay, cả hai đều trả `""`, không lỗi.
  - P2.2 seen: test live XONG 15:17 +07 — đánh dấu đã đọc tin Thanh Hiếu gửi vào Tesst 15:14:25 (msg `8472754574610`, đủ 5 trường tin thô, msgType `webchat`): cầu nối trả ack `null`, không lỗi, không có `lastError` mới. Bằng chứng trong kho không có (seen là sự kiện gửi đi); kiểm chứng trực quan bằng avatar đã đọc dưới tin trên điện thoại.
  - P2.3 tạo reminder/poll thật, vote/get poll với poll thật: CHƯA làm, mỗi lần tạo cần duyệt riêng.
- **Bug tìm được trong lúc test live (đã sửa + kiểm chứng lại, 15:03–15:06 +07):**
  - B1 — đường tag tên làm mất nội dung: `resolveMention` trả `{msg, mentions}` nhưng `runSendTool` đọc `resolved.text` (= `undefined`) nên cầu nối nhận lệnh gửi không có text, Zalo lặng lẽ bỏ tin mà vẫn trả ack `null`. Sửa: `resolveMention` trả cả `text` lẫn `msg`; caller lấy `resolved.text ?? resolved.msg ?? text` và throw nếu text rỗng thay vì gửi tin không có nội dung. Unit test 23/23 PASS, gửi tag live sau sửa tới nơi.
  - B2 — ghim/tắt tiếng bị cầu nối chặn: `setPinnedConversations`/`setMute` thuộc nhóm `dangerous` trong `zalo-policy.js`, bắt buộc `auth.confirmed === true` (trả `confirmation_required` khi thiếu). Sửa: `bridgeCall` nhận thêm tuỳ chọn `confirmed`; hai tool `zalo_pin_conversation`/`zalo_set_mute` yêu cầu tham số `confirmed: true` trong schema (bắt buộc) và chỉ truyền cờ này khi user đã duyệt rõ việc đó. Unit test 23/23 PASS (đã cập nhật test pin/mute), test live ghim/bỏ ghim + tắt/bật tiếng đều chạy được.
- Trong lúc test, listener Zalo rớt mã 1006 một lần (~15:00, lần thứ 8 trong ngày 10/11) rồi tự nối lại trong tiến trình sau ~20 giây (health: `connected`, không cần khởi động lại tiến trình). Tin gửi đúng lúc rớt (tag test 15:00:08) không tới nơi — trùng với bug B1 nên không tách riêng được nguyên nhân; sau khi sửa B1 và listener đã nối lại, gửi tag lại tới nơi ngay.

## Công cụ được phép — v1.7 (22 đọc + 1 gửi chữ + 1 gửi thoại + 1 kết bạn + 11 tương tác/nhắc việc/poll + 3 tạo file/gửi media + 7 tra cứu + 1 KB + 2 cài đặt + 5 hàng chờ nháp)

- `zalo_search_kb` (P3.4, v1.7) — tìm trong KB Markdown BĐS Ecopark theo từ khóa (không phân biệt dấu/hoa-thường). Chỉ đọc file KB local, không gọi mạng. Trả `grounded: true` kèm đáp án mẫu + nguồn + trạng thái xác minh khi có mục khớp; `grounded: false` khi không mục nào khớp — khi đó phải trả lời "chưa có căn cứ", không tự bịa đáp án.
- `zalo_get_settings` (P3.9, v1.7) — đọc 2 toggle Auto AI chat + HITL (bảng `settings` trong kho). Chỉ đọc. Không truyền `key` thì trả cả 2; key chưa có trong kho thì trả giá trị mặc định an toàn (`auto_ai_chat=off`, `hitl=on`).
- `zalo_set_settings` (P3.9, v1.7) — đổi 2 toggle (chỉ chủ nhân). Chỉ nhận key `auto_ai_chat`/`hitl` + giá trị `on`/`off`. Ma trận: Auto OFF = chỉ soạn nháp chờ duyệt; Auto ON + HITL ON = tự soạn nháp, chờ duyệt từng tin; Auto ON + HITL OFF = tự gửi (chỉ danh mục an toàn Q10). Bật tổ hợp Auto ON + HITL OFF phải có hộp xác nhận ghi rõ kết quả P3.1 (tự trả lời an toàn chỉ 1,0% toàn kho / 8,4% DM).
- `zalo_create_pending_reply` (P3.3, v1.7) — tạo nháp chờ duyệt (trạng thái `pending`, tự hết hạn sau 24h). `draftText` 1–2000 ký tự; `category` mặc định `hold`.
- `zalo_list_pending_replies` (P3.3, v1.7) — liệt kê nháp trong hàng chờ, mặc định chỉ `pending`, cũ nhất trước (tối đa 100).
- `zalo_claim_pending_reply` (P3.3, v1.7) — claim 1 nháp để xử lý, chống 2 tiến trình gửi đôi (claim hết hiệu lực sau 10 phút).
- `zalo_decide_pending_reply` (P3.3, v1.7) — duyệt (`approved`) hoặc từ chối (`rejected`) 1 nháp; chỉ quyết được nháp `pending`.
- `zalo_expire_pending_replies` (P3.3, v1.7) — quét hàng chờ: nháp `pending` quá hạn 24h chuyển sang `expired`; trả số nháp vừa hết hạn.
- `zalo_get_status` — trạng thái + sức khoẻ sidecar (HTTP).
- `zalo_get_account_info` — hồ sơ tài khoản bot (cầu nối).
- `zalo_list_groups` — liệt kê nhóm (HTTP Control API).
- `zalo_get_history` — đọc lịch sử một hội thoại (cầu nối).
- `zalo_get_group_members` — xem thành viên nhóm (cầu nối).
- `zalo_find_user` — tìm người theo số điện thoại (cầu nối).
- `zalo_find_user_by_username` — tìm người theo username (cầu nối;
  đang lỗi phía Zalo 2/2 lần, xem trên).
- `zalo_get_user_info` — hồ sơ theo UID (cầu nối).
- `zalo_list_friends` — liệt kê bạn bè (cầu nối).
- `zalo_find_user_by_name` — tìm bạn theo tên, khớp cả tên gợi nhớ/alias (trường `name`, do chủ nhân đặt) và tên hiển thị trên Zalo (trường `zaloName`), không phân biệt dấu/hoa-thường, khớp một phần tên cũng được; trả về UID + cả hai tên + trường nào khớp (`alias`/`display`/`both`). Đọc qua HTTP Control API `/control/friends` (1 lần trả đủ 1.354 bạn), như `zalo_list_groups` đã làm. Chỉ đọc.
- `zalo_get_group_info` — thông tin live của một nhóm (cầu nối).
- `zalo_search_stickers` — tìm sticker theo từ khoá (cầu nối).
- `zalo_get_sticker_detail` — chi tiết sticker theo id (cầu nối).
- `zalo_get_history_range` — lịch sử theo khoảng thời gian (kho SQLite).
- `zalo_search_history` — tìm trong lịch sử một hội thoại (kho SQLite).
- `zalo_send_text` — **GỬI CHỮ, ĐÃ MỞ 08:25 09/11** (duyệt riêng của user; qua lệnh `send` của cầu nối; mỗi tin gửi thật vẫn cần duyệt đúng nội dung trước; qua lớp chặn guard.mjs). **P3.2 (v1.7): trước khi gửi phải đọc lịch sử đúng thread qua adapter trong 2 giờ qua, nếu không lỗi `guard: context_not_read`.** P2.1 (v1.4): thêm `mention` — tag theo UID đã tra bằng `zalo_find_user_by_name` (`{uid, name}` hoặc `{name, matches}`; tên trùng thì gửi không tag + cảnh báo, không đoán UID từ tên) và `quote` được chuẩn hoá đúng shape zca-js (thiếu id thì gửi không quote). Lưu ý: cầu nối tự dò `@Tên` trong text qua danh bạ thành viên nhóm nên tag chỉ tô sáng khi tên có trong danh bạ của cầu.
- `zalo_send_friend_request` — **GỬI LỜI MỜI KẾT BẠN, ĐÃ MỞ 11/11/2026** (duyệt riêng của user: gửi cho Chúc Nguyễn; qua `invoke sendFriendRequest`, cầu nối chỉ chạy khi `ZALO_FRIEND_TOOLS=true` trong `.env` sidecar — đã bật 11/11; qua guard như gửi chữ, UID phải tra trước bằng `zalo_find_user_by_name`, không đoán UID từ tên; mỗi lời mời thật vẫn cần duyệt đúng nội dung trước).
- `zalo_send_voice` — **GỬI THOẠI, ĐÃ MỞ 11/11/2026** (user duyệt mở cả 4 tool còn lại; qua `invoke sendVoice`, `voiceUrl` phải là link http/https công khai tới file .aac — xem V10; mỗi tin gửi thật vẫn cần duyệt đúng nội dung trước; qua guard).
- `zalo_make_file` — **TẠO FILE + GỬI, ĐÃ MỞ 11/11/2026** (user duyệt mở cả 4 tool còn lại; dùng `file_maker.py` của repo gốc qua `bin/make_file.py`; docx/pptx/xlsx/pdf/md — pptx chạy được sau khi cài `python-pptx` 11/11; giới hạn: tiêu đề ≤200 ký tự, nội dung ≤30000 ký tự; mỗi lần gửi tệp thật vẫn cần duyệt đúng nội dung trước; qua guard).
- `zalo_pdf` — **XỬ LÝ PDF + GỬI, ĐÃ MỞ 11/11/2026** (user duyệt mở cả 4 tool còn lại; dùng `pdf_tools.py` qua `bin/pdf_tool.py`; chỉ nhận tệp PDF trong `~/workspace`; chạy được sau khi cài `pymupdf` + `pdf2docx` 11/11; mỗi lần gửi tệp thật vẫn cần duyệt đúng nội dung trước; qua guard).
- `zalo_media` — **GỬI ẢNH/VIDEO ĐÃ CÓ SẴN, ĐÃ MỞ 11/11/2026** (user duyệt mở cả 4 tool còn lại; **ĐỔI NGHĨA so với bản gốc**: gửi file ảnh/video đã có trong `~/workspace` qua `invoke sendMessage` kèm attachments — adapter KHÔNG tự vẽ/tạo ảnh/video AI vì bản gốc dùng provider của Hermes, không có ở đây; file tạo bằng công cụ media của Muse ở tầng chat rồi gửi qua đây; chỉ nhận đuôi ảnh/video: jpg/jpeg/png/gif/webp/bmp/heic/mp4/mov/m4v/avi/mkv/webm; mỗi lần gửi thật vẫn cần duyệt đúng tệp + nội dung trước; qua guard).
- `zalo_send_file` — **GỬI FILE/ẢNH BẤT KỲ ĐÃ CÓ SẴN, MỚI v1.9 (08/12/2026)** (1 tool thay vì tách 2: zca-js xử lý ảnh/file chung một đường attachments; nhận đường dẫn tuyệt đối trong `~/workspace` hoặc `/tmp`, mọi đuôi — docx/pdf/xlsx/zip...; caption gửi kèm trong cùng 1 lệnh `sendMessage`; chặn `.env`, `session.json`, `*.sqlite`, `~/.ssh`, credentials, `*.pem`/`*.key`, giải symlink rồi kiểm lại; giới hạn của adapter: ảnh 20 MB, file/video 100 MB — CHƯA XÁC MINH giới hạn thật của Zalo. **CONG TẮC `send_file` (mặc định TẮT):** chỉ gửi được khi công tắc BẬT; TẮT thì chặn cả 4 tool gửi file — xem guides/10. Qua guard + P3.2. Thu hồi gặp cùng giới hạn như tin chữ: lệnh `send` không trả `msgId`, cần user cung cấp `msgId` + `cliMsgId` từ lịch sử).
- `zalo_reply_context` (P1.1, v1.4) — ngữ cảnh trả lời của một thread: N tin gần nhất + số tin chưa trả lời + tin chưa trả lời; tên người gửi lấy từ bảng `users` (alias + display name). Text đã qua che PII (P1.2) + trả `sanitize_counts`.
- `zalo_check_draft_repetition` (P1.4, v1.4) — chấm điểm trùng lặp của một bản nháp với tin đã gửi gần đây (điểm 0–1, ngưỡng 0.6).
- `zalo_get_waiting_threads` (P1.6, v1.4) — danh sách thread đang chờ trả lời, phân tầng P0 (≥24h) / P1 (≥6h) / P2 (<6h) kèm `waiting_hours`.
- `zalo_get_response_stats` (P1.7, v1.4) — thống kê tốc độ trả lời (reply rate, median, p90, tỉ lệ trả lời trong 5/60 phút).
- `zalo_render_quick_message` (P2.4, v1.4) — dựng tin nhanh có biến (tên, giờ, địa điểm…) từ mẫu, không gửi.
- `zalo_get_thread_memory` (P2.5, v1.4) — đọc bộ nhớ thread (việc đang mở, xưng hô, mục tiêu) từ bảng `thread_memory`.
- `zalo_update_thread_memory` (P2.5, v1.4) — cập nhật bộ nhớ thread bằng trích tín hiệu rule-based từ 30 tin gần nhất; chỉ ghi bảng `thread_memory`, không chạm bảng tin.
- `zalo_send_typing` (P2.2, v1.4) — báo "đang nhập" vào một thread (lệnh `typing` của cầu nối). Qua guard.
- `zalo_send_seen` (P2.2, v1.4) — đánh dấu đã đọc (lệnh `seen` → `sendSeenEvent`). `message` BẮT BUỘC là đối tượng tin thô (đủ `msgId, cliMsgId, uidFrom, idTo, msgType`) hoặc mảng tối đa 50 tin cùng 1 thread — chỉ có msgId thì không đủ. Qua guard.
- `zalo_add_reaction` (P2.2, v1.4) — thả cảm xúc vào một tin (lệnh `reaction`); `icon` là tên enum (HEART, LIKE, HAHA, WOW, CRY, OK, THANKS…) hoặc giá trị icon thô (`/-heart`); `cliMsgId` bỏ trống thì lấy theo `msgId`. Qua guard.
- `zalo_pin_conversation` (P2.2, v1.4) — ghim / bỏ ghim một hội thoại (`invoke setPinnedConversations`). Qua guard. **Yêu cầu `confirmed: true`** (bắt buộc trong schema): cầu nối xếp thao tác này là `dangerous`, thiếu cờ xác nhận sẽ trả `confirmation_required`.
- `zalo_set_mute` (P2.2, v1.4) — tắt / bật tiếng một hội thoại (`invoke setMute`); `duration` là số giây, `-1`, hoặc `"1h"` / `"4h"` / `"forever"` / `"until8AM"`; bỏ trống thì tắt vĩnh viễn. Qua guard. **Yêu cầu `confirmed: true`** (bắt buộc trong schema) như ghim — thiếu sẽ bị cầu nối chặn `confirmation_required`.
- `zalo_create_reminder` (P2.3, v1.4) — tạo nhắc việc Zalo trong một thread (`invoke createReminder`); `startTime` epoch mili-giây, `repeat` 0=None / 1=Daily / 2=Weekly / 3=Monthly. Tạo thật hiện với người khác nên mỗi lần tạo cần duyệt riêng. Qua guard.
- `zalo_list_reminders` (P2.3, v1.4) — liệt kê nhắc việc của một thread (`invoke getListReminder`). Chỉ đọc nhưng vẫn qua guard (tiêu 1 token nhịp gửi). DM đã kiểm chứng live; nhóm Tesst đang lỗi `ZcaApiError` phía Zalo (xem trên).
- `zalo_remove_reminder` (P2.3, v1.4) — xoá một nhắc việc (`invoke removeReminder`). Qua guard.
- `zalo_create_poll` (P2.3, v1.4) — tạo thăm dò trong một NHÓM (`invoke createPoll`); cần ít nhất 2 lựa chọn; `expiredTime` mili-giây, 0 = không hết hạn. Poll hiện với cả nhóm nên mỗi lần tạo cần duyệt riêng. Qua guard.
- `zalo_vote_poll` (P2.3, v1.4) — bầu chọn trong một poll (`invoke votePoll`); mảng rỗng = bỏ vote. Cần thêm `threadId`/`threadType` của nhóm chỉ để guard (không chuyển xuống zca-js). Qua guard.
- `zalo_get_poll` (P2.3, v1.4) — xem chi tiết một poll (`invoke getPollDetail`). Chỉ đọc nhưng vẫn qua guard; `threadId`/`threadType` chỉ để guard. Chưa kiểm chứng live với poll thật.
- `zalo_web_search` — tìm kiếm web công khai (Bing trước, DDG lite dự phòng; không khoá). Chỉ đọc.
- `zalo_web_read` — đọc nội dung văn bản của tối đa 5 trang web công khai (chặn localhost/IP nội bộ). Chỉ đọc.
- `zalo_academic_search` — tìm bài báo, tìm PDF mở, đọc toàn văn PMC, tra tạp chí DOAJ, tạo trích dẫn (PubMed, Crossref, OpenAlex, arXiv, Europe PMC, CORE; không khoá). Chỉ đọc.
- `zalo_weather` — thời tiết hiện tại + dự báo (Open-Meteo, không khoá). Chỉ đọc.
- `zalo_exchange_rate` — quy đổi tiền tệ (Frankfurter, Currency-api; không khoá). Chỉ đọc.
- `zalo_dictionary` — tra từ điển (Free Dictionary, Wiktionary; không khoá). Chỉ đọc.
- `zalo_species` — tra loài sinh vật (iNaturalist + GBIF; không khoá). Chỉ đọc.

## Công cụ tạo file — ĐÃ MỞ HẾT 11/11/2026 (v1.6)

- `zalo_make_file` — dựng tệp docx/pptx/xlsx/pdf/md từ nội dung bot soạn rồi gửi (dùng `file_maker.py` của repo gốc qua `bin/make_file.py`). Đã kiểm chứng wrapper thật: md/docx/xlsx/pdf chạy được từ trước; pptx chạy được sau khi cài `python-pptx` (11/11).
- `zalo_pdf` — chuyển PDF sang Word, gộp/tách trang PDF rồi gửi (dùng `pdf_tools.py` qua `bin/pdf_tool.py`; chỉ nhận tệp trong `~/workspace`). Chạy được sau khi cài `pymupdf` + `pdf2docx` (11/11); đã kiểm chứng chuyển PDF→Word thật.
- `zalo_media` — **đổi nghĩa so với bản gốc**: gửi file ảnh/video đã có sẵn trong `~/workspace` (tạo bằng công cụ media của Muse ở tầng chat). Adapter không tự vẽ/tạo ảnh/video AI (bản gốc dùng provider ảnh/video của Hermes, không có ở đây).
- `zalo_send_file` — gửi 1 file bất kỳ đã có sẵn trong `~/workspace`/`/tmp` (ảnh, video, docx/pdf/xlsx/zip...), kèm caption; xem mục `zalo_send_file` ở trên + guides/10. Từ v1.9, cả 4 tool gửi file đều bị chặn khi công tắc `send_file` đang TẮT (mặc định).
- Cả 3 đều đã đăng ký trong `TOOLS` + `runTool` + allowlist `client.py`; `SEND_TOOLS_DISABLED`/`FILE_TOOLS_DISABLED` hiện rỗng. Mở công cụ không phải là chạy nó: mọi lần gửi tệp đều qua lớp chặn guard.mjs trước; gửi qua cầu nối `invoke sendMessage` kèm đính kèm (lệnh `send` của cầu chỉ gửi chữ). Tệp tạo trong thư mục tạm rồi xoá sau khi gửi xong; nếu cầu nối hết giờ chờ mà chưa xác nhận thì GIỮ thư mục tạm lại và báo "chưa xác nhận — đừng làm lại" (chỉ khi đã gọi cầu nối; lỗi tham số thì xoá thư mục tạm luôn).

## Lớp chặn gửi (P1, file 13 §A12)

Vì cầu nối tin auth do client tự khai và `ZALO_DM_POLICY=owner-only`
hiện không được thực thi ở đâu trong stack đang chạy (lớp chặn DM thứ
hai tắt vì không có `permissions.json`), adapter tự kiểm tra TRƯỚC
mọi lệnh gửi (xem `bin/guard.mjs`):

- Chỉ chủ nhân (UID trong `ZALO_ALLOWED_USERS`) được gửi.
- Nhóm: chỉ nhóm trong danh sách cho phép gửi — mặc định chỉ nhóm
  Tesst; đổi bằng `ZALO_SEND_GROUP_ALLOWLIST` (dạng "id1,id2").
- Nhắn riêng: bot là tài khoản cá nhân của chính chủ nhân nên mọi DM
  đều là hội thoại riêng của chủ — qua kiểm tra thread, nhưng vẫn qua
  nhịp + chống nhắn dồn, và mọi tin gửi thật vẫn cần duyệt đúng nội
  dung trước. Siết thêm bằng `ZALO_SEND_DM_ALLOWLIST` (khi đặt thì
  chỉ DM trong danh sách mới được gửi).
- Nhịp: token bucket 5 burst, nạp 1 token mỗi 3 giây (20 tin/phút,
  khớp cầu nối). Chống nhắn dồn: ≥6 lần gửi trong 15 giây → im 90
  giây (khớp `ZALO_FLOOD_*` + poll-inbox.py).
- Lớp chặn đã kiểm chứng bằng test đơn vị viết lại 13/13 PASS (10/11/2026, file test cũ 22/22 đã mất theo VM — không trích dẫn nữa).

## Gửi — `zalo_send_text` ĐÃ MỞ (v1.1), `zalo_send_voice` ĐÃ MỞ (v1.6, 11/11/2026)

- `zalo_send_text` đã thêm vào `TOOLS` (server) + `ALLOWED_TOOLS`
  (client) sau khi user duyệt riêng 08:25 09/11. `tools/list` trả 54
  công cụ (v1.7). Mở công cụ không phải là chạy nó: mỗi tin gửi thật vẫn cần
  duyệt đúng nội dung trước, và lớp chặn (guard) vẫn kiểm tra trước
  mỗi lần gửi. Đã kiểm chứng lớp chặn sau khi mở: gọi tới nhóm chưa
  duyệt → từ chối `guard: group_not_allowed`, không gửi tin nào
  (audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin).
- `zalo_send_voice` đã mở 11/11/2026 (user duyệt mở cả 4 tool còn lại):
  thêm tên vào `TOOLS` + case `runSendTool` + `ALLOWED_TOOLS`. `voiceUrl`
  phải là link http/https công khai tới file .aac. Chưa gửi thử thật lần
  nào — mỗi tin thoại thật vẫn cần duyệt riêng đúng nội dung + đúng link.
- Lưu ý: lệnh `send` của cầu nối trả ack ok nhưng KHÔNG trả msgId —
  muốn thu hồi tin đã gửi phải lấy msgId từ nơi khác (xem file 14).

## Vẫn nằm ngoài adapter này

- Mọi công cụ gửi khác: sticker/link/file đính kèm, chuyển tiếp,
  thu hồi (`undo`), khóa poll, đổi tên nhóm, thêm/bớt thành viên, tạo
  nhóm, và lệnh `invoke` chung — đều chưa mở. `typing`/`reaction`/
  `seen` đã mở ở v1.4 (P2.2) qua lệnh cầu riêng, xem mục công cụ.
- Đọc kho SQLite trực tiếp (v1.4): các tool đọc mới (`zalo_reply_context`,
  `zalo_get_waiting_threads`, `zalo_get_response_stats`, `zalo_get_thread_memory`)
  đọc `data/zalo.sqlite` qua `bin/store.mjs` ở chế độ chỉ đọc
  (`file:...?mode=ro` qua sqlite3 CLI); chỉ `zalo_update_thread_memory`
  ghi — duy nhất vào bảng `thread_memory` (migration P2.5, đã backup kho
  trước khi chạy). Adapter không đọc/ghi `.env`, session hay log của sidecar.
- Tin nhắn Zalo mới về qua cầu nối (`message` frames): server v1
  vẫn chỉ đếm, chưa đưa vào công cụ nào — chiều tin về là cron
  poll (Phase 5).
- Lịch sử chỉ có tin đã lưu trong kho SQLite: `getGroupChatHistory`
  live lỗi phía Zalo nên không dùng; `history_range` /
  `history_search` đọc kho đã mở ở v1.

## Ghi chú và giới hạn

- **Listener Zalo đã sửa xong** (01:42 09/11, bằng proxy-preload
  cho `*.zalo.me`/`*.zadn.vn`): `connected`, ổn định từ đó; sidecar
  khởi động lại 06:21 và 07:13 (VM thay mới / sidecar dừng) đều tự
  đăng nhập lại từ phiên cũ, không cần quét QR lại. Kho tin ~90 tin
  lúc đo v1.
- Connector này cho Muse đường gọi bằng dòng lệnh (chạy qua
  `muse.exec`). Thêm nó chưa tạo công cụ mới cho model và chưa
  chạy daemon nào. Nối connector vào Muse app là bước riêng
  (chưa làm).
- Sidecar chạy bằng tay (`node server.js`), không tự chạy lại sau
  khi máy khởi động lại. Adapter không khởi động sidecar: cầu nối
  đóng thì lệnh lỗi rõ ràng, không tự sửa.
- Token và UID không nằm trong bất cứ file nào của connector này:
  chỉ đọc từ `.env` của repo lúc chạy. Không commit `.env`,
  `data/`, `logs/`, `node_modules/`.
