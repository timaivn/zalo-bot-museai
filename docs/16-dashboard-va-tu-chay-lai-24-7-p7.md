# File 16 — Dashboard nâng cấp + tự chạy lại 24/7 (P7)

**Ngày làm:** 09/11/2026, khoảng 12:02–12:20 +07
**Theo:** file 12 §B P7 (kế hoạch đã duyệt 07:38) + file 13 §A7 (dashboard), §A8 (24/7) + file 09 §3 (rollback). User duyệt P7 riêng lúc 12:01 ("Duyệt P7") — làm P7 trước P3–P6 vì sidecar đã tự dừng 3 lần trong ngày (07:11, 09:05, 11:15), mỗi lần phải khởi động lại tay.
**Trạng thái:** watchdog + cron ĐÃ CHẠY; bản đặc tả dashboard đã viết xong, CHƯA áp dụng vào artifact (parent làm sau); cảnh báo Telegram đã chuẩn bị sẵn, CHƯA bật (chưa có token); "cập nhật một chạm" chỉ làm dạng chỉ-báo, KHÔNG tự sửa code.

> Tiếng Việt đơn giản, viết cho người không biết code. Mọi con số dưới đây đều đo bằng lệnh thật, kèm giờ đo. Watchdog KHÔNG gửi bất cứ tin Zalo nào.

---

## 1. Tóm tắt một dòng

Sidecar Zalo giờ tự sống lại khi dừng: một cron chạy mỗi phút gọi script kiểm tra, hỏng 2 lần liên tiếp mới khởi động lại, có chống khởi động lặp. Đã kiểm chứng bằng cách dừng thật 3 lần. Dashboard thì chưa sửa — file này viết sẵn bản đặc tả chính xác để áp dụng sau.

---

## 2. Tự chạy lại — đã làm xong và đã kiểm chứng

### 2.1. Cơ chế đã chọn: cron watchdog (không dùng systemd)

- Kiểm tra lại systemd lúc 12:0x: `systemctl --user status` vẫn trả `Failed to connect to bus: No medium found` — VM này không có systemd user bus, đúng như §A8 đã kết luận. Nên không cố systemd nữa.
- Cron Muse sống qua VM thay mới (bằng chứng cũ ở §A8: cron `mypodcast-daily-0630` tạo 28/10 vẫn chạy sau lần thay VM 04:40 09/11). Nhưng sidecar thì KHÔNG tự sống qua VM thay mới — cron watchdog chỉ giúp khi VM còn sống mà sidecar dừng. Sau VM thay mới, lượt cron đầu tiên sẽ phát hiện sidecar dừng và khởi động lại — vẫn cần VM hồi phục xong thì cron mới chạy (lần thay VM 04:40, cron mypodcast chạy lại lúc 06:53, chậm ~23 phút so với lịch 06:30).

### 2.2. Script watchdog

File: `~/workspace/goals/zalo-connection-maintenance/hidden_files/zalo-watchdog.py` (stdlib Python, không cần cài thêm gì).

Cách nó làm việc, theo đúng thứ tự:
1. Đọc `/api/health` (chờ tối đa 5 giây). Khỏe = Zalo `logged-in` VÀ listener `connected`. Lưu ý: health.status `degraded` là BÌNH THƯỜNG (do chưa có client cầu nối) — không tính là hỏng.
2. Nếu hỏng: chờ 15 giây, kiểm tra lại lần nữa. Chỉ khi hỏng cả 2 lần mới tính là dừng thật (tránh khởi động lại vì một cú chập chờn ngắn, ví dụ listener đang nối lại).
3. Nếu phiên hết hạn (`needsRelogin=true`): KHÔNG khởi động lại vòng lặp — khởi động lại không sửa được phiên chết, phải quét QR. Ghi log + báo để người kiểm tra.
4. Chống khởi động lặp: tối đa **3 lần trong 30 phút**. Vượt quá thì KHÔNG khởi động nữa, ghi `rate_limited` và báo để người kiểm tra.
5. Khởi động lại = chạy `node server.js` tách hẳn khỏi tiến trình chạy (tương đương `setsid nohup` như các lần khởi động tay), rồi chờ 12 giây và kiểm chứng `/api/status` = logged-in + listener connected rồi mới báo thành công.
6. Ghi log sức khỏe vào `hidden_files/zalo-watchdog-health.log`: chỉ ghi khi đổi trạng thái, khi khởi động lại, và 1 dòng heartbeat mỗi giờ (không ghi mỗi phút để file không phình).
7. Công tắc dừng hẳn: nếu file `hidden_files/zalo-watchdog.off` tồn tại thì script không làm gì (dùng trong quy trình dừng hẳn ở file 09 §3).

