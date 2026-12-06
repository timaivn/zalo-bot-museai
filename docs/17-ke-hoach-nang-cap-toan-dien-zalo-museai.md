# 17 — Kế hoạch toàn diện nâng cấp MuseAI + Zalo (áp dụng đầy đủ tools + 6 mục mới)

> **CHỜ DUYỆT PLAN — Checkpoint 2.** Chưa có dòng duyệt chuẩn thì chưa chạy phase nào.
> Approved: 2026-11-09 13:02 +07 — qua widget duyệt plan ("Duyệt Plan, làm Phase A")
> Viết ngày 2026-11-09, sau khi user nói (12:57): "tôi duyệt và cần áp dụng
> đầy đủ tất cả các tools cho zalo sidecar (custom.zalo-sidecar)" + 6 mục.
> Ngôn ngữ: tiếng Việt đơn giản, cho người không biết code.
>
> **Quy tắc đọc file này:** duyệt plan này là duyệt HƯỚNG ĐI + THỨ TỰ, KHÔNG
> phải duyệt từng công cụ nguy hiểm bên trong. 15 công cụ nguy hiểm
> (quản trị nhóm, kết bạn, đổi hồ sơ...), công cụ gửi thoại, công cụ tạo
> file và bật AI chat tự động vẫn cần duyệt RIÊNG từng cái ở cổng của
> phase đó — đúng luật đã chốt ở file 12 §E (user đã duyệt file 12 lúc
> 07:38 09/11). Không có secret nào trong file này (không token, không
> cookie/session, không ID giọng, không OTP, không UID người khác ngoài
> id nhóm Tesst đã duyệt).

## §0. Tóm tắt — "áp dụng đầy đủ" nghĩa là gì

**Hiện trạng lúc viết (12:57 09/11):** adapter `custom.zalo-sidecar` v1.3
có **23 công cụ** (15 đọc + gửi chữ `zalo_send_text` + 7 tra cứu công
khai). Repo gốc có **73 công cụ** (file 12 §C). Dashboard v4 (5 tab,
12 action). Watchdog + cron poll + cron tóm tắt hằng ngày đang chạy.

**"Áp dụng đầy đủ tất cả các tools" = làm hết các phase còn lại của
file 12 (P3–P6) + 6 mục mới dưới đây.** Không làm 6 công cụ
`zalo_fb_*` (đã có connector Facebook riêng — file 12 §C1).

| Mục user yêu cầu | Tên gọi trong plan | Gắn với phase file 12 nào |
|---|---|---|
| 1. Mọi event trigger lưu về SQLite, nâng cấp schema để lưu đủ trường user/group | **Nền dữ liệu** (Phase A) | Mới — file 12 chưa có (kho lúc đó chỉ có tin nhắn) |
| 2. Cron giao tiếp với zalo-js toàn diện in-out, đối chiếu setup của Hermes | **Cron in-out** (Phase B) | P3 (hẹn giờ + nhắc việc + kho tài liệu) |
| 3. Tổng hợp thông tin lên dashboard đầy đủ, ý nghĩa hơn | **Dashboard tổng hợp** (Phase C) | P7 đã xong phần vận hành; đây là phần nội dung |
| 4. Tổng hợp đánh giá hằng ngày, cập nhật dashboard | **Đánh giá hằng ngày** (Phase D) | Mới — mở rộng cron `zalo-insight-daily` đã tạo 12:20 |
| 5. Prompt wrap để trích xuất thông tin trên SQLite + hỏi đáp tra cứu từ Zalo | **Hỏi đáp kho tin** (Phase E) | Mới — dạng skill/prompt, chỉ đọc |
| 6. Tạo knowledge, MuseAI tích hợp như AI chat cho từng cá nhân / nhóm khi được chỉ định, có HITL | **Knowledge + AI chat** (Phase F) | P4 (trí nhớ từng người) + P6 (mở cho người lạ) |

**Thứ tự làm:** A → B → C → D → E → F. A là nền (không có kho đủ thì
B–F đều thiếu dữ liệu); F làm cuối vì rủi ro cao nhất (AI trả lời
người khác thay chủ nhân). P3–P6 của file 12 được làm xen trong B, E, F
(xem §7).

**Cái gì KHÔNG thể ngang Hermes — nói rõ trước:**
- **Không có đẩy tin gần-thời-gian-thực.** Muse chỉ poll (cron 2 phút
  cho tin nhắn, 1 phút cho watchdog). Độ trễ trả lời tối thiểu ~2 phút
  (file 13 §A1). Hermes nghe trực tiếp nên nhanh hơn.
- **Listener phát 3 loại event nghiệp vụ + event vòng đời:** `message`,
  `group_event`, `friend_event` (đo ở `bot-handler.js:179-186` —
  **sửa lại:** bản đầu file này ghi nhầm chỉ 2 loại; thực tế có cả
  `friend_event`) + `connected` / `disconnected` / `closed` / `error`.
  Reaction, đã xem, đang gõ KHÔNG phải event của listener — muốn có
  thì phải gọi API hỏi thêm (poll), không nghe trực tiếp được.
- **Không có tài khoản phụ.** Mọi thử nghiệm đều chạy trên tài khoản
  cá nhân của user (Q1 đã chốt 00:59 09/11). Tool nguy hiểm/kết bạn
  chỉ thử sau duyệt riêng, trên nhóm Tesst trước.

