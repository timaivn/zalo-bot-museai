# Progress — Chuyển 2Anh Zalo Bot sang MuseAI

Nhật ký ghi thêm, không sửa lui. Mỗi dòng: thời gian + việc + kết quả.

- 2026-11-09 00:15 +07: Tạo prompt bằng skill prompt_engineer, lưu ở
  `~/workspace/prompt/2anh-zalo-bot-deploy-va-tich-hop-museai.md` (394 dòng).
- 2026-11-09 00:22 +07: Phase 0 kiểm kê xong. Kết quả ở `01-kiem-ke-tools-va-vm.md`.
  Phát hiện chính: Node v24.22.1 đạt; Hermes vắng mặt; RAM chỉ còn ~537Mi
  (VieNeu không khả thi); cổng 3872/3873/3880 trống.
- 2026-11-09 00:22–00:25 +07: Kiểm tra + bản đồ chuyển kiến trúc xong.
  Kết quả ở `02-ban-do-chuyen-kien-truc-zalo-sang-museai.md`. Kết luận:
  sidecar + dashboard + cầu WS giữ nguyên; plugin Python + Hermes phải thay.
- 2026-11-09 00:25 +07: Người dùng chọn hướng **(a) Chuyển sang MuseAI,
  viết adapter mới** (qua widget).
- 2026-11-09 00:26 +07: Người dùng yêu cầu spawn subagent tìm hiểu VieNeu.
- 2026-11-09 00:29 +07: Subagent VieNeu xong. Kết quả ở
  `03-vieneu-lien-quan-va-danh-gia.md`. Kết luận: VieNeu chỉ là TTS provider,
  bot không có vẫn chạy; bvpt03 dùng v3 Turbo, repo dùng v3 Nano — khác nhau;
  VM không chạy được VieNeu; khuyến nghị không dùng VieNeu.
- 2026-11-09 00:33 +07: Người dùng yêu cầu viết plan + thiết kế thay VieNeu
  bằng native/Piper.
- 2026-11-09 00:34 +07: Kiểm chứng giọng nói bằng test thật: Piper wav 3,52s
  → aac 3,66s; native mp3 4,87s → aac 5,02s; cả hai thoát 0. Kết quả ở
  `04-thiet-ke-thay-the-vieneu-bang-native-piper.md`. Quyết định: native
  chính, Piper dự phòng (giống MyPodcast ADR 0004).
- 2026-11-09 00:34 +07: Viết `plan.md` + `checks.md` xong, **dừng ở checkpoint
  duyệt Plan, chờ người dùng duyệt**. Plan chưa có dòng Approved.

## Việc còn mở (open issues)

- Grill Q1 chưa trả lời: tài khoản Zalo nào làm bot (khuyến nghị tài khoản phụ).
- Grill Q4 chưa trả lời: nhóm kiểm thử + nội dung tin chính xác.
- Grill Q5 chưa xác nhận rõ: xem dashboard bằng browser live trên VM.
- RAM VM còn ~537Mi — phải đo lại sau khi chạy sidecar.
- Hermes vắng mặt trên VM (không cần cho hướng đã chọn, nhưng ghi lại).
- Số công cụ đăng ký thật của repo CHƯA XÁC MINH (README nói 48, ghi chú
  .env nói 31+15, đếm thô 73 hàm gồm cả hàm phụ trợ).
- File .aac gửi thật có được Zalo nhận không: CHƯA XÁC MINH (cần Phase 4).
- Chi phí/giới hạn giọng native: CHƯA XÁC MINH (như MyPodcast ADR 0004).
- 2026-11-09 00:46 +07: Người dùng **DUYỆT PLAN qua widget**. Dòng Approved
  đã ghi vào đầu `plan.md` (cổng Analyze tự đánh giá PASS). Phase 1 chưa chạy
  vì Grill Q1 (tài khoản Zalo nào) vẫn chưa trả lời.
- 2026-11-09 00:59 +07: Người dùng chọn **tài khoản Zalo CÁ NHÂN** làm bot
  (qua widget, ngược khuyến nghị tài khoản phụ). Đã ghi vào plan.md §0 + MEMORY.md
  kèm hệ quả: nguy cơ khoá tài khoản chính; tab chat.zalo.me cùng tài khoản
  xung đột với sidecar. Phase 1 bắt đầu chạy.
- 2026-11-09 01:01 +07: **Phase 1 XONG với 2 FAIL có lý do.** Clone PASS
  (9ab55105, v2.66.1); `npm ci` PASS (88 gói, 4s); `.env` đã tạo (14 khóa,
  quyền 0600, token ngẫu nhiên không in ra). Sidecar ĐANG CHẠY (node PID
  63409, cổng 3872, /api/status idle, /api/health degraded + SQLite sẵn
  sàng, RAM 539–594Mi). Doctor FAIL (chỉ chạy 1/9 check, hermes-layout —
  chỉ có nghĩa khi có Hermes). Dashboard FAIL (bắt buộc HERMES_HOME,
  paths.js:5, 3 lần thử đã hết). Đường thay thế đã kiểm chứng bằng mã:
  Control API `/control/qr/*` để quét QR không cần dashboard. Quyết định
  A (bỏ dashboard) / B (thư mục Hermes giả) đang chờ người dùng.
  Chi tiết ở `05-cai-dat-va-doctor.md`. V1 PASS, V2 FAIL, V3 FAIL, V9 PASS.
- 2026-11-09 01:10 +07: Người dùng chọn **quyết định A — bỏ dashboard,
  đăng nhập bằng API** (qua widget). Đã ghi vào plan.md (bổ sung ở đầu
  file + §0 dòng 5 + Phase 2 bước 1 và 3) và MEMORY.md. Phase 2 bắt đầu:
  tạo mã QR qua `/control/qr/start`.
- 2026-11-09 01:11 +07: Người dùng **chuyển hướng: tạm dừng tạo mã QR,
  làm dashboard đầy đủ dạng web artifact HTML, pin lên sidebar, dùng
  skill playground để build**. Sidecar vẫn đang chạy (node PID 63409),
  chưa tạo QR, chưa đăng nhập. Đã đọc xong skill playground + docs
  artifacts: playground là file HTML đơn (controls + live preview +
  prompt output, template gần nhất là data-explorer); artifact static
  chạy trên trình duyệt người dùng nên KHÔNG gọi được sidecar ở
  127.0.0.1:3872 của VM; chỉ artifact fullstack (server chạy trên VM)
  mới gọi được Control API thật (status/health/QR/nhóm/gửi) với token
  giữ phía server. Đang hỏi người dùng chọn static (đúng như câu chữ
  "html file", chỉ xem ảnh chụp + điều khiển mẫu) hay fullstack (dashboard
  chạy thật, nối sidecar, không xuất được file .html đơn, không có link
  công khai).