### 2.3. Cron watchdog

- Cron `zalo-sidecar-watchdog`, mỗi 1 phút, múi giờ Asia/Ho_Chi_Minh, chủ sở hữu goal `zalo-connection-maintenance`, báo về side chat này. Thân cron đã lưu tại `~/workspace/goals/zalo-connection-maintenance/crons/minutely/zalo-sidecar-watchdog__interval@1m.md`. Lượt chạy đầu 12:08:43 +07.
- Thân cron quy định: khỏe thì im lặng; đã khởi động lại thì báo 1 tin; khởi động thất bại / vượt giới hạn / hết phiên thì báo ngay để người kiểm tra. Không sửa MEMORY.md, không tạo file báo cáo từng lượt.

### 2.4. Kiểm chứng (giờ đo thật)

| Thử nghiệm | Cách làm | Kết quả |
|---|---|---|
| Chạy khô (dry-run), sidecar khỏe | `python3 zalo-watchdog.py --dry-run` lúc ~12:05 | `{"ok": true, "restart": "none"}` — không khởi động thừa. PASS |
| Khởi động lại thật bằng script | Dừng sidecar tay lúc 12:05 (chỉ giết tiến trình node), chạy script | Script chạy 27,4 giây, trả `{"restart": "done", "detail": "logged-in, listener connected"}`; kiểm chứng độc lập: tiến trình node mới, logged-in, listener connected, kho 518 tin. PASS |
| Khởi động lại thật bằng cron | Dừng sidecar tay lúc 12:11:48, KHÔNG chạy script, chờ lượt cron | Lượt cron phát hiện dừng lúc 12:11:49, khởi động lại xong, kiểm chứng lúc 12:12:01: logged-in, listener connected, kho 533 tin. Từ lúc dừng tới lúc chạy lại xong: ~73 giây. PASS |
| Không khởi động thừa khi khỏe | Chạy script lúc sidecar khỏe (sau các lần thử) | `{"ok": true, "restart": "none"}`. PASS |
| Telegram dry-run | `python3 zalo-watchdog.py --test-notify down --dry-run` | In đúng nội dung tin sẽ gửi, không gửi gì đi (chưa có cấu hình). PASS |

### 2.5. Lỗi đã gặp trong lúc thử — và đã sửa

**Lỗi chống khởi động lặp (cooldown 5 phút) — đã bỏ.** Bản đầu có thêm quy tắc "không khởi động lại quá 1 lần trong 5 phút". Trong lúc thử, quy tắc này chặn 2 lượt cron liên tiếp (12:09:01 và 12:10:30) không cho khởi động lại, dù sidecar đã dừng thật từ 12:07:50 — vì lần khởi động tay trước đó (12:05:58) mới cách đó 3 phút. Kết luận: cooldown theo thời gian là sai — sidecar khỏe rồi chết lại là sự cố mới, không phải vòng lặp. Đã bỏ cooldown; chỉ giữ giới hạn 3 lần/30 phút (đủ để chặn vòng lặp thật) + thêm "chờ ân hạn 20 giây": nếu vừa khởi động lại dưới 90 giây trước, chờ 20 giây kiểm tra lại rồi mới quyết — tránh 2 lượt cron chồng nhau cùng khởi động một lúc (lượt sau có thể giết tiến trình lượt trước vừa bật lên khi nó chưa kịp nghe cổng).