## §1. Mục 1 — Mọi event lưu về SQLite (Phase A: Nền dữ liệu)

### 1.1. Kho hiện tại có gì (đo ở `zalo-store.js:136-185`)

4 bảng, chế độ WAL (sao chép phải kèm `-wal`/`-shm`):

| Bảng | Ghi gì | Thiếu gì cho 6 mục |
|---|---|---|
| `messages` (15 cột) | Tin nhắn: thread, người gửi (UID + 1 tên), nội dung, loại tin, giờ, của bot hay không, nguồn (live/backfill) | Chỉ 1 tên người gửi (không có alias riêng); không có trạng thái đã đọc, reaction, file đính kèm, tin trích dẫn |
| `audit_log` (13 cột) | Nhật ký thao tác gửi/nhận (attempted → succeeded/failed), không lưu nội dung tin, không lưu ai duyệt | Đủ dùng, giữ nguyên |
| `recalled_heads` | Dấu tin bot đã thu hồi (băm đầu nội dung, không lưu chữ) | Đủ dùng, giữ nguyên |
| `backfill_state` | Trạng thái tải tin cũ | Đủ dùng, giữ nguyên |

### 1.2. Bảng mới cần thêm (nâng cấp schema)

Thêm bằng `CREATE TABLE IF NOT EXISTS` (không sửa bảng cũ, không mất
tin đã có; chạy 1 lần lúc sidecar khởi động — như cách `zalo-store.js`
đã làm). Mỗi bảng có `account_id` + `updated_at_ms` để sau này tách
được theo tài khoản.

| Bảng mới | Lưu gì (trường chính) | Lấy từ đâu |
|---|---|---|
| `users` | UID, alias (`name`), tên hiển thị (`zaloName`), username, số điện thoại, avatar, giới tính, trạng thái, là bạn hay chưa, lần nhắn cuối | `/control/friends` (1.354 bạn, 1 lần gọi) + `getUserInfo` khi cần chi tiết; cập nhật mỗi ngày 1 lần + khi có tin mới từ UID lạ |
| `groups` | ID nhóm, tên, trưởng/phó, số thành viên, link mời, cài đặt nhóm, lần hoạt động cuối | `/control/groups` (609 nhóm) + `getGroupInfo` khi cần; cập nhật mỗi ngày 1 lần |
| `group_members` | Nhóm + UID + vai trò (trưởng/phó/thành viên) + ngày vào | `/control/group-members` theo từng nhóm (chỉ nhóm đã duyệt + Tesst trước, rồi mở rộng) |
| `events` | Mọi event listener nhận được: loại (`message`/`group_event`), thread, UID, nội dung event (vào/ra nhóm, đổi tên nhóm, đổi avatar...), giờ | Listener của sidecar ghi thẳng khi event tới (xem 1.3) |
| `reactions` | Tin nào + ai + reaction gì + giờ | **Chỉ ghi được khi gọi API hỏi** (không phải event listener) — poll theo tin mới trong 24h, hoặc bỏ qua nếu user thấy không cần (quyết ở cổng Phase A) |
| `reminders` | Việc nhắc: ai tạo, hội thoại nào, nội dung, giờ nhắc, lặp lại, đã xong chưa | `getListReminder` + Control API `/control/reminders` |
| `group_crons` | Việc hẹn giờ của nhóm: ai tạo, nhóm nào, prompt, lịch lặp, lần chạy cuối, trạng thái | Do Muse tạo + ghi khi member tạo job (Phase B) |
| `daily_evals` | Đánh giá hằng ngày (Phase D): ngày, số liệu, chủ đề, tâm trạng, câu hỏi mở | Cron `zalo-insight-daily` ghi (Phase D) |
| `kb_index` | Chỉ mục kho tài liệu: đường dẫn file, chủ đề, nhóm/người được dùng, lần dùng cuối | Cron quét kho tài liệu mỗi ngày (Phase F) |

### 1.3. Event nào lưu được, event nào không

- **Lưu được ngay (listener phát ra):** tin nhắn mới (`message`: chữ,
  ảnh, thoại, video, sticker, file, poll, link) + sự kiện nhóm
  (`group_event`: có người vào/ra, đổi tên nhóm, đổi trưởng/phó...) +
  sự kiện kết bạn (`friend_event`: có lời mời mới, được chấp nhận...) +
  vòng đời listener (`listener_connected` / `listener_disconnected` /
  `listener_closed` — để biết lúc nào bot điếc).
  Cách làm: sidecar ghi thêm vào bảng `events` + cập nhật `users` /
  `groups` ngay khi listener nhận được (đã sửa `bot-handler.js` +
  `hermes-bridge.js` + `zalo-store.js` ở Phase A; hàm ghi bọc try/catch
  riêng nên không làm hỏng đường lưu tin chính).
- **Không nghe trực tiếp được:** reaction, đã xem, đang gõ — sidecar
  không phát event này. Muốn có thì poll API theo tin mới (tốn lượt
  gọi, chỉ làm cho tin trong 24h gần nhất). Mặc định Phase A KHÔNG
  làm reactions — chỉ làm nếu user quyết là cần ở cổng Phase A.
