# 07 — Adapter v0 chỉ-đọc nối sidecar Zalo với MuseAI

Ngày làm: 2026-11-09, khoảng 01:33–01:38 +07. Theo plan đã duyệt
(Phase 3), làm song song với các track khác.

## 1. Tóm tắt cho người không biết code

Adapter là "phiên dịch viên" giữa Muse và bot Zalo: Muse nói ngôn
ngữ của mình, sidecar Zalo nói ngôn ngữ của nó, adapter dịch qua
lại. Bản v0 này **chỉ đọc, không gửi**: Muse xem được trạng thái,
xem được nhóm, đọc được lịch sử, xem được thành viên nhóm — còn gửi
tin thì chưa mở, phải chờ duyệt riêng (Phase 4).

Đã xong và kiểm chứng bằng lệnh thật: 5 công cụ đọc chạy được,
công cụ gửi bị chặn ở cả 2 lớp. Connector đã scaffold xong, chờ nối
vào Muse app (bước riêng, chưa làm).

## 2. Cầu nối thực sự hỗ trợ gì (đọc mã thật, không đoán)

File đọc: `hermes-bridge.js` trong repo
`~/workspace/tools/repos/2anh-zalo-bot/` (commit 9ab55105).

Cầu nối là máy chủ WebSocket ở `ws://127.0.0.1:3873`, chỉ nghe trên
máy này. Muốn nối phải có token trong đường dẫn (`?token=...`,
so khớp bằng `timingSafeEqual`, sai thì 401). Token đọc từ `.env`
của repo lúc chạy — không ghi token vào bất kỳ file nào ở đây.

**Giới hạn client:** cầu nối **không giới hạn số client** (danh
sách `clients` là một tập hợp, nối bao nhiêu cũng được). Nhưng
client không gửi `ping` sẽ bị đóng vì heartbeat cũ (kiểm tra mỗi
15 giây). Adapter ping mỗi 10 giây nên không bị đóng. Nối vào cầu
làm `isHermesAttached()` thành `true`: bot nội bộ của sidecar
nhường quyền trả lời cho client cầu nối — đúng như thiết kế.

Giao thức JSON (đầu file `hermes-bridge.js`):

- Cầu nối → client: `hello` (lúc mới nối), `message` (có tin Zalo
  mới), `ack` (kết quả một lệnh, khớp theo `reqId`).
- Client → cầu nối: `send`, `typing`, `reaction`, `seen`,
  `ack_message`, `history`, `history_range`, `history_search`,
  `group_members`, `welcome_config`, `friend_group`, `undo`,
  `invoke`, `ping` (trả `pong`).

Bảng lệnh — adapter v0 mở cái nào:

| Lệnh cầu nối | Loại | Adapter v0 | Ghi chú |
|---|---|---|---|
| `ping` | giữ nối | dùng ngầm | trả `pong`, ping mỗi 10 giây |
| `history` | đọc | **mở** (`zalo_get_history`) | đọc kho SQLite, kèm backfill |
| `history_range` | đọc | chưa mở | chỉ chủ nhân, đọc cả khoảng dài |
| `history_search` | đọc | chưa mở | tìm trong lịch sử một hội thoại |
| `group_members` | đọc | **mở** (`zalo_get_group_members`) | tra thành viên, tối đa 200 hồ sơ |
| `invoke` (hàm đọc) | đọc | **mở 2 hàm cố định** | `fetchAccountInfo`, `getAllGroups` |
| `invoke` (hàm khác) | đọc/ghi | không mở | lệnh chung cho phép cả gửi nên không mở ra ngoài |
| `welcome_config` (đọc) | đọc | chưa mở | cấu hình chào thành viên mới |
| `send`, `typing`, `reaction`, `seen`, `ack_message` | gửi/tác động | **không mở** | Phase 4 mới xét |
| `undo`, `friend_group`, `welcome_config` (ghi) | ghi | **không mở** | thu hồi tin, kết bạn/tạo nhóm |

Phân quyền của cầu nối (`zalo-policy.js`): lệnh đọc cần khối
`auth` kèm theo — `actorUid` là UID chủ nhân, `actorRole` là
`owner`, `sourceThreadId`/`sourceThreadType` là hội thoại đang
thao tác. Adapter lấy UID chủ nhân từ `.env` lúc chạy, không ghi
ra file. Vai trò `owner` được đọc mọi hội thoại; vai trò `public`
chỉ được đọc đúng hội thoại của mình.

**Chỗ cầu nối không hỗ trợ như plan tưởng:**

- Cầu nối **không có lệnh trạng thái/sức khoẻ**. Trạng thái đọc
  qua HTTP công khai của sidecar: `GET /api/status` và
  `/api/health` (không cần token).
- Lệnh `invoke getAllGroups` **không trả danh sách nhóm** — nó chỉ
  trả `{version, gridVerMap}` (609 mục, là mã phiên bản từng hội
  thoại). Danh sách nhóm thật đọc qua HTTP Control API
  `GET /control/groups` (cần Bearer token, chỉ gọi phía máy chủ),
  trả `{groups: [{id, name, members}]}`.