**Thời gian thật không như kỳ vọng ban đầu.** File 12 §B P7 kỳ vọng "khởi động lại trong 1 phút". Đo thật: script chạy ~30 giây (chờ kiểm tra lại 15 giây + chờ chạy lại 12 giây), cộng thời gian khởi động agent và lượt chạy bị gộp khi dồn, nên từ lúc dừng tới lúc chạy lại xong khoảng **2–3 phút**. Các lượt cron 1 phút còn bị gộp (cancelled/coalesced) khi lượt trước chạy quá 1 phút — đã thấy 2 lượt bị gộp lúc 12:10:43 và 12:11:43. Vẫn giữ chu kỳ 1 phút (phát hiện nhanh nhất có thể), nhưng không hứa "dưới 1 phút" nữa. Thân cron đã cập nhật con số thật này.

**Bộ đếm khởi động đã reset sau khi thử.** Lúc thử đã dùng hết 3 lần trong 30 phút (12:05:46, 12:11:31, 12:11:49 — trong đó 2 lần do chính các lần dừng thử của P7, không phải sidecar tự hỏng). Để không bị kẹt ở giới hạn ngay sau khi thử xong, đã xóa bộ đếm và ghi rõ vào log (`test_reset` lúc ~12:12). Từ đây bộ đếm đầy đủ 3 lần/30 phút trở lại.

### 2.6. Sau VM thay mới thì cái gì tự về, cái gì làm tay

| Việc | Sau VM thay mới |
|---|---|
| Cron watchdog | Tự về (cron Muse sống qua VM thay mới, đã chứng minh bằng cron mypodcast) — nhưng lượt chạy đầu có thể chậm (lần trước chậm ~23 phút) |
| Sidecar | KHÔNG tự về — nhưng lượt cron watchdog đầu tiên sau khi VM hồi phục sẽ phát hiện nó dừng và khởi động lại (cần phiên `data/session.json` còn nguyên — phiên này nằm trong `~/workspace` nên còn sau khi thay VM) |
| Tin nhắn trong lúc VM chết | Không mất hẳn: sidecar tự kéo lại lịch sử cũ (backfill) khi khởi động lại — đã thấy kho tăng 516 → 533 sau các lần khởi động lại trong P7 |
| Dashboard artifact | Tự về (artifact chạy trên hạ tầng Muse, không phụ thuộc VM này) |

---

## 3. Phát hiện ngoài dự kiến: sidecar tự gửi tin "mất kết nối" khi bị tag

Trong lúc thử P7 (12:05:12–14), nhật ký audit tăng từ 6 lên 10 dòng. Kiểm chứng kỹ trong kho và code (`bot-handler.js`):

- Lúc 12:05:12, Minh Tuấn nhắn trong nhóm `5917001941582041050` (không phải nhóm Tesst): `@Uyển Nhi em liệt kê tin các tin trong nhóm xem nhé, vì có nhiều người mới vào... @Tuấn Phong` — tag bot.
- Sidecar tự trả lời lúc 12:05:14 (audit id 7–8, attempted → succeeded): *"Mình đang mất kết nối với bộ não xử lý nên chưa trả lời được 😔 Bạn nhắn lại giúp mình sau ít phút nhé!"*
- Đồng thời sidecar thử báo cho chủ nhân qua DM (audit id 9–10, attempted → failed, `operation_failed` — không nhắn được cho chính UID của mình).

Đây là hành vi có sẵn của sidecar (`bot-handler.js`: khi không có client cầu nối nào cắm vào — tức hầu hết thời gian, vì adapter chỉ nối vào mỗi lần gọi — mà có người gọi bot thì nó tự trả lời câu đó). **Không phải do watchdog hay adapter gửi** — watchdog không gửi tin Zalo nào, và lớp chặn `guard.mjs` chỉ chặn đường gửi qua adapter, không chặn được đường fallback nội bộ này.