- **Lấy bằng poll định kỳ (không phải event):** danh sách bạn bè,
  danh sách nhóm, thành viên nhóm, nhắc việc — cron mỗi ngày 1 lần
  (06:10, sau cron tóm tắt 06:00) gọi API và ghi đè/cập nhật bảng.

### 1.4. Kiểm chứng (V-A)

- Tạo 1 bảng mới → sidecar khởi động lại vẫn chạy, tin cũ còn đủ.
- Gửi 1 tin test trong Tesst → bảng `events` có dòng mới trong 5 giây,
  bảng `messages` vẫn ghi như cũ (không trùng, không mất).
- Chạy cron cập nhật bạn bè/nhóm 1 lần → bảng `users` đủ 1.354 bạn,
  `groups` đủ 609 nhóm, alias + tên hiển thị tách riêng 2 cột (15 bạn
  có 2 tên khác nhau hiện đúng cả hai).
- Dừng sidecar giữa chừng rồi chạy lại → không mất bảng, không trùng
  dòng (khoá chính chặn trùng).

### 1.5. Cổng duyệt Phase A (quyết trước khi làm)

- **G1. Giữ tin bao lâu?** Hiện tin nhắn giữ 365 ngày. Bảng mới giữ
  bao lâu (users/groups vô hạn? events 365 ngày? reactions 30 ngày?).
- **G2. Có lưu reactions không?** (tốn lượt poll; mặc định KHÔNG).
- **G3. Có sửa code sidecar không?** (ghi event cần sửa `bot-handler.js`
  + `zalo-store.js` — duyệt sửa code, không tự sửa.)

## §2. Mục 2 — Cron giao tiếp với zalo-js toàn diện in-out (Phase B)

### 2.1. Hermes làm gì (đối chiếu code gốc — đã đo)

| Tính năng Hermes | Repo gốc làm bằng gì | Bên MuseAI làm bằng gì |
|---|---|---|
| Thành viên nhóm tự tạo việc hẹn giờ | `zalo_group_cron` (create/list/remove); giới hạn: tối đa 3 việc/người, 10 việc/nhóm, lặp tối đa 1 lần/ngày, prompt ≤1000 ký tự, tên ≤80 ký tự (đối chiếu `tools.py:2900-2904`) | Cron của Muse (1 cron / 1 việc hẹn giờ) + bảng `group_crons` (§1.2) |
| Job chạy chỉ được dùng 5 công cụ | `CRON_MEMBER_TOOLS` = `zalo_web_search`, `zalo_web_read`, `zalo_kb_list`, `zalo_kb_read`, `zalo_group_history` | Adapter đã có đủ 5 công cụ này (v1.3); cron job chỉ được gọi 5 cái đó (ghi rõ trong thân cron) |
| Quét prompt trước khi tạo job | `_scan_cron_prompt` (thuộc Hermes core, KHÔNG có trong repo) | Viết lại bằng tay: chặn lệnh ẩn, từ khoá đe doạ, prompt đòi dùng công cụ ngoài 5 cái cho phép; prompt không qua quét thì không tạo job |
| Nhắc việc | `zalo_create_reminder` / `zalo_list_reminders` / `zalo_remove_reminder` (cầu `createReminder` / `getListReminder` / `removeReminder` + `/control/reminders`) | Thêm 3 công cụ đọc-ghi nhắc việc vào adapter (cần duyệt mở, vì tạo nhắc việc là ghi dữ liệu thật) |
| Kho tài liệu + skill cho job chạy | `zalo_kb_list`, `zalo_kb_read` (kho file `ZALO_KB_DIR`), `zalo_skill_list`, `zalo_skill_read` | Kho = thư mục tài liệu trong workspace (quyết ở cổng Phase B); skill = skill nào được lộ ra ngoài (quyết ở cổng Phase B) |
| Chiều tin vào (in) | Listener Hermes nghe trực tiếp | Cron poll `zalo-inbox-poll` mỗi 2 phút (đã có) — độ trễ tối thiểu ~2 phút, không ngang Hermes được (file 13 §A1) |
| Chiều tin ra (out) | Bot gửi trực tiếp trong nhóm | Adapter `zalo_send_text` (đã mở, qua guard) + dashboard `sendmessage` (bấm tay) — mọi tin ra đều qua duyệt nội dung trước (P2 §6) |

### 2.2. Luồng in-out đầy đủ (chốt)

```
Zalo → listener sidecar → SQLite (Phase A) → cron poll 2 phút
  → khớp: tag bot trong nhóm đã duyệt / DM chủ nhân / job hẹn giờ tới giờ
  → đọc ngữ cảnh (lịch sử + users + kb) → soạn câu trả lời (nháp)
  → HITL: user duyệt đúng nội dung → gửi qua adapter (guard kiểm tra)
  → ghi audit + cập nhật SQLite (tin bot đã gửi, ai duyệt, lúc nào)
```

Riêng job hẹn giờ của nhóm: thành viên gõ lệnh tạo job trong nhóm →
quét prompt → tạo cron Muse → tới giờ cron chạy, chỉ dùng 5 công cụ
cron_member → soạn kết quả → gửi vào đúng nhóm đó (chỉ nhóm đã duyệt).

### 2.3. Kiểm chứng (V-B)

