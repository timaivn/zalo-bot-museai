# File 15 — Trả lời trong phạm vi hẹp P2, bước 2a (duyệt tay)

**Ngày làm:** 09/11/2026, khoảng 10:08–10:40 +07
**Theo:** file 12 §B P2 (kế hoạch đã duyệt 07:38) + file 13 §A1 (độ trễ), §A10 (giới hạn thoại)
**Trạng thái:** XONG bước 2a (duyệt tay). Bước 2b (tự động trả lời) **KHÔNG LÀM** — chưa duyệt, không viết code tự trả lời, không sửa cron để tự gửi.

> Tiếng Việt đơn giản, viết cho người không biết code. Mọi con số dưới đây đều đo bằng lệnh thật, kèm giờ đo. Không có tin Zalo nào được gửi trong lúc làm P2 (chứng minh ở §3.4).

---

## 1. Tóm tắt một dòng

Adapter Zalo (`custom.zalo-sidecar`) từ **15 công cụ lên 22 công cụ**: thêm **7 công cụ tra cứu công khai** để bot trả lời có nội dung (tìm web, đọc trang, bài báo, thời tiết, tỷ giá, từ điển, loài); quy trình trả lời duyệt tay (poll → soạn → user duyệt đúng nội dung → gửi qua `zalo_send_text`) đã ghi thành chuẩn ở file 09 §6; **3 công cụ tạo file đã viết sẵn nhưng ĐANG TẮT**, chờ duyệt riêng từng cái.

---

## 2. Đã làm gì

### 2.1. Quy trình trả lời duyệt tay — bước 2a (file 09 §6)

Đã đưa việc làm tay với Gia Bảo (06:59) và Thanh Hiếu (07:17–07:21) thành quy trình chuẩn 5 bước: cron poll báo tin về → Muse đọc ngữ cảnh + tra cứu → Muse soạn câu trả lời → user duyệt đúng nội dung → Muse gửi qua adapter `zalo_send_text` (đã mở 08:25), qua lớp chặn. Phạm vi: chỉ trả lời khi được tag trong nhóm Tesst hoặc DM tới chủ nhân; không trả lời tin của chính chủ nhân, không trả lời trong nhóm chưa duyệt, không trả lời tin nhắn dồn (6 tin/15 giây → chỉ chuyển tin đầu, im 90 giây).

Hai giới hạn phải nói rõ với người hỏi (theo file 13):
- **Độ trễ tối thiểu ~2 phút** (chu kỳ poll) + thời gian user duyệt — không có đường đẩy gần-thời-gian-thực (§A1). Đừng hứa trả lời ngay.
- **Mặc định trả lời bằng chữ.** Thoại chỉ khi user bật riêng từng lần; câu thoại tối đa ~30 giây/lần (§A10); giọng native chính + Piper dự phòng; file `.aac`; link công khai hết hạn sau ~1 ngày, chưa có kho lưu lâu dài.

**Thân cron poll KHÔNG cần sửa cho 2a** (đã đọc định nghĩa cron `zalo-inbox-poll`: poll chỉ báo, việc soạn/gửi diễn ra trong chat với user). Có 1 câu trong thân cron đã cũ — "adapter cố ý không có công cụ gửi" (nay `zalo_send_text` đã mở 08:25) — đề xuất sửa câu đó, **CHƯA ÁP DỤNG, chờ duyệt riêng** (xem §5).

### 2.2. 7 công cụ tra cứu công khai — đã thêm, đã kiểm chứng

Bản gốc dùng Hermes core cho `web_search`/`web_read` (`_core("web_search")`, `_core("web_extract")`) — hai hàm đó KHÔNG có trong adapter, nên cài lại bằng đường trực tiếp. Các công cụ còn lại dùng cùng endpoint công khai không khoá như module `academic.py` / `open_data.py` của bản gốc. Code mới ở `bin/lookup.mjs` (gọi thẳng bằng `fetch` của Node; Node dùng proxy của máy qua `NODE_USE_ENV_PROXY=1`).