Hệ quả: bot có thể tự trả lời "mất kết nối" trong bất kỳ nhóm nào có người tag nó, kể cả nhóm chưa duyệt — ngoài phạm vi kiểm soát của MuseAI. Nếu user không muốn điều này, cần tắt/sửa fallback trong `bot-handler.js` (sửa code sidecar — cần duyệt riêng, KHÔNG làm trong P7). Ghi ở đây để parent quyết sau.

---

## 4. Dashboard — bản đặc tả chính xác để áp dụng (CHƯA áp dụng)

Artifact `dashboard-zalo-bot` hiện ở v2, 7 action (getoverview, getqrstate, startqrlogin, listdirectory, getgroupmembers, sendmessage, logout), chưa chia sẻ công khai. Task này KHÔNG sửa artifact — phần dưới là đặc tả để parent áp dụng bằng `artifact.edit` sau.

### 4.1. Cái đã kiểm chứng được để viết đặc tả

- Máy chủ artifact chạy Node trên cùng VM (đã gọi được sidecar qua `127.0.0.1:3872` — dashboard đang hiển thị trạng thái live thật qua `getoverview`).
- `node:sqlite` có sẵn trên Node v24.22.1 của VM (kiểm chứng lúc 12:0x: `require('node:sqlite')` chạy được) — máy chủ artifact có thể đọc kho SQLite **chỉ đọc** (`mode: 'read'`) mà không cần cài thêm thư viện. **Parent kiểm chứng lại khi áp dụng** (môi trường chạy của máy chủ artifact có thể khác shell này).
- Các truy vấn dưới đây đã chạy thật trên kho lúc 12:0x (516 tin): theo loại tin `webchat` 258, `chat.photo` 223, `chat.recommended` 11, `chat.video.msg` 10, `chat.sticker` 5, `share.file` 3, `group.poll` 3, `chat.delete` 2, `chat.voice` 1; tin của bot (`is_self=1`) 25; top người gửi 30 ngày: Nguyễn Viết Dũng 50, Pp Nội Thất Ô Tô Đông Anh 27, Nguyễn Quang Vinh 20, Qúy Thp - Auto 15, Tỷ Phú Thp Auto 14; nhóm nhiều tin nhất: thread `9001000221095695662` 266 tin; nhóm Tesst vẫn 2 tin; audit 6 dòng (lúc đo; sau thử P7 là 10 dòng, xem §3).
- Lưu ý về dữ liệu: kho hiện tại chủ yếu là tin ngày 09/11 (backfill mới kéo được bấy nhiêu trang) — insight theo ngày sẽ đầy dần theo thời gian, không phải lỗi truy vấn.

### 4.2. Action mới cần thêm vào artifact

