# 02 — Bản đồ chuyển kiến trúc Zalo sang MuseAI

Ngày kiểm tra: 2026-11-09. Nguồn: bản clone tạm `/tmp/2anh-arch-check`
(commit 9ab55105, v2.66.1) đọc trực tiếp các file `server.js`,
`hermes-bridge.js`, `bot-handler.js`, `control-api.js`, `qr-login.js`,
`auth.js`, `package.json`, `.env.example`, `hermes-plugin/*/plugin.yaml`,
`hermes-plugin/zalo/adapter.py`, `hermes-plugin/zalo_tools/tools.py`;
đối chiếu với kiến trúc MuseAI (skills, connectors, custom-connector-setup,
tiền lệ ComfyUI MCP) và nghiên cứu Zalo ngày 29/10.

Người đọc không biết code có thể đọc phần 1, 5 và 6 là đủ. Phần 2–4 là chi
tiết kỹ thuật để người làm đối chiếu với code thật.

## 1. Kiến trúc gốc của repo (nói đơn giản)

```
Tài khoản Zalo (người dùng quét QR bằng điện thoại)
        │
        ▼
┌───────────────────────────────┐
│ Sidecar Node (zca-js)         │  Chạy bằng: node server.js
│ - Giữ phiên Zalo, gửi/nhận    │  Cổng 3872: trang trạng thái + API điều khiển
│   tin, thả cảm xúc, gõ phím   │  Cổng 3873: cầu WebSocket sang "bộ não"
│ - Lưu lịch sử vào SQLite      │  Cổng 3880: dashboard quản trị (web)
│ - Giới hạn tốc độ gửi         │
└───────────────────────────────┘
        │ WebSocket, tin nhắn dạng JSON
        ▼
┌───────────────────────────────┐
│ Plugin Python của Hermes      │  Chỉ chạy được bên trong Hermes Agent
│ - adapter.py: nhận tin, giao  │
│   cho agent, trả lời lại      │
│ - zalo_tools: 48 công cụ      │  (số lượng theo README — xem §4)
│   (gửi file, tạo bình chọn,   │
│   đọc lịch sử, quản trị nhóm) │
│ - zalo_memory: trí nhớ dài hạn│
└───────────────────────────────┘
        │
        ▼
┌───────────────────────────────┐
│ Hermes Agent ("bộ não")       │  Hiểu tin, dùng công cụ, nhớ chuyện cũ,
│                               │  chạy hẹn giờ, đổi model
└───────────────────────────────┘
```

Điểm cốt lõi: **sidecar chỉ là "tay chân"** (giữ phiên Zalo, gửi/nhận tin).
**"Bộ não" là Hermes Agent.** Không có Hermes thì sidecar không tự trả lời:
file `bot-handler.js` ghi rõ đường trả lời dự phòng bằng LLM đã bị bỏ, vì nó
chạy bằng luật phân quyền khác và từng gây lỗi; Hermes rớt thì bot báo thẳng
là chưa sẵn sàng (chỉ báo cho đúng người đang gọi, không lặp lại spam).
Lệnh `/sethome` (lấy UID để cấp quyền chủ) vẫn chạy được khi không có Hermes.

## 2. Từng lớp: dùng lại được không, và bằng chứng trong code

### 2.1 Sidecar Node — DÙNG LẠI NGUYÊN VẸN

- `server.js`: Express 5.2.1 + `ws` 8.21.3, chỉ nghe ở `127.0.0.1`
  (không mở ra ngoài mạng), kiểm tra Host + Origin để chặn trang web lạ
  trỏ tên miền về máy (chống DNS rebinding — ghi trong code).
  Cổng HTTP + trạng thái: `ZCA_PORT`, mặc định **3872**
  (`server.js:318`, `server.listen(PORT, '127.0.0.1')`).
  Trạng thái: `GET /api/status`, `GET /api/health`.