| Công cụ | Đường cài đặt trong adapter | Nguồn (công khai, không khoá) | Kiểm chứng 09/11 (~10:15–10:25) |
|---|---|---|---|
| `zalo_web_search` | Bóc HTML kết quả Bing trước, dự phòng DuckDuckGo lite | Bing (bing.com) / DDG lite | **Chạy đúng sau khi sửa** — "python programming language" ra đúng 3 kết quả (Python.org, Wikipedia…) kèm link thật + đoạn trích. Xem §4 về đường vòng đã thử |
| `zalo_web_read` | Fetch thẳng URL công khai + bóc chữ; chặn localhost/IP nội bộ; tài liệu Google đổi sang đường /export | Trang web bất kỳ (http/https công cộng) | **Đúng** — đọc `example.com` ra đúng nội dung "Example Domain…" |
| `zalo_academic_search` | Gọi thẳng API công khai (PubMed, Crossref, OpenAlex, arXiv, Europe PMC, CORE, DOAJ, doi.org) | NCBI E-utilities, api.crossref.org, api.openalex.org, export.arxiv.org, ebi.ac.uk/europepmc, api.core.ac.uk, doaj.org | **Đúng** — tìm PubMed "vitamin D supplementation" ra 2 bài (BMJ 2019, PMID 31405892…) kèm tóm tắt |
| `zalo_weather` | Open-Meteo geocoding + forecast, giờ Việt Nam | geocoding-api.open-meteo.com, api.open-meteo.com | **Đúng** — Hà Nội lúc 10:00: 18,2°C, mưa phùn nhẹ, ẩm 79%, gió 22,6 km/h; dự báo 2 ngày |
| `zalo_exchange_rate` | Frankfurter trước, Currency-api dự phòng | api.frankfurter.dev, currency-api (jsdelivr/pages.dev) | **Đúng** — 1 USD = 25.592,21 VND (ngày 08/11, nguồn Currency-api vì Frankfurter không có VND) |
| `zalo_dictionary` | Free Dictionary (tiếng Anh), Wiktionary (thứ tiếng khác) | dictionaryapi.dev, en.wiktionary.org | **Đúng** — "hello": phiên âm /həˈləʊ/, nghĩa danh từ + động từ, có link phát âm |
| `zalo_species` | iNaturalist + GBIF (phân loại là phần thêm) | api.inaturalist.org, api.gbif.org | **Đúng** — "Nelumbo nucifera": Sacred Lotus, 13.308 lượt quan sát, có ảnh + link Wikipedia |

Ghi chú về `zalo_academic_search`: khoá CORE/OpenAlex là tuỳ chọn (đọc từ biến môi trường `CORE_API_KEY` / `OPENALEX_API_KEY` nếu có); không khoá vẫn chạy. NCBI giữ nhịp 0,4 giây giữa các lần gọi như bản gốc (không khoá chỉ cho ~3 yêu cầu/giây).

### 2.3. 3 công cụ tạo file — đã viết sẵn, ĐANG TẮT, chờ duyệt riêng

Theo đúng mẫu P1 (code sẵn trong `FILE_TOOLS_DISABLED` + hàm `runFileTool`, không đăng ký vào `TOOLS`, `tools/call` từ chối, `client.py` cũng chặn tên ngoài allowlist). Muốn mở cái nào thì duyệt riêng từng cái, giống như đã làm với `zalo_send_text`.

| Công cụ | Code chuẩn bị sẵn làm gì | Trạng thái thư viện trên VM (đo 09/11) |
|---|---|---|
| `zalo_make_file` | Gọi `file_maker.py` của repo gốc qua wrapper `bin/make_file.py` (docx/pptx/xlsx/pdf/md; tiêu đề ≤200 ký tự, nội dung ≤30.000 ký tự), rồi gửi tệp qua cầu nối `invoke sendMessage` kèm đính kèm | **Chạy được 4/5 định dạng:** md, docx, xlsx, pdf đã thử tạo thật ra /tmp (docx 37.402 byte, pdf 12.258 byte, xlsx 5.267 byte). **pptx chưa chạy được** — thiếu `python-pptx` |
| `zalo_pdf` | Gọi `pdf_tools.py` của repo gốc qua wrapper `bin/pdf_tool.py` (to_word/merge/split; chỉ nhận tệp PDF trong `~/workspace`) | **Chưa chạy được** — thiếu `pymupdf` và `pdf2docx`; wrapper báo lỗi rõ tên thư viện thiếu ("máy chủ chưa cài thư viện xử lý PDF (pymupdf, pdf2docx)") |
| `zalo_media` | **Không có code chạy được trong adapter.** Bản gốc dùng `agent.image_gen_provider` / `video_gen_provider` của Hermes — không có ở đây. Chỉ có định nghĩa + lỗi nói rõ đường thay thế | Chưa làm được — muốn ảnh/video thì tạo bằng công cụ media của Muse ở tầng chat rồi gửi tệp qua đường gửi tệp |

