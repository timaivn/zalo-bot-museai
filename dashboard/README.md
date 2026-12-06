# Dashboard — web quản trị Zalo Bot

Source của web artifact MuseAI **Dashboard Zalo Bot** (slug
`dashboard-zalo-bot`): xem trạng thái sidecar, đăng nhập QR, danh bạ/nhóm,
gửi tin chữ, insight, sức khỏe, 2 toggle Auto AI/HITL.

Stack: Bun 1.3.10, React 19, Drizzle ORM, Tailwind 4, TypeScript.
Đây là source của một **Muse web artifact (fullstack)** — deploy lại thành
artifact trong Muse của bạn theo `../guides/03-su-dung-dashboard.md`
(phần triển khai). **Không chạy `bun run build` bằng tay** để build
client: builder của artifact làm việc đó; `package.json` chỉ giữ script
để tham chiếu.

## Cấu trúc

| Đường dẫn | Là gì |
|---|---|
| `client/src/App.tsx` | Toàn bộ giao diện (1 file, ~193 KB). |
| `client/src/api.ts`, `main.tsx`, `theme.css` | Lớp gọi action, entry, theme. |
| `client/build.mjs`, `client/index.html` | Build client + entry HTML. |
| `server/src/actions.ts` | **32 action** (14 core + 16 đợt-2 chỉ đọc + 2 cài đặt P3.9) — xem `../docs/dashboard-data-plan.md`. |
| `server/src/privileged.ts` | Handler chỉ-chạy-phía-server: đọc `.env` sidecar, gọi Control API, đọc log/kho SQLite chỉ đọc. |
| `server/src/schema.ts` | Schema Drizzle (chỉ bảng migration). |
| `drizzle/` | Migration SQL + journal. |
| `space.json` | Metadata của artifact Muse (`platformVersion` 28, entry `client/dist/index.html` — file build, không có trong repo). |
| `package.json`, `bun.lock`, `bunfig.toml`, `tsconfig*.json` | Cấu hình Bun/TS. |

## Cấu hình

Biến môi trường (xem `../.env.example` phần B):

- `ZALO_SIDECAR_DIR` — thư mục repo sidecar 2anh (nơi có `.env`, `data/`, `logs/`).
- `ZALO_OPS_DIR` — thư mục trạng thái vận hành (log watchdog, `telegram.json`, `insight-summary.json`).
- `ZALO_ADAPTER_CLIENT` — đường dẫn tới `adapter/bin/client.py`.
- `ZALO_SIDECAR_SERVICE` — tên systemd unit (mặc định `zalo-sidecar`).

Bridge token **không** nằm trong source này: `privileged.ts` đọc file
`<ZALO_SIDECAR_DIR>/.env` mỗi lần gọi rồi gắn header Bearer khi gọi
sidecar HTTP 127.0.0.1:3872. Token không bao giờ về trình duyệt.

## Kiểm tra

```sh
cd dashboard
bun x tsc --noEmit -p client/tsconfig.json
bun x tsc --noEmit -p server/tsconfig.json
```

## Dữ liệu

`app.db` của artifact chỉ chứa bảng `__drizzle_migrations`. Mọi số liệu
hiển thị (tin nhắn, danh bạ, sức khỏe) đều đọc từ kho SQLite của sidecar
ở chế độ chỉ đọc — file đó **không** có trong repo này.