| Action | Đầu vào | Trả về (dữ liệu) | Nguồn dữ liệu |
|---|---|---|---|
| `getinsights` | `{days: 7}` (mặc định 7, tối đa 30) | Top 10 người gửi (tên + số tin, chỉ tin không phải của bot); tin theo ngày (mảng ngày → số tin); tin của bot (số tin + tỉ lệ); tin theo loại (text/ảnh/video/sticker/voice/link/file/poll); top 5 hội thoại nhiều tin nhất (id + loại + số tin) | Đọc SQLite chỉ đọc bằng `node:sqlite`, đường dẫn kho lấy từ cùng cấu hình sidecar mà `getoverview` đang dùng |
| `gethealthhistory` | `{hours: 24}` (mặc định 24, tối đa 168) | Mảng điểm sức khỏe: mỗi dòng log của watchdog (`ts`, `event`: ok/down/restarted/restart_failed/rate_limited/needs_relogin/heartbeat) trong khoảng giờ yêu cầu + trạng thái hiện tại từ `/api/health` | Đọc file `~/workspace/goals/zalo-connection-maintenance/hidden_files/zalo-watchdog-health.log` (mỗi dòng là 1 JSON) + gọi `/api/health` như `getoverview` đang làm |
| `getupdatecheck` | `{}` | `{local_head, remote_head, behind_by, latest_tags[5], has_update}` — chỉ báo, KHÔNG tự cập nhật | Chạy đúng 3 lệnh cố định, không nhận đầu vào từ người dùng: `git -C <repo> rev-parse HEAD`, `git ls-remote origin HEAD`, `git tag --sort=-v:refname` (lấy 5 tag đầu). Đã kiểm chứng: `git ls-remote` chạy được qua proxy của VM, HEAD hiện tại `9ab5510` bằng remote HEAD → hiện không có bản mới |
| `gettelegramstatus` | `{}` | `{configured: true/false, chat_linked: true/false}` — KHÔNG trả token, KHÔNG trả chat ID đầy đủ (chỉ hiện đã nối hay chưa) | Đọc sự tồn tại của file cấu hình Telegram (xem §5); `chat_linked` = đã có chat ID trong file |
| `getinsightsummary` | `{}` | `{generated_at, topics[≤6], mood, open_questions[≤5]}` hoặc `{available: false}` nếu chưa có | Đọc file `~/workspace/goals/zalo-connection-maintenance/hidden_files/insight-summary.json` (xem §4.3) |

### 4.3. Tóm tắt chủ đề bằng AI — làm bằng cron Muse, không phải nút dashboard

File 13 §A7 đã kết luận: không rõ nút dashboard có gọi được agent Muse không. Nên thiết kế như sau (parent tạo khi áp dụng):
- Cron mới `zalo-insight-daily`, mỗi ngày 1 lần (giờ do parent chọn, gợi ý 06:00): đọc tin 24h qua từ kho SQLite (tối đa 30.000 ký tự transcript), Muse tóm tắt thành JSON `{topics ≤6, mood, open_questions ≤5}` và ghi vào `insight-summary.json` (giới hạn: tối đa 10 lần tóm tắt/ngày, theo đúng trần của dashboard gốc `ZALO_INSIGHT_DAILY`).
- Dashboard chỉ đọc file đó qua `getinsightsummary`, không gọi agent. Nếu chưa có file thì tab insight hiện "chưa có bản tóm tắt".

### 4.4. Quy tắc giữ nguyên khi áp dụng

- **KHÔNG bịa "active gần nhất":** sidecar không có mốc hoạt động theo từng hội thoại — tab Hội thoại vẫn chỉ hiện danh sách đã ghim + tối đa 8 nhóm/người vừa thao tác (như v2 hiện tại), không thêm cột "hoạt động gần nhất" giả.
- Insight chỉ đếm từ kho SQLite; tin chưa backfill hết thì số liệu chỉ phản ánh phần đã có — ghi rõ phạm vi ngày trong giao diện.
- Không thêm action gửi tin mới nào; `sendmessage` hiện có giữ nguyên (chỉ chạy khi user bấm gửi trong dashboard + xác nhận).

---

## 5. Cảnh báo Telegram — đã chuẩn bị, chưa bật

