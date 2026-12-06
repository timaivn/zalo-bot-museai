---
id: zalo-inbox-poll
title: Zalo inbox poll (Tesst + DM)
enabled: true
owner: goal:zalo-connection-maintenance
mode: task
schedule:
  kind: interval
  timezone: Asia/Ho_Chi_Minh
  at: 2026-11-09T06:53:20
  every: 2m
timeout_secs: 300
delivery:
  - chat_id: 374e87a6-d491-4f97-973f-86b7af7a09b3
metadata:
  tags: [cron:automatic-interval-anchor]
  originating_chat_context_json: '{"chat_id":"374e87a6-d491-4f97-973f-86b7af7a09b3","origin_provider":"main","chat_kind":"direct","event_kind":"message","require_mention":false,"device_id":"87ea8fe7-f885-4407-8fca-37d3a85bb48b"}'
  presentation_locale: en-US
---
Zalo inbox poll (Phase 5, file 09 trong run deploy 2anh-zalo-bot). Mỗi 2 phút kiểm tra xem có tin Zalo mới nào cần người dùng chú ý không.

Chạy: python3 ~/workspace/goals/zalo-connection-maintenance/hidden_files/poll-inbox.py
Script đọc kho tin của sidecar (SQLite, chỉ đọc) và in JSON với "matches", "held", "sidecar_ok", "sidecar_status_changed".

Phạm vi đã duyệt (file 09):
- Chỉ chuyển tin tag bot (@Tuấn Phong) trong nhóm kiểm thử đã duyệt Tesst, hoặc tin nhắn riêng (DM) gửi tới tài khoản của chủ nhân. Không chuyển gì khác. Không bao giờ chuyển tin của chính chủ nhân.
- Chống trùng và chống nhắn dồn đã có trong script; tin theo "matches".

Nếu "matches" có tin mới: gửi MỘT tin nhắn trong chat này, liệt kê từng tin mới (ai gửi, ở đâu — nhóm Tesst hay DM — lúc nào, đúng nội dung), và đề xuất soạn câu trả lời. KHÔNG trả lời trên Zalo và KHÔNG gửi gì lên Zalo: adapter cố ý không có công cụ gửi, và mọi câu trả lời đều cần người dùng duyệt đúng nội dung trước.
Nếu "held" có tin: nói ngắn gọn là có tin của một người nhắn dồn đã được giữ lại 90 giây.
Nếu "sidecar_ok" là false và "sidecar_status_changed" là true: báo người dùng là sidecar Zalo đang dừng, tin mới sẽ không về cho tới khi khởi động lại (phiên đăng nhập còn nguyên khi khởi động lại; cách khởi động lại ghi trong progress.md của run). Nếu sidecar chạy lại sau khi đã dừng, báo là đã chạy lại.
Nếu không có tin mới và trạng thái sidecar không đổi: kết thúc lượt chạy mà không gửi tin nhắn nào.
Nếu script báo lỗi và "error_changed" là true: báo lỗi đó trong chat này một lần.
Không sửa MEMORY.md. Không tạo file báo cáo cho từng lượt chạy.
