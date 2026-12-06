# Source tham chiếu: service Zalo (.ts) của app desktop

21 file TypeScript, 4.093 dòng — lớp service Zalo của app desktop (ZaloService
2.060 dòng + 20 file phụ: enrich, quét nhóm, hàng chờ tra cứu, backfill tên,
pacing, guard, ...). Đây là **source tham chiếu, không phải code đang chạy**.

## Nguồn gốc

- Từ `zalo.zip` đính kèm 29/10/2026 (bản gốc còn lưu kèm, md5 khớp) — code
  workspace `~/workspace/zalo/` do prompt `zalo-ket-noi-va-duy-tri-ket-noi.md`
  chỉ định làm `<code_workspace>`.
- Không build/chạy độc lập được: thiếu các thư mục `database/`, `utils/`,
  `crm/` mà code tham chiếu tới (`DatabaseService`, `ProxyHelper`,
  `ZaloLoginHelper`, ...) và không có project config.
- Không code live nào import bộ này: adapter viết lại bằng `.mjs` (chỉ port
  logic, vd `messageDecoration.ts` → `bin/interactions.mjs`), dashboard và
  sidecar không tham chiếu tới nó.

## Khác gì so với bản review (Archive-3.zip, 02–10/11/2026)?

Bản review có 4.080 dòng; 20/21 file giống hệt bản này. Chỉ khác 1 method
`ZaloService.getProxyUrl()`:

- **Bản này (đưa vào repo):** triển khai thật — tra proxy theo từng tài khoản
  (`DatabaseService` đọc `proxy_id` → `ProxyHelper.buildProxyUrl`,
  fail-closed, `try/catch` trả `null` khi lỗi).
- **Bản review:** stub về `return null; // No proxy in desktop mode`.

Ngày 02/11 của bản review là timestamp đóng gói hàng loạt trong
`Archive-3.zip` (cả 21 file cùng 1 giây), không phải ngày phiên bản — không
chứng minh được bản review mới hơn. Các số liệu trong báo cáo review 01
(4.080 dòng) là đo trên bản review, không phải bản này. Nếu sau này xác nhận
được Archive-3 xuất từ bản app mới hơn và việc stub proxy là chủ ý thì quyết
định chọn bản này đảo ngược thành bản review (hoặc bản này + patch stub).

## Đã làm sạch trước khi đưa vào repo (06/12/2026)

- `zaloGroupScan.ts`: mật khẩu hardcode trong bản gốc đã được gỡ, thay bằng
  biến môi trường `ZALO_GROUP_SCAN_PASSWORD` + guard fail-closed trong
  `verifyGroupScanPassword()` (chưa cấu hình thì không mở). Xem comment
  `[REDACTED 06/12/2026 — B2]` trong file. Đặt lại mật khẩu qua biến môi
  trường khi tái sử dụng — không commit giá trị thật.
- Ngoài mật khẩu đó, bộ này không còn secret/đường dẫn máy nào khác (đã quét).
