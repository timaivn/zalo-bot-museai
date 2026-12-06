# Bảo mật — gate chặn go-live (§9A file hợp nhất, S-01..S-14)

Nguồn đầy đủ: `~/workspace/how_to_AI_Coding/kien-thuc/00-bo-tai-lieu-hop-nhat-solo-production.md`
§9A. Chạy toàn bộ checklist §9A trước go-live; mục BẮT BUỘC chưa đạt thì
không merge PR cuối, không deploy production, không bấm Publish/Submit.
Miễn (waive) mục BẮT BUỘC phải có lý do thật + bằng chứng guard + user đồng
ý bằng lời — ghi vào ADR, không miễn bằng miệng.

## Tóm tắt S-01..S-14 (riêng cho Mini App)

- **S-01 secret không vào repo — BẮT BUỘC.** Không có secret / token / API
  key / mật khẩu trong repo (code, docs, ảnh chụp màn hình, log, file mẫu).
  `.env*` + `.dev.vars` + `dist/` + dump DB trong `.claudeignore` /
  `.gitignore`. Chạy `gitleaks detect` + `git grep` tìm secret trước mỗi
  PR; chặn commit bằng hook (lefthook + gitleaks **HOẶC** Husky + Prettier
  — chọn 1 bộ duy nhất).
- **S-02 token scoped, tối thiểu quyền — BẮT BUỘC.** Cloudflare API token
  riêng cho từng môi trường (`preview` / `production`), chỉ đủ quyền deploy
  Worker/Pages của project đó + đọc D1/R2 của project đó. **Tuyệt đối
  không dùng Cloudflare Global API Key.** Ghi tên token + quyền + ngày tạo
  + ngày thu hồi (nếu có) vào RUNBOOK; thu hồi token dùng 1 lần ngay sau
  khi xong.
- **S-03 secret tách riêng theo môi trường — BẮT BUỘC.** `preview` và
  `production` mỗi môi trường 1 bộ secret riêng (Cloudflare API token,
  `ZALO_APP_SECRET`, key thanh toán). Không dùng chung 1 DB / 1 bucket R2
  cho cả test và khách thật. Secret chỉ đọc từ GitHub Environments /
  Secrets, không hardcode trong file `.yml`, không `echo` secret ra log.
- **S-04 auth đúng theo domain — BẮT BUỘC.** Zalo: `getAccessToken` →
  Worker xác thực bằng `APP_SECRET` (chỉ Worker biết) → đổi JWT; Mini App
  chỉ cầm `accessToken` ngắn hạn, không bao giờ cầm secret. Token hết hạn
  thì API trả 401 + màn hình hiện "phiên hết hạn, đăng nhập lại", không
  màn hình trắng.
- **S-05 RBAC + IDOR — BẮT BUỘC.** Mọi API có auth đều kiểm quyền ở server
  (không chỉ ẩn nút ở UI). IDOR: user A gọi API với ID của user B thì
  server phải trả 403, không trả dữ liệu của B. Viết test IDOR cho mọi
  endpoint có ID trong URL (vd `/api/orders/<id>`). `code-review` hiện tại
  **không có checklist bảo mật** — dùng skill `adversarial-security` (ưu
  tiên 5, chưa tồn tại) hoặc checklist tay trong PR.
- **S-06 Zod validation mọi đầu vào — BẮT BUỘC.** Mọi request/response đều
  qua Zod schema ở `packages/contracts` (SSOT); input sai thì trả 400 + mã
  `VALIDATION_ERROR`, không để lọt xuống DB. Viết Zod schema **trước** khi
  viết logic (contract-first).
- **S-07 CORS — BẮT BUỘC.** Chỉ cho phép origin của chính web + Mini App
  của project; không `Access-Control-Allow-Origin: *` cho API có auth.
  Danh sách origin ghi vào env, không hardcode.
- **S-08 rate limit / WAF / Turnstile — BẮT BUỘC cho form công khai + API
  công khai.** Bật WAF Rate Limiting cho API; gắn Turnstile cho mọi form
  công khai; cài Billing Alert ngay Day 0 (click 5 phút, user tự làm trên
  dashboard). Ngưỡng rate limit theo lưu lượng thật của project, không copy
  ngưỡng mẫu. Turnstile / WAF / Billing Alert đều **CHƯA XÁC MINH** đã bật
  thật ở project nào.
- **S-09 log không chứa PII / secret — BẮT BUỘC.** Log dạng JSON có
  `requestId` + endpoint + user id ẩn danh; **không** ghi mật khẩu, token,
  số thẻ, số điện thoại, địa chỉ, nội dung đơn hàng đầy đủ, stack trace lộ
  SQL/tên bảng vào log. Test: tìm `password` / `token` / `secret` trong log
  mẫu phải = 0 kết quả. Sentry **CHƯA XÁC MINH** chạy được trong Webview
  Zalo.