- **Đã kiểm chứng:** `https://api.telegram.org/` gọi được từ VM (trả HTTP 302 lúc 12:0x — tới được máy chủ Telegram, chỉ là chưa có token nên chưa gọi API thật). Script watchdog đã có sẵn hàm gửi (`telegram_send`): gửi `sendMessage` tới `https://api.telegram.org/bot<token>/sendMessage` bằng thư viện chuẩn của Python (tự dùng proxy của máy).
- **Dry-run đã chạy:** `python3 zalo-watchdog.py --test-notify down --dry-run` in đúng nội dung tin sẽ gửi, ví dụ: `[Zalo] Sidecar da dung luc 12:05 09/11 (...). Watchdog se khoi dong lai.` — không gửi gì đi.
- **Chưa bật vì chưa có token.** Để bật, user cần cấp 2 thứ (qua secure entry, KHÔNG chat thường, KHÔNG ghi vào file chat):
  1. **Bot token** — tạo bot mới ở @BotFather trên Telegram, lấy token (định dạng `số:...`). Lưu ý: không dùng trùng token bot Telegram của trợ lý khác (file 13 §A7).
  2. **Chat ID** — ID chat Telegram của user để nhận cảnh báo (lấy bằng cách nhắn cho bot rồi đọc `getUpdates`, hoặc dùng bot @userinfobot).
- Khi có 2 thứ đó, parent tạo file `~/workspace/goals/zalo-connection-maintenance/hidden_files/telegram.json` quyền 0600, nội dung `{"bot_token": "...", "chat_id": "..."}` — rồi chạy thử `--test-notify down` (không có `--dry-run`) để gửi 1 tin thử tới đúng chat. Token không bao giờ in ra log hay file khác.
- Tin cảnh báo sẽ gửi: sidecar dừng, đã chạy lại, khởi động thất bại, vượt giới hạn, phiên hết hạn. Khi chưa có token, script ghi `not_configured` và vẫn chạy bình thường — không báo lỗi.

---

## 6. "Cập nhật một chạm" — chỉ làm dạng chỉ-báo

Theo file 12 §B P7 + file 13 §A7: bên Muse KHÔNG có tương đương tự động, và mọi `git checkout` / `npm ci` / khởi động lại đều là thay đổi code, cần duyệt riêng từng lần. Thiết kế đã chốt:
- Dashboard action `getupdatecheck` (§4.2) chỉ báo: có bản mới không (so `git ls-remote origin HEAD` với `HEAD` local + 5 tag mới nhất), kèm số commit chênh lệch.
- Nếu có bản mới: dashboard hiện banner "Có bản mới <tag/commit> — bấm để xem thay đổi", KHÔNG có nút cập nhật tự động. User duyệt → cập nhật tay (git checkout tag / pull, `npm ci` nếu lock đổi, chạy lại bộ cài của mã mới, khởi động lại sidecar).
- Đã kiểm chứng đường kiểm tra: `git ls-remote` chạy được; remote là fork của user (`https://github.com/timaivn/2anh-zalo-bot`); HEAD hiện tại `9ab5510` (v2.66.1) bằng remote HEAD → lúc đo không có bản mới.

---

## 7. Ghi chú vận hành

**Ai khởi động lại, khi nào:**
| Tình huống | Ai làm | Cách làm |
|---|---|---|
| Sidecar dừng khi VM còn sống | Cron watchdog tự làm (mỗi phút kiểm tra, ~2–3 phút chạy lại xong) | Không cần làm gì; chỉ nhận tin báo nếu khởi động thất bại hoặc vượt giới hạn |
| VM thay mới | Cron watchdog tự phát hiện ở lượt chạy đầu sau khi VM hồi phục và khởi động lại | Không cần làm gì, nhưng lượt chạy đầu có thể chậm (lần trước chậm ~23 phút) |
| Phiên Zalo hết hạn (`needsRelogin`) | Người dùng | Quét QR đăng nhập lại trong dashboard (watchdog KHÔNG tự sửa được, sẽ báo) |
| Khởi động lại thất bại / vượt 3 lần/30 phút | Người dùng + Muse kiểm tra | Đọc log (dưới đây), kiểm tra sidecar tay |
| Muốn dừng hẳn | Người dùng duyệt (file 09 §3) | Xem "Cách dừng hẳn" dưới đây |

