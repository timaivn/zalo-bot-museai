# CHANGELOG — Guide Zalo Bot MuseAI (bản 09/11/2026 → bản cập nhật 08/12/2026)

## Hotfix 08/12/2026 (giữa trưa) — timeout gửi file 60s → 180s (vẫn v1.9, không đổi version)

- Nguyên nhân: lần gửi thật đầu tiên lúc 13:02 08/12 (thư ngỏ VAST .docx 575KB
  lên nhóm Tesst) chỉ tới được tin chữ, file không tới. zca-js gửi file kèm
  caption thành 2 tin (chữ trước, file sau); lệnh invoke chỉ tới được cầu nối
  lúc 13:02:45 (muộn ~58s sau khi gọi — cầu nối chậm, sidecar rớt tiếp lúc
  13:09), chỉ còn ~2s cho phần tải file lên thì adapter hết giờ chờ 60s và
  cắt kết nối; audit `sendMessage` kẹt ở "attempted".
- Sửa: `adapter/bin/send-file.mjs` — thêm `SEND_FILE_TIMEOUT_MS = 180_000`,
  `handleSendFile` truyền `{ timeoutMs: 180_000 }` cho `bridgeCall` + ghi log
  stderr lúc bắt đầu/kết thúc invoke và trả về `invoke_ms` trong kết quả;
  `adapter/bin/client.py` — thêm `FILE_TOOL_TIMEOUT_SECS = 240` cho 4 tool
  gửi file (`zalo_send_file`, `zalo_media`, `zalo_make_file`, `zalo_pdf`),
  các tool khác giữ 90s (đã kiểm chứng: client.py cắt ở 90s nên tăng riêng
  adapter là vô ích nếu không sửa cả client).
- Test: `send-file.test.mjs` 15/15 PASS (mới +1 test timeout 180s +
  `invoke_ms`), `settings.test.mjs` 8/8 PASS. Gửi lại cùng file lên Tesst
  sau khi đẩy + đồng bộ live (đã duyệt).

## Bổ sung 08/12/2026 — gửi file/ảnh + công tắc `send_file` (file 10)

- Thêm file `10-gui-file-anh-va-cong-tac.md`: adapter v1.8 → v1.9 (79 → 80 công
  cụ) — 1 tool mới `zalo_send_file` (gửi 1 file bất kỳ đã có sẵn trong
  `~/workspace`/`/tmp`, kèm caption trong cùng 1 lệnh `sendMessage`; chặn
  `.env`, `session.json`, `*.sqlite`, `~/.ssh`, credentials, `*.pem`/`*.key`;
  giải symlink rồi kiểm lại; giới hạn của adapter: ảnh 20 MB, file/video
  100 MB — CHƯA XÁC MINH giới hạn thật của Zalo) + công tắc `send_file` trong
  bảng `settings` SQLite (mặc định TẮT, fail-closed; khi TẮT chặn cả 4 tool gửi
  file: `zalo_send_file`, `zalo_media`, `zalo_make_file`, `zalo_pdf`).
- Công tắc hiện trên dashboard artifact `dashboard-zalo-bot` (mục AI tự động),
  qua 2 tool `zalo_get_settings`/`zalo_set_settings` — đường ghi duy nhất, chỉ
  chủ nhân; adapter đọc lại cờ mỗi lần gửi nên bật/tắt có hiệu lực ngay, không
  cần khởi động lại. **Lưu ý:** dashboard gốc trong repo fork
  (`dashboard/routes/settings.js`, trang Cấu hình) KHÔNG chạy trên VM này
  (cần Hermes, `HERMES_HOME` không đặt, không có tiến trình nào nghe cổng
  3880) nên công tắc KHÔNG đặt ở đó — xem báo cáo ngày 08/12.