## 3. Kiến trúc adapter

```
Muse (máy này)
  │  python3 bin/client.py list-tools | call-tool
  ▼  mỗi lần gọi spawn mới: node bin/server.mjs (MCP qua stdio)
server.mjs (Node.js, dùng gói ws 8.22.2)
  │  WebSocket ws://127.0.0.1:3873/?token=... (cầu nối)
  │  HTTP GET 127.0.0.1:3872/api/status + /api/health
  ▼
sidecar Zalo (node server.js) -> zca-js -> Zalo
```

Hai file chính (trong `~/workspace/custom-connectors/custom.zalo-sidecar/`):

- `bin/server.mjs` — MCP server chạy bằng Node. Nói JSON-RPC 2.0
  qua stdio (`initialize`, `tools/list`, `tools/call`, `ping`).
  Nối cầu nối, chờ `hello`, ping mỗi 10 giây, gửi lệnh kèm `reqId`
  và chờ `ack` khớp (hết 60 giây thì lỗi, không gọi lại). Tin Zalo
  mới về qua cầu nối (`message`) thì bản v0 chỉ đếm, chưa đưa vào
  công cụ nào — chiều tin về là Phase 5.
- `bin/client.py` — CLI Python gọi server, theo đúng mẫu
  `custom.comfyui-bvpt03/bin/client.py`: `list-tools` và
  `call-tool`, allowlist chặn tên công cụ trước khi spawn server,
  lỗi `isError` thì exit 1, hết 90 giây không trả lời thì lỗi
  không gọi lại, server hỏi ngược thì không trả lời tự động.

Vì Python trên máy này không có thư viện WebSocket
(`websocket-client` và `websockets` đều chưa cài), nên MCP server
viết bằng Node.js (dùng sẵn gói `ws` trong repo sidecar, cài riêng
một bản vào thư mục connector). Đây là điểm khác mẫu ComfyUI:
ComfyUI có server MCP sẵn ở xa, còn Zalo thì server MCP là do
mình viết mới.

## 4. Năm công cụ đọc + kết quả kiểm chứng từng lệnh

Kiểm chứng 2026-11-09 khoảng 01:34–01:37 +07, bằng lệnh thật trên
cầu đang chạy (đã đăng nhập). Kết quả tóm tắt, không ghi UID/token:

| Công cụ | Lệnh đã chạy | Kết quả thật |
|---|---|---|
| `zalo_get_status` | `call-tool` không tham số | `logged-in`, health `degraded`, listener `closed` (lỗi đã biết), cầu nối 1 client trong lúc gọi, heartbeat 22 ms, kho tin 0 tin, chủ nhân đã cấu hình. Exit 0. |
| `zalo_get_account_info` | `call-tool` không tham số | Trả hồ sơ thật qua `invoke fetchAccountInfo`. Exit 0. |
| `zalo_list_groups` | `call-tool {"limit": 5}` | **609 nhóm**; trả 5 nhóm đầu, báo `truncated: true`. Mỗi nhóm có id, tên, số thành viên. Exit 0. |
| `zalo_get_group_members` | nhóm 2 người | Trả tổng 2, trưởng nhóm, 2 thành viên kèm tên hiển thị. Exit 0. |
| `zalo_get_history` | nhóm trên, 5 tin | Trả `count: 0`, backfill `failed` vì `old_messages_timeout` (xem §6). Công cụ chạy đúng, báo lỗi thật. Exit 0. |
| `list-tools` | `list-tools` | Đúng 5 công cụ đọc, không có công cụ gửi. Exit 0. |

Một lần gọi đầu tới `GET /control/groups` bị đóng socket bất
thường (không có phản hồi), gọi lại ngay thì được 200. Lỗi thoáng
qua, chưa rõ nguyên nhân — ghi lại để lần sau gặp thì đối chiếu.

Sau các lần kiểm chứng, sidecar vẫn `logged-in`; log cầu nối chỉ
có nối/ngắt sạch (1 client → 0), không có lỗi mới do adapter.

## 5. Công cụ gửi đang TẮT như thế nào (không phải chỉ giấu đi)

Hai lớp chặn, cả hai đều đã kiểm chứng bằng lệnh thật:

1. **Server không có hàm gửi.** `bin/server.mjs` chỉ viết 5 công
   cụ đọc. Gọi thẳng server bằng `tools/call` với tên
   `zalo_send_message` và `send` đều trả `isError: true`, kèm câu
   "công cụ không tồn tại trong adapter v0 (chỉ-đọc)". Lệnh
   `invoke` chung của cầu nối cũng không mở ra ngoài — server chỉ
   gọi 2 hàm đọc cố định bên trong.