**Log ở đâu:**
- Sức khỏe + lần khởi động: `~/workspace/goals/zalo-connection-maintenance/hidden_files/zalo-watchdog-health.log` (mỗi dòng 1 JSON: `ts`, `event`, `detail`).
- Trạng thái watchdog: `~/workspace/goals/zalo-connection-maintenance/hidden_files/zalo-watchdog-state.json` (lần khởi động gần nhất, lần heartbeat gần nhất, có đang khỏe không).
- Log chi tiết sidecar: `/tmp/zalo-sidecar.log` (ghi đè mỗi lần khởi động lại — chỉ giữ lần chạy hiện tại; muốn xem log cũ thì đọc trước khi nó khởi động lại).
- Tin nhắn + audit: kho SQLite `~/workspace/tools/repos/2anh-zalo-bot/data/zalo.sqlite` (đọc chỉ đọc; sao chép phải kèm `-wal`/`-shm` vì đang ở chế độ WAL).

**Cách dừng hẳn (bổ sung cho file 09 §3):**
1. Tắt cron `zalo-sidecar-watchdog` (tắt, không xóa — để bật lại sau này nếu cần).
2. Tạo file `hidden_files/zalo-watchdog.off` (công tắc dừng hẳn — script sẽ không làm gì khi file này tồn tại).
3. Dừng cron `zalo-inbox-poll` (nếu đã tạo).
4. Dừng sidecar (tiến trình `node server.js`) và đóng dashboard.
5. Phiên đăng nhập vẫn nằm ở `data/session.json` — muốn đăng xuất hẳn thì bấm Đăng xuất trong dashboard (xoá phiên phía sidecar).
6. Muốn gỡ repo: xoá thư mục `~/workspace/tools/repos/2anh-zalo-bot/` (chỉ làm khi người dùng duyệt riêng; `.env` và phiên sẽ mất theo).

---

## 8. Còn chưa làm được / cần quyết tiếp

1. **Áp dụng bản đặc tả dashboard (§4) vào artifact `dashboard-zalo-bot`** — để parent làm bằng `artifact.edit` (cần kiểm chứng lại khi áp dụng: máy chủ artifact có đọc được file SQLite / file log / chạy được `git` không; môi trường của nó có thể khác shell này).
2. **Cấp bot token + chat ID Telegram** (§5) để bật cảnh báo thật — user cấp qua secure entry; sau đó gửi 1 tin thử.
3. **Tạo cron `zalo-insight-daily`** (§4.3) để có bản tóm tắt chủ đề hằng ngày cho dashboard — parent tạo khi áp dụng dashboard.
4. **Quyết về tin fallback "mất kết nối"** (§3): có tắt/sửa fallback trong `bot-handler.js` không (để bot không tự trả lời trong nhóm chưa duyệt khi bị tag)? Cần duyệt riêng vì là sửa code sidecar.
5. **Skill soạn đề/giáo án** (mục trong P7): BỎ QUA như kế hoạch dặn (chỉ làm nếu user cần — user chưa nói cần).
6. Thân cron `zalo-inbox-poll` còn 1 câu cũ ("adapter cố ý không có công cụ gửi" — nay `zalo_send_text` đã mở) — chờ duyệt riêng, không thuộc P7.

---

## 9. Lớp giám sát systemd — thêm 13:39–13:45 09/11 (sau vụ VM reboot 13:15)

**Vì sao làm:** VM reboot lúc 13:15:19 làm sidecar chết theo (chạy tay, không tự bật lại); watchdog phải mất ~86 giây mới bật lại được. User hỏi "khi VM restart, làm sao service tự chạy lại, có cần linger không".

**Kết luận kiểm chứng: linger KHÔNG dùng được.** PID 1 của VM đúng là systemd (255), system manager chạy tốt (`systemctl status` → running, 241 unit), nhưng KHÔNG có user bus/logind: `systemctl --user` → "Failed to connect to bus: No medium found", `loginctl` → "Failed to connect to bus". Không có user manager thì không có user service, không bật được linger. Đáp án là **service hệ thống** (không phải user service).