- 2026-11-09 01:13 +07: Người dùng chọn **dashboard chạy thật, nối với
  sidecar Zalo** (qua widget). Đã viết file thiết kế
  `06-thiet-ke-dashboard-zalo-bot-museai.md` (7 mục + API sidecar +
  quy tắc token chỉ ở phía server) và tạo artifact fullstack
  `dashboard-zalo-bot` (pin sidebar). Build đang chạy nền, xong sẽ báo.
  QR đăng nhập sẽ nằm trong dashboard (mục Tài khoản Zalo).
- 2026-11-09 01:19 +07: Theo yêu cầu, đã đặt plan thiết kế dashboard +
  toàn bộ file đang chạy vào repo: 9 file ideas (01–06, plan, checks,
  progress — 1.178 dòng) copy sang `~/workspace/tools/repos/2anh-zalo-bot/docs-museai/`
  (kiểm chứng `diff -r` giống hệt bản chính; bản chính vẫn ở thư mục ideas).
  `AGENTS.md` của repo được BỔ SUNG (không ghi đè hướng dẫn gốc):
  thêm mục "Bổ sung cho MuseAI" (40 → 72 dòng). `CONTEXT.md` mới
  (62 dòng): bối cảnh repo, kiến trúc, trạng thái, quyết định, ranh giới.
  Git status: AGENTS.md modified, CONTEXT.md + docs-museai/ untracked —
  CHƯA commit/push gì. Sidecar vẫn chạy (PID 63409, /api/status idle).
- 2026-11-09 01:21 +07: **Dashboard Zalo Bot BUILD XONG + KIỂM CHỨNG
  bằng action thật** (artifact fullstack `dashboard-zalo-bot`, đã ghim
  sidebar). Kiểm chứng: `getOverview` trả reachable=true, status=idle,
  health=degraded, owner-only/tagged, log sidecar thật, RAM 721/7934 MB,
  cổng 3872 nghe / 3873 không; `getQrState` trả idle, không ảnh;
  `listDirectory` trả lỗi thật "Zalo chưa đăng nhập" (không bịa dữ liệu).
  Một lỗi thật đã sửa trong lúc build: proxy egress chặn cả loopback
  khiến fetch tới sidecar bị reset — đã khắc phục, kiểm chứng lại thành
  công. Cố ý KHÔNG bấm "Tạo mã QR" và KHÔNG gửi tin thử: QR do người
  dùng bấm trong dashboard, Q4 chưa duyệt. Chưa kiểm chứng được phần
  sau đăng nhập (danh sách nhóm thật, gửi tin thật). Bước tiếp theo:
  người dùng mở dashboard, bấm "Tạo mã QR", quét bằng tài khoản cá nhân.
- 2026-11-09 01:23 +07: **ĐĂNG NHẬP ZALO THÀNH CÔNG.** Người dùng bấm
  "Tạo mã QR" trong dashboard và quét bằng tài khoản cá nhân:
  `/api/status` = logged-in, tên hiển thị **Tuấn Phong**,
  UID 2088546667138932795, `data/session.json` 4.079 byte (01:23).
  UID lấy từ `/api/health` (không dùng `/sethome` vì bot chính là tài
  khoản cá nhân) và đã thêm vào `.env` (ZALO_ALLOWED_USERS).
  Sidecar khởi động lại 01:24 và tự đăng nhập lại từ session — V4 PASS.
  Subagent song song XONG 01:21: sidecar khỏe, không cần sửa gì;
  tài liệu tutor 6 file, 835 dòng tại `~/workspace/tutor/zalo-bot-museAI/`
  (quét không có secret; đã sửa 5 dòng "đang build" lỗi thời sau đó).
- 2026-11-09 01:23–01:27 +07: **VẤN ĐỀ MỞ — Zalo listener nhận tin đang
  lỗi.** Sau đăng nhập, listener thử nối 5 lần đều lỗi
  `write EPROTO ... tls_validate_record_header:wrong version number`,
  đóng mã 1006, tự thử lại với backoff 5s → 15s → 30s → 60s → 120s.
  Đăng nhập (REST API qua proxy) thì được, listener (WebSocket `ws`
  nối trực tiếp, không qua proxy) thì không. Đã chẩn đoán:
  `NODE_USE_ENV_PROXY` + proxy `hatch-egress-proxy:3128` đang bật,
  `NO_PROXY` chỉ có localhost/nội bộ; `new WebSocket` trong
  zca-js `dist/apis/listen.js:101` không truyền `agent` nên nối trực
  tiếp. Chưa tìm ra host socket (wsUrls lấy từ phản hồi đăng nhập).
  Chưa thử sửa (đang ở bước chẩn đoán, chưa dùng lần thử sửa nào).
  Hệ quả: bot gửi tin được (đường REST) nhưng chưa nhận được tin.
- 2026-11-09 01:29 +07: Báo cáo cuối của subagent tutor đã về (đã báo
  user từ 01:28, không lặp lại). Kiểm chứng thêm 1 phát hiện của nó:
  cổng cầu WebSocket 3873 chỉ mở sau khi đăng nhập (server.js:184 chỉ
  gọi `startHermesBridge` sau đăng nhập) — hiện đã nghe (ss: 3872 +
  3873 đều LISTEN), đúng như mã nói. Điều này quan trọng cho Phase 3:
  adapter MCP bọc cầu 3873 chỉ nối được khi đã đăng nhập.
- 2026-11-09 06:55 +07: **TÀI LIỆU ĐẦY ĐỦ VỀ TOOLS ZALO ĐÃ VIẾT
  XONG (file 10, 720 dòng, V7 PASS).** Người dùng yêu cầu "viết tài
  liệu đầy đủ về tools zalo này" 06:55. File 10 gồm: toàn cảnh kiến
  trúc + sidecar + Control API (24 đường, có ví dụ curl thật) + cầu
  WS (danh sách trắng hàm) + adapter v0 (5 công cụ đọc) + dashboard
  (7 action) + giọng nói + cron poll + bảng 16 khoá `.env` (chỉ tên)
  + kho SQLite (lưu ý WAL) + giới hạn + bảng tra nhanh. Quét secret
  toàn thư mục: 0 kết quả. Đã đồng bộ sang `docs-museai/`; đã cập
  nhật mục trạng thái trong repo `AGENTS.md` (01:19 → 06:55). Còn mở:
  file handover kết luận + khuyến nghị (Phase 6 gốc) nếu người dùng
  muốn; tìm người lạ "Benh vien Minh Tuấn" vẫn chờ duyệt quét 609 nhóm.
- 2026-11-09 06:51 +07: **PHASE 5 XONG (V8 PASS).** Người dùng nói
  "làm tiếp phase tiếp theo đi" 06:47 (= duyệt đề xuất file 09 đúng
  như đã viết). Script poll-inbox.py (goal hidden_files, đọc SQLite
  chỉ đọc): tag trong Tesst + DM tới chủ nhân, không chuyển tin của
  chủ nhân, chống trùng + chống nhắn dồn 6 tin/15s → im 90s. Kiểm
  chứng: `--init` 26 tin, chạy thường 0 khớp; test tổng hợp 13 tin
  giả ra đúng 3 khớp + 6 tin dồn bị giữ + loại đúng 4 tin ngoài phạm
  vi; chạy lần 2 ra 0. Cron `zalo-inbox-poll` đã tạo (mỗi 2 phút,
  Asia/Ho_Chi_Minh, lần chạy tiếp 06:53:20); lượt chạy thử bằng tay
  đã xếp hàng 06:51:29 và **chạy xong 06:51:49, succeeded, không lỗi,
  im lặng đúng thiết kế (0 tin mới)**. Còn mở: Phase 6 handover
  (file 10) chờ người dùng duyệt làm tiếp.