- Tạo 1 việc hẹn giờ test trong Tesst (tạo/xem/xoá); job chạy đúng
  giờ, chỉ dùng 5 công cụ cron_member (kiểm tra log: không gọi công
  cụ chủ); vượt giới hạn (người thứ 4 tạo việc thứ 4, nhóm thứ 11)
  bị từ chối đúng; prompt chứa lệnh ẩn bị quét chặn.
- Nhắc việc tạo/xem/xoá đúng trong 1 hội thoại.
- Luồng in-out 1 vòng đầy đủ (tin vào → nháp → duyệt → gửi → audit)
  chạy đúng trong Tesst, không sót bước nào.

### 2.4. Cổng duyệt Phase B

- **G4. Ai được tạo việc hẹn giờ?** (chỉ chủ nhân hay mọi thành viên
  nhóm đã duyệt; giới hạn giữ nguyên như gốc hay đổi.)
- **G5. Kho tài liệu là gì + skill nào được lộ ra ngoài?** (thư mục
  nào trong workspace; skill nào thành viên được xem.)
- **G6. Quy tắc quét prompt** (chặn những gì — duyệt danh sách chặn).

## §3. Mục 3 — Tổng hợp thông tin lên dashboard đầy đủ, ý nghĩa hơn (Phase C)

### 3.1. Dashboard hiện có (v4, 12:39 09/11)

5 tab (Tổng quan / Hội thoại / Gửi tin / Hệ thống / Insight), 12
action. Tab Insight đã có: top người gửi, tin theo ngày/loại, tin
của bot, sức khoẻ 24h, kiểm tra bản mới, trạng thái Telegram, tóm
tắt chủ đề. Thiếu: xem theo từng người/nhóm, xem việc hẹn giờ, xem
hàng đợi duyệt (HITL), xem kho tài liệu.

### 3.2. Thêm gì (theo thứ tự)

1. **Trang từng người / từng nhóm:** bấm vào 1 người thì thấy lịch
   sử nhắn, alias + tên hiển thị, ghi nhớ về người đó (Phase F nối
   vào), số tin theo ngày. Bấm vào 1 nhóm thì thấy thành viên, poll,
   ghi chú, việc hẹn giờ của nhóm.
2. **Hàng đợi duyệt (HITL inbox):** liệt kê nháp đang chờ duyệt
   (tin trả lời, job hẹn giờ, việc nhắc), mỗi nháp có nút Duyệt /
   Sửa / Từ chối. Đây là chỗ user bấm thay vì duyệt trong chat.
3. **Quản lý việc hẹn giờ + nhắc việc:** xem/xoá job của từng nhóm,
   xem nhắc việc sắp tới.
4. **Kho tài liệu:** liệt kê file trong kho (Phase F), xem trước
   nội dung, ghi chú file nào dùng cho nhóm/người nào.
5. **Sức khoẻ mở rộng:** biểu đồ tin theo giờ/ngày, tỉ lệ bot trả
   lời, số lần sidecar dừng/chạy lại trong 7 ngày, cảnh báo khi
   watchdog chạm giới hạn (3 lần/30 phút).

### 3.3. Quy tắc giữ nguyên

- Không bịa "active gần nhất" (sidecar không có mốc này).
- Số liệu chỉ đếm từ kho SQLite; ghi rõ phạm vi ngày + giới hạn
  backfill trong giao diện.
- Không thêm action gửi tin mới; `sendmessage` giữ nguyên (chỉ chạy
  khi user bấm gửi + xác nhận).

### 3.4. Kiểm chứng (V-C)

- Mở từng tab mới, số liệu khớp với kho SQLite (đếm độc lập bằng
  Python, sai số 0).
- Hàng đợi duyệt hiện đúng nháp đang chờ; bấm Duyệt thì tin được
  gửi, bấm Từ chối thì nháp biến mất và không gửi gì.
- Không có action gửi mới nào trong `list_actions` ngoài
  `sendmessage` đã có.

## §4. Mục 4 — Tổng hợp đánh giá hằng ngày, cập nhật dashboard (Phase D)

### 4.1. Đã có gì

Cron `zalo-insight-daily` (tạo 12:20 09/11, chạy 06:00 hằng ngày,
lần đầu 10/11 06:00): đọc tin 24h qua (tối đa 30.000 ký tự), tóm tắt
thành JSON `{topics ≤6, mood, open_questions ≤5}` vào
`insight-summary.json`; dashboard đọc qua `getinsightsummary`.

### 4.2. Mở rộng thành "đánh giá hằng ngày" (không chỉ tóm tắt chủ đề)

Mỗi sáng 06:00, cron làm thêm (vẫn 1 lần/ngày, ghi vào bảng
`daily_evals` + file `insight-summary.json` mở rộng):

| Nhóm chỉ số | Nội dung |
|---|---|
| Lượng tin | Tổng tin 24h, tin theo loại, tin của bot + tỉ lệ, top 5 người gửi, top 5 hội thoại |
| Chất lượng trả lời | Số tin tag bot / DM cần trả lời, số đã trả lời, số còn mở, thời gian trả lời trung bình (từ lúc tin tới tới lúc bot/chủ trả lời) |
| Chủ đề + tâm trạng | Như hiện tại (topics ≤6, mood) + từ khoá mới xuất hiện |
| Việc còn mở | Câu hỏi chưa trả lời (≤5), việc hẹn giờ sắp tới, nhắc việc sắp tới, lời mời kết bạn chưa xử lý |
| Sức khoẻ hệ thống | Sidecar dừng/chạy lại mấy lần hôm qua, watchdog chạm giới hạn không, kho tin tăng bao nhiêu, có lỗi gì không |
| Người/nhóm mới | UID lạ nhắn lần đầu, nhóm mới, thành viên mới vào nhóm đã duyệt |

