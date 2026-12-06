# Ops — script vận hành + systemd + cron

Script vận hành đang chạy trên máy MuseAI để sidecar Zalo chạy 24/7:
watchdog tự khởi động lại, poll inbox, tóm tắt ngày, làm mới hồ sơ,
đồng bộ danh bạ, backfill tên thành viên, unit systemd, định nghĩa cron.

Repo này chỉ chứa **code + định nghĩa cron**. File trạng thái, log và
dữ liệu vận hành thật (JSON daily-summary, log watchdog, `*.txt` dữ
liệu tin nhắn, `inbox-photos/`) **không** có trong repo (đã chặn trong
`.gitignore`).

## Script

| File | Việc | Chạy khi nào |
|---|---|---|
| `zalo-watchdog.py` | Kiểm tra `/api/health`, tự `systemctl restart` khi sidecar dừng, chống restart dồn, báo Telegram (nếu cấu hình). Không bao giờ gửi tin Zalo. | Cron 1 phút |
| `poll-inbox.py` | Poll tin chưa đọc/chưa trả lời trong kho SQLite (chỉ đọc), in JSON `matches`/`held`/`sidecar_ok`. | Cron 2 phút |
| `daily-summary.py` | Tóm tắt tin ngày trước (chủ đề, tâm trạng, câu hỏi mở) ra file JSON cho dashboard đọc. | Cron 06:00 |
| `refresh-profiles.py` | Làm mới hồ sơ bạn bè/nhóm qua adapter (`--limit` mặc định 100). | Tay / cron tự đặt |
| `sync-directory.mjs` | Đồng bộ danh bạ (bạn bè + nhóm) từ Zalo về SQLite, chỉ upsert, không xóa. | Cron 06:10 |
| `backfill-member-names.mjs` | Điền tên thành viên nhóm còn thiếu. | Tay |
| `zalo-sidecar.service` | Unit systemd chạy sidecar 24/7 (`Restart=always`). Đổi `WorkingDirectory` thành thư mục sidecar của bạn trước khi cài. | `systemctl enable --now zalo-sidecar` |

## Cron (`crons/`)

4 định nghĩa cron đang chạy trên MuseAI (xem `../guides/01-cai-dat-va-khoi-dong.md`):

| File trong repo | Cron | Lịch |
|---|---|---|
| `zalo-sidecar-watchdog-1m.md` | `zalo-sidecar-watchdog` | Mỗi 1 phút |
| `zalo-inbox-poll-2m.md` | `zalo-inbox-poll` | Mỗi 2 phút |
| `zalo-directory-sync-daily-0610.md` | `zalo-directory-sync-daily` | Hằng ngày 06:10 |
| `zalo-insight-daily-0600.md` | `zalo-insight-daily` | Hằng ngày 06:00 |

Tên file đã đổi sang kebab-case cho đúng chuẩn repo (tên gốc của Muse
chứa `:` — ví dụ `zalo-inbox-poll__interval@2m.md` — ký tự `:` không
dùng được trên Windows). Trường `id:` trong frontmatter của mỗi file
giữ nguyên nên cron vẫn nhận diện đúng.

## Đường dẫn + biến môi trường

Mặc định các script dùng bố cục của máy MuseAI (repo sidecar +
thư mục trạng thái vận hành trong home). Đổi bằng biến môi trường
(xem `../.env.example` phần B): `ZALO_SIDECAR_DIR`, `ZALO_OPS_DIR`,
`ZALO_WATCHDOG_REPO`, `ZALO_WATCHDOG_HIDDEN`, `ZALO_WATCHDOG_STATE`,
`ZALO_WATCHDOG_LOG`, `ZALO_WATCHDOG_TELEGRAM`, `ZALO_WATCHDOG_OFF`,
`ZALO_POLL_DB`, `ZALO_SUMMARY_DB`.