- `hermes-bridge.js`: một WebSocket server riêng trên `ZALO_BRIDGE_PORT`,
  mặc định **3873**. Xác thực bằng token so sánh an toàn thời gian
  (`timingSafeEqual`). Giao thức JSON, mỗi frame một thông điệp, đã ghi rõ
  trong đầu file:
  - Node → Python: `hello`, `message` (có tin Zalo), `ack` (kết quả lệnh).
  - Python → Node: `send`, `typing`, `reaction`, `ping`.
  Khi đã có client Hermes nối, bot nội bộ nhường quyền trả lời cho Hermes
  để tránh trả lời hai lần.
- `control-api.js`: API điều khiển qua HTTP trên cổng 3872, gắn ở `/control`
  (cần Bearer token của dashboard) — gồm `/health`, `/qr/start`,
  `/qr`, `/logout`, `/send`, `/send-file`, `/recall`, `/groups`,
  `/group-members`, `/friends`, `/friend-requests`, `/reminders`,
  `/chat-info`, `/avatars`, `/pinned-threads`, `/board`, `/broadcasts`.
  Đây là đường quan trọng nhất cho MuseAI: **Muse có thể điều khiển sidecar
  bằng HTTP thường, không cần WebSocket và không cần Hermes**.
- `qr-login.js`: đăng nhập bằng QR của zca-js, các trạng thái
  `QRCodeGenerated` → `QRCodeScanned` → hết hạn/từ chối; QR hết hạn thì
  zca-js không tự kết thúc, code phải tự xử lý.
- `auth.js`: phiên lưu ở `data/session.json` gồm **cookie + imei + userAgent**.
  Cookie còn hạn thì đăng nhập lại không cần quét QR. File này chính là
  "chìa khoá đầy đủ" của tài khoản Zalo — phải bảo vệ như mật khẩu, không
  bao giờ copy đi nơi khác hay đưa vào chat/file.
- `zalo-store.js` (qua `server.js`): lịch sử lưu SQLite `data/zalo.sqlite`,
  giữ tin nhắn **365 ngày**, nhật ký thao tác **90 ngày**, tự dọn mỗi 24 giờ.
  Dashboard đọc file này ở chế độ chỉ đọc.
- `rate-limiter.js`: giới hạn tốc độ gửi nằm ở phía sidecar (token bucket:
  5 tin đầu đi ngay, rồi giãn về 20 tin/phút) nên **giữ được cả khi không
  có Hermes**. `dm-rules.js` (quyền nhắn riêng, file `permissions.json`)
  cũng là lớp chặn thứ hai nằm ở sidecar.
- Phụ thuộc Node chỉ có 4 gói (`package.json`): `express`, `ws`, `yaml`,
  `zca-js` 2.1.2. Nhẹ, không cần GPU.

### 2.2 Dashboard — DÙNG LẠI NGUYÊN VẸN

- `dashboard/server.js` + `dashboard/app.js`, cổng mặc định **3880**
  (xác minh trong `dashboard/lib/config.js:5` và test của nó).
  Chỉ nghe ở `127.0.0.1` — muốn xem từ ngoài phải đặt Caddy làm reverse
  proxy (cần tên miền + phê duyệt riêng).
- Chức năng: xem trạng thái, quét lại QR khi đăng xuất, quản lý tài khoản
  khách, phiên chat, phân quyền bot theo nhóm, sức khoẻ máy chủ, nhật ký,
  cảnh báo Telegram. Tạo tài khoản quản trị đầu tiên bằng link dùng một lần
  (hết hạn sau 24 giờ).
- Xem dashboard phải qua **browser live trên VM** (agent cha mở
  `http://127.0.0.1:3880`); không mở thẳng được từ điện thoại vì dashboard
  chỉ nghe ở máy VM.

### 2.3 Cầu WebSocket 3873 — DÙNG LẠI, ĐÂY LÀ "EO HẸP" ĐỂ CHUYỂN

Giao thức đã nhỏ và đã có tài liệu ngay trong code (`hermes-bridge.js`
đầu file). Bất kỳ "bộ não" nào nói được 4 loại tin `send` / `typing` /
`reaction` / `ping` và hiểu 3 loại tin `hello` / `message` / `ack` đều
cắm được vào sidecar thay cho Hermes. **Đây là điểm chuyển kiến trúc:**
không cần viết lại sidecar, chỉ cần viết một "bộ não" mới nói đúng giao
thức này.