### 4.3. Kiểm chứng (V-D)

- Sáng 10/11 06:00 cron chạy: file `insight-summary.json` có đủ
  6 nhóm chỉ số; dashboard tab Insight hiện đủ, không thiếu mục.
- Đếm độc lập bằng Python: tổng tin + top người gửi khớp 100%.
- Ngày không có tin mới: bản đánh giá vẫn ghi, ghi rõ "không có tin
  mới" thay vì trống.

### 4.4. Cổng duyệt Phase D

- **G7. Đánh giá gồm những chỉ số nào?** (bảng §4.2 là đề xuất —
  user bỏ/bớt được.)
- **G8. Giờ chạy?** (đề xuất giữ 06:00 như hiện tại; đổi giờ phải
  ghi rõ không đụng cron podcast 06:30 và cron bản tin sáng 06:30.)

## §5. Mục 5 — Prompt wrap trích xuất thông tin trên SQLite + hỏi đáp tra cứu từ Zalo (Phase E)

### 5.1. Mục tiêu

User (hoặc Muse) hỏi bằng tiếng Việt tự nhiên — "Thanh Hiếu nhắn gì
tuần này?", "Nhóm Tesst bàn gì về Hermes?", "Ai nhắn nhiều nhất tháng
này?" — Muse tự tra kho SQLite + Zalo (qua adapter) rồi trả lời, không
cần user biết SQL hay mở file.

### 5.2. Cách làm: 1 skill mới `zalo-qa` (chỉ đọc)

- Dùng skill `prompt_engineer` để viết skill (theo đúng quy trình
  50 skill: grill 2 vòng + confirm + eval + e2e PASS mới cài).
- Skill gồm: (a) mẫu câu hỏi → mẫu truy vấn SQLite chỉ đọc (SELECT
  có sẵn, không cho user gõ SQL thô — chống đọc trộm bảng khác);
  (b) khi nào tra Zalo live qua adapter (tin mới nhất, hồ sơ người,
  thành viên nhóm) và khi nào chỉ tra kho; (c) giới hạn: tối đa 50
  dòng kết quả/lần hỏi, không trả số điện thoại/UID lạ ra ngoài khi
  chưa được hỏi rõ, không bịa câu trả lời khi kho không có (trả lời
  "không tìm thấy trong kho" + gợi ý tra live).
- Cách gọi: trong chat với Muse ("Hỏi kho Zalo: ...") hoặc 1 action
  dashboard `askzalo` (gõ câu hỏi trong dashboard, Muse trả lời —
  chỉ làm nếu user muốn, vì chưa rõ nút dashboard có gọi được agent
  không — file 13 §A7).

### 5.3. Kiểm chứng (V-E)

- 10 câu hỏi mẫu (theo ngày, theo người, theo nhóm, theo từ khoá,
  top người gửi): trả lời đúng với đếm độc lập bằng Python 10/10.
- Hỏi thứ kho không có → trả "không tìm thấy", không bịa.
- Hỏi SQL thô / đòi đọc bảng audit → từ chối (chỉ dùng mẫu cho sẵn).

### 5.4. Cổng duyệt Phase E

- **G9. Ai được hỏi kho?** (chỉ chủ nhân, hay thành viên nhóm đã
  duyệt cũng hỏi được qua bot — mặc định chỉ chủ nhân.)
- **G10. Có thêm nút hỏi trong dashboard không?** (chỉ làm nếu cơ
  chế nút → agent đã rõ; không thì chỉ hỏi trong chat.)

## §6. Mục 6 — Knowledge + AI chat cho từng cá nhân / nhóm, có HITL (Phase F)

### 6.1. Hermes làm gì (đối chiếu code gốc)

| Tính năng Hermes | Repo gốc | Bên MuseAI |
|---|---|---|
| Kho tài liệu (KB) | Thư mục `ZALO_KB_DIR`, file `.md/.txt/.docx/.pdf...` (tối đa 3.000 file, bỏ thư mục ẩn/mã nguồn/tên gợi ý dữ liệu riêng như `khach`, `don-hang`, `secret`); công cụ `zalo_kb_list` / `zalo_kb_read` | Thư mục kho trong workspace (vd. `~/workspace/goals/zalo-connection-maintenance/kb/`), cùng luật lọc; thêm 2 công cụ adapter `zalo_kb_list` / `zalo_kb_read` (chỉ đọc) |
| Trí nhớ dài hạn | `memory_store.py` (lưu vào trí nhớ Hermes) + `people.json` (keyed by UID, tối đa 5.000 người, scope `g:`/`u:`/`"*"`) | Skill `ghi-nho` + `~/memory/people/*` (đã có file Gia Bảo, Minh Tuấn, Anh Tú...) + trường UID/nguồn Zalo (file 12 §A4, P4) |
| Trả lời theo ngữ cảnh | Bot đọc KB + trí nhớ rồi trả lời trong nhóm | Muse soạn nháp từ KB + trí nhớ + lịch sử (như P2 §6) |
| Skill cho member xem | `zalo_skill_list` / `zalo_skill_read` | Thêm 2 công cụ adapter (chỉ đọc); quyết skill nào được lộ (cổng Phase B G5) |