Đường gửi tệp đã xác minh bằng đọc code (không gửi thử): lệnh `send` của cầu chỉ gửi chữ, không có đính kèm — nên `runFileTool` gửi qua cầu nối `invoke sendMessage` kèm `attachments` (đường bản gốc dùng; cầu nối cho phép + ghi audit, xem `hermes-bridge.js:1278`). Control API `/control/send-file` KHÔNG dùng được trên máy này (`outboxDir` null vì không có `HERMES_HOME`). Tệp tạo trong thư mục tạm rồi xoá sau khi gửi xong (như bản gốc); nếu cầu nối hết giờ chờ mà chưa xác nhận thì giữ thư mục tạm lại và báo "chưa xác nhận — đừng làm lại".

Mọi lần gửi tệp đều qua lớp chặn `guard.mjs` TRƯỚC mọi thứ khác (chỉ chủ nhân, chỉ nhóm trong allowlist, nhịp + chống dồn).

### 2.4. Cron poll — không sửa

Đã đọc định nghĩa cron `zalo-inbox-poll` (mỗi 2 phút, `goal:zalo-connection-maintenance`): thân cron chỉ quy định việc báo tin về chat; việc soạn/gửi diễn ra trong chat với user nên 2a không cần đổi thân cron. Đề xuất sửa 1 câu đã cũ trong thân cron — xem §5.

---

## 3. Kiểm chứng

### 3.1. Công cụ tra cứu mới (7/7 chạy đúng sau khi sửa `zalo_web_search`)

Giờ đo ~10:15–10:30 09/11, mỗi công cụ một lần gọi thật qua `client.py call-tool` (xem bảng ở §2.2). Riêng `zalo_web_search` lần đầu ra 0 kết quả vì bóc DuckDuckGo lite (xem §4), đã sửa sang Bing + giải mã link chuyển hướng rồi gọi lại — ra đúng 3 kết quả.

### 3.2. Công cụ tạo file đang tắt (3/3 bị chặn đúng)

`client.py` từ chối cả 3 tên ngay (exit 2, chưa nối server). `zalo_send_voice` cũng vẫn bị từ chối (exit 2).

### 3.3. 15 công cụ cũ kiểm chứng lại sau khi sửa (15/15 vẫn hoạt động)

Giờ đo ~10:30 09/11, gọi lại từng cái bằng lệnh thật:
- `zalo_get_status` (logged-in, listener connected), `zalo_get_account_info`, `zalo_list_groups` (609 nhóm), `zalo_get_history` (Tesst, đúng 2 tin kiểm thử), `zalo_get_group_members` (Tesst, 3 người), `zalo_get_user_info`, `zalo_list_friends` (count 2), `zalo_get_group_info` (Tesst), `zalo_search_stickers` ("ok", 2 cái), `zalo_get_sticker_detail` (id 20695, đủ chi tiết), `zalo_get_history_range` (Tesst, 2 tin), `zalo_search_history` (Tesst, "kiểm thử", đúng 1 tin) — đều trả đúng.
- `zalo_find_user_by_username` vẫn lỗi phía Zalo như ở P1 (đúng hành vi đã biết, không phải lỗi mới).
- `zalo_send_text` vẫn qua lớp chặn: gọi tới nhóm chưa duyệt → từ chối `guard: group_not_allowed`, không gửi.
- `zalo_find_user` không gọi lại live lần này (cần số điện thoại thật; code của nó không đụng tới trong P2, đã kiểm chứng ở P1).

`list-tools` trả đúng **22 công cụ** (14 đọc + gửi chữ + 7 tra cứu), không có công cụ tạo file nào, không có `zalo_send_voice`. Cú pháp `node --check` (server + lookup + guard) và `py_compile` (client + 2 wrapper) đều PASS. Server v0.2.2, connector v1.2.

### 3.4. Bằng chứng không gửi tin nào trong lúc làm P2

Audit vẫn **6 dòng**, nhóm Tesst vẫn **2 tin** sau mọi lần kiểm chứng. Kho tin tổng 330 tin (tăng từ 161 do listener nhận tin mới + backfill, không phải do P2 gửi). `zalo_send_text` chỉ được gọi với nhóm chưa duyệt để thử lớp chặn — bị từ chối, không gửi.

---

## 4. Cái gì chưa làm được / đã thử nhưng không xong