### 2.4 Plugin Python của Hermes — PHẢI THAY, KHÔNG DÙNG ĐƯỢC CHO MUSEAI

- `hermes-plugin/zalo/plugin.yaml`: `kind: platform`, tên
  `2anh-zalo-platform`. `adapter.py` import `from gateway.config import
  Platform, PlatformConfig` và `from gateway.platforms.base import
  BasePlatformAdapter, MessageEvent...` — toàn bộ là mã nội bộ của Hermes.
  **MuseAI không có `gateway.*`, không có cơ chế nạp plugin Python kiểu
  Hermes, không có `config.yaml` của Hermes.** Không thể copy thư mục này
  sang MuseAI rồi chạy.
- `hermes-plugin/zalo_tools/plugin.yaml`: `kind: standalone` (cố ý tách
  riêng, vì Hermes nạp plugin platform kiểu "lười" — nạp muộn thì công cụ
  đăng ký sau khi chốt toolset sẽ bị loại sạch). Chứa các toolset
  `zalo_owner` / `zalo_public` / `zalo_cron` / `zalo_cron_member`
  (`tools.py:47-57`). Các module: gửi file/thoại/sticker, đọc lịch sử,
  tạo bình chọn, quản trị nhóm, tra web/học thuật, tạo file/PDF, video,
  trí nhớ người quen, Facebook (`facebook.py` — đăng bài/check Page qua
  Zalo), Xưởng tạo sản phẩm (`studio/`).
- `hermes-plugin/zalo_memory`: trí nhớ dài hạn (`openviking_base`).
- Phụ thuộc Python: `websockets, httpx, pillow, pillow-jxl-plugin,
  python-docx, python-pptx, openpyxl, fpdf2, pymupdf, pdf2docx, yt-dlp,
  youtube-transcript-api, lxml, requests, pyyaml, psutil`.

### 2.5 Hermes gateway ("bộ não") — PHẢI THAY BẰNG CHÍNH MUSEAI

Những việc Hermes làm trong kiến trúc này, MuseAI phải tự làm bằng cơ chế
của mình (xem §3):

| Việc Hermes làm | MuseAI làm bằng gì |
|---|---|
| Hiểu tin nhắn, quyết định trả lời | Chính model Muse + skills trong `~/workspace/custom-skills/` |
| Công cụ (tools) cho agent | Connector mới bọc sidecar (xem §3) + skills/connectors đã có |
| Trí nhớ hội thoại + hồ sơ người quen | `~/MEMORY.md`, file `~/memory/people/*`, SQLite của sidecar (đọc lại lịch sử) |
| Hẹn giờ cho nhóm (`zalo_group_cron`) | Cron của Muse (cơ chế đã dùng cho Facebook/Threads/MyPodcast) |
| Đổi model trong Zalo (`/model`) | Không có tương đương trực tiếp — Muse không đổi model giữa chừng theo lệnh chat; ghi là KHÔNG CHUYỂN |
| Phân quyền chủ / người ngoài | Phải viết lại trong adapter phía Muse: kiểm UID người gửi + giới hạn theo đúng thread, mặc định đóng |

## 3. Thiết kế chuyển sang MuseAI (đề xuất)