### 6.2. Thiết kế AI chat + HITL (chốt)

**3 chế độ, theo từng hội thoại (mặc định: TẮT hết):**

| Chế độ | Nghĩa là gì | Khi nào dùng |
|---|---|---|
| **0 — Tắt** | Bot không trả lời gì, chỉ báo tin về cho chủ (như hiện tại) | Mặc định cho mọi nhóm/người |
| **1 — Soạn nháp (HITL)** | Bot soạn nháp, user duyệt đúng nội dung rồi mới gửi (như P2 bước 2a) | Nhóm đã duyệt + DM chủ nhân (đã làm ở P2); mở rộng sang nhóm khác khi user chỉ định |
| **2 — Tự trả lời (có giám sát)** | Bot tự trả lời tin tag bot trong nhóm đã chỉ định, không cần duyệt từng tin; user xem lại trong log + dashboard, tắt bất cứ lúc nào | CHỈ nhóm/user chỉ định rõ + sau khi chế độ 1 chạy ổn 1 tuần + duyệt riêng. Giới hạn: chỉ trả lời khi được tag, chỉ dùng KB + trí nhớ đã duyệt, không dùng công cụ nguy hiểm, không nhớ người lạ |

**HITL cụ thể (không thương lượng):**
- Mọi tin AI gửi ở chế độ 1 đều qua duyệt đúng nội dung (chat hoặc
  hàng đợi duyệt trên dashboard — §3.2 mục 2).
- Chế độ 2 vẫn có "phanh": user tắt bằng 1 câu trong chat hoặc 1 nút
  trên dashboard; mọi tin tự gửi đều ghi audit + hiện trong dashboard
  để xem lại; vượt nhịp (quá 5 tin/10 phút trong 1 nhóm) thì bot tự
  im + báo chủ.
- AI chat KHÔNG BAO GIỜ: gửi tin thoại tự động, tạo file tự động,
  kết bạn, đổi tên nhóm, dùng công cụ nguy hiểm, nhớ về người lạ khi
  chưa bật (D4), trả lời DM của người lạ.

### 6.3. Knowledge: tạo như thế nào

1. **Kho tài liệu chung:** thư mục KB trong workspace; user (hoặc
   Muse khi user nhờ) bỏ file vào (`.md/.txt/.docx/.pdf`); cron quét
   mỗi ngày ghi chỉ mục vào bảng `kb_index` (§1.2); bot tra bằng
   `zalo_kb_list` / `zalo_kb_read`.
2. **Knowledge theo người/nhóm:** ghi nhớ trong `~/memory/people/*`
   (ai là ai, đã hỏi gì, thích gì, kiêng gì) + ghi chú theo nhóm
   (nhóm này bàn gì, luật nhóm là gì). Chỉ chủ nhân được xem/xoá;
   người lạ không được nhớ mặc định.
3. **Câu chào + phong cách:** mỗi nhóm đã duyệt có thể đặt 1 câu chào
   thành viên mới + 1 giọng trả lời (file 12 §A5: bỏ `zalo_reply_style`
   khỏi P4, nhúng giọng đã duyệt vào prompt cron + CONNECTOR.md).

### 6.4. Kiểm chứng (V-F)

- KB: bỏ 3 file test vào kho → `zalo_kb_list` thấy đủ 3, `zalo_kb_read`
  đọc đúng nội dung, file tên `secret`/`khach` bị lọc không cho vào.
- Nhớ 1 người test (lưu → tra lại đúng → quên → tra lại không còn);
  người lạ không bị nhớ mặc định.
- Chế độ 1: 5 tin test trong Tesst, nháp đúng KB + trí nhớ, duyệt
  rồi mới gửi, không duyệt thì không gửi.
- Chế độ 2 (chỉ sau duyệt riêng): tag bot 3 lần trong nhóm chỉ định
  → trả lời đúng, trong log có đủ 3 tin; tắt bằng 1 câu → tin thứ 4
  không tự trả lời nữa.

### 6.5. Cổng duyệt Phase F (quyết từng cái, không gộp)

- **G11. Kho tài liệu đặt ở đâu + file nào được vào?** (thư mục, luật
  lọc như gốc hay khác.)
- **G12. Nhớ gì / không nhớ gì về từng người?** (riêng tư? ai được
  xem/xoá trí nhớ về người khác?)
- **G13. Bật chế độ 1 cho nhóm/người nào?** (liệt kê rõ từng hội thoại.)
- **G14. Có bật chế độ 2 không, cho hội thoại nào, sau bao lâu thử
  chế độ 1?** (mặc định KHÔNG bật; bật thì duyệt riêng từng hội thoại.)
- **G15. Câu chào + giọng trả lời cho từng nhóm đã duyệt?** (nội dung
  do chủ đặt trước, không tự bịa.)

## §7. Thứ tự phase + phụ thuộc + bản đồ tools

### 7.1. Thứ tự làm (6 phase A–F)