- Kiểm chứng 08/12 (staging, chưa deploy live, chưa gửi tin thật): `list-tools`
  đúng 80 (symlink tạm `node_modules` từ bản live, đã xóa sau khi xong);
  `zalo_get_settings` chỉ-đọc trả đủ 3 key (`send_file: "off"`); test đơn vị
  111/113 PASS (`send-file` mới 14/14, `settings` 8/8, `guard` 9/9,
  `group-tools` 29/29, `pending` 10/10, `kb` 11/11 với `ZALO_KB_DIR` thật);
  2 FAIL còn lại là lỗi đường dẫn tương đối của staging (`interactions` 23/24,
  `context-guard` 7/8 — cả 2 đều FAIL giống hệt ở bản live, có từ trước).
  Chạy test `settings.test.mjs` có ghi thật 3 key rồi khôi phục về mặc định an
  toàn (`send_file: "off"`) — kho live hiện có key `send_file` ở giá trị mặc định.
- Chưa làm: deploy live (đồng bộ staging → live, cần duyệt riêng), test gửi thật
  ở nhóm Tesst sau khi bật công tắc (cần duyệt đúng tệp + nội dung), cập nhật
  dashboard artifact (cần builder artifact — xem báo cáo ngày 08/12), push
  GitHub repo `timaivn/zalo-bot-museai` (user đã dặn push sau khi build xong và
  kiểm chứng — cần duyệt riêng).

## Bổ sung 08/12/2026 — nâng cấp full quyền gửi, phương án B (file 09)

- Thêm file `09-nang-cap-full-quyen-gui-phuong-an-b.md`: nâng cấp adapter v1.7 → v1.8
  (54 → 79 công cụ) theo phương án B user duyệt 06:56 08/12 — mở 24 chức năng tầng 1
  (quản lý nhóm, poll/ghi chú, sticker/link/chuyển tiếp/cloud, hồ sơ, chấp nhận kết bạn,
  đọc lịch sử nhóm live) + thu hồi tin; allowlist gửi mở hết mọi nhóm
  (`ZALO_SEND_GROUP_ALLOWLIST=*`); vẫn duyệt từng nội dung trước khi gửi; KHÔNG mở
  tầng 2, KHÔNG gửi hàng loạt, KHÔNG tự gửi.
- Sửa 2 điểm yếu nền trong guides/08 mục 7.1/7.2 (đã duyệt sửa trước khi mở rộng):
  `RESTART_VERIFY_WAIT_SECS` 12 → 60 giây trong `zalo-watchdog.py` (cả bản repo `ops/`
  và bản live); `poll-inbox.py` kiểm tra thêm `zalo.status == logged-in` + listener
  `connected`, không chỉ HTTP 200. Điểm 7.3 (boot không phiên mà `needsRelogin=false`)
  vẫn chưa sửa.
- Kiểm chứng 08/12: `list-tools` đúng 79 (staging + live); test đơn vị live 99/99 PASS
  (gồm `group-tools` 29/29 mới và `guard` 9/9 mới, trong đó có allowlist `*`);
  `node --check` PASS 11 file `.mjs`; gọi thử chỉ-đọc `zalo_get_status` + xem thành
  viên chờ duyệt nhóm Tesst OK. `zalo_get_group_chat_history` gọi live lỗi phía Zalo
  2/2 lần (ghi nhận, giữ tool). Không gửi tin thật nào trong đợt này — test gửi thật
  cần duyệt riêng.
- Phát hiện khi review (chưa sửa): sidecar live vẫn chạy `zca-js` 2.3.0 trong khi guide 06
  nói đã lên 2.4 (không có thư mục `vendor/`); script mới `ops/install-sidecar-service.sh`
  mặc định đọc unit tại `~/workspace/zalo-bot-museai/ops-state/` — thư mục này không tồn
  tại, bản chính thật ở `hidden_files/zalo-sidecar.service`.