```
Tài khoản Zalo (quét QR)
        │
        ▼
┌───────────────────────────────┐
│ Sidecar Node — GIỮ NGUYÊN     │  node server.js (3872) + dashboard (3880)
│ zca-js, SQLite, QR, rate limit│  Chưa cài — cần duyệt Plan rồi mới cài
└───────────────────────────────┘
        │ HTTP /control + /api/status (3872)
        │ WebSocket bridge JSON (3873)
        ▼
┌───────────────────────────────┐
│ Adapter phía Muse — VIẾT MỚI  │  2 lựa chọn (chọn 1 ở duyệt Plan):
│                               │  (a) MCP server (stdio) bọc cầu WS,
│                               │      theo mẫu custom.comfyui-bvpt03
│                               │      (client.py list-tools/call-tool,
│                               │      allowlist từng công cụ);
│                               │  (b) CLI client nhỏ + cron poll SQLite.
│                               │  (a) mạnh hơn, (b) đơn giản hơn.
└───────────────────────────────┘
        │
        ▼
┌───────────────────────────────┐
│ MuseAI ("bộ não")             │  Model + skills + MEMORY.md + cron
│ - Chỉ trả lời khi được tag    │
│ - Chỉ chủ nhân được dùng công │
│   cụ nguy hiểm                │
└───────────────────────────────┘
```

### 3.1 Chiều đi (Muse → Zalo): DỄ

- Gửi tin / file / sticker / bình chọn / thu hồi: gọi `POST /control/send`
  (cần Bearer token của dashboard) hoặc gửi frame `send` qua WebSocket 3873
  (cần bridge token). Token nằm trong file `.env` của repo trên VM, adapter
  đọc từ file lúc chạy — **không đăng ký token này vào hệ thống kết nối của
  Muse** (custom-connector-setup chỉ nhận API key / OAuth 2.0, và từ chối
  scheme mật khẩu / cookie phiên / nhiều bí mật; bridge token là bí mật dùng
  chung nội bộ trên loopback, không phải credential của nhà cung cấp).
- Đọc nhóm / thành viên / lịch sử: `GET /control/groups`, `/group-members`,
  hoặc đọc trực tiếp `data/zalo.sqlite` ở chế độ chỉ đọc (dashboard đã làm
  vậy).

### 3.2 Chiều về (Zalo → Muse): KHÓ — đây là phần quyết định kiến trúc

Sidecar đẩy tin tới qua WebSocket, nhưng **Muse không có kênh nhận đẩy từ
một tiến trình cục bộ**. Không có webhook vào Muse từ daemon trên VM.
Hai cách làm:

- **Cách P (khuyến nghị): cron poll SQLite.** Một cron của Muse chạy mỗi vài
  phút, đọc `data/zalo.sqlite` (chỉ đọc) tìm tin mới trong các thread đã
  duyệt, chỉ chuyển tiếp tin tag bot hoặc tin nhắn riêng của chủ nhân, chống
  trùng bằng ID tin, rồi đưa vào chat chính cho Muse trả lời. Đơn giản,
  bền (VM thay mới vẫn chạy lại được vì cron + file SQLite còn đó), chậm vài
  phút thay vì ngay lập tức. Cần phê duyệt riêng: cron nào, mỗi mấy phút,
  thread nào, và tin nào được chuyển.
- **Cách L: tiến trình nghe WS thường trực + chuyển tiếp.** Cần một daemon
  giữ kết nối WebSocket 3873 rồi "đánh thức" Muse — nhưng không có đường
  đánh thức được hỗ trợ; daemon chỉ có thể ghi ra file rồi vẫn phải có cron
  đọc file đó. Thực chất quay về cách P nhưng phức tạp hơn. Không khuyến nghị
  làm trước.

### 3.3 Các lớp bảo vệ phải viết lại phía Muse

Những thứ hiện nằm trong plugin Python sẽ mất khi bỏ Hermes, phải có lại
ở adapter phía Muse (không thì bot sẽ "mở toang"):

- **Phân quyền theo người gửi**: chỉ UID trong `ZALO_ALLOWED_USERS` mới
  được dùng công cụ chủ; người ngoài trong nhóm chỉ được 15 công cụ công
  khai, không terminal / không đọc file / không browser. (Trong sidecar vẫn
  còn `dm-rules.js` + `permissions.json` làm lớp chặn thứ hai cho tin nhắn
  riêng — giữ lại, không bỏ.)
- **Khoá phạm vi theo thread**: người ngoài chỉ tác động đúng cuộc trò
  chuyện họ đang ở, không truyền `thread_id` của nhóm khác.
