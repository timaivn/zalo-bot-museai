---
id: zalo-directory-sync-daily
title: Đồng bộ danh bạ Zalo hằng ngày
enabled: true
owner: goal:zalo-connection-maintenance
mode: task
schedule:
  kind: daily
  timezone: Asia/Ho_Chi_Minh
  time: 06:10:00
delivery:
  - chat_id: 374e87a6-d491-4f97-973f-86b7af7a09b3
metadata:
  originating_chat_context_json: '{"chat_id":"374e87a6-d491-4f97-973f-86b7af7a09b3","origin_provider":"main","chat_kind":"direct","event_kind":"message","require_mention":false,"device_id":"87ea8fe7-f885-4407-8fca-37d3a85bb48b"}'
  presentation_locale: en-US
---
Đồng bộ danh bạ Zalo hằng ngày (Phase A, file 17 §1.3 trong run deploy 2anh-zalo-bot). Mỗi ngày 1 lần lúc 06:10, sau cron tóm tắt 06:00.

Chạy: node ~/workspace/goals/zalo-connection-maintenance/hidden_files/sync-directory.mjs
Script tự đọc token từ .env của repo (không in token), gọi /control/friends?fresh=1 (1.354 bạn) và /control/groups (609 nhóm), upsert vào bảng users/groups trong SQLite của sidecar (~/workspace/tools/repos/2anh-zalo-bot/data/zalo.sqlite). Script chỉ upsert, không xoá; API trả rỗng 2 lần thì script tự dừng và báo lỗi (không ghi gì).

Nếu script chạy xong in JSON có usersTotal/groupsTotal: thành công thì im lặng, không gửi tin nhắn nào (kể cả khi số lượng đổi ít). Chỉ gửi MỘT tin nhắn trong chat này khi: script báo lỗi (exit khác 0 hoặc JSON có lỗi), sidecar dừng (không gọi được /api/status), hoặc số bạn bè/nhóm đổi mạnh bất thường (tăng/giảm hơn 50 trong 1 ngày). Không sửa MEMORY.md. Không gửi gì lên Zalo. Không tạo file báo cáo từng lượt chạy.
