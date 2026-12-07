---
id: zalo-sidecar-watchdog
title: Zalo sidecar watchdog — tự khôi phục mỗi phút
enabled: true
owner: goal:<GOAL-SLUG-CUA-DEPLOY>   # ← ĐỔI thành goal slug của lần deploy trên máy đích
mode: task
schedule:
  kind: interval
  timezone: Asia/Ho_Chi_Minh
  every: 1m
timeout_secs: 300
---

# ⚠️ FILE NÀY CHỈ LÀ BẢN MÔ TẢ — NÓ KHÔNG TỰ CHẠY

Bài học sự cố 07/12/2026: một lần deploy mới chép repo về, cài service
xong và tưởng watchdog "đã có" vì file này nằm trong `ops/crons/` —
nhưng **không ai đăng ký nó thành cron thật trên Muse của máy đích**.
Khi VM bị thay mới và unit systemd bị xoá, không có watchdog nào chạy
để cài lại unit → sidecar chết hẳn, dashboard báo ECONNREFUSED kéo dài
tới khi con người phát hiện thủ công.

**Deploy chỉ hoàn tất khi agent trên máy đích đã:**
1. Tạo cron thật bằng công cụ lịch của Muse với nội dung dưới đây
   (owner = goal của lần deploy đó).
2. Kiểm chứng bằng danh sách cron đang hoạt động — phải thấy job
   `zalo-sidecar-watchdog` enabled, và chờ 1 lượt chạy đầu yên lặng
   (sidecar khỏe → không có tin báo).

## Nội dung job (điều chỉnh 2 đường dẫn cho máy đích)

Watchdog cho Zalo sidecar (2anh-zalo-bot). Mỗi lượt chạy:

1. Kiểm tra nhanh trước: `curl -s -m 5 http://127.0.0.1:3872/api/status`.
   Nếu API phản hồi và status thuộc nhóm **đang chờ đăng nhập**
   (`idle`, `scanned`, đang chờ QR — tài khoản chưa đăng nhập hoặc đang
   quét dở), sidecar coi như ĐANG SỐNG: kết thúc im lặng, **KHÔNG chạy
   script watchdog** (script coi chưa-đăng-nhập là không khỏe và sẽ
   restart vô ích, làm mất phiên QR đang quét dở), KHÔNG gửi tin.
2. Nếu API không phản hồi, hoặc đã đăng nhập nhưng listener mất kết
   nối: chạy watchdog bằng lệnh (đổi `<HIDDEN_DIR>` thành thư mục
   hidden_files của goal deploy trên máy đích — nơi giữ bản chính
   `zalo-sidecar.service`, state và log của watchdog):
   `ZALO_WATCHDOG_HIDDEN=<HIDDEN_DIR> python3 ~/workspace/zalo-bot-museai/ops/zalo-watchdog.py`
   Script tự kiểm tra /api/health 2 lần cách 15 giây; nếu unit systemd
   bị mất khỏi /etc (VM thay mới) thì tự cài lại từ bản chính trong
   `<HIDDEN_DIR>` rồi enable + restart; chống restart lặp tối đa
   3 lần/30 phút; ghi log vào `<HIDDEN_DIR>/zalo-watchdog-health.log`.
   Nếu file `zalo-watchdog.off` tồn tại trong `<HIDDEN_DIR>` thì script
   không làm gì (công tắc dừng hẳn — nhớ việc này khi ai đó đã dừng
   sidecar có chủ đích).
3. Cách báo cáo: sidecar khỏe hoặc đang chờ đăng nhập → kết thúc im
   lặng. Đã restart thành công → gửi MỘT tin ngắn (đã dừng, đã chạy lại
   lúc mấy giờ, trạng thái sau restart; nếu restart làm mất phiên QR
   đang quét dở thì nói rõ cần quét lại). Restart thất bại, vượt giới
   hạn restart, hoặc phiên Zalo hết hạn (`needsRelogin`) → báo ngay,
   nói rõ cần người xử lý.
   Không sửa MEMORY.md. Không tạo file báo cáo từng lượt. Không gửi
   bất kỳ tin nào lên Zalo.

## Ghi chú vận hành đã kiểm chứng

- Lượt chạy mất ~30 giây khi phải restart (kiểm tra lại 15 giây + chờ
  chạy lại 12 giây); từ lúc sidecar dừng tới lúc sống lại khoảng
  2–3 phút, không phải dưới 1 phút.
- Sau khi tài khoản đã đăng nhập, phiên nằm ở `data/session.json`
  trong repo sidecar (trong home) — restart KHÔNG làm mất phiên, chỉ
  phiên QR đang quét dở (chưa đăng nhập xong) mới mất.