- **Chống nhắn dồn**: `flood.py` nằm ở plugin → phải viết lại phía Muse
  (ngưỡng cũ: 6 tin/15 giây thì bot nói một câu rồi im 90 giây, chủ nhân
  được miễn). Giới hạn tốc độ gửi thì đã có sẵn ở sidecar (`rate-limiter.js`).
- **Xác nhận thao tác nguy hiểm**: tương đương `ZALO_CONFIRM_DANGEROUS`
  (mã 6 ký tự) — phía Muse dùng thẻ phê duyệt / hỏi lại người dùng trước
  khi thu hồi tin, đổi tên nhóm, thêm/xoá thành viên.
- **Chỉ trả lời khi được tag** trong nhóm (`ZALO_GROUP_REPLY_ONLY_TAGGED`).

### 3.4 Chạy 24/7 và xung đột phiên

- VM thay mới thì mọi tiến trình đều mất. Muốn bot chạy 24/7 cần một
  dịch vụ giám sát (systemd user unit — runtime có hỗ trợ guest systemd)
  + tự khởi động lại + ghi log. Tiền lệ trên VM này: ComfyUI chạy bằng tay,
  không tự bật lại sau reboot. **Quyết định chạy nền 24/7 cần phê duyệt
  riêng**, không tự tạo service trong lượt này.
- **Một tài khoản Zalo chỉ có một listener tại một thời điểm.** Tài liệu
  thứ cấp và code (`bot-handler.js`, sự cố rớt 3000 lần ngày 02/11/2026)
  đều cho thấy: nếu người dùng mở Zalo trên trình duyệt (chat.zalo.me)
  trong khi sidecar đang nghe, listener sẽ dừng. Nghĩa là phải chọn:
  hoặc sidecar giữ tài khoản bot, hoặc tab trình duyệt giữ — không giữ
  cả hai cùng lúc. Nếu dùng tài khoản cá nhân làm bot thì tab Zalo cá nhân
  của người dùng sẽ xung đột; đây là lý do mạnh nhất để dùng **tài khoản
  Zalo phụ** như README yêu cầu.

## 4. Điểm chưa khớp / chưa xác minh (không đoán)

- **Số công cụ**: README nói 48 công cụ (chủ 47, công khai 15, có trùng);
  `.env.example` ghi chú 31 công cụ chủ + 15 công khai; đếm thô
  `async def zalo_*` trong `hermes-plugin/` được **73 hàm**. **ĐÃ XÁC MINH
  07:09 09/11 (file 11 §1): 73 công cụ thật — 41 chủ + 31 công khai + 1
  chỉ-dùng-cho-cron (`zalo_group_history`), đếm từ bảng đăng ký `TOOLS`
  trong `tools.py`, khớp đúng 73 hàm.** README (48) và `.env.example`
  (31+15) đều cũ, chưa cập nhật theo code.
- **Cổng dashboard 3880**: đã xác minh trong `dashboard/lib/config.js:5`.
- **`/api/status` trả về gì khi không có Hermes**: đã thấy route
  (`server.js:292`) nhưng chưa chạy thật nên chưa biết nội dung trả về
  (kỳ vọng `hermesAttached: false` khi chưa có Hermes — CHƯA XÁC MINH).
- **RAM sidecar chạy thật**: chưa đo (chưa chạy). Chỉ biết RAM VM hiện
  còn 537Mi khả dụng (file 01).
- **Zalo có khoá tài khoản phụ khi chạy sidecar không**: không thể xác minh
  bằng đọc code; chỉ có thể thử với tài khoản phụ và theo dõi. Rủi ro này
  phải nói rõ với người dùng trước khi chạy thật.

## 5. Kết luận: chuyển được không?

**Chuyển được — nhưng không phải "cài repo là xong".** Phần dùng lại được
nguyên vẹn là sidecar + dashboard + giao thức cầu (khoảng một nửa repo,
phần Node). Phần phải viết mới là "bộ não" phía Muse (adapter + phân quyền
+ chiều tin về bằng cron poll). Phần bỏ hẳn là toàn bộ plugin Python của
Hermes và Hermes gateway.