- 2026-11-09 06:34 +07: Người dùng yêu cầu quét tin nhắn gần nhất.
  Đã quét kho tin (25 tin): **không có tin nào từ/nhắc Minh Tuấn**.
  Tin gần nhất: chính người dùng nhắn lúc 06:28–06:33 (DM với Gia
  Bảo về nhóm làm aff; DM về đưa repo lên MuseAI) — tin 06:33 đã có
  trong kho ngay sau khi gửi từ điện thoại, tức listener đang bắt
  được tin mới trực tiếp. Còn lại là nhóm phụ kiện ô tô (báo giá màn
  hình, 03:32–05:59) + 2 tin kiểm thử. Tìm người lạ vẫn chưa ra;
  quét hết 609 nhóm vẫn là hướng còn lại, chờ người dùng duyệt.
- 2026-11-09 06:31 +07: Người dùng làm rõ: tìm người **chưa kết
  bạn (stranger)** tên "Benh vien Minh Tuấn". Đã tra: 1.354 bạn bè
  (không có ai đúng tên; 2 người gần giống đã báo trước), 3 nhóm tên
  chứa "bệnh viện" (đều là nhóm SOLO_ 3–4 người, không có Minh Tuấn),
  lời mời kết bạn (0), bảng hội thoại + đã ghim (0 mục). Chưa tìm
  thấy. Còn lại 2 hướng: quét thành viên hết 609 nhóm (chạy nền,
  ~15 phút, có thể gặp giới hạn) hoặc người dùng cho biết người đó ở
  nhóm nào / số điện thoại để tìm theo số. Đang chờ người dùng chọn.
- 2026-11-09 06:27 +07: **GỬI THỬ TIN THOẠI THÀNH CÔNG (V10 PASS).**
  Người dùng duyệt "Gửi thử tin thoại luôn" 06:25. Native (giọng VI
  nam) → MP3 45.157 byte → .aac 52.437 byte, 5,68s, mono 24 kHz; link
  công khai qua kho file Muse (hết hạn 10/11 23:29 UTC); `sendVoice`
  qua cầu ack ok, msgId 8467080356792; lịch sử nhóm Tesst ghi tin
  kiểu chat.voice đúng msgId, source live. Nghe thử bằng tai trong
  nhóm Tesst là bước xác nhận cuối. Phase 4 xong cả 2 bước (tin chữ
  V6 + tin thoại V10). Còn mở: Phase 5 chờ duyệt đề xuất ở file 09.
- 2026-11-09 06:25 +07: Người dùng hỏi tìm user displayname "Benh vien
  Minh Tuấn" — tra trong 1.354 bạn bè: 2 người trùng gần là "Benh Vien
  Anh Hoàng Tuấn" và "Benh Vien Anh Sơn Gdoc", không có ai đúng tên
  "Bệnh viện Minh Tuấn"; đang chờ người dùng xác nhận người nào.