- **S-10 DPIA / CTIA khi thu thập dữ liệu cá nhân — BẮT BUỘC khi có thu
  thập; KHÔNG ÁP DỤNG khi không thu thập.** Thu thập dữ liệu cá nhân (tên,
  số điện thoại, địa chỉ, ảnh, vị trí, lịch sử mua hàng…) thì phải có DPIA
  (Đánh giá tác động bảo vệ dữ liệu cá nhân) + CTIA (Đánh giá tác động
  chuyển dữ liệu cá nhân ra nước ngoài, nếu có chuyển) **trước khi thu
  thập thật**. Ghi rõ trong PRD: thu thập cái gì, để làm gì, giữ bao lâu,
  ai được xem, user rút đồng ý / xóa dữ liệu bằng cách nào (hành trình hủy
  / rút đồng ý / xóa dữ liệu). Viết DPIA/CTIA theo mẫu docs VLST (DPIA =
  Mẫu 10, CTIA = Mẫu 09 — theo memory, từ docs VLST; **CHƯA XÁC MINH** lại
  số mẫu trong lượt review 30/11/2026 — khi viết thật, mở lại file VLST
  gốc + hỏi luật sư Việt Nam). Thêm hành trình "rút đồng ý / xóa dữ liệu"
  vào PRD + spec slice + E2E (user bấm xóa dữ liệu thì dữ liệu phải mất
  thật, không chỉ ẩn ở UI). **Đây là nghiên cứu, KHÔNG phải tư vấn pháp
  lý.** Không trích điều luật cụ thể khi chưa đọc văn bản gốc (Luật Bảo vệ
  dữ liệu cá nhân 91/2025, Nghị định 13/2023 — file 07 CHƯA XÁC MINH mục
  15: chưa đọc văn bản gốc).
- **S-11 upload file an toàn — BẮT BUỘC khi có upload.** Client xin
  presigned URL từ Worker → upload thẳng lên R2 → báo lại Worker; không
  đẩy file lớn qua Worker; file ở `temp/` tự xóa sau 24h; nén WebP ở client
  trước khi upload; không để R2 public tràn lan. Presigned + lifecycle 24h
  + nén WebP client là **CHƯA XÁC MINH** đã chạy thật.
- **S-12 remote config không chứa secret / dữ liệu user — BẮT BUỘC.** KV
  `/api/app-config` chỉ chứa cấu hình công khai (feature_flags,
  maintenance_mode, min_version); không chứa secret, dữ liệu user, giá /
  nội dung cần bảo mật. Flag mặc định là **tắt** cho tính năng mới chưa
  kiểm chứng.
- **S-13 backup + restore đã diễn tập — BẮT BUỘC trước go-live.** Backup
  tách riêng khỏi bucket dữ liệu; test restore định kỳ — backup chưa test
  restore thì chưa phải backup. D1 Time Travel "30 ngày" là **CHƯA XÁC
  MINH** — đọc docs Cloudflare tại thời điểm làm, ghi số ngày + cách khôi
  phục vào RUNBOOK. Postgres trên VPS thì giữ cách VLST staging: backup
  03:00 giữ 14 ngày + diễn tập restore PASS 30/11 (restore 2s, seed khớp
  8/8).
- **S-14 không có mock data / dữ liệu giả trên production — BẮT BUỘC.**
  Dữ liệu mồi chỉ sống trong seed script cho local/preview; thiếu số liệu
  thì ghi "sắp công bố" hoặc bỏ mục đó, không bịa số. **Cấm seed dữ liệu
  giả vào production.**

## Cách chạy checklist §9A

1. S-01 → S-03 trước khi tạo repo (Day 0 — secret + token + môi trường).
2. S-04 → S-07 khi viết contract + auth (cổng G6 — typecheck + test
   đỏ/xanh).
3. S-05 (RBAC/IDOR) + S-06 (Zod) ở mỗi spec slice (cổng G7 — 1 slice = 1
   PR, CI xanh mới merge).
4. S-08 → S-14 trước go-live (cùng lúc với checklist go-live §11.3 file
   hợp nhất — không đủ tick §9A thì không gọi là "production xong").
5. Ghi kết quả từng mục vào PR template + RUNBOOK: mục nào đạt (bằng chứng
   là gì), mục nào chưa đạt (chặn cái gì), mục nào waive (lý do + bằng
   chứng guard + ai đồng ý + ngày).