- `guides/README.md`: thêm file 09 vào mục lục + mục "Đọc thế nào".
- Không ghi mật khẩu, token, OTP, số điện thoại thật hay UID khác ngoài UID tài khoản
  đã công khai trong tài liệu repo; không bịa số liệu, ngày giờ hay nguyên nhân.

## Bổ sung 07/12/2026 — lỗi đã gặp (file 08)

- Thêm file `08-loi-da-gap-va-cach-khac-phuc.md`: ghi lại các lỗi thật
  đã xảy ra với sidecar Zalo trên VM MuseAI (ghi nhận tới 07/12/2026),
  mỗi lỗi có triệu chứng, thời gian/bằng chứng trong log, nguyên nhân
  (ghi rõ [CHƯA XÁC MINH] khi chưa đủ bằng chứng), cách khắc phục đã
  áp dụng, cách phòng tránh và trạng thái. Gồm: sidecar rớt tiến trình
  lặp lại khoảng 2 giờ/lần (đếm từ log watchdog: 04/12: 20 lần `down`,
  05/12: 11, 06/12: 12, 07/12: 11 — trong đó 9 lần rớt tiến trình +
  2 lần `needs_relogin`); watchdog báo `restart_failed` giả do cửa sổ
  kiểm chứng 12 giây ngắn hơn thời gian khởi động lạnh 40–60 giây
  (nguyên nhân đã xác minh trong code); phiên chập chờn 07/12
  20:19–20:20 (`KICKOUT_BY_WORKER` mã 3003 lúc 20:18:03 rồi tự hồi
  phục 20:20:45 không cần QR, tiền lệ 11/11); mã QR 18005 lúc ~11:08
  ngày 07/12 (sidecar không sinh QR nào trong khung 09:00–11:10 nên
  mã quét không phải của sidecar này); lỗi deploy của Minh Tuấn
  ("Nó vẫn báo thế" — nội dung lỗi chính xác chưa xác định, không
  đoán); đồng bộ thư mục thất bại 01/12 do phiên chết từ 30/11
  (watchdog 01/12: `down` 1159, `restart_failed` 121, `needs_relogin`
  88); và 3 điểm yếu thiết kế đã biết (cửa sổ kiểm chứng 12 giây,
  poll inbox không kiểm tra `zalo.status`/listener, sidecar có thể
  boot không phiên trong khi `needsRelogin=false`) — cả 3 chỉ là đề
  xuất, chưa duyệt sửa, chưa sửa code. Phát hiện mới trong quá trình
  điều tra: tiến trình chưa bao giờ chết vì lỗi code (toàn bộ bẫy
  crash không có `uncaughtException` nào, không lần thoát nào mã khác
  0); 5/9 lần rớt ngày 07/12 có dòng bẫy SIGTERM tới cùng giây với
  listener rớt mã 1006, 4/9 lần còn lại không để lại dòng bẫy nào —
  người gửi SIGTERM chưa tìm ra (đã loại trừ watchdog, zca-js, code
  sidecar, systemd timer/cron khác), nguyên nhân gốc rớt tiến trình
  vẫn [CHƯA XÁC MINH].
- `guides/README.md`: thêm file 08 vào mục lục + mục "Đọc thế nào".
- Không ghi mật khẩu, token, OTP, số điện thoại thật hay UID khác
  ngoài UID tài khoản đã công khai trong tài liệu repo; không bịa số
  liệu, ngày giờ hay nguyên nhân.

## Bổ sung 07/12/2026

- Thêm file `06-build-va-cai-zca-2.4.md`: hướng dẫn build zca-js từ
  GitHub `main` (2.4.0 + 2 commit sửa đăng nhập/QR `1a718e1`, `7d514b9`
  chưa phát hành trên npm), đóng gói `.tgz`, cài vào sidecar qua thư mục
  `vendor/`, và 3 bước kiểm chứng (import, test `qr-login` 10/10, trạng
  thái sidecar). Toàn bộ số liệu đã đo thật khi triển khai ngày
  07/12/2026 trên VM MuseAI.

