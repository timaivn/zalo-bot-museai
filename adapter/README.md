# Adapter — MCP `custom.zalo-sidecar` v1.7

Adapter MCP (stdio) nối MuseAI với sidecar Zalo 2anh: WebSocket bridge
127.0.0.1:3873 + HTTP Control API 127.0.0.1:3872. **54 công cụ** — đọc,
gửi chữ/thoại/kết bạn, tương tác/nhắc việc/poll, tạo file/media, tra cứu
công khai, KB, 2 toggle cài đặt, hàng chờ duyệt nháp. Không công cụ nào
đang tắt.

## Cấu trúc

| Đường dẫn | Là gì |
|---|---|
| `bin/server.mjs` | MCP server stdio (v1.7): bảng `TOOLS` + `runTool` + guard. |
| `bin/client.py` | Client stdio: `list-tools` / `call-tool`, cổng allowlist `ALLOWED_TOOLS` (54 tên). |
| `bin/guard.mjs` | Lớp chặn gửi: chủ nhân-only, allowlist nhóm, nhịp gửi, chống nhắn dồn. |
| `bin/store.mjs` | Đọc kho SQLite sidecar ở chế độ chỉ đọc. |
| `bin/sanitize.mjs` | Che PII + escape injection trên text trả về. |
| `bin/interactions.mjs` | 11 công cụ tương tác/nhắc việc/poll (+ `zalo_send_friend_request`). |
| `bin/lookup.mjs` | 7 công cụ tra cứu công khai. |
| `bin/kb.mjs` | Tìm KB (`zalo_search_kb`). |
| `bin/settings.mjs` | 2 toggle Auto AI chat / HITL (P3.9). |
| `bin/pending.mjs` | Hàng chờ duyệt nháp (P3.3). |
| `bin/context-guard.mjs` | Luật cứng P3.2: đọc lịch sử thread trong 2 giờ trước khi gửi. |
| `bin/make_file.py`, `bin/pdf_tool.py` | Wrapper tạo file / xử lý PDF cho 3 công cụ file. |
| `bin/*.test.mjs` | Test đơn vị đi kèm từng module (chạy bằng `node <file>`). |
| `connector.yaml` | Định nghĩa connector (`custom.zalo-sidecar`, v1.7). |
| `CONNECTOR.md` | **Tài liệu vận hành đầy đủ** (54 công cụ, log kiểm chứng) — đọc file này trước khi dùng. |
| `CONTEXT.md` | Ngôn ngữ miền + ranh giới của adapter. |
| `AGENTS.md` | Quy tắc làm việc của agent trong thư mục này. |

## Cài đặt + kiểm tra

```sh
cd adapter && npm install   # chỉ 1 dependency: ws
python3 bin/client.py list-tools   # phải liệt kê đủ 54 công cụ
```

Cấu hình đọc từ `.env` của repo sidecar lúc chạy (`ZALO_BRIDGE_TOKEN`,
`ZALO_ALLOWED_USERS`, cổng; thư mục sidecar đổi bằng `ZALO_SIDECAR_DIR`).
Token chỉ nằm trong tiến trình server — không ghi ra file/log/chat.

## Quy tắc mở công cụ mới

Một công cụ phải có đủ 3 chỗ cùng tên, thiếu một chỗ là không chạy:
bảng `TOOLS` + case trong `runTool` (`server.mjs`) +
`ALLOWED_TOOLS` (`client.py`). Mở công cụ mới cần duyệt riêng của user
nêu đúng tên công cụ. Mọi tin gửi thật vẫn cần duyệt đúng nội dung
trước, mỗi lần gửi một lần duyệt.

## Ghi chú drift đã sửa trong bản staging này (B2.5, 06/12/2026)

Docstring `bin/client.py`, chuỗi lỗi trong `bin/server.mjs` và dòng kiểm
chứng trong `AGENTS.md` từng ghi v1.4/41 công cụ — đã sửa thành v1.7/54
cho đúng thực tế (cả 4 công cụ gửi/file từng tắt ở v1.4 đã mở ngày
11/11/2026, mỗi cái một lần duyệt riêng). Chỉ sửa bản staging trong
repo này; thư mục adapter live trên VM cập nhật riêng sau.
