> LƯU TRỮ — tài liệu connector adapter phiên bản v1.3 (viết 09/11/2026),
> lấy từ `docs-museai/` trong repo sidecar. Đã LỖI THỜI: mô tả 15 công cụ
> đọc + 1 gửi. Tài liệu connector hiện hành là `adapter/CONNECTOR.md`
> (v1.7, 54 công cụ). Giữ file này lại để đối chiếu lịch sử, không dùng
> làm tài liệu vận hành.

# Zalo Sidecar (custom.zalo-sidecar)

Adapter nối Muse với sidecar Zalo 2anh đang chạy trên máy này. v1.3:
15 công cụ đọc (thêm `zalo_find_user_by_name` 09/11 — tìm bạn theo tên,
khớp cả alias lẫn tên hiển thị) + 1 công cụ gửi chữ (`zalo_send_text`, đã duyệt mở
riêng 08:25 09/11) + 7 công cụ tra cứu công khai (P2). `zalo_send_voice`
và 3 công cụ tạo file (`zalo_make_file`, `zalo_pdf`, `zalo_media`) vẫn
TẮT, chưa duyệt. Không có tài khoản mới, không API key, không OAuth:
token cầu nối đọc từ `.env` của repo sidecar lúc chạy, chỉ nằm trong
tiến trình server, không bao giờ ghi ra file hay log.

Mở công cụ gửi không phải là chạy nó: mỗi tin gửi thật vẫn cần duyệt
đúng nội dung trước, và lớp chặn gửi (`bin/guard.mjs`) kiểm tra trước
mỗi lần gửi: chỉ chủ nhân được gửi, nhóm chỉ nhóm trong danh sách cho
phép (mặc định chỉ nhóm Tesst), nhịp 5 burst → 20 tin/phút, chống
nhắn dồn 6 tin/15 giây → im 90 giây.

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

## Công cụ được phép — v1.3 (15 đọc + 1 gửi chữ + 7 tra cứu)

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
- `zalo_send_text` — **GỬI CHỮ, ĐÃ MỞ 08:25 09/11** (duyệt riêng của user; qua lệnh `send` của cầu nối; mỗi tin gửi thật vẫn cần duyệt đúng nội dung trước; qua lớp chặn guard.mjs). `zalo_send_voice` vẫn TẮT, chưa duyệt.
- `zalo_web_search` — tìm kiếm web công khai (Bing trước, DDG lite dự phòng; không khoá). Chỉ đọc.
- `zalo_web_read` — đọc nội dung văn bản của tối đa 5 trang web công khai (chặn localhost/IP nội bộ). Chỉ đọc.
- `zalo_academic_search` — tìm bài báo, tìm PDF mở, đọc toàn văn PMC, tra tạp chí DOAJ, tạo trích dẫn (PubMed, Crossref, OpenAlex, arXiv, Europe PMC, CORE; không khoá). Chỉ đọc.
- `zalo_weather` — thời tiết hiện tại + dự báo (Open-Meteo, không khoá). Chỉ đọc.
- `zalo_exchange_rate` — quy đổi tiền tệ (Frankfurter, Currency-api; không khoá). Chỉ đọc.
- `zalo_dictionary` — tra từ điển (Free Dictionary, Wiktionary; không khoá). Chỉ đọc.
- `zalo_species` — tra loài sinh vật (iNaturalist + GBIF; không khoá). Chỉ đọc.

## Công cụ tạo file — ĐANG TẮT (P2, chờ duyệt riêng từng cái)

- `zalo_make_file` — dựng tệp docx/pptx/xlsx/pdf/md từ nội dung bot soạn rồi gửi (dùng `file_maker.py` của repo gốc qua `bin/make_file.py`). Đã thử tạo thật ra /tmp: md/docx/xlsx/pdf chạy được; pptx thiếu `python-pptx` (cần cài trước khi mở).
- `zalo_pdf` — chuyển PDF sang Word, gộp/tách trang PDF rồi gửi (dùng `pdf_tools.py` qua `bin/pdf_tool.py`; chỉ nhận tệp trong `~/workspace`). Chưa chạy được: thiếu `pymupdf` + `pdf2docx` (cần cài trước khi mở).
- `zalo_media` — vẽ ảnh AI / tạo video AI rồi gửi. **Không có code chạy được trong adapter** (bản gốc dùng provider ảnh/video của Hermes); muốn ảnh/video thì tạo bằng công cụ media của Muse ở tầng chat rồi gửi tệp qua đường gửi tệp.
- Cả 3 đều đã viết sẵn trong `FILE_TOOLS_DISABLED` + `runFileTool` (chưa được gọi từ đâu): `tools/list` không trả chúng, `tools/call` từ chối, `client.py` cũng chặn tên ngoài allowlist. Mở cái nào cần duyệt riêng đúng tên công cụ. Mọi lần gửi tệp đều qua lớp chặn guard.mjs trước; gửi qua cầu nối `invoke sendMessage` kèm đính kèm (lệnh `send` của cầu chỉ gửi chữ).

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
- Lớp chặn đã kiểm chứng bằng test đơn vị 22/22 (không gọi Zalo).

## Gửi — `zalo_send_text` ĐÃ MỞ (v1.1), `zalo_send_voice` vẫn TẮT

- `zalo_send_text` đã thêm vào `TOOLS` (server) + `ALLOWED_TOOLS`
  (client) sau khi user duyệt riêng 08:25 09/11. `tools/list` trả 15
  công cụ. Mở công cụ không phải là chạy nó: mỗi tin gửi thật vẫn cần
  duyệt đúng nội dung trước, và lớp chặn (guard) vẫn kiểm tra trước
  mỗi lần gửi. Đã kiểm chứng lớp chặn sau khi mở: gọi tới nhóm chưa
  duyệt → từ chối `guard: group_not_allowed`, không gửi tin nào
  (audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin).
- `zalo_send_voice` vẫn trong `SEND_TOOLS_DISABLED` + không có trong
  allowlist client: `tools/list` không trả nó, `tools/call` từ chối.
  Mở nó cần duyệt riêng đúng tên công cụ + đúng nhiệm vụ, rồi mới thêm
  tên vào `TOOLS` (server) + `ALLOWED_TOOLS` (client).
- Lưu ý: lệnh `send` của cầu nối trả ack ok nhưng KHÔNG trả msgId —
  muốn thu hồi tin đã gửi phải lấy msgId từ nơi khác (xem file 14).

## Vẫn nằm ngoài adapter này

- Mọi công cụ gửi khác: sticker/link/file đính kèm, chuyển tiếp,
  thu hồi (`undo`), `typing`/`reaction`/`seen` (3 hàm này không gọi
  được qua `invoke` — phải dùng lệnh cầu riêng `typing`/`reaction`/
  `seen`), và lệnh `invoke` chung — đều chưa mở.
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