1. **`zalo_web_search` qua DuckDuckGo: không chạy được từ VM này.** Trang lite/html trả về trang thử thách chống bot (`anomaly.js?sv=lite&cc=botnet…`, 0 kết quả) vì IP egress bị DDG gắn cờ. Mojeek cũng chặn: 403 "your network appears to be sending automated queries". **Đã chuyển sang Bing** (chạy được, kiểm chứng ở §3.1) và giữ code bóc DDG lite làm dự phòng (từ mạng khác vẫn chạy). Lưu ý: Bing xử lý truy vấn tiếng Việt ngắn hơi kém (thử "Hà Nội" ra kết quả về "Ha" — từ "ha" trong tiếng Anh — thay vì Hà Nội); truy vấn dài/cụ thể hơn ("python programming language", "thời tiết Hà Nội hôm nay") ra đúng. Nên dặn người dùng hỏi cụ thể, đừng hỏi 2 từ ngắn.
2. **`zalo_make_file` định dạng pptx chưa chạy được** — thiếu `python-pptx` trên VM. Cần `pip install python-pptx` trước khi mở công cụ này (cần duyệt riêng, chưa cài).
3. **`zalo_pdf` chưa chạy được** — thiếu `pymupdf` và `pdf2docx` trên VM. Cần `pip install pymupdf pdf2docx` trước khi mở công cụ này (cần duyệt riêng, chưa cài). Wrapper đã báo lỗi rõ tên thư viện thiếu.
4. **`zalo_media` chưa có code chạy được trong adapter** — bản gốc dựa vào provider ảnh/video của Hermes, không có ở đây. Muốn ảnh/video thì tạo bằng công cụ media của Muse ở tầng chat rồi gửi tệp qua đường gửi tệp (xem §2.3).
5. **Bước 2b (tự động trả lời) KHÔNG làm** — chưa duyệt (D2). Không viết code tự trả lời, không sửa cron.
6. **`zalo_find_user` không gọi lại live trong P2** (cần số điện thoại thật; code không đụng tới, đã kiểm chứng ở P1).

---

## 5. Còn chờ duyệt (mỗi việc một lần duyệt riêng)

1. **Mở `zalo_make_file`** — code đã sẵn; pptx cần cài `python-pptx` trước (duyệt cài riêng).
2. **Mở `zalo_pdf`** — code đã sẵn; cần cài `pymupdf` + `pdf2docx` trước (duyệt cài riêng).
3. **Mở `zalo_media`** — chưa có code chạy được; cần quyết đường tạo ảnh/video trước (không phải chỉ "mở" là xong).
4. **Bước 2b (tự động trả lời)** — D2 chưa quyết: tự động hay không, giờ nào được tự động, tin thoại tự động bật hay tắt.
5. **Sửa 1 câu trong thân cron `zalo-inbox-poll`** — câu "adapter cố ý không có công cụ gửi" đã cũ (nay `zalo_send_text` đã mở 08:25). Đề xuất sửa thành câu đúng hiện trạng; chưa áp dụng, chờ duyệt.

---

## 6. File đã sửa / đã tạo

- `bin/lookup.mjs` (mới, 755 dòng): 7 công cụ tra cứu.
- `bin/make_file.py` (mới): wrapper gọi `file_maker.py` của repo gốc.
- `bin/pdf_tool.py` (mới): wrapper gọi `pdf_tools.py` của repo gốc.
- `bin/server.mjs` (v0.2.1 → v0.2.2): thêm 7 công cụ tra cứu vào `TOOLS` + `runTool`; thêm `FILE_TOOLS_DISABLED` (3 công cụ) + `runFileTool` (chưa được gọi từ đâu); sửa thông báo lỗi cũ "adapter v1 (chi-doc)" thành v1.2.
- `bin/client.py`: allowlist 15 → 22 tên; cập nhật chú thích đầu file.
- `connector.yaml`: mô tả v1.2, 22 công cụ.
- `CONNECTOR.md`: cập nhật lên v1.2 (mục đã kiểm chứng + danh sách công cụ + mục công cụ tạo file đang tắt).
- File 09 trong thư mục ideas: thêm §6 quy trình trả lời duyệt tay 2a.
- **Không đụng:** sidecar `server.js`, `.env`, cron `zalo-inbox-poll`, không commit/push gì.

## Nguồn kiểm chứng

- File 12 §B P2 + file 13 §A1/§A10; code gốc `hermes-plugin/zalo_tools/tools.py` (dòng 474–760, 2343–2530), `academic.py`, `open_data.py`, `file_maker.py`, `pdf_tools.py`; `hermes-bridge.js:992` (lệnh `send`) + `:1278` (invoke cho phép `sendMessage`); `control-api.js:82` (`/send`), `:106` (`/send-file`, tắt vì `outboxDir` null).
- Đo trực tiếp trên VM 09/11/2026: curl/node fetch ra Internet qua proxy egress (Open-Meteo, DDG lite, Bing, Mojeek); `python3 -c "import ..."` kiểm tra thư viện (docx OK, openpyxl OK, fpdf 2.9.0 OK, pptx/pymupdf/pdf2docx MISSING).