| Thành phần | Verdict | Việc cần làm |
|---|---|---|
| Sidecar Node (server.js, zca-js, SQLite, QR, rate limiter) | GIỮ NGUYÊN | Cài vào `~/workspace/tools/repos/2anh-zalo-bot/`, `npm ci`, chạy thử |
| Dashboard 3880 | GIỮ NGUYÊN | Mở bằng browser live trên VM |
| Cầu WebSocket 3873 (JSON hello/message/ack/send/typing/reaction/ping) | GIỮ NGUYÊN | Làm "eo hẹp" cho adapter mới |
| HTTP control API 3872 (`/control/*`, `/api/status`) | GIỮ NGUYÊN | Đường điều khiển chính cho Muse |
| Plugin Python `hermes-plugin/*` | THAY | Không chạy được trên MuseAI (import `gateway.*`) |
| Hermes gateway (não, cron, skills, `/model`) | THAY | Muse làm não; `/model` không chuyển |
| Trí nhớ dài hạn `zalo_memory` | THAY | Dùng MEMORY.md + `~/memory/people/*` + SQLite lịch sử |
| Chiều tin về (Zalo → Muse) | VIẾT MỚI | Cron poll SQLite (cách P), cần duyệt riêng |
| Lớp bảo vệ (phân quyền, flood, xác nhận nguy hiểm) | VIẾT LẠI | Viết trong adapter phía Muse; giữ `dm-rules.js` ở sidecar |
| Chạy 24/7 | QUYẾT ĐỊNH RIÊNG | Cần service giám sát + phê duyệt riêng |
| VieNeu TTS | KHÔNG KHẢ THI | RAM VM chỉ còn 537Mi, cần ~10GB |

**Khuyến nghị**: đi theo hướng **sidecar + adapter phía Muse, không cài
Hermes** (phương án B trong prompt), làm theo thứ tự: (1) cài sidecar +
dashboard, quét QR bằng tài khoản phụ, kiểm tra `/api/status` + dashboard;
(2) adapter chỉ-đọc (xem nhóm, đọc lịch sử, kiểm tra sức khoẻ) dạng custom
connector theo `custom-connector-setup`, allowlist từng công cụ;
(3) gửi thử MỘT tin trong nhóm kiểm thử đã duyệt; (4) cron poll chiều tin
về; (5) lớp bảo vệ + quyết định chạy 24/7. Mỗi bước có phê duyệt riêng.

**Điều làm đổi khuyến nghị**: nếu người dùng muốn đủ 48 công cụ + skills +
cron trong Zalo mà không viết thêm code nào, thì hướng đúng là **cài Hermes
Agent** (phương án C trong prompt) — nhưng đó là một dự án riêng (nguồn cài,
dung lượng, duy trì hai hệ thống song song) và vẫn chưa giải quyết việc nối
Hermes với MuseAI.

## 6. Việc tiếp theo cần người dùng quyết (Grill, chưa trả lời)

1. **Tài khoản Zalo nào làm bot?** Tài khoản phụ (khuyến nghị — tránh khoá
   tài khoản cá nhân và tránh xung đột với tab chat.zalo.me đang mở) hay
   tài khoản cá nhân.
2. **Hướng nào?** (a) Chuyển sang MuseAI như §5 (viết adapter mới);
   (b) Cài Hermes Agent rồi dùng repo đúng như thiết kế; (c) Chỉ cài sidecar
   + dashboard để xem, không nối "não"; (d) Chỉ đánh giá trên tài liệu.
3. **VieNeu?** Đã có đáp án bằng chứng: KHÔNG (RAM 537Mi). Chỉ cần người
   dùng xác nhận bỏ qua.
4. **Có gửi tin kiểm thử thật không?** Nhóm nào, nội dung chính xác là gì.
   Chưa duyệt thì chỉ kiểm thử ở mức dashboard.
5. **Dashboard xem bằng browser live trên VM** — xác nhận cách này, và
   người dùng sẽ tự quét QR bằng điện thoại nào.