- 2026-11-09 06:23 +07: **Q4 ĐÃ DUYỆT + GỬI THỬ TIN CHỮ THÀNH CÔNG
  (V6 PASS).** Người dùng chọn nhóm **Tesst** (tìm trong 609 nhóm:
  đúng 1 kết quả) và duyệt đúng câu "Xin chào, đây là tin kiểm thử từ
  bot Zalo MuseAI. Bạn bỏ qua tin này nhé." Gửi qua `POST
  /control/send`: HTTP 200, `ok: true`, msgId 8467074534396. Kiểm
  chứng độc lập: lịch sử nhóm Tesst có đúng 1 tin, đúng msgId/nội
  dung/người gửi, `source: "live"`; kho 21 tin, audit 2, listener
  `connected`. Backfill chạy được lần này: 5 trang, 19 tin cũ đã chèn
  (trước đó 0). Còn mở: tin thoại thử (V10) chờ duyệt riêng; Phase 5
  chờ duyệt đề xuất ở file 09.
- 2026-11-09 06:19–06:22 +07: Người dùng chọn nhóm kiểm thử **"Tesst"**
  (Q4, nhóm đã chốt; nội dung tin vẫn chờ duyệt câu chính xác). Tìm
  trong 609 nhóm: đúng 1 kết quả "Tesst" (3 người theo API).
  **Sidecar đã dừng lúc nào đó trong đêm:** VM bị thay mới khoảng
  04:40 (uptime 1:40 lúc 06:21), sidecar chạy tay nên dừng theo; log
  dừng ở 02:24 (listener rớt 1006, thử lại lần 1). Đã khởi động lại
  06:21: phiên còn nguyên (session.json 01:23), tự đăng nhập lại
  thành Tuấn Phong, listener nối ngay trong ~1 giây (không chậm 4,5
  phút như lần đầu). Kho tin giờ có **20 tin** (backfill chạy được
  sau lần khởi động này, trước đó 0 tin).
- 2026-11-09 01:46 +07: Người dùng nói "Tiếp đi". Đã tiếp tục những
  phần làm được mà không cần Q4/Phase 5: viết file
  `08-kiem-thu-gui.md` (Phase 4: CHƯA kiểm thử tin thật, ghi rõ kế
  hoạch + cái gì đã sẵn sàng) và file `09-chieu-tin-ve-va-bao-ve.md`
  (Phase 5: ĐỀ XUẤT chưa duyệt — cron `zalo-inbox-poll` mỗi 2 phút,
  chỉ nhóm Q4, chỉ tin tag bot/nhắn riêng chủ nhân; lớp bảo vệ: kiểm
  UID, khoá thread, chống nhắn dồn, xác nhận thao tác nguy hiểm;
  rollback viết sẵn). Kiểm tra lại trạng thái lúc 01:45: logged-in,
  listener `connected`, uptime 10,2 phút, kho tin 0. Đồng bộ 6 file
  (06, 07, 08, 09, checks, progress) sang repo `docs-museai/`. Còn
  khóa: Q4 (đã chuẩn bị 2 nhóm ứng viên: "ADMIN APEX19" và "Bạch
  Thiển, Tuấn Phong, Hoai Thu Tran") + Phase 5 (đề xuất ở file 09).
- 2026-11-09 01:42 +07: **Listener SỬA XONG (lần thử 1/3).** Subagent A:
  host socket thật `ws1-msg.chat.zalo.me` (lần từ mã zca-js, trường
  `zpw_ws` trong phản hồi đăng nhập). Kiểm chứng: VM không có đường ra
  Internet trực tiếp (nối thẳng tới 4 host đều hỏng); qua proxy egress
  thì được (HTTP 200). Cách sửa: thêm gói `https-proxy-agent` 9.1.0 +
  file mới `scripts/proxy-preload.js` (chèn agent proxy chỉ cho host
  `*.zalo.me` / `*.zadn.vn`) + 1 dòng import ở đầu `server.js`;
  không đụng `node_modules`, `bot-handler.js` đã hoàn tác sạch.
  Parent kiểm chứng độc lập: `/api/health` listener `connected`,
  log không còn EPROTO mới (16 lần cũ đều trước sửa), git status đúng
  4 file đổi (server.js +3, package.json +1, package-lock, mới
  proxy-preload.js). Lần nối đầu sau sửa chậm ~4,5 phút. Backfill:
  lúc khởi động thất bại (listener chưa sẵn sau 30s chờ); parent gọi
  lại history qua adapter sau khi listener đã nối: backfill chạy
  `completed`, lấy 1–2 trang, KHÔNG lỗi, nhưng 0 tin cũ được chèn
  (thử 2 nhóm: 1000 người + 1 người) — kho tin vẫn 0. Tin mới về qua
  listener chưa kiểm chứng (cần Q4: một tin thật tới nhóm kiểm thử).
- 2026-11-09 01:37 +07: **Phase 3 XONG — Adapter v0 chỉ-đọc (V5
  PASS).** Subagent B: MCP server Node (`bin/server.mjs`, gói `ws`)
  bọc cầu 3873 + HTTP sidecar; CLI Python theo mẫu ComfyUI
  (list-tools/call-tool + allowlist); connector `custom.zalo-sidecar`
  (CONNECTOR.md 134 dòng, server.mjs 418, client.py 200); file
  `07-adapter-v0-chi-doc.md` (221 dòng). Đã kiểm chứng bằng lệnh thật:
  5 công cụ đọc (status, account info, list groups 609, group members,
  history count 0 + backfill failed do listener lỗi); gửi KHÔNG TỒN
  TẠI trong adapter (từ chối 2 lớp). Parent kiểm chứng độc lập:
  list-tools đúng 5 công cụ; `zalo_get_status` trả logged-in, listener
  `starting`, bridge 1 client, heartbeat 24ms. Phát hiện mới: cầu
  không có lệnh trạng thái (đọc qua HTTP), `getAllGroups` chỉ trả
  `{version, gridVerMap}` nên list groups phải đọc qua Control API.
  CÒN MỞ: connector chưa nối vào Muse app; history chưa có tin thật.
- 2026-11-09 01:34 +07: **Dashboard UI/UX v2 BUILD XONG.** Từ một cột
  cuộn dài thành 4 tab dính trên cùng (Tổng quan / Hội thoại / Gửi tin /
  Hệ thống); desktop khung rộng, lưới thống kê 2–3 cột; mobile tab vừa
  4 cột, không cuộn ngang. Tab Hội thoại có search bar (gõ không dấu
  cũng khớp), chip lọc Nhóm/Bạn bè/Lời mời/Đã ghim, phân trang 10 mục +
  "Xem thêm". Mục "Truy cập nhanh": hội thoại đã ghim thật + tối đa 8
  nhóm/người vừa thao tác trong dashboard (lưu local). GIỚI HẠN THẬT:
  sidecar không có mốc hoạt động gần nhất theo từng hội thoại nên
  "active gần nhất" thật không làm được — dashboard ghi rõ điều này,
  không bịa số liệu. Luồng gửi tin (xem trước → xác nhận → gửi + cảnh
  báo Q4) giữ nguyên. Kiểm chứng bởi builder (build + chụp desktop/
  mobile); parent chưa mở giao diện mới để xem trực tiếp.
  (bản MVP): bố trí space/tab làm việc tách riêng dễ xem trên desktop,
  responsive trên mobile, chống scroll dài (search bar, chỉ hiện
  real-time 5–10 nhóm/cá nhân active gần nhất). Đã gửi `artifact.edit`
  cho `dashboard-zalo-bot`. Việc sửa listener TẠM DỪNG theo yêu cầu mới.

## 2026-11-09 08:35 +07 — P1 XONG (adapter 5 → 14 công cụ đọc + lớp chặn gửi)
- Lớp chặn `bin/guard.mjs` (chỉ chủ nhân được gửi, allowlist chỉ nhóm Tesst, nhịp 5 burst → 20/phút, chống dồn 6/15s → im 90s), test đơn vị 22/22 PASS.
- 9 công cụ đọc mới, kiểm chứng từng cái bằng lệnh thật; 8/9 chạy đúng, `zalo_find_user_by_username` lỗi phía Zalo 2/2 (giữ công cụ, ghi rõ chưa hứa tìm được bằng username). 5 công cụ cũ kiểm chứng lại 5/5 vẫn chạy.
- Công cụ gửi (`zalo_send_text`, `zalo_send_voice`) đã viết sẵn nhưng ĐANG TẮT, chờ duyệt riêng từng cái. Bằng chứng không gửi tin nào trong P1: audit vẫn 6 dòng, nhóm Tesst vẫn 2 tin, kho vẫn 90 tin. Parent kiểm chứng lại: list-tools = 14 công cụ đọc, client từ chối gửi (exit 2), `zalo_list_friends` gọi live trả đúng.
- File 14 (159 dòng). CONNECTOR.md viết lại (sửa dòng trạng thái cũ). docs-museai/ nay 18 file.

## 2026-11-09 10:40 +07 — P2 (bước 2a) XONG
- Quy trình duyệt tay chốt trong file 09 §6 (poll → soạn → user duyệt đúng nội dung → gửi qua `zalo_send_text`); thân cron không sửa. Đề xuất sửa 1 câu cũ trong thân cron ("adapter cố ý không có công cụ gửi") CHƯA áp dụng, chờ duyệt riêng.
- Adapter 15 → 22 công cụ: thêm 7 tra cứu công khai (web_search qua Bing — DuckDuckGo bị chặn bot từ VM; web_read, academic_search, weather, exchange_rate, dictionary, species), kiểm chứng từng cái bằng lệnh thật. Parent kiểm chứng lại: list-tools = 22, weather live đúng (Hà Nội 18,2°C).
- 3 công cụ tạo file viết sẵn nhưng ĐANG TẮT, chờ duyệt riêng từng cái (make_file 4/5 định dạng, pptx thiếu python-pptx; pdf thiếu pymupdf+pdf2docx; media chưa có code chạy được). Bước 2b tự động KHÔNG làm (D2 chưa quyết).
- Không có tin nào được gửi trong P2: audit vẫn 6, nhóm Tesst vẫn 2. File 15 (127 dòng). docs-museai/ nay 19 file.

## 2026-11-09 12:20 +07 — P7 (watchdog) XONG, dashboard chưa áp dụng
- Watchdog cron `zalo-sidecar-watchdog` mỗi 1 phút (script `zalo-watchdog.py`): kiểm tra /api/health, hỏng 2 lần liên tiếp mới tính dừng, khởi động lại bằng `node server.js` tách hẳn, kiểm chứng logged-in + listener. Chống lặp: tối đa 3 lần/30 phút (đã bỏ cooldown 1 lần/5 phút vì chặn sai 2 lượt 12:09/12:10) + chờ ân hạn 20s. systemd kiểm chứng lại: vẫn không dùng được.
- Kiểm chứng: (a) dừng tay 12:05 → chạy lại 27,4s, logged-in + listener; (b) lúc khỏe không khởi động thừa (2 lần); (c) cron thật: dừng 12:11:48 → chạy lại xong 12:12:01 (~73s), kho 533 tin. Thời gian thật từ lúc dừng tới chạy lại xong là 2–3 phút (cộng khởi động agent + lượt bị gộp), không phải dưới 1 phút như kỳ vọng file 12.
- Sidecar dừng/chạy lại 3 lần trong ~6 phút (12:05–12:12), chạm giới hạn 3/30 phút; bộ đếm đã reset sau thử. Sau VM thay mới: cron tự về, watchdog sẽ khởi động lại sidecar ở lượt đầu sau khi VM hồi phục.
- PHÁT HIỆN NGOÀI DỰ KIẾN 12:05: Minh Tuấn tag @Tuấn Phong trong nhóm 5917001941582041050 (không phải Tesst), fallback nội bộ của sidecar tự trả lời "Mình đang mất kết nối với bộ não xử lý nên chưa trả lời được..." (audit 7–8) + thử báo chủ qua DM thất bại (audit 9–10). Không phải do watchdog hay adapter. Muốn tắt/sửa cần sửa `bot-handler.js` — cần duyệt riêng.
- Dashboard: đặc tả 5 action mới trong file 16 §4 (getinsights, gethealthhistory, getupdatecheck, gettelegramstatus, getinsightsummary), CHƯA áp dụng vào artifact — parent làm sau. Telegram: chuẩn bị sẵn, dry-run OK, chưa bật vì chưa có token. File 16 (175 dòng). docs-museai/ nay 20 file.

## 2026-11-09 12:57 +07 — User duyệt hướng "áp dụng đầy đủ tất cả tools" + yêu cầu kế hoạch toàn diện 6 mục
- User nói (đang mở CONNECTOR.md): "tôi duyệt và cần áp dụng đầy đủ tất cả các tools cho zalo sidecar (custom.zalo-sidecar)" + 6 mục: (1) mọi event lưu SQLite, nâng cấp schema đủ trường user/group; (2) cron giao tiếp zalo-js toàn diện in-out, đối chiếu setup Hermes; (3) tổng hợp lên dashboard đầy đủ, ý nghĩa hơn; (4) tổng hợp đánh giá hằng ngày update dashboard; (5) prompt wrap trích xuất thông tin SQLite + hỏi đáp tra cứu từ Zalo; (6) knowledge + MuseAI làm AI chat từng cá nhân/nhóm khi chỉ định, có HITL.
- Đã nghiên cứu nền: file 12 P3–P6 + D0–D8 (còn lại P3–P6 chưa làm); repo: tools.py ở hermes-plugin/zalo_tools/tools.py (73 tools); schema SQLite ở zalo-store.js (4 bảng: messages/audit_log/recalled_heads/backfill_state); listener chỉ 2 event message + group_event (bot-handler.js:179-181); KB file-based ở dashboard/lib/kb-store.js (ZALO_KB_DIR, luật lọc bỏ secret/khach/don-hang).
- Đã viết file 17 (464 dòng, quét secret sạch, đồng bộ docs-museai/): kế hoạch 6 phase A–F (A nền dữ liệu, B cron in-out, C dashboard, D đánh giá hằng ngày, E hỏi đáp kho tin, F knowledge + AI chat HITL), bản đồ tools 23 → đủ 73 (trừ 6 fb), cổng quyết G1–G15 + giữ D0–D8, kiểm chứng V-A → V-F. Đang CHỜ DUYỆT PLAN (Checkpoint 2). Handover Phase 6 dời sang file 18 nếu làm sau.
- Lưu ý đã nói rõ trong plan: duyệt plan = duyệt hướng + thứ tự, KHÔNG phải duyệt từng tool nguy hiểm (15 tool nguy hiểm + gửi thoại + tạo file + AI tự trả lời vẫn cần duyệt riêng từng cái).

## 2026-11-09 13:02–13:13 +07 — Phase A DONE (file 17, plan duyệt qua widget 13:02)
- Dòng Approved đã ghi vào đầu file 17 (13:02, qua widget "Duyệt Plan, làm Phase A").
- Sửa code sidecar (CHƯA commit): zalo-store.js thêm 9 bảng (users, groups, group_members, events, reactions, reminders, group_crons, daily_evals, kb_index) + 13 hàm mới (recordEvent, upsertUser/Group/GroupMember/Reminder/GroupCron, saveDailyEval, upsertKbIndex, getUser/Group, getRecentEvents, getDirectoryCounts, pruneEvents); hermes-bridge.js: rememberZaloMessage ghi thêm event + upsert user/group (bọc try/catch riêng), thêm export recordZaloEvent; bot-handler.js: ghi group_event/friend_event/listener_connected/disconnected/closed (chỉ lấy trường nhỏ qua summarizeEvent); server.js: pruneEvents() theo chu kỳ giữ tin.
- Sửa sai trong file 17: listener phát 3 loại event nghiệp vụ (message, group_event, friend_event) + vòng đời, không phải 2 như bản đầu (đo lại bot-handler.js:179-186).
- Khởi động lại sidecar 13:05 (pid 37717): logged-in, listener connected, tin 561 + audit 12 giữ nguyên (không mất). Bảng mới đủ 14 bảng. Event đầu tiên: listener_connected 13:05:47.
- Backfill: script mới hidden_files/sync-directory.mjs (đọc token từ .env, không in; chỉ upsert; API rỗng thì thử lại rồi dừng). Chạy 2 lần: 1.354 users + 609 nhóm, không trùng. Kiểm tra điểm: 15 user alias≠display (Darling/Thanh Hiếu, Benh Vien Anh Hoàng Tuấn/Hoàng Đình Tuấn, Pickerball Em Chiến Eco/Chien Le Van); Tesst = 3 thành viên. Lưu ý: /control/friends không fresh trả rỗng sau khởi động lại (cache rỗng) — phải dùng ?fresh=1 (đã ghi trong script).
- Kiểm chứng V-A PASS: tin test Tesst 13:08:50 (msgId 8468472555522, "Kiểm thử Phase A — ghi event vào kho...") có dòng event 'message' trong 5 giây; tin mới nhất trong Tesst đúng nội dung.
- Cron zalo-directory-sync-daily ĐÃ TẠO: hằng ngày 06:10 +07, owner goal:zalo-connection-maintenance, lần chạy đầu 10/11 06:10. Thành công thì im lặng; lỗi hoặc đổi mạnh mới báo.
- Mặc định G1/G2 đã áp dụng (ghi rõ để user sửa sau nếu muốn): events giữ 365 ngày như tin nhắn; reactions KHÔNG lưu (chưa có dữ liệu, chỉ có bảng trống chờ Phase B quyết).
- Tiếp theo: Phase B cần quyết G4 (ai được tạo việc hẹn giờ), G5 (kho tài liệu là gì + skill nào được lộ), G6 (quy tắc quét prompt) — đang chờ user.

## 2026-11-09 13:15–13:20 +07 — Rà soát nguyên nhân sidecar dừng 13:16:33 (theo yêu cầu user)
- Kết luận: KHÔNG phải sidecar crash, KHÔNG phải code Phase A. **VM khởi động lại lúc 13:15:19** (boot time đo bằng /proc/stat btime + `who -b`); sidecar chạy tay nên chết theo; watchdog phát hiện (13:16:33) và chạy lại xong (13:16:45, logged-in + listener connected).
- Bằng chứng: (1) uptime chỉ 4 phút lúc 13:20, boot 13:15:19; (2) /tmp bị xoá sạch — mọi file đều từ 13:15 trở đi (log sidecar mới chỉ 1.323 byte, chỉ có dòng boot của tiến trình mới); (3) log không có lỗi/uncaught/OOM nào; dmesg sau boot không có OOM kill; RAM hiện đủ (1.968MB khả dụng); (4) watchdog dùng append ("ab") nên không phải nó xoá log — log mất là do /tmp bị xoá khi VM reboot.
- Không mất gì: phiên đăng nhập còn nguyên (không cần QR), kho 590 tin (backfill bù sau khởi động lại), event Phase A ghi bình thường sau khi chạy lại (34 events tới 13:19, không có cảnh báo [store] nào). Tin gửi Phú Phạm 13:17:36 đi qua sidecar đã chạy lại, thành công.
- Hạn chế còn lại: sidecar không tự bật khi VM khởi động lại — watchdog là lớp bù (phát hiện + chạy lại trong ~1–2 phút sau boot). systemd không dùng được trên VM này (đã biết từ file 13 §A8).

## 2026-11-09 13:39–13:45 +07 — Thêm lớp systemd cho sidecar tự chạy lại (theo yêu cầu user)
- Câu hỏi: khi VM MuseAI restart, service tự chạy lại bằng cách nào; có cần linger không?
- Kiểm chứng: PID 1 là systemd 255, system manager chạy tốt (241 unit, 0 failed); NHƯNG không có user bus/logind (`systemctl --user` → "No medium found", `loginctl` → "No such file or directory") → **linger KHÔNG dùng được**. Đáp án: service hệ thống + watchdog làm lưới an toàn.
- Điểm then chốt: môi trường của system manager KHÔNG có biến proxy; unit dùng `EnvironmentFile=/etc/environment` (file runtime tạo lại mỗi boot, đủ HTTPS_PROXY/NO_PROXY/NODE_USE_ENV_PROXY) — không copy secret nào vào unit.
- Đã làm: unit `zalo-sidecar.service` (bản chính trong hidden_files, `Restart=always`, `RestartSec=10`, `MemoryMax=1G`, `WantedBy=default.target`) + watchdog nâng cấp (restart qua `systemctl restart`, tự cài lại unit từ home khi /etc bị xoá, raw spawn chỉ còn là dự phòng). Lỗi đã sửa: StartLimitIntervalSec/Burst phải ở [Unit], không phải [Service].
- Kiểm chứng: (a) chuyển sang service: logged-in + listener connected, env có proxy, 1 tiến trình; (b) kill -9 pid 13:43:24 → systemd bật lại (NRestarts=1), listener nối lại, tin vẫn về (647 tin); (c) xoá unit khỏi /etc + dừng service, chạy watchdog tay → tự cài lại + enable + start qua systemd (log: down 13:44:22, restarted 13:44:34 "(systemd)").
- CHƯA kiểm chứng: VM reboot thật để thấy unit tự bật từ boot (không ép reboot được); watchdog là lưới an toàn (~1–2 phút sau boot).

## 2026-11-09 19:54–20:05 — Điều tra nguyên nhân sidecar dừng ~2h/lần (user: "Điều tra đi")
- Kết luận: MỌI lần dừng đều bắt đầu bằng listener Zalo rớt mã 1006 (abnormal closure, không lý do), rồi tiến trình CHẾT trong vòng 5 giây — lần khởi động lại trong tiến trình (sau 5s, bot-handler.js scheduleRestart) KHÔNG BAO GIỜ chạy được (không có dòng "🚀 Zalo listener đã chạy" của tiến trình cũ trong logs/sidecar.log). 6 lần ngày 09/11: 07:10, 09:04, 11:14, 15:22, 17:14, 19:15 (+07), nhịp ~100–120 phút. Tiến trình mới chạy lại sau ~1–3 phút (systemd + watchdog từ 13:44; buổi sáng chưa rõ cơ chế).
- Bằng chứng: logs/sidecar.log (file log bền trong repo) — mọi cửa sổ dừng đều có đúng dạng: "mất kết nối (mã 1006)" + "đã đóng (mã 1006)" + "thử mở lại sau 5s (lần 1)", rồi dòng tiếp theo là khởi động tiến trình mới ([env]/[auth]/[boot]/"ZCA UI running"). Kho SQLite (events): listener_disconnected + listener_closed mã 1006, payload {"code":1006,"reason":""} ở cả 3 lần chiều/tối.
- VM reboot riêng lúc 19:14:32 (btime) — KHÔNG phải nguyên nhân lần dừng 19:16 (tiến trình sau boot chạy được ~1 phút, rớt 1006 lúc 19:15:02 rồi chết).
- Đã loại trừ: RAM (RSS 73–82MB, ổn định, giới hạn MemoryMax 1G); lượng tin (không tăng đột biến trước lúc dừng: 150 tin/giờ lúc 15h, 90 lúc 17h, 72 lúc 19h); bị đá khỏi phiên (mã 1006, không phải 3000/3003); StartLimit (chết 1 lần/sự kiện, không phải vòng lặp crash).
- Vì sao nguyên nhân vô hình tới giờ: journal chỉ còn từ 19:14:46 (/var/log bị xoá/tạo lại lúc 19:14, chỉ 1 boot); logs/sidecar.log chỉ chép console (file-log.js), còn stack trace lỗi chết của Node đi ra stderr → journal → mất. Không có uncaughtException/unhandledRejection handler trong code.
- ĐÃ ĐẶT BẪY 20:05: server.js thêm handler uncaughtException + unhandledRejection, ghi stack vào logs/sidecar-crash.log (gitignored) rồi thoát mã 1 như mặc định; node --check PASS; khởi động lại 20:05:09, kiểm chứng logged-in + listener connected, 1.359 tin. Lần dừng tới dự kiến ~21:15: bẫy có stack → lỗi code (đọc stack rồi sửa); bẫy trống → bị giết từ ngoài (OOM/kernel/systemd) → điều tra hướng đó. Code sửa CHƯA commit.

## 2026-11-09 21:15–21:18 +07 — Lần dừng thứ 7: bẫy crash TRỐNG (không phải lỗi code)
- Dừng 21:14:57 (listener rớt mã 1006), watchdog phát hiện down 21:16:03, chạy lại xong 21:16:16 (systemd, logged-in + listener connected, PID 2180, không cần QR). Nhịp đúng ~2h: 19:15 → 21:15 = 120 phút. Lần dừng thứ 7 trong ngày (07:10, 09:04, 11:14, 15:22, 17:14, 19:15, 21:15).
- **Bẫy crash đặt 20:05 TRỐNG: file logs/sidecar-crash.log KHÔNG tồn tại** → lần chết này KHÔNG phải uncaughtException/unhandledRejection. Giả thuyết lỗi code (trong tiến trình) đã bị LOẠI TRỪ cho lần này.
- Kiểm tra hướng giết từ ngoài: journalctl không có dòng OOM/killed nào quanh 21:10–21:18 (thậm chí không có entry nào của unit trong cửa sổ đó); RAM lúc kiểm tra: free 131MB, available 1.361MB, swap dùng 108MB — VM vẫn căng nhưng không cạn. OOM vẫn CHƯA được chứng minh, chỉ còn là nghi ngờ.
- Đọc code trước khi báo: server.js:356-364 có handler SIGINT/SIGTERM/SIGHUP → thoát sạch mã 0 (không qua bẫy) — một tín hiệu từ ngoài sẽ để lại đúng dạng này (ghi 1006 rồi im lặng biến mất, không stack). bot-handler.js startListener() bọc try/catch + hẹn lại, nên một lần mở lại thất bại KHÔNG giết được tiến trình. zca-js không tự thử lại mã 1006 (canRetry=false) — chỉ còn cơ chế của bot-handler.
- Đề xuất bước tiếp theo (CHƯA làm, cần user duyệt vì sửa code): bẫy thứ hai — ghi lại tín hiệu nhận được (SIGTERM/SIGINT/SIGHUP) + mã thoát vào crash log trước khi thoát, để lần dừng tới (~23:15) phân biệt được: có tín hiệu → bị ra lệnh dừng từ ngoài; không có gì → SIGKILL (OOM/kernel). Code sửa CHƯA commit (server.js vẫn chỉ có bẫy 20:05).

## 2026-11-09 21:23–21:24 +07 — Đặt bẫy thứ hai (user duyệt qua widget "Đặt bẫy thứ hai đi")
- Sửa server.js (CHƯA commit): (1) thêm hàm recordSignal(sig) ghi dòng `signal: <tên>` vào logs/sidecar-crash.log + console, gọi ĐẦU TIÊN trong handler SIGINT/SIGTERM/SIGHUP (trước khi dọn dẹp); (2) thêm handler process.on('exit') ghi dòng `exit: code <mã>` vào cùng file (chỉ dùng append đồng bộ — exit handler không làm việc bất đồng bộ được).
- Kiểm chứng bẫy bằng 2 lần restart: lần 1 (21:23) chạy code mới — file crash log VẪN chưa có vì tiến trình cũ chạy code chưa có bẫy; lần 2 (21:24) là phép thử có chủ đích: tiến trình mới nhận SIGTERM từ systemctl restart → file đã có đúng 2 dòng: `2026-11-09T14:24:06.657Z signal: SIGTERM (thoát sạch mã 0)` và `...06.683Z exit: code 0`. Bẫy thứ hai HOẠT ĐỘNG.
- Sidecar sau lần restart thử: logged-in, listener connected, needsRelogin=false, uptime 11s, kho 1.507 tin.
- Cách đọc ở lần dừng tới (~23:15): 2 dòng 21:24 trên là của lần restart thử — mọi dòng SAU đó mới là chứng cứ thật. Có dòng signal → bị ra lệnh dừng từ ngoài; chỉ có dòng exit không có signal → thoát sạch vì lý do khác; không có gì mới → SIGKILL (OOM/kernel).

## 2026-11-09 23:35–23:36 +07 — Lần dừng thứ 8: BẪY 2 BẮT ĐƯỢC BẰNG CHỨNG THẬT ĐẦU TIÊN

- Dừng ~23:35, watchdog down 23:36:05, chạy lại xong 23:36:19 (systemd),
  logged-in + listener nối lại, không cần QR.
- Bẫy 2 ghi được dòng MỚI (không phải dòng test 21:24):
  `16:35:33Z signal: SIGTERM (thoát sạch mã 0)` + `exit: code 0`.
  → Lần này KHÔNG phải chu kỳ rớt listener 1006 như 7 lần trước — tiến
  trình nhận lệnh dừng từ ngoài và thoát sạch.
- VM reboot/thay mới: btime 23:34:56 +07, uptime "up 2 min" lúc 23:37.
  → Nguyên nhân lần dừng này gần như chắc chắn là runtime thay VM mới.
- Phát hiện thêm: unit systemd trong /etc bị xóa theo VM mới nên sidecar
  KHÔNG tự bật từ boot — watchdog đã cài lại unit từ bản trong home rồi
  mới bật lên (23:36:19). Điểm "CHƯA kiểm chứng" từ 13:45 nay ĐÃ CÓ ĐÁP
  ÁN: unit không tự sống qua VM thay mới; watchdog mới là lưới an toàn
  thật sự. Thời gian chết sau boot ~1–2 phút.
- Chu kỳ 1006 vẫn chưa có lời giải (lần 1006 gần nhất 21:15); lần dừng
  này là nguyên nhân khác, không tính vào chu kỳ đó.

## 2026-11-10 01:21–01:22 +07 — Lần dừng thứ 9: rớt 1006 sau reboot + PHÁT HIỆN MỚI

- Dừng: watchdog down 01:22:14, chạy lại xong 01:22:26 (systemd),
  logged-in + listener nối lại, không cần QR.
- Bẫy 2: KHÔNG có dòng mới → không phải lệnh dừng từ ngoài, không phải
  thoát sạch. Kho events: listener rớt 1006 lúc 01:21:36, nối lại 01:22:19.
  → Khớp kiểu chết sau rớt 1006 như 7 lần trước.
- VM reboot lần nữa: btime 01:21:07 +07 (uptime "up 2 min"). Lần này /etc
  CÒN NGUYÊN nên sidecar tự bật từ boot rồi mới rớt listener 30 giây sau
  (khác lần 23:35 là thay VM mới, /etc bị xóa, không tự bật).
  → Reboot thường: unit sống, tự bật được. Thay VM mới: unit mất, phải
  nhờ watchdog cài lại. Cả hai trường hợp watchdog đều là lưới an toàn.
- PHÁT HIỆN MỚI: lúc 00:21:50 listener cũng rớt 1006 nhưng TỰ NỐI LẠI
  được sau 7 giây (listener_connected 00:21:57, connects: 2), không cần
  watchdog (không có down/restarted nào trong log watchdog quanh 00:21).
  → Lần đầu tiên cơ chế tự thử lại trong tiến trình CHẠY ĐƯỢC. Cái chết
  sau rớt 1006 không phải lúc nào cũng xảy ra (7 lần chết, 1 lần sống).
  Nguyên nhân chết vẫn chưa rõ (không SIGTERM, không lỗi code — bẫy 1
  vẫn trống).

## 2026-11-10 03:21–03:22 +07 — Lần dừng thứ 10: VM reboot + SIGTERM không kịp thoát sạch

- Dừng: watchdog down 03:22:02, chạy lại xong 03:22:14 (systemd),
  logged-in + listener nối lại, không cần QR.
- Bẫy 2 ghi dòng MỚI: `20:21:22Z signal: SIGTERM` lúc 03:21:22 +07,
  nhưng KHÔNG có dòng `exit:` theo sau (khác lần 23:35 có đủ signal +
  exit 0). → Tiến trình nhận lệnh dừng nhưng không kịp thoát sạch — VM
  bị hủy giữa chừng lúc dọn dẹp.
- Cùng giây 03:21:22, kho events cũng ghi listener rớt 1006 — đây là hệ
  quả của việc tắt máy (mạng/process đang xuống), không phải chu kỳ 1006.
  VM boot ~03:21 (btime 03:20:54). Sidecar không chạy lúc 03:22:02
  (~1 phút sau boot) → /etc lại bị xóa (thay VM mới, giống 23:35);
  watchdog cài lại unit từ home rồi bật lên.
- PHÁT HIỆN THỨ HAI về tự hồi phục: 02:27:41 listener rớt 1006, tự nối
  lại 02:27:48 (7 giây, connects: 2); watchdog ghi `flap_recovered`
  02:28:01 (lần 1: listener=starting; lần 2: connected), không có
  down/restarted nào. → Tự hồi phục lần 2 (sau 00:21:50). Tỉ lệ tới nay:
  rớt 1006 tự sống lại 2 lần, chết 8 lần.

## 2026-11-10 05:12–05:13 +07 — Lần dừng thứ 11: VM reboot + SIGTERM, lần này thoát sạch

- Dừng: watchdog down 05:13:03, chạy lại xong 05:13:16 (systemd),
  logged-in + listener nối lại, không cần QR.
- Bẫy 2 ghi 2 dòng MỚI: `22:12:07Z signal: SIGTERM` + `22:12:08Z exit:
  code 0` lúc 05:12:07–08 +07 → lần này nhận lệnh dừng VÀ kịp thoát sạch
  (khác 03:21 thiếu dòng exit). Cùng giây, kho events ghi listener rớt
  1006 — hệ quả của việc tắt máy, không phải chu kỳ 1006.
- VM boot ~05:11:38–05:12:10 (btime 05:11:38, uptime "up 2 min").
  Sidecar không chạy lúc 05:13:03 → /etc lại bị xóa (thay VM mới,
  giống 23:35 và 03:21); watchdog cài lại unit từ home rồi bật lên.
- Tự hồi phục lần 3: 04:44:21 listener rớt 1006, tự nối lại 04:44:28
  (7 giây, connects: 3); không có hành động watchdog nào quanh 04:44.
  Tỉ lệ tới nay: rớt 1006 tự sống lại 3 lần (00:21, 02:27, 04:44),
  chết 8 lần. VM reboot/thay mới trong 24h qua: 13:15, 19:14, 23:35,
  01:21, 03:21, 05:12 — trong đó chỉ 01:21 giữ được /etc (tự bật),
  còn lại đều cần watchdog cài lại unit.

## 2026-11-10 07:13–07:14 +07 — Lần dừng thứ 12: VM reboot + SIGTERM, thoát sạch

- Dừng: watchdog down 07:14:16, chạy lại xong 07:14:28 (systemd),
  logged-in + listener nối lại, không cần QR.
- Bẫy 2 ghi 2 dòng MỚI: `00:13:03Z signal: SIGTERM` + `exit: code 0`
  lúc 07:13:03–04 +07 → nhận lệnh dừng VÀ kịp thoát sạch (giống 23:35,
  05:12). Cùng giây, kho events ghi listener rớt 1006 — hệ quả của việc
  tắt máy, không phải chu kỳ 1006.
- VM boot ~07:12:31–07:13:11 (btime 07:12:31, uptime "up 3 min").
  Sidecar không chạy lúc 07:14:16 → /etc lại bị xóa (thay VM mới);
  watchdog cài lại unit từ home rồi bật lên.
- Nhịp thay VM: 23:35 → 01:21 (1h46) → 03:21 (2h00) → 05:12 (1h51)
  → 07:13 (2h01). VM đang bị thay mới khoảng mỗi 2 giờ trong đêm;
  chỉ lần 01:21 giữ được /etc, còn lại đều cần watchdog cài lại unit.
  (Lưu ý: báo cáo worker ghi "chat message already delivered" là sai —
  không có tin nào về lần dừng 07:14 được gửi trước lượt này; parent
  tự giao ở đây.)

## 2026-12-07 — Sự cố deploy tài khoản mới: unit mất + watchdog chưa từng được đăng ký

- Deploy buổi sáng cho tài khoản Zalo mới: clone repo, build zca-js 2.4,
  cài systemd unit, dashboard build xong và audit 04:25 UTC thấy sidecar
  sống (qr-pending, cổng 3872 nghe, QR hiển thị).
- Sau đó VM bị thay mới → unit trong /etc/systemd/system bị xoá
  ("Unit could not be found"), sidecar chết hẳn, dashboard mọi action
  đều ECONNREFUSED 127.0.0.1:3872.
- Nguyên nhân gốc: **cron watchdog chưa từng được đăng ký thành lịch
  thật cho lần deploy này** — file mô tả ops/crons/zalo-sidecar-watchdog-1m.md
  nằm trong repo bị tưởng nhầm là "đã có watchdog". Không có lớp tự
  cài lại unit nên sự cố kéo dài tới khi người dùng kiểm tra thủ công.
  Dashboard không lỗi (build verified, load 200, đủ 32 actions).
- Khôi phục 20:14 +07: cài lại unit từ bản chính trong home bằng tay
  (nay đã có script ops/install-sidecar-service.sh), đăng ký cron
  watchdog thật (kèm bước bỏ qua khi sidecar đang chờ quét QR — script
  watchdog coi chưa-đăng-nhập là không khỏe, nếu không có bước này nó
  sẽ restart vô ích và làm mất phiên QR đang quét dở).
- Watchdog chứng minh hiệu quả ngay 20:40: sidecar sập không rõ nguyên
  nhân (bẫy crash trống, journal không có entry — chưa kết luận được),
  watchdog tự restart thành công; phiên QR đang quét dở bị mất theo
  restart (chưa có session.json — đúng thiết kế).
- 21:23: quét QR lại + xác nhận trên điện thoại → logged-in, listener
  connected, session.json được tạo; điền UID chủ vào ZALO_ALLOWED_USERS
  và restart kiểm chứng: phiên giữ nguyên, ownerConfigured=true.
- Fix đã đẩy kèm đợt này: script cài service idempotent, viết lại bản
  mô tả cron watchdog (cảnh báo "file không tự chạy" + placeholder cho
  máy đích + bước bỏ qua chờ QR), checklist chốt deploy ở guides/01 §9,
  và triệu chứng/cách chữa ở guides/04 §1.