## Bản cập nhật 07/12/2026 — triển khai nhiều tài khoản

- Thêm file `07-trien-khai-nhieu-tai-khoan-zalo.md`: hướng dẫn triển khai
  cho nhiều tài khoản Zalo (mỗi VM một tài khoản) — code chung, cấu hình
  riêng; 5 bước cho mỗi tài khoản mới, checklist nghiệm thu, bảng những
  thứ không bao giờ copy từ VM cũ sang (`session.json`, `.env`,
  `zalo.sqlite`, `docs-museai/`), và cách xử lý lỗi mã QR hết hạn 18005.
- Thêm script `ops/setup-new-account.sh`: tạo `.env` mới cho một tài
  khoản mới trên VM mới (sinh token `openssl rand -hex 32`, hỏi UID chủ
  nhân + ID nhóm kiểm thử, ghi file quyền 0600, từ chối ghi đè `.env` đã
  có, cảnh báo khi cổng 3872/3873 đã bị chiếm). Đã kiểm thử: đường chính
  OK (token 64 hex, UID, nhóm, quyền 600), từ chối ghi đè, từ chối UID
  dạng số điện thoại 10 chữ số, để trống nhóm thì ghi dòng chú thích.
- `guides/README.md`: thêm file 07 vào mục lục + mục "Đọc thế nào".
- `README.md` (gốc repo): thêm mục "Triển khai nhiều tài khoản", thêm
  `setup-new-account.sh` vào bảng Ops scripts, cập nhật ngày ảnh chụp
  trạng thái thành 07/12/2026.
- Không đổi code nào (adapter, dashboard, ops scripts cũ giữ nguyên —
  đã kiểm chứng code không gắn với tài khoản nào, xem file 07).

Bộ guide trong thư mục này viết lại từ `~/workspace/tutor/zalo-bot-museAI/`
(6 file, viết 09/11/2026). Thư mục tutor live **không bị sửa** — bản mới
nằm riêng ở đây để duyệt rồi mới thay thế / đưa vào repo.

## Thay đổi chung (áp dụng mọi file)

1. **Sidecar chạy bằng systemd + watchdog** (cài 06/12): thay toàn bộ lệnh
   chạy tay `setsid nohup node server.js` / `kill $(cat data/sidecar.pid)`
   bằng `systemctl status/stop/start/restart zalo-sidecar`.
2. **Đã đăng nhập Zalo từ 01:23 09/11, phiên còn hiệu lực tới 06/12** — mọi
   chỗ ghi "chưa đăng nhập" đều sửa thành "đã đăng nhập", và file 02 nay
   chủ yếu để quét lại khi mất phiên.
3. **Đã gửi thử tin thật 09/11** (1 tin chữ + 1 tin thoại vào nhóm Tesst,
   V6/V10 PASS) — bỏ mọi dòng "chưa gửi tin thật nào / Q4 chưa duyệt".
4. **Adapter v1.7, 54 công cụ** — thêm luật P3.2 (đọc lịch sử thread trong
   2 giờ trước khi gửi), P3.3 (hàng chờ duyệt nháp), P3.4 (tìm KB BĐS),
   P3.9 (Auto OFF / HITL ON mặc định an toàn); guard chỉ chủ nhân gửi,
   allowlist nhóm mặc định chỉ nhóm Tesst.
5. **`health=degraded` là bình thường khi idle** — tín hiệu sống thật là
   listener `connected`, không phải chữ `degraded`/`ok`.
6. **Cron chạy nền 24/7 đã duyệt và đang chạy** (watchdog 1 phút, poll
   inbox 2 phút, directory-sync 06:10, insight-daily 06:00) — bỏ lệnh cấm
   cron 24/7 trong bản cũ.
7. **UID chủ nhân đã điền** vào `ZALO_ALLOWED_USERS`
   (`ownerConfigured: true`); cách `/sethome` ghi rõ không áp dụng (bot
   dùng chính tài khoản cá nhân) và không cần thử nữa.
