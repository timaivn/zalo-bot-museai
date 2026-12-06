---
name: zalo-miniapp
description: Xây, deploy và đưa Zalo Mini App lên production cho người không biết code — tạo Zalo App + Mini App, liên kết OA, xác thực chủ sở hữu (KYB), zmp init/login/deploy, QR preview, nộp duyệt và go-live. Dùng skill này bất cứ khi nào user nhắc Zalo Mini App, zmp deploy, ZaUI, zmp-ui, nộp duyệt Zalo, xác thực chủ sở hữu Mini App, OA/ZBS, Checkout SDK, hoặc Mini App bị từ chối / chưa có bản Live — ngay cả khi user không nói từ "skill" hay "zalo-miniapp". Trong MuseAI, gọi skill này bằng lời (nói tên skill), KHÔNG dùng slash command — slash command là lệnh Claude Code, chưa xác minh map sang MuseAI.
---

# Zalo Mini App

Skill cho toàn bộ vòng đời một Zalo Mini App: từ tạo app trên portal, qua
deploy, tới nộp duyệt và go-live — viết cho người solo không biết code, làm
việc với MuseAI. User chỉ mô tả + đưa yêu cầu; MuseAI review, viết docs,
chạy lệnh và kiểm chứng; user tự bấm các nút trên portal và quét QR.

## Nguồn đã đọc (ngày tra cứu)

- File hợp nhất `how_to_AI_Coding/kien-thuc/00-bo-tai-lieu-hop-nhat-solo-production.md`
  §10.2a, §6.7, §6.10, §7A, §9A — tra cứu 2026-11-30.
- `miniapp-zalo/kien-thuc-xay-dung-miniapp/07-huong-dan-golive-cho-nguoi-khong-biet-code.md`
  (507 dòng, 2026-11-28) — lộ trình go-live 0–10, checklist A–F.
- `miniapp-zalo/kien-thuc-xay-dung-miniapp/03-uiux-zaui-thiet-ke.md`
  (525 dòng, 2026-11-28) — ZaUI whitelist + token.
- `miniapp-zalo/kien-thuc-xay-dung-miniapp/06-uiux-hoan-thien-theo-domain.md`
  (563 dòng) — UI/UX theo domain.
- `miniapp-zalo/GLOSSARY.md` (57 thuật ngữ) — dùng đúng thuật ngữ trong đó.
- Web search 30/11/2026 (file review 05 §3.4): docs chính thức
  developers.zalo.me **KHÔNG mở được** — mọi giới hạn Zalo trong skill này
  đều là **CHƯA XÁC MINH nguồn thứ cấp** cho tới khi mở lại được docs chính
  thức. Không trích chúng như luật Zalo.

## Khi nào dùng skill này — và khi nào KHÔNG

**Dùng khi:** tạo Mini App mới; deploy Development/Testing; nộp duyệt;
Publish; sửa bản bị Rejected; gắn OA/ZBS; tích hợp Checkout SDK; kiểm tra
UI ZaUI; đặt bundle budget; gắn KV remote config cho Mini App.

**KHÔNG dùng khi:** website/webapp không chạy trong Zalo (dùng skill phù
hợp cho webapp/website); chỉ viết BRD/PRD/SRS/FRS (dùng skill
context-engineer mode `agent-first-init`); chỉ review bảo mật chung (dùng
skill `adversarial-security` khi đã có, hiện tại dùng checklist tay §9A
trong PR).

## Nguyên tắc thép — vi phạm là trượt kiểm duyệt hoặc deploy nhầm app

1. **APP_ID kiểm tra trước mọi lần deploy.** Bẫy thật VLST (28/11/2026): 2
   bản deploy đi nhầm app `vieclamcongty` (641733913814484199) vì `.env` còn
   giữ APP_ID cũ, và `zmp login` **không hỏi lại ID** khi `.env` đã có
   APP_ID. Trước mỗi `zmp deploy`, đọc `.env` + đối chiếu với Mini App ID
   trên trang quản lý (mini.zalo.me) — khác nhau thì dừng, sửa `.env`
   trước, không deploy "cho xong".
2. **`zmp deploy` là BƯỚC TAY RIÊNG, không bỏ vào GitHub Actions.**
   VLST chạy `zmp deploy` ở local; chưa có bằng chứng nó chạy được trong
   CI (cần login + APP_ID + có thể phải quét QR). `deploy-prod.yml` chỉ
   deploy Worker/API; Mini App deploy tay sau khi deploy-prod xanh.
3. **Không hứa thời gian duyệt.** Tính theo mốc dài hơn: **3 ngày làm việc**
   (không tính T7/CN/lễ) cho kiểm duyệt phiên bản; phương thức A (OA đã xác
   thực) 03 ngày làm việc, phương thức B (KYB) 03–05 ngày làm việc. Mốc
   "72 giờ kể cả cuối tuần" (tutorial Coffee Shop) mâu thuẫn với mốc trên —
   **CHƯA XÁC MINH** mốc nào đúng; đừng hứa "duyệt trong ngày".
4. **Quota Testing tính theo 50/tháng cho an toàn.** Hai nguồn mâu thuẫn:
   trang release ghi 50/tháng, trang Danh sách phiên bản ghi 60/tháng —
   **CHƯA XÁC MINH**. Development tối đa 300/tháng (đọc trên trang thật,
   case study EcoPick 28/11/2026). Chỉ 10 phiên bản gần nhất được đảm bảo
   ổn định — đừng deploy Testing bừa; mỗi bản Testing phải là bản đã kiểm
   tra kỹ.
5. **Không bắt đăng nhập mới cho dùng.** Mở Mini App phải dùng được dịch
   vụ (xem, tìm, chọn) mà không cần đăng nhập; đăng nhập chỉ khi thực sự
   cần (xem đơn của tôi, thanh toán) và phải nói rõ lý do. Bắt đăng nhập
   ngay đầu app = vi phạm kiểm duyệt (đã xác minh 06/11/2026).