| Phase | Làm gì | Phụ thuộc | Ước lượng* |
|---|---|---|---|
| A. Nền dữ liệu (§1) | Thêm 9 bảng SQLite + ghi event + cron cập nhật users/groups hằng ngày | Không (làm trước) | 1 buổi |
| B. Cron in-out (§2) | Việc hẹn giờ nhóm + nhắc việc + kho/skill cho job + quét prompt | A (cần bảng `group_crons`, `reminders`, KB) | 1–2 buổi |
| C. Dashboard tổng hợp (§3) | Trang người/nhóm + hàng đợi duyệt + quản lý job/nhắc việc + kho tài liệu + sức khoẻ mở rộng | A + B (cần dữ liệu + nháp chờ duyệt) | 1 buổi |
| D. Đánh giá hằng ngày (§4) | Mở rộng cron `zalo-insight-daily` thành 6 nhóm chỉ số + bảng `daily_evals` | A (cần số liệu) | Nửa buổi |
| E. Hỏi đáp kho tin (§5) | Skill `zalo-qa` (grill + eval + e2e) | A (cần kho) | 1 buổi |
| F. Knowledge + AI chat (§6) | Kho tài liệu + trí nhớ từng người + chế độ 1 rồi 2 (HITL) | A + B + C + E (cần kho, cron, hàng đợi duyệt, skill hỏi đáp) | 2–3 buổi |

\* Ước lượng là số buổi làm việc của Muse (mỗi buổi = 1 lượt chạy
tập trung), không phải ngày dương lịch — có thể dồn hoặc giãn theo
lịch user duyệt. Mỗi phase xong đều dừng ở checkpoint để user duyệt
mới sang phase sau.

### 7.2. Bản đồ tools: từ 23 lên đủ 73 (trừ 6 fb)

- **Đã có (23):** 15 đọc + gửi chữ + 7 tra cứu (v1.3).
- **Thêm ở B (8 tools, = P3 file 12):** `zalo_group_cron` (create/
  list/remove tính là 1 nhóm), `zalo_create_reminder`,
  `zalo_list_reminders`, `zalo_remove_reminder`, `zalo_kb_list`,
  `zalo_kb_read`, `zalo_skill_list`, `zalo_skill_read`.
- **Thêm ở E/F (8 tools, = P4 file 12):** `zalo_remember_person`,
  `zalo_recall_person`, `zalo_list_people`, `zalo_forget_person`,
  `zalo_memory_remember`, `zalo_memory_forget`, `zalo_group_welcome`
  (bỏ `zalo_reply_style` theo file 13 §A5).
- **Thêm ở F (19 tools, = P5 file 12):** poll/note (6),
  quản lý hội thoại (2), quản trị nhóm (9), hồ sơ bot (2) — toàn bộ
  nằm trong `DANGEROUS_TOOL_NAMES` (15 cái) nên mỗi cái duyệt riêng
  + xác nhận (mã 6 ký tự hoặc thẻ duyệt) + audit đầy đủ.
- **Thêm ở F (8 tools, = P6 file 12):** kết bạn (3, chỉ sau duyệt
  riêng + có tài khoản phụ để thử — nếu không có tài khoản phụ thì
  phần kết bạn DỪNG), video (4) + `zalo_studio` (1, cần duyệt riêng
  vì nặng). Mở cho người lạ: chỉ mở công cụ public đã làm ở các
  phase trước, theo danh sách chốt ở file 13 §A9; giới hạn chống lạm
  dụng: mỗi người lạ tối đa 10 lần/ngày, mỗi nhóm tối đa 50 lần/ngày.
- **Chưa mở (đang tắt, mỗi cái duyệt riêng):** gửi thoại
  `zalo_send_voice`, 3 công cụ tạo file (`zalo_make_file`,
  `zalo_pdf`, `zalo_media`) — làm trong phase tương ứng khi user duyệt.
- **KHÔNG LÀM:** 6 công cụ `zalo_fb_*` (đã có connector Facebook
  riêng); đổi model theo lệnh chat; cài Hermes.

### 7.3. Phụ thuộc vào quyết định cũ (file 12 §D — giữ nguyên)

D0 (tài khoản phụ — P5/P6 dừng nếu không có tài khoản phụ hoặc user
chưa chấp nhận rủi ro khoá), D1 (duyệt gửi — đã xử lý bằng guard +
duyệt từng tin), D2 (tự trả lời hay duyệt tay — P2 dừng ở 2a; chế độ
2 ở §6.2 là quyết mới, cần duyệt riêng), D3–D8 (giới hạn hẹn giờ,
nhớ gì, tool nguy hiểm nào, mở cho người lạ, 24/7 + Telegram, thứ
tự phase — user đã đổi thứ tự: P7 làm trước P3–P6).

## §8. Quy tắc an toàn + checkpoint + rủi ro

### 8.1. Quy tắc an toàn (giữ nguyên từ file 12 §E + thêm mới)

- Giữ nguyên toàn bộ file 12 §E1 (không ghi secret vào file/chat;
  không commit/push khi chưa được yêu cầu; không gửi tin ngoài phạm
  vi đã duyệt; mỗi tin gửi thật cần duyệt đúng nội dung).
- **Mới — dữ liệu:** kho SQLite mới chứa toàn bộ dữ liệu người dùng
  + nhóm (users, groups, events...). File kho chỉ nằm trên VM này,
  không đồng bộ đi đâu, không đưa vào file public/dashboard công
  khai, không gửi cho ai. Hỏi đáp kho (Phase E) không trả số điện
  thoại/UID lạ ra ngoài khi chưa được hỏi rõ.