8. Không ghi UID / số điện thoại / token thật vào guide (giữ nguyên quy
   tắc bản cũ).

## Thay đổi theo file

| File | Sửa chính |
|---|---|
| `README.md` | Bảng trạng thái cập nhật toàn bộ (đăng nhập, gửi thử, adapter, công tắc Auto/HITL, cron); thêm dòng `health=degraded` bình thường; nguồn kiểm chứng chỉ rõ bộ tài liệu chính là thư mục ideas. |
| `01-cai-dat-va-khoi-dong.md` | §4: UID đã điền. §5: chạy tay → systemd. §6: `pgrep` → `systemctl is-active`, kết quả mẫu theo trạng thái đã đăng nhập. §8: dừng bằng `systemctl`. §9: "không tự chạy lại" → đã tự chạy lại (systemd + watchdog, cài 06/12), watchdog tự cài lại unit khi máy bị thay mới. |
| `02-dang-nhap-qr-qua-dashboard-museai.md` | Mở đầu: đã đăng nhập, phiên còn hiệu lực. §2: bỏ `[CHƯA KIỂM CHỨNG]` phần sau đăng nhập. §4: kỳ vọng → đã thấy thật. §5: đã xong bằng UID từ `/api/health`; `/sethome` không áp dụng. §6: sidecar dừng/chạy lại không mất phiên. |
| `03-su-dung-dashboard.md` | Bỏ `[CHƯA KIỂM CHỨNG]` phần sau đăng nhập. §2.1/2.3/2.4: trạng thái thật đã đăng nhập, nhóm thật, đã gửi thử tin chữ + thoại. §2.5: UID đã điền + lớp chặn gửi. Thêm §2.8: công tắc Auto/HITL, hàng chờ duyệt, tìm KB. |
| `04-xu-ly-su-co.md` | Thêm nguyên tắc "chờ 2 phút, để watchdog tự xử". §1 viết lại: nguyên nhân rớt listener mã 1006 (~2 giờ/lần), bẫy crash, máy bị thay mới. §2: `degraded` khi idle là bình thường. §4: phân biệt sidecar dừng với mất phiên. §7: thêm allowlist, P3.2, đối chiếu msgId. |
| `05-quy-tac-an-toan.md` | §2: file phiên đã tồn tại. §5 viết lại: đã gửi thử 2 tin, mặc định Auto OFF/HITL ON, luật P3.2, allowlist Tesst, quy tắc KB. §8: cron 24/7 đã duyệt; thêm cấm tắt guard/P3.2/bật Auto khi chưa duyệt và cấm đưa `data/`/`.env`/phiên lên repo. |

## Chưa đổi (vẫn đúng như bản 09/11)

- Dashboard gốc của repo (cổng 3880) vẫn không chạy được (cần Hermes);
  `doctor` vẫn FAIL vì Hermes — cả hai đều "đúng như dự kiến", không
  phải lỗi.
- VieNeu vẫn không dùng (RAM không đủ).
- Tài khoản bot vẫn là tài khoản cá nhân (rủi ro đã chọn, không đổi).
- Đăng nhập chỉ bằng QR; không mật khẩu/OTP cho agent.
- Token vẫn chỉ ở phía máy chủ, đọc từ `.env` lúc chạy.

## Điểm cần đối chiếu lại khi export repo (CHƯA XÁC MINH)

- Số action của dashboard: hồ sơ B2 ghi **32**, một lần đếm khác ghi
  **34** — cần đếm lại bằng `artifact.inspect` rồi chốt một con số
  trong guide trước khi đưa vào repo.
- Số tin trong kho SQLite và RAM khả dụng: thay đổi theo thời gian, chỉ
  ghi dạng khoảng ("hàng chục nghìn tin") trong guide, không chốt số
  tuyệt đối.