**Thiết kế 2 lớp (đã làm xong + kiểm chứng):**
- **Lớp 1 — service hệ thống `zalo-sidecar`** (`WantedBy=default.target` — target mà guest thật sự boot tới). `Restart=always`, `RestartSec=10`, giới hạn 5 lần/120 giây. Chạy dưới root (đúng như cách chạy tay trước giờ), `WorkingDirectory` = thư mục repo, `ExecStart=/usr/bin/node server.js`, `MemoryMax=1G`.
- **Điểm then chốt — proxy:** listener Zalo chỉ nối được qua proxy egress, mà biến proxy (`HTTPS_PROXY`, `NO_PROXY`, `NODE_USE_ENV_PROXY`) chỉ có trong shell của agent, KHÔNG có trong môi trường của system manager (`systemctl show-environment` trống). Unit dùng `EnvironmentFile=/etc/environment` — file do runtime tạo lại mỗi lần boot, chứa đủ biến proxy. Unit chỉ trỏ tới file đó, KHÔNG copy giá trị nào (trong đó có credential của proxy) vào unit.
- **Lớp 2 — watchdog cron (đã nâng cấp):** `restart_sidecar()` nay khởi động lại bằng `systemctl restart`, và nếu file unit trong `/etc` bị mất (VM thay mới xoá /etc) thì tự copy lại từ bản chính trong home + `daemon-reload` + `enable`. Chạy tay `node server.js` chỉ còn là đường dự phòng khi systemctl hỏng. Các luật cũ giữ nguyên: 2 lần hỏng liên tiếp mới tính dừng, tối đa 3 lần/30 phút, `needsRelogin` thì không khởi động vòng lặp, công tắc `zalo-watchdog.off` vẫn dùng được.
- **Bản chính của unit:** `~/workspace/goals/zalo-connection-maintenance/hidden_files/zalo-sidecar.service` (trong home nên sống qua VM thay mới; bản trong `/etc/systemd/system/` chỉ là bản cài).

**Kiểm chứng đã làm (13:43–13:44):**
- (a) Chuyển từ chạy tay sang service: health logged-in + listener connected, tiến trình có đủ biến proxy trong môi trường, chỉ 1 tiến trình, log ra journal (`journalctl -u zalo-sidecar`).
- (b) Giả crash: `kill -9` pid chính lúc 13:43:24 → systemd tự bật lại (pid mới, NRestarts=1), listener nối lại sau vài giây, tin mới vẫn về (647 tin, có DM Thanh Hiếu 13:43:46).
- (c) Giả VM thay mới: dừng service + xoá unit khỏi /etc + `daemon-reload`, chạy watchdog tay → watchdog tự cài lại unit từ home, enable, khởi động qua systemd, kiểm chứng logged-in + listener connected (log watchdog: down 13:44:22, restarted 13:44:34 "(systemd)").
- Lỗi đã sửa lúc làm: `StartLimitIntervalSec`/`StartLimitBurst` phải đặt ở mục `[Unit]`, không phải `[Service]` (để sai thì systemd bỏ qua không báo lỗi nặng — `systemd-analyze verify` chỉ cảnh báo).

**Còn CHƯA kiểm chứng:** một lần VM reboot thật để thấy unit tự bật từ boot (không ép reboot được). Watchdog là lưới an toàn cho trường hợp đó: sau boot nó sẽ cài lại unit + bật service trong ~1–2 phút. Log sidecar nay có 2 nơi: journal (`journalctl -u zalo-sidecar`) cho lần chạy qua service; `/tmp/zalo-sidecar.log` chỉ còn dùng khi watchdog phải chạy tay dự phòng (xem §"Log ở đâu" ở trên — dòng về /tmp nay chỉ đúng cho trường hợp dự phòng).

**Dừng hẳn service:** `systemctl disable --now zalo-sidecar` + tạo file `zalo-watchdog.off` (để watchdog không bật lại) + tắt cron watchdog nếu muốn dừng luôn việc giám sát.
