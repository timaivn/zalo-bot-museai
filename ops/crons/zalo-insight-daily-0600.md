---
id: zalo-insight-daily
title: Tóm tắt chủ đề Zalo hằng ngày
enabled: true
owner: goal:zalo-connection-maintenance
mode: task
schedule:
  kind: daily
  timezone: Asia/Ho_Chi_Minh
  time: 06:00:00
delivery:
  - chat_id: 374e87a6-d491-4f97-973f-86b7af7a09b3
metadata:
  originating_chat_context_json: '{"chat_id":"374e87a6-d491-4f97-973f-86b7af7a09b3","origin_provider":"main","chat_kind":"direct","provider":"main","event_kind":"message","require_mention":false,"device_id":"ed84e2e9db79f6a4"}'
  presentation_locale: en-US
---
Tóm tắt chủ đề Zalo hằng ngày (P7, file 16 §4.3 trong run deploy 2anh-zalo-bot). Mỗi ngày 1 lần.

Đọc kho tin sidecar (SQLite chỉ đọc, ~/workspace/tools/repos/2anh-zalo-bot/data/zalo.sqlite — sao chép phải kèm -wal/-shm nếu copy, tốt nhất đọc trực tiếp mode=ro): lấy tin 24 giờ qua, tối đa 30.000 ký tự transcript (chỉ text + tên người gửi + hội thoại; bỏ tin của chính chủ nhân khỏi phần tóm tắt chủ đề, nhưng đếm riêng số tin của bot).

Tóm tắt bằng tiếng Việt thành JSON và ghi đè vào ~/workspace/goals/zalo-connection-maintenance/hidden_files/insight-summary.json với đúng định dạng: {"generated_at": "ISO 8601 +07", "topics": [tối đa 6 chủ đề, mỗi chủ đề 1 dòng ngắn kèm số tin], "mood": "1 dòng tâm trạng chung", "open_questions": [tối đa 5 câu hỏi/câu cần trả lời còn mở]}.

Giới hạn: tối đa 10 lần tóm tắt/ngày (cron này chỉ chạy 1 lần/ngày nên không chạm trần). Không sửa MEMORY.md. Không gửi gì lên Zalo. Không tạo file báo cáo từng lượt chạy. Nếu kho tin trống hoặc sidecar dừng thì vẫn ghi file JSON với topics rỗng và ghi rõ lý do trong mood.