- **Mới — AI chat:** AI không bao giờ tự gửi tin thoại, tự tạo file,
  tự kết bạn, tự đổi tên nhóm, tự dùng công cụ nguy hiểm. Chế độ 2
  chỉ bật từng hội thoại sau duyệt riêng + thử chế độ 1 ổn 1 tuần.
- **Mới — fallback "mất kết nối":** sidecar tự trả lời trong nhóm
  chưa duyệt khi bị tag (phát hiện 12:05 09/11, audit 7–10) — vẫn
  chờ quyết tắt/sửa `bot-handler.js` (cổng riêng, chưa duyệt). Tới
  khi quyết xong, hiện tượng này vẫn có thể xảy ra ở nhóm chưa duyệt.

### 8.2. Checkpoint (áp dụng cho cả kế hoạch này)

- Đúng 3 checkpoint phải gọi tên rõ: **Grill, duyệt Plan, duyệt
  PR/gói cuối** (chuẩn auto-vibe). Plan này đang ở Checkpoint 2
  (duyệt Plan). Mỗi phase xong đều dừng để user duyệt mới sang
  phase sau; duyệt 1 phase không phải duyệt phase sau.
- Mỗi phase có kiểm chứng riêng (V-A → V-F ở trên); phase nào FAIL
  thì dừng, không sang phase sau.

### 8.3. Rủi ro lớn nhất + cách giảm

| Rủi ro | Cách giảm |
|---|---|
| Khoá tài khoản Zalo cá nhân (dùng tool nguy hiểm/kết bạn dồn) | Chỉ thử trên Tesst trước; tool nguy hiểm duyệt riêng từng cái + xác nhận; kết bạn cần tài khoản phụ (D0); không đo ngưỡng khoá bằng cách thử dồn |
| AI trả lời sai / lộ thông tin người này cho người khác | HITL: chế độ 1 duyệt từng tin; chế độ 2 chỉ hội thoại đã chỉ định + log đầy đủ; trí nhớ có scope theo người/nhóm (không lộ chéo); người lạ không được nhớ mặc định |
| Lưu quá nhiều dữ liệu riêng tư vào SQLite | Giữ theo G1 (thời hạn rõ ràng); kho chỉ ở trên VM; không public; xoá theo yêu cầu (Phase F có `zalo_forget_person`) |
| Sidecar dừng → cron in-out đứt | Watchdog P7 đã có (chạy lại trong 2–3 phút); cron poll báo khi sidecar dừng |
| VM thay mới giữa chừng | Cron tự về (đã chứng minh bằng cron mypodcast); sidecar do watchdog khởi động lại ở lượt đầu; tin trong lúc VM chết được backfill |

## §9. Nguồn và cách đo (để kiểm tra lại)

- File 12 (kế hoạch P0–P7 + §A + §C + §D): `12-ke-hoach-nang-cap-zalo-tools-len-ngang-repo-goc.md` — đã duyệt 07:38 09/11.
- File 13 (tìm hiểu lại khả năng MuseAI): `13-ket-qua-tim-hieu-lai-kha-nang-museai.md` — §A1 (poll), §A4 (trí nhớ), §A5 (phong cách), §A6 (hẹn giờ), §A7 (dashboard), §A9 (public), §A11 (kết bạn).
- Repo gốc: `hermes-plugin/zalo_tools/tools.py` (73 công cụ); `zalo-store.js:136-185` (schema 4 bảng); `bot-handler.js:179-181` (listener chỉ 2 event `message` + `group_event`); `dashboard/lib/kb-store.js` (kho tài liệu file-based, luật lọc); `hermes-plugin/zalo/*.py` (cron/kb/memory phía Hermes).
- Adapter hiện tại: `~/workspace/custom-connectors/custom.zalo-sidecar/` (v1.3, 23 công cụ) + `CONNECTOR.md`.
- Dashboard hiện tại: artifact `dashboard-zalo-bot` v4 (5 tab, 12 action).
- Cron hiện tại: `zalo-inbox-poll` (2 phút), `zalo-sidecar-watchdog` (1 phút), `zalo-insight-daily` (06:00 hằng ngày).

---

*Hết file 17. Bước tiếp theo: user duyệt Plan ở Checkpoint 2 (widget
dưới) → làm Phase A. File handover kết luận (Phase 6 gốc) nếu user
muốn làm sau sẽ là file 18.*

---

## Phase A — DONE 13:13 09/11 (V-A PASS)

- 9 bảng mới đã có trong kho (14 bảng tổng). Listener ghi event +
  upsert users/groups khi có tin (bọc try/catch). Backfill: 1.354 users
  + 609 groups, kiểm tra điểm khớp (15 alias≠display, Tesst 3 người).
  Tin test Tesst 13:08:50 có dòng event trong 5 giây. Cron đồng bộ
  hằng ngày 06:10 đã tạo (lần đầu 10/11 06:10). Sửa sai: listener phát
  3 loại event + vòng đời, không phải 2. Mặc định đã áp dụng: events
  giữ 365 ngày, reactions chưa lưu. Code repo đã sửa, CHƯA commit.
- Tiếp theo: Phase B — cần quyết G4/G5/G6 trước khi làm.