6. **Không xin quyền ngay khi mở app.** Quyền (tên, ảnh đại diện, số điện
   thoại, vị trí, camera…) chỉ hỏi khi có ngữ cảnh rõ ràng, có lựa chọn
   "từ chối", từ chối rồi vẫn dùng được tính năng không liên quan. Không
   giả mạo giao diện xin quyền của nền tảng.
7. **Secret không bao giờ vào Mini App.** `ZALO_APP_SECRET` chỉ sống trong
   Worker (env secret). Mini App chỉ cầm `accessToken` ngắn hạn. Không ghi
   secret, token, mật khẩu, API key vào repo, docs, ảnh chụp màn hình hay
   log — kiểm tra bằng `gitleaks detect` + `git grep` trước mỗi PR (§9A
   S-01..S-03).
8. **Không hotfix được giao diện Mini App.** Bản live lỗi thì phải deploy bản Testing mới → chờ duyệt lại (~3 ngày làm việc). Vì vậy KV remote config là bắt buộc trước khi live (xem bước 6), không phải "làm sau cho đủ bộ".

## Workflow — 8 bước, theo thứ tự

### Bước 0. Chuẩn bị (user tự làm, MuseAI soạn checklist)

- Tài khoản Zalo của **người đại diện pháp luật** (người đứng tên trên giấy
  đăng ký kinh doanh) — không dùng tài khoản nhân viên hay người làm code
  thuê để tạo app.
- Giấy tờ doanh nghiệp (giấy đăng ký kinh doanh + giấy tờ tùy thân người
  đại diện) để nộp KYB. Ngành kinh doanh có điều kiện cần thêm giấy phép
  con — danh sách đầy đủ các ngành + giấy tờ từng ngành là **CHƯA XÁC
  MINH**; đối chiếu trên trang xác thực thật khi tới bước 5.
