---
id: zalo-sidecar-watchdog
title: Zalo sidecar watchdog (tự chạy lại)
enabled: true
owner: goal:zalo-connection-maintenance
mode: task
schedule:
  kind: interval
  timezone: Asia/Ho_Chi_Minh
  at: 2026-11-09T12:08:43
  every: 1m
timeout_secs: 300
delivery:
  - chat_id: 374e87a6-d491-4f97-973f-86b7af7a09b3
metadata:
  tags: [cron:automatic-interval-anchor]
  originating_chat_context_json: '{"chat_id":"374e87a6-d491-4f97-973f-86b7af7a09b3","origin_provider":"main","chat_kind":"direct","event_kind":"message","require_mention":false,"device_id":"ed84e2e9db79f6a4"}'
  presentation_locale: en-US
---
Zalo sidecar watchdog (P7, file 16 trong run deploy 2anh-zalo-bot). Mỗi phút kiểm tra sidecar Zalo có còn sống không và khởi động lại khi nó thật sự dừng.

Chạy: python3 ~/workspace/goals/zalo-connection-maintenance/hidden_files/zalo-watchdog.py
Script tự làm mọi việc: kiểm tra /api/health, kiểm tra lại sau 15 giây nếu hỏng, khởi động lại bằng `node server.js` (tách hẳn khỏi tiến trình chạy), kiểm chứng đăng nhập + listener sau khi chạy lại, chống khởi động lặp (tối đa 3 lần/30 phút; nếu vừa khởi động lại dưới 90 giây trước thì chờ 20 giây kiểm tra lại rồi mới quyết — tránh khởi động chồng lên tiến trình vừa bật), ghi log vào hidden_files/zalo-watchdog-health.log. Script không bao giờ gửi tin Zalo. Nếu file zalo-watchdog.off tồn tại trong hidden_files thì script không làm gì (công tắc dừng hẳn).

Thời gian thật đã đo 09/11: mỗi lượt chạy mất ~30 giây (kiểm tra lại 15 giây + chờ chạy lại 12 giây), cộng thời gian khởi động agent và lượt chạy bị gộp khi dồn, nên từ lúc sidecar dừng tới lúc chạy lại xong khoảng 2–3 phút, không phải dưới 1 phút.

Nếu kết quả là "ok, không khởi động lại, trạng thái không đổi": kết thúc lượt chạy mà không gửi tin nhắn nào.
Nếu sidecar đã dừng và watchdog đã khởi động lại thành công: gửi MỘT tin trong chat này (đã dừng lúc nào, đã chạy lại lúc nào, đăng nhập + listener đã nối lại).
Nếu khởi động lại thất bại, hoặc vượt giới hạn số lần khởi động, hoặc phiên Zalo hết hạn (needs_relogin): báo ngay trong chat này, nói rõ cần người kiểm tra (phiên hết hạn thì phải quét QR lại, khởi động lại không sửa được).
Cảnh báo Telegram chưa bật (chưa có token): script sẽ ghi "not_configured" — không báo lỗi về việc này, chỉ ghi chú khi có khởi động lại.
Không sửa MEMORY.md. Không tạo file báo cáo cho từng lượt chạy. Không gửi gì lên Zalo.