2. **Client chặn bằng allowlist.** `python3 bin/client.py
   call-tool --name zalo_send_message` bị từ chối ngay (exit 2)
   với câu "not in the read-only allowlist (v0)", chưa hề spawn
   server.

Bật gửi là việc Phase 4: cần duyệt riêng đúng nhóm + đúng nội
dung (Q4, chưa duyệt). Bật gửi không phải chỉ thêm tên vào
allowlist — phải thêm công cụ vào server, và vẫn phải qua policy
của cầu nối (chủ nhân, xác nhận thao tác nguy hiểm).

## 6. Giới hạn đã biết của v0 (trung thực, không giấu)

- **Listener Zalo đang lỗi** (từ 01:23 09/11): 5 lần thử nối đều
  lỗi EPROTO "wrong version number", đóng mã 1006, backfill
  `failed`. Hệ quả: `zalo_get_history` hiện chỉ đọc được tin đã
  lưu trong kho (đang là 0 tin) vì tin cũ không tải về được và
  chưa có tin mới nào về. Sửa listener là việc riêng, chưa làm
  trong v0 này.
- Tin Zalo mới về qua cầu nối: server chỉ đếm, chưa có công cụ
  nào đọc được chúng. Muốn bot trả lời tin mới thì cần Phase 5
  (cron poll + lớp bảo vệ).
- Chưa mở: `history_range`, `history_search`, `welcome_config`
  (đọc). Mở thêm từng cái khi thật sự cần, giống cách cầu nối làm
  allowlist.
- Danh sách nhóm trả đủ 609 nhóm nhưng mỗi lần gọi mặc định chỉ
  trả 50 (tham số `limit` tối đa 200); muốn tìm nhóm thì dùng
  `query` theo tên.

## 7. Connector đã scaffold ở đâu

`~/workspace/custom-connectors/custom.zalo-sidecar/`:

- `connector.yaml` — id `custom.zalo-sidecar`, tiêu đề, mô tả
  chỉ-đọc, không yêu cầu auth (token nằm ở `.env` repo, không
  phải tài khoản Muse).
- `CONNECTOR.md` — đường nối, kết quả kiểm chứng, cách gọi
  client, danh sách công cụ, cách gửi đang tắt, giới hạn.
- `bin/server.mjs` — MCP server (Node, đã `node --check`).
- `bin/client.py` — CLI gọi server (đã `py_compile`).
- `package.json`, `package-lock.json`, `node_modules/` — gói `ws`
  8.22.2 cho server.

## 8. Còn [CHƯA KIỂM CHỨNG]

- Connector **chưa nối vào Muse app** (chưa có bước "connect" như
  các connector khác) — cần agent cha thực hiện, không phải việc
  của v0 này. Vì vậy chưa biết Muse gọi 5 công cụ này qua giao
  diện connector có trơn tru không.
- `zalo_get_history` **chưa kiểm chứng với tin thật** (kho đang 0
  tin). Cần listener sửa xong + có tin về rồi gọi lại mới biết
  tin trả về có đúng dạng không.
- `history_range` / `history_search` chưa thử qua cầu nối (chưa mở
  trong adapter) — chỉ đọc mã, chưa chạy lệnh thật.
- Lỗi đóng socket thoáng qua ở lần gọi `/control/groups` đầu
  tiên: chưa rõ nguyên nhân, chỉ gặp 1 lần.
- Tin thoại, gửi tin, thu hồi tin: chưa làm (Phase 4, khóa bởi Q4).

## Nguồn kiểm chứng

- `hermes-bridge.js` (cầu nối, giao thức, allowlist hàm,
  `group_members`, `history`, `invoke`): đọc trực tiếp, dòng đầu
  file tới hết `handleCommand` + `safeResult`.
- `zalo-policy.js` (phân quyền lệnh đọc, vai trò owner/public):
  đọc trực tiếp toàn file.
- `server.js:292,301` (`/api/status`, `/api/health`) và
  `control-api.js:43,102` (`/control/groups` cần Bearer):
  đọc trực tiếp.
- `custom.comfyui-bvpt03/bin/client.py` + `connector.yaml` +
  `CONNECTOR.md` (mẫu): đọc trực tiếp, theo đúng hình dạng
  `list-tools` / `call-tool` + allowlist.
- `/opt/muse/skills/custom-connector-setup/SKILL.md` (scaffold
  connector): đọc trực tiếp. (Scaffold script của skill làm cho
  API có tài khoản/host, không hợp connector local-stdio này nên
  viết tay theo mẫu ComfyUI thay vì chạy script.)
- Lệnh kiểm chứng: `list-tools`, `zalo_get_status`,
  `zalo_get_account_info`, `zalo_list_groups`,
  `zalo_get_group_members`, `zalo_get_history`, 2 lệnh phủ định
  gửi — chạy thật 2026-11-09 ~01:34–01:37 +07, kết quả ở §4–§5.
- Không ghi token, UID, nội dung session, số điện thoại hay ngày
  sinh vào file này hay bất cứ file nào của connector.