- Tên, mô tả, logo, banner, danh mục: quyết kỹ trước khi tạo, vì đổi sau
  phải tạo ticket hỗ trợ và đợi kiểm duyệt xác nhận. Quy tắc tên: thể hiện
  đúng chức năng; **không** viết hoa toàn bộ, không dùng danh từ chung,
  không chứa "App" / "Mini App" / "Zalo", ký tự đặc biệt (#, $, @, !),
  emoji. Logo: chính chủ, không chứa số điện thoại/QR code, không nền
  trong suốt. Mô tả: phù hợp chức năng, không chứa đường liên kết.
- Chính sách bảo mật + Điều khoản sử dụng: user soạn nội dung bằng tiếng
  Việt thường (app này của ai, thu thập gì, dùng để làm gì, có chia sẻ cho
  bên thứ ba không, khách liên hệ ai để xóa dữ liệu). MuseAI nhúng vào
  Mini App dạng popup — **không** gắn link ra website ngoài.
- Quyết định: tự xây hay thuê đối tác (đối tác Zalo: miniforbusiness.zalo.me
  — danh sách đối tác **CHƯA MỞ** ngày 2026-11-28).

### Bước 1. Tạo Zalo App (user bấm, MuseAI hướng dẫn từng nút)

1. Mở https://developers.zalo.me/, đăng nhập bằng tài khoản Zalo của người
   đại diện pháp luật.
2. Bấm tạo mới ("Tạo ID ứng dụng mới"), chọn loại app, điền các trường bắt
   buộc, xác nhận.
3. Ghi lại **Zalo App ID** — cần ở bước 2 và bước 5.

Tên nút bấm chính xác từng chữ + danh sách trường bắt buộc là **CHƯA XÁC MINH** (chưa mở trực tiếp màn hình tạo app ngày 2026-11-28): khi làm thật, làm theo đúng chữ hiện trên màn hình, đừng làm theo trí nhớ từ skill này. Một Zalo App có thể chứa nhiều Mini App bên trong; đã có Zalo App thì bỏ qua bước này.

### Bước 2. Tạo Mini App + liên kết OA (user bấm)

1. Vào https://mini.zalo.me/developers/, đăng nhập cùng tài khoản.
2. Chọn Zalo App ở bước 1, tạo Mini App mới: nhập tên, mô tả, logo, banner,
   loại hình sở hữu, danh mục (đã chuẩn bị ở bước 0).
3. Nhận **Mini App ID** — ghi lại ngay (chụp màn hình hoặc ghi sổ tay);
   người làm code sẽ hỏi số này ở bước 3 và bước 6.
4. **OA (Zalo Official Account):** Mini App gắn với 1 OA để gửi tin chăm sóc khách hàng. Có OA đã xác thực chính chủ thì ưu tiên dùng OA đó (phương thức A, bước 5); chưa có OA thì dùng phương thức B (KYB). Các bước tạo OA cụ thể trên oa.zalo.me là **CHƯA XÁC MINH** — xem file `02-oa-zbs-zns-openapi-webhook.md` trong `miniapp-zalo/`, đừng làm theo trí nhớ. Ghi OA nào gắn với Mini App nào vào `docs/00-context/ZALO_PLATFORM.md` + RUNBOOK; không tự đăng ký OA thay user.

### Bước 3. Tạo project từ template (user chọn template, MuseAI làm code)

- User chọn template theo domain (chỉ user biết mình bán gì). Repo mẫu
  chính (tổ chức Zalo-MiniApp, tra cứu 2026-11-28): F&B cà phê →
  `zaui-coffee`; nhà hàng/menu → `zaui-restaurant` / `zaui-menu` /
  `zaui-bistro`; shop/market → `zaui-shop` / `zaui-market`; y tế →
  `zaui-doctor`; thời trang → `zaui-fashion`; giáo dục → `zaui-uni`;
  vòng quay may mắn → `zaui-lucky-wheel`; chính quyền điện tử →
  `zaui-egovernment`; menu số qua QR / template trống → `zaui-mmenu` /
  `zmp-blank-templates`. Đừng chọn chỉ vì nhiều sao GitHub — sao/fork
  không phải số Mini App live đang chạy từ repo đó.
- Tutorial chính thức duy nhất mở đầy đủ tính đến 2026-11-28 là **Coffee
  Shop Tutorial** (4 bước: Khởi tạo → UI → RESTful API → Publish). Domain
  khác chưa có tutorial từng bước tương tự — dựa vào repo mẫu + file
  domain tương ứng trong `miniapp-zalo/kien-thuc-xay-dung-miniapp/domain/`.
- MuseAI làm: tạo project từ template đã chọn, gắn Mini App ID vào Settings,
  cài dependencies, sửa nội dung mẫu thành nội dung thật (tên quán, món,
  giá, ảnh, địa chỉ, số điện thoại — user cung cấp chữ/ảnh), gắn dữ liệu
  thật vào template (template chỉ cho khung UI; dữ liệu thật phải gắn thêm
  qua API — vd `zaui-coffee`: sửa `src/state.ts`; `zaui-menu`: đặt
  `VITE_API_URL` + 6 endpoint; chi tiết theo từng template ở file 07 §3.4).
  Nhiều template chạy bằng dữ liệu giả (`USE_MOCK`, `src/mock/*.json`) —
  thấy món mẫu hiện sẵn không có nghĩa là dữ liệu thật của bạn.
- Lệnh tạo project mâu thuẫn giữa 2 nguồn: tài liệu hiện tại ghi
  `zmp init`, tài liệu phiên bản 1.1.4 ghi `zmp create` — **CHƯA XÁC MINH**
  lệnh nào đúng cho CLI hiện tại; kiểm tra bằng `zmp --help` sau khi cài
  rồi mới dùng. Phiên bản zmp-cli mới nhất cũng mâu thuẫn giữa các nguồn
  thứ cấp (4.0.7 vs 4.0.1) — **CHƯA XÁC MINH**; kiểm tra bằng
  `zmp --version` sau khi cài, ghi số phiên bản thật vào RUNBOOK.
- **VÍ DỤ (không phải ID thật):** tài liệu ghi Mini App ID ví dụ
  `19483990003483517` cho mẫu "ZaUI Coffee". Đừng dùng số ví dụ này làm
  ID thật.

### Bước 4. Chạy thử local + bấm thử trên điện thoại thật (MuseAI chạy, user kiểm tra)

- Ba cách chạy (người làm code chọn 1): VS Code Extension (v0.7.3,
  28/11/2026 — Tạo Mới → chọn template → Cấu hình → dán Mini App ID →
  Install Dependencies → Khởi động → quét QR); Zalo Mini App Studio (New
  project → nhập Mini App ID → chọn template — chỉ 4 template: Blank /
  Restaurant / Shop / Coffee, **không phải** danh sách ZaUI đầy đủ); CLI:
  `zmp start` (`localhost:3000`; `zmp start -D` hiện QR để quét bằng Zalo
  thật).
- Chế độ **Device** (điện thoại thật qua app Zalo): đủ API thật (lấy thông
  tin user, số điện thoại, quan tâm OA, chia sẻ); điện thoại **không cần
  cùng mạng** với máy tính. **Simulator** (giả lập trong VS Code) chỉ để
  nhìn giao diện trên máy tính.
- Checklist bấm thử trước khi deploy (file 07 §4.3 — user bấm, MuseAI sửa
  lỗi tìm được):
  - [ ] Mở được trang chính, chữ/ảnh rõ, không lỗi font, không ảnh vỡ.
  - [ ] Bấm được các nút chính, không nút nào bấm vào rồi màn hình trắng/tối
        hoặc treo máy.
  - [ ] Không tính năng nào còn ở trạng thái Demo, không còn dữ liệu giả sót.
  - [ ] Mở app không bị chặn bởi màn hình đăng nhập (xem nguyên tắc 5).
  - [ ] Không bị xin quyền ngay khi mở (xem nguyên tắc 6).
  - [ ] Tốc độ: nội dung chính hiện dưới 2,5 giây (LCP), tải trang dưới
        1,5 giây; tải quá 10 giây là vi phạm. Cảm nhận bằng đồng hồ bấm giờ
        trên điện thoại.
  - [ ] Thử trên cả Android và iPhone (nếu có), cả máy có tai thỏ và không
        — quy cách safe-area chính thức bằng văn bản là **CHƯA XÁC MINH**;
        chỉ kiểm tra thực tế trên điện thoại thật mới kết luận được.
- **Bài học G-11 (CeraViet, 27/11/2026):** trước khi báo lỗi UI, hard-reload rồi bấm lại — tab cũ (stale tab) từng làm mọi nút bấm chết trong khi site không lỗi.

### Bước 5. Xác thực chủ sở hữu — KYB / owner verification (user nộp giấy tờ)

- **Bắt buộc hoàn tất trước khi phát hành.** Có thể làm song song với bước
  3–4, không cần đợi xây xong mới xác thực.
- 3 bước trên trang quản lý thật (case study EcoPick 28/11/2026): (1) Xác
  thực chủ sở hữu Mini App; (2) Tải giấy tờ xác nhận doanh nghiệp / ngành;
  (3) Tải giấy phép phụ khác nếu có.
- 2 phương thức (docs chính thức, tra cứu 2026-11-28):

  | Phương thức | Khi nào dùng | Thời gian xử lý (Zalo công bố) |
  |---|---|---|
  | A — Qua OA đã xác thực | Đã có OA đã xác thực chính chủ | 03 ngày làm việc |
  | B — Nộp tài liệu KYB | Chưa có OA, hoặc OA chưa xác thực | 03–05 ngày làm việc kể từ khi Zalo nhận đủ tài liệu |

  Ưu tiên phương thức A nếu đã có OA. Ngành kinh doanh có điều kiện cần
  nộp thêm giấy phép con.
- Quy tắc tải file lên (đọc trên trang xác thực thật): chỉ ảnh/scan **bản
  gốc** (không chấp nhận bản photo — chụp lại từ bản in photo); định dạng
  JPG/PNG/PDF/JPEG; tối đa **5 MB/file**; tối đa **20 file**; tối đa **3 lần
  nộp xét duyệt/ngày** — mỗi lần nộp kiểm tra kỹ đủ giấy tờ trước khi bấm,
  đừng nộp thử cho xong.
- **Cảnh báo thật VLST (30/11/2026):** xác thực chủ sở hữu hiện "Đã hoàn
  thành" ngày 30/11 13:29 +07 nhưng ticket 32163 vẫn "Đã tạo", chưa có trả
  lời từ Zalo — **"Đã hoàn thành" xác thực không có nghĩa là "đã duyệt xong
  mọi thứ"**. Ghi trạng thái thật trên trang quản lý vào RUNBOOK, không suy
  đoán. Sau khi xác thực, thông tin doanh nghiệp không sửa trực tiếp được —
  phải tạo ticket nhờ hỗ trợ. Mâu thuẫn bề ngoài (EcoPick): bảng lịch sử
  nộp tài liệu ghi "Bạn chưa nộp tài liệu xét duyệt nào." dù trạng thái là
  "Đã xác thực" — đối chiếu trạng thái "Đã xác thực" là chính, hỏi bộ phận
  hỗ trợ Zalo nếu cần.
- Cách xác thực hiện hành có 2 cách ghi chưa đối chiếu khớp nhau hoàn toàn
  (2 phương thức A/B trong docs vs gửi ticket kèm App Secret / điền thông
  tin trên trang quản lý trong ghi chú browser) — **CHƯA XÁC MINH** cách
  nào hiện hành; làm theo đúng hướng dẫn hiện trên trang Quản lý xác thực
  của Mini App mình. **App Secret là mã bí mật — không gửi qua chat,
  không ghi vào file chung, không đưa cho người không liên quan.** Nếu Zalo
  yêu cầu điền App Secret vào form hỗ trợ chính thức thì user tự điền trên
  trang của Zalo.

### Bước 6. Deploy Development → Testing (MuseAI chạy lệnh, user quét QR)

- **Đây là bước tay riêng — không bỏ vào GitHub Actions** (nguyên tắc 2).
  Chi tiết từng bước + bẫy APP_ID xem
  `references/zmp-deploy-checklist.md` — đọc file đó trước mỗi lần deploy.
- Tóm tắt: kiểm tra APP_ID trong `.env` khớp Mini App ID trên trang quản
  lý → `npx zmp login --app-id <MINI_APP_ID>` (luôn ghi rõ `--app-id`,
  vì `zmp login` không hỏi lại ID khi `.env` đã có APP_ID — bẫy VLST) →
  user quét QR đăng nhập deploy trong 60 giây bằng tài khoản Admin hoặc
  Developer của Mini App (hết 60 giây chưa quét xong thì bấm đăng nhập lại
  lấy mã mới — **CHƯA XÁC MINH** có đúng là bấm lại không) → chọn loại
  phiên bản: **Development** (kiểm tra nhanh, không hiện trên Quản lý phiên
  bản, bị ghi đè mỗi lần deploy mới) hoặc **Testing** (đánh số, lưu trong
  Quản lý phiên bản, cần ghi mô tả thay đổi so với bản trước để nộp duyệt
  và rollback) → `zmp deploy` → chờ build + deploy xong → báo cáo "Deploy
  Thành Công" kèm QR Code và Deep Link.
- Kiểm tra sau mỗi lần deploy: vào mini.zalo.me → Quản lý phiên bản → Danh sách phiên bản — bản Testing vừa deploy phải hiện đúng số phiên bản, đúng dung lượng, đúng ngày giờ. Ghi số phiên bản + dung lượng + ngày giờ + commit/tag GitHub tương ứng vào RUNBOOK (mỗi phiên bản gửi duyệt gắn với 1 commit/tag cụ thể để truy vết — đề xuất của file 01, **CHƯA XÁC MINH** có phải chuẩn Zalo không).

- **Bundle budget — do project tự đặt bằng ADR, không copy số của project
  khác.** Số đo thật VLST: bundle JS gzip 214,2/215 KB (ngưỡng 215 KB là
  ngưỡng riêng của VLST); EcoPick các bản chỉ 0,166–0,640 MB. Giới hạn
  "Mini App nhỏ hơn 10 MB" (docs intro, cập nhật 27/3/2026) là **CHƯA XÁC
  MINH** nguồn chính thức trong đợt search 30/11/2026 (docs chính thức
  không mở được); giới hạn "mỗi file dưới 3 MB" **không tìm thấy** trong
  tài liệu chính thức đã mở — không trích làm luật cứng. Cổng chặn thay thế:
  bundle budget theo project + LCP < 2,5s / tải trang < 1,5s / > 10s là vi
  phạm + checklist bấm thử 14 mục (§5.6 file hợp nhất). CI báo đỏ khi vượt
  bundle budget của chính project đó.
- **KV remote config — bắt buộc trước khi Mini App live** (§6.7 file hợp
  nhất; đề xuất, **CHƯA XÁC MINH** đã chạy thật ở project nào — làm đầu
  tiên khi bắt đầu Mini App mới): endpoint `GET /api/app-config` đọc từ
  Cloudflare KV, trả `feature_flags`, `maintenance_mode`, `min_version`.
  Client gọi lúc mở app, trước khi render tính năng có flag. Flag mặc định
  là **tắt** cho tính năng mới chưa kiểm chứng. KV **không** chứa secret,
  dữ liệu user, giá / nội dung cần bảo mật. Kiểm chứng bằng cách tắt 1 flag
  thử và thấy tính năng ẩn đi (E2E luồng sống còn số 4, §10.1 file hợp
  nhất).
- Deeplink: `https://zalo.me/s/<MINI_APP_ID>/` — **VÍ DỤ THẬT** EcoPick: https://zalo.me/s/480049007382832568/ (Mini App ID 480049007382832568). QR code: tạo trong mục "Tạo QR Code" trên trang quản lý — các bước bấm nút cụ thể trong mục đó là **CHƯA XÁC MINH** (chưa mở trong case study).

### Bước 7. Nộp duyệt (user bấm Submit, MuseAI chuẩn bị bản Testing)

1. Điều kiện tiên quyết: xác thực chủ sở hữu đã "Đã xác thực" (bước 5).
   Chưa xác thực thì đừng nộp — Zalo sẽ không duyệt.
2. Vào mini.zalo.me → Danh sách phiên bản (Quản lý phiên bản) → bản đang
   ở trạng thái **Testing** → bấm **"Submit for review"** → làm theo hướng
   dẫn hiện trên màn hình. Ghi mô tả thay đổi so với bản trước (cần cho
   nộp duyệt và rollback).
3. Mini App có thời hạn (chiến dịch/sự kiện): ghi rõ thời gian bắt đầu và
   kết thúc trong mô tả version hoặc hiển thị trực tiếp trên giao diện.
4. Sau khi gửi, trạng thái đổi thành **Chờ xét duyệt**. Zalo Team review
   theo chính sách Mini App.
5. **Tiêu chí kiểm duyệt tóm tắt** (docs chính thức, tra cứu 2026-11-28):
   tên/logo/mô tả đúng tính năng, nhất quán, không vi phạm bản quyền;
   dịch vụ phù hợp danh mục; tính năng phù hợp mô tả, không điều hướng
   tới link bên thứ 3 nếu chưa có chấp thuận; không khuyến khích user chia
   sẻ/tải app riêng; nội dung không sai lệch, gian lận, lừa đảo, giả mạo;
   không quảng cáo/kiếm tiền khi chưa có chấp thuận; không mua bán vật phẩm
   ảo/nội dung số; hoạt động bình thường, không crash/màn hình trắng-tối;
   performance đạt chuẩn (quá 10s là vi phạm; LCP < 2,5s, tải trang <
   1,5s); UI/UX đạt chuẩn Zalo; quyền riêng tư/bảo mật, không mã độc; định
   danh user theo chuẩn Authentication của Zalo. Toàn văn Thỏa Thuận
   Chương Trình Zalo Mini App **CHƯA MỞ** ngày 2026-11-28 — đây chỉ là tóm
   tắt, không trích làm toàn văn.
6. **Thanh toán:** Mini App có tính năng thanh toán bắt buộc phải tích hợp **Checkout SDK**; nếu chưa tích hợp thì **không hiển thị giá**, nút mua đổi thành "Liên hệ" / "Tư vấn". Phí Checkout SDK và phí từng cổng thanh toán là **CHƯA XÁC MINH** — không ghi phí vào docs cho tới khi đọc bảng phí chính thức. Từ Checkout SDK 2.45.0 bắt buộc truyền MAC (file 04). Bảng mã phương thức đầy đủ, giới hạn tiền, refund, thời gian tiền về cũng là **CHƯA XÁC MINH**.

7. **Bị từ chối thì làm gì:** đọc phản hồi từ chối của Zalo (gửi qua OA),
   xác định lỗi thuộc nội dung/giấy tờ (user tự sửa) hay kỹ thuật (crash,
   tải chậm, UI/UX, xin quyền sai — MuseAI sửa code, deploy lại bản
   Testing mới, user nộp duyệt lại từ đầu). Không có đường tắt. **VÍ DỤ
   THẬT** EcoPick: v32 ("v1.1.0", 0,640 MB, 7/11/2026) bị **Rejected**
   nhưng lý do không hiện trên trang — không suy đoán lý do; v31 ("main",
   0,627 MB, 2/11/2026) vẫn **Live 100%** trong lúc v33 ("v1.1.1",
   0,639 MB, 16/11/2026) chỉ ở Testing chờ nộp duyệt. **Bị từ chối một
   bản không làm sập bản live đang chạy.** Số lần nộp duyệt phiên bản tối
   đa mỗi ngày là **CHƯA XÁC MINH** — đừng nộp duyệt dồn dập nhiều bản
   trong một ngày. Cần duyệt gấp: chính sách ghi liên hệ
   hotrodoitac@zaloplatforms.com — địa chỉ này **CHƯA XÁC MINH** bằng cách
   gửi email thật, và việc liên hệ có được duyệt nhanh hơn không cũng
   **CHƯA XÁC MINH**.
8. **E2E gate trước khi bấm Submit:** E2E 5 luồng sống còn (§10.1 file hợp nhất) phải xanh trên preview + SDK mock, và đã bấm thử trên điện thoại thật bằng QR (Device mode). E2E đỏ thì **cấm bấm Publish/Submit** (§7B.3). 5 luồng: (1) mở Mini App (mock SDK) → thấy trang chủ, không bắt đăng nhập; (2) xem danh sách → mở chi tiết; (3) đặt hàng / gửi yêu cầu → thấy màn hình thành công + mã requestId; (4) tắt 1 feature flag qua KV → Mini App ẩn tính năng đó mà không deploy lại; (5) mất mạng → thấy màn hình lỗi + nút thử lại. Playwright 375x812 + SDK Adapter mock (`VITE_E2E_MOCK=true` — **CHƯA XÁC MINH** adapter này đã viết/chạy thật; VLST dùng `VITE_DATA_MODE=mock` ở tầng khác).

### Bước 8. Publish / go-live + duy trì (user bấm Publish)

1. Khi phiên bản ở trạng thái **Đã duyệt**, user vào mini.zalo.me → Danh
   sách phiên bản → bản "Đã duyệt" → bấm **Publish**. Sau đó bản đó trở
   thành bản live.
2. Kiểm tra sau Publish: mở Zalo trên điện thoại, tìm Mini App hoặc quét
   QR để chắc chắn bản live mở được, nội dung đúng, không màn hình trắng.
   Cách quay lại bản cũ (rollback) cụ thể bấm nút nào là **CHƯA XÁC MINH**
   — hỏi người làm code hoặc bộ phận hỗ trợ Zalo trước khi cần dùng tới.
3. Chia sẻ cho khách: deeplink `https://zalo.me/s/<MINI_APP_ID>/`, QR code (tạo trong mục "Tạo QR Code"), đăng lên OA. Các cách mở đã kiểm chứng: quét QR; bấm link (zalo.me/…); tìm kiếm trong Zalo; bấm menu/nút trên OA; bấm link chia sẻ từ bạn bè/nhóm chat. Cách mở qua "tab Khám phá" là **CHƯA XÁC MINH** (tài liệu đã mở không liệt kê).
4. **Duy trì tối thiểu 10 lượt truy cập/tháng; theo dõi trong 3 tháng** (chính sách kiểm duyệt §9.2, tra cứu 2026-11-28). Chưa đáp ứng một hoặc một số tiêu chí trong 3 tháng thì Mini App có thể bị hạn chế hiển thị hoặc vô hiệu hóa. User kéo khách dùng (dán QR ở quầy/bàn, gửi deeplink qua OA/ZBS, nhắc nhân viên mời khách quét QR). 10 lượt/tháng là mức tối thiểu rất thấp — vài khách mỗi tuần là đủ — nhưng phải chủ động kéo khách, Zalo không tự kéo khách cho bạn.

5. Theo dõi thống kê trên trang quản lý (Tổng quan; Thống kê trực tiếp; Lưu
   lượng truy cập; API Metrics; Người dùng; Hiệu suất; ZDN; Đánh giá &
   Review; Permission). **Cảnh báo từ case study EcoPick:** trang Tổng quan
   30 ngày hiện "Hiện chưa có dữ liệu thống kê" nhưng trang Người dùng cùng
   30 ngày lại CÓ dữ liệu (Nam 83,33% / Nữ 16,67%; iOS 33,33% / Android
   66,67%; nhóm 34–44 cao nhất) — không có tổng số người dùng tuyệt đối ở
   bất cứ đâu. Đừng kết luận vội từ một trang; đừng suy ra số người dùng
   từ tỉ lệ phần trăm. Nội dung các mục thống kê chưa mở là **CHƯA XÁC
   MINH**.
6. Cập nhật phiên bản mới: lặp lại bước 4 → 6 → 7 → 8. Bản cập nhật "sẽ
   được tải tự động khi người dùng truy cập" (docs intro). Trong lúc chờ
   duyệt bản mới, bản live cũ vẫn chạy bình thường.

## UI/UX ZaUI — whitelist + token (chi tiết ở `references/zaui-whitelist.md`)

- Chỉ dùng **34 mục xuất ra từ `index.d.ts` của `zmp-ui@1.11.15-2`** (phát hành 14/10/2026, đọc 2026-11-28 — danh sách đầy đủ từng tên ở `references/zaui-whitelist.md` §1) + 3 hook `useTheme`, `useNavigate`, `useSnackbar`. **Cấm** tự chế Header / BottomNavigation thay ZaUI. Bottom bar ≤ 4 tab; nút "+" giữa có tính vào 4 tab không thì **CHƯA XÁC MINH**.
- **Không dùng** `portal`, `trigger`, `ProductPicker`, `DisplayPrice` khi
  chưa xác minh (xem lý do từng mục trong reference).
- **Token màu (đọc từ `zaui.less` đã phát hành, 2026-11-28):** chính
  `#006af5`; thành công `#34b764`; lỗi `#dc1f18`; cảnh báo `#e8ba02`; chữ
  chính sáng `#141415` / tối `#f4f5f6`; nền trang sáng `#e9ebed` / tối
  `#000000e6`. Đổi màu chủ đạo thì đổi token `--zaui-light-color-primary`
  (nhờ người làm code) hoặc dùng tính năng đổi màu trong Studio.
- **Mâu thuẫn token màu — CHƯA XÁC MINH, project chốt bằng ADR:** token
  màu thật trong code VLST là **`#0369a1`**, khác `#006af5` trong brief
  ZaUI — mỗi project chốt token màu chính của mình bằng ADR riêng, không
  copy token của project khác sang. Không gán chéo hệ mã màu: mã
  NL300/BL300/GL300/OL300/RL300 có hex **CHƯA XÁC MINH**; mã `#0068ff`
  (website Zalo, nguồn thứ cấp) khác `#006af5` (token ZaUI) — không gộp.
  Cỡ chữ 20/18/16/15/14/12/10 pt, phông hệ thống chạy Zalo.
- **Ma trận 5 trạng thái cho mọi màn hình** (SCREENS.md): loading / empty /
  error / success / offline. Màn hình trống (Empty) **không có chuẩn Zalo**
  — tự thiết kế, ghi rõ trong SCREENS.md. Safe-area: mỗi màn hình ghi 1
  dòng safe-area đã kiểm tra trên máy nào; không đặt button/thông tin dưới
  menu cố định góc trên bên phải của Zalo; kiểm tra cả Android + iOS.
  Dark mode: code đã có 2 bộ token + `body[zaui-theme="dark"]` + hook
  `useTheme`; khi nào tự bật, có bắt buộc không thì **CHƯA XÁC MINH**.
- Checklist UX đầy đủ: file 03 §7 (7 nhóm) + checklist bấm thử 14 mục
  (§5.6 file hợp nhất). Với Mini App, ZaUI whitelist + checklist bấm thử
  là cổng chính; Hallmark chỉ dùng cho trang mới / trang marketing trong
  portal.

## Auth — login im lặng, không bắt đăng nhập

- **Không có API `login()` trong zmp-sdk.** Luồng đúng: `getAccessToken`
  từ zmp-sdk → gửi lên Worker → Worker xác thực với Zalo bằng
  `APP_SECRET` (chỉ Worker biết) → đổi thành JWT của hệ thống. Mini App
  chỉ cầm `accessToken` ngắn hạn, không bao giờ cầm secret. Đăng nhập chỉ
  khi thực sự cần (xem đơn của tôi, thanh toán) và phải nói rõ lý do. Token
  hết hạn thì API trả 401 + màn hình "phiên hết hạn, đăng nhập lại", không
  màn hình trắng.
- **IDOR (kiểm quyền ở server):** user A gọi API với ID của user B thì
  server phải trả 403, không trả dữ liệu của B. Mọi API có auth đều kiểm
  quyền ở server (không chỉ ẩn nút ở UI). Viết test IDOR cho mọi endpoint
  có ID trong URL (vd `/api/orders/<id>`) — §9A S-05.

## OA / ZBS — gửi tin chăm sóc khách hàng

- **ZBS (tin nhắn mẫu):** chỉ dùng tên **ZBS** trong docs mới; ghi "ZNS"
  vào mục "cụm từ KHÔNG dùng" của GLOSSARY cho tới khi xác minh được mốc
  hợp nhất. Mốc "ZNS hợp nhất thành ZBS từ 01/01/2026" — **CHƯA XÁC MINH**
  lại. Gửi ZBS phải qua Queues (retry + Dead Letter Queue) khi đã có việc
  nền thật — Queues **CHƯA XÁC MINH** đã chạy thật; chỉ thêm khi đã có
  việc nền thật, đừng thêm Queue "cho đủ bộ".
- **Night ban: không gửi tin 22h–7h** — theo memory, docs VLST; **CHƯA XÁC
  MINH** lại nguồn Zalo chính thức (§12.7 mục 59 file hợp nhất). Khi viết
  `SECURITY_ZALO.md` thật, đối chiếu lại khung giờ cấm với docs Zalo /
  trang quản lý OA của chính project đó. OA API 10 req/s mỗi OA, Article
  API 4.000 req/phút/app — nguồn thứ cấp (postbroad.com, 2026-11-06),
  **CHƯA XÁC MINH** docs chính thức.

## Bảo mật — gate chặn go-live (§9A file hợp nhất, S-01..S-14)

Chạy toàn bộ checklist §9A trước go-live; mục BẮT BUỘC chưa đạt thì không
merge PR cuối, không deploy production, không bấm Publish/Submit. Đầy đủ
từng mục + cách chạy 5 bước ở `references/security-gate-9a.md` — đọc file
đó trước go-live. Tóm tắt: S-01 secret không vào repo; S-02 token
Cloudflare scoped từng môi trường, tuyệt đối không Global API Key; S-03
secret tách riêng theo môi trường (kể cả `ZALO_APP_SECRET`); S-04 auth đúng
theo domain (`getAccessToken` → JWT); S-05 RBAC + IDOR (kiểm quyền ở server
+ test IDOR); S-06 Zod validation mọi đầu vào; S-07 CORS (không `*` cho API
có auth); S-08 rate limit / WAF / Turnstile + Billing Alert Day 0; S-09 log
không chứa PII/secret; **S-10 DPIA/CTIA khi thu thập dữ liệu cá nhân —
BẮT BUỘC khi có thu thập** (DPIA = Mẫu 10, CTIA = Mẫu 09 theo docs VLST,
**CHƯA XÁC MINH** lại số mẫu — mở lại file VLST gốc + hỏi luật sư Việt Nam;
**đây là nghiên cứu, KHÔNG phải tư vấn pháp lý**); S-11 upload file an toàn
(presigned R2); S-12 KV không chứa secret/dữ liệu user; S-13 backup +
restore đã diễn tập; S-14 không có mock data / dữ liệu giả trên production.

## Checklist go-live cuối cùng (nhóm A–F — tick theo bằng chứng)

Đầy đủ từng mục tick ở `references/go-live-checklist.md` (nguồn: file 07
§10.1) — copy vào `docs/01-product/ZALO_CHECKLIST.md` trong repo project.
Tóm tắt 6 nhóm: **A. Tài khoản và xác thực** (tài khoản người đại diện,
Zalo App + Mini App ID, xác thực "Đã xác thực", tên/logo/mô tả/danh mục
đúng quy tắc); **B. Tính năng và nội dung** (không tính năng Demo, không
treo/màn hình trắng, không link ngoài, không quảng cáo/vật phẩm ảo, Checkout
SDK nếu có thu tiền + hiển thị giá); **C. Quyền riêng tư và đăng nhập**
(dùng được không cần đăng nhập, không xin quyền ngay khi mở, chỉ thu thập
dữ liệu khi có đồng ý rõ ràng); **D. Hiệu suất** (tải ≤ 10s, LCP < 2,5s,
tải trang < 1,5s, trong bundle budget của project); **E. Kỹ thuật và chạy
thử** (chạy thử local + Device QR thật, template đúng domain, repo đủ mã
nguồn + lockfile + không secret, bản Testing đã lưu trong Quản lý phiên
bản); **F. Phát hành và duy trì** (đã gửi duyệt từ bản Testing, bấm Publish
sau "Đã duyệt", kế hoạch OA/ZBS + duy trì ≥ 10 lượt/tháng trong 3 tháng +
cập nhật phiên bản mới).

## Output chuẩn của skill

Khi user nhờ làm 1 việc Mini App, trả về đúng các artifact sau + 1 báo cáo
ngắn tiếng Việt:

1. Docs riêng theo domain trong repo: `docs/00-context/ZALO_PLATFORM.md`,
   `docs/03-contracts/SECURITY_ZALO.md`, `docs/01-product/ZALO_CHECKLIST.md`
   (nhóm A–F tick theo bằng chứng) — hoặc bản cập nhật của chúng nếu đã có.
2. Lệnh đã chạy + kết quả thật (vd `zmp --version`, `zmp deploy` + số phiên
   bản + dung lượng + ngày giờ; không bịa số phiên bản/dung lượng).
3. Bằng chứng bấm thử: checklist bước 4 + E2E 5 luồng (bước 7 mục 8) + ảnh chụp
   màn hình QR preview trên điện thoại thật (do user cung cấp hoặc bấm thử
   cùng user).
4. RUNBOOK: Mini App ID, OA gắn kèm, phương thức KYB (A/B), trạng thái xác
   thực thật trên trang quản lý (kèm ticket nếu có), quota Testing đã dùng,
   bundle budget + số đo thật, token màu chốt bằng ADR.
5. Báo cáo ngắn: đã xong gì (bằng chứng là gì), chưa xong gì, cái gì chặn
   (E2E đỏ / §9A đỏ / chưa xác thực / bị Rejected + lý do Zalo ghi), bước
   tiếp theo là ai làm (user bấm gì / MuseAI làm gì).

## Anti-patterns — từ chối làm

- Deploy khi chưa kiểm tra APP_ID trong `.env` khớp Mini App ID trên trang
  quản lý; bỏ `zmp deploy` vào `deploy-prod.yml` / GitHub Actions.
- Hứa "duyệt trong ngày" / "72 giờ" / "duyệt chắc chắn" — chỉ tính theo
  mốc dài hơn (3 ngày làm việc) và ghi rõ **CHƯA XÁC MINH** mốc nào đúng.
- Trích "10 MB" / "3 MB" / "50 hay 60/tháng" / "72 giờ" như luật Zalo đã
  xác minh.
- Bắt đăng nhập mới cho dùng; xin quyền ngay khi mở app; giả mạo giao diện
  xin quyền của nền tảng.
- Ghi secret / APP_ID thật / dữ liệu cá nhân thật vào file, repo, log hay
  ảnh chụp màn hình. Dùng dữ liệu giả / số liệu bịa trên production; seed
  dữ liệu giả vào production.
- Copy token màu / bundle budget / quota của project khác sang project này
  mà không chốt bằng ADR riêng. Tự đăng ký OA / Mini App / merchant thanh
  toán, liên hệ Zalo, hay chi tiền thay user — mỗi việc cần phê duyệt riêng
  nêu rõ việc đó.

## CHƯA XÁC MINH — liệt kê những gì skill này chưa kiểm chứng được

1. **Lớn nhất — mọi giới hạn Zalo:** docs chính thức developers.zalo.me
   **không mở được** trong đợt search 30/11/2026; mọi giới hạn (10 MB,
   3 MB, quota Testing 50 vs 60/tháng, SLA duyệt 72 giờ vs 3 ngày làm
   việc, OA API 10 req/s, Article API 4.000 req/phút) đều là nguồn thứ cấp.
   Khi làm project thật, mở lại docs chính thức tại thời điểm đó và cập
   nhật skill này (ghi ngày + nguồn mới).
2. Lệnh tạo project `zmp init` vs `zmp create`; phiên bản zmp-cli mới nhất
   (4.0.7 vs 4.0.1); phiên bản Node.js tối thiểu; phiên bản Studio và VS
   Code Extension; yêu cầu Vite cho chế độ Device (Vite 2.x vs 5.x).
3. Props đầy đủ từng component `zmp-ui@1.11.15-2` (chỉ đọc được danh sách
   34 mục xuất ra + props của 4 component từ gói cũ `zmp-zaui@1.0.0`);
   `portal` / `trigger` / `ProductPicker` / `DisplayPrice` có dùng được
   không; trang tài liệu ZaUI chính thức (`docs.zalo.me/docs/za-ui/`) không
   mở được 28/11/2026.
4. Token màu thật VLST `#0369a1` vs `#006af5` trong brief — chưa xác minh
   bên nào "đúng"; project chốt bằng ADR.
5. Hex của mã màu NL300/NL700/NL500/BL300/GL300/OL300/RL300; quy cách
   safe-area chính thức bằng văn bản; dark mode khi nào tự bật, có bắt buộc
   không; tỉ lệ tương phản tối thiểu Zalo yêu cầu (nếu có).
6. KV `/api/app-config` + SDK Adapter mock (`VITE_E2E_MOCK=true`) + Queues
   gửi ZBS + Sentry trong Webview Zalo — đều **CHƯA XÁC MINH** đã chạy thật
   ở project nào của user.
7. DPIA = Mẫu 10 / CTIA = Mẫu 09; night ban 22h–7h — theo memory từ docs
   VLST, chưa đối chiếu lại file VLST gốc trong lượt này; khi viết thật,
   mở lại file VLST gốc + hỏi luật sư Việt Nam.
8. Mốc "ZNS hợp nhất thành ZBS từ 01/01/2026" — chưa xác minh lại.
9. Các bước bấm nút tạo QR trong mục "Tạo QR Code"; các bước bấm nút
   rollback về bản cũ sau Publish; số lần nộp duyệt phiên bản tối đa mỗi
   ngày; hồ sơ xác thực chi tiết theo từng loại hình sở hữu/ngành; danh
   sách danh mục ứng dụng đầy đủ; toàn văn Thỏa Thuận Chương Trình Zalo
   Mini App.
10. Hiệu quả của chính skill này: chưa có project nào áp dụng skill này từ
    đầu tới go-live và đo kết quả (số lần deploy nhầm APP_ID, số lần bị
    Rejected, thời gian từ Testing tới Live). Đo sau project đầu tiên áp
    dụng skill này.
