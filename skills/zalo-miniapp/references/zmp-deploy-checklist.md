# Checklist deploy Zalo Mini App — đọc trước MỖI lần deploy

Nguồn: `~/workspace/miniapp-zalo/kien-thuc-xay-dung-miniapp/07-huong-dan-golive-cho-nguoi-khong-biet-code.md`
§6 (tra cứu 2026-11-28) + bài học thật VLST 28/11/2026 + file hợp nhất
`how_to_AI_Coding/kien-thuc/00-bo-tai-lieu-hop-nhat-solo-production.md` §13 C3.

## 0. Quy tắc thép — đọc trước khi gõ bất cứ lệnh nào

1. **`zmp deploy` là BƯỚC TAY RIÊNG, không bỏ vào GitHub Actions.**
   VLST chạy `zmp deploy` ở local; chưa có bằng chứng nó chạy được trong CI
   (cần login + APP_ID + có thể phải quét QR). `deploy-prod.yml` chỉ deploy
   Worker/API; Mini App deploy tay sau khi deploy-prod xanh.
2. **Kiểm tra APP_ID trước mọi lần deploy** — xem mục 1 dưới đây. Bỏ qua
   mục này là cách chắc chắn nhất để deploy nhầm app.

## 1. Kiểm tra APP_ID — bắt buộc, làm trước mỗi lần deploy

Bẫy thật VLST (28/11/2026): 2 bản deploy đi nhầm app `vieclamcongty`
(641733913814484199) vì `.env` còn giữ APP_ID cũ, và `zmp login` **không
hỏi lại ID** khi `.env` đã có APP_ID. Bản deploy nhầm đó vô hại (app đích
không Live, không nộp duyệt) — nhưng vẫn là 2 lần deploy mất công + mất
quota Testing.

- [ ] Mở trang quản lý Mini App (mini.zalo.me) → đọc **Mini App ID thật**
      của app cần deploy (dãy số, vd Mini App 'AI Tìm Việc' của VLST là
      4335950657507694784 — số này là VÍ DỤ THẬT từ project VLST, không
      phải ID của project bạn đang làm).
- [ ] Mở file `.env` của project → đọc APP_ID đang ghi trong đó.
- [ ] So sánh 2 số: **khớp nhau thì mới deploy; khác nhau thì dừng**,
      sửa `.env` cho khớp rồi kiểm tra lại từ đầu.
- [ ] Ghi Mini App ID + APP_ID đã kiểm tra vào RUNBOOK (ngày + ai kiểm tra).

## 2. Login — luôn ghi rõ `--app-id`

```bash
npx zmp login --app-id <MINI_APP_ID>
```

- Luôn ghi rõ `--app-id <MINI_APP_ID>` — đừng gõ `zmp login` trần, vì nó
  không hỏi lại ID khi `.env` đã có APP_ID (bẫy VLST, xem mục 1).
- Sau lệnh login, user quét mã QR hiện trên màn hình máy tính **trong 60
  giây** bằng app Zalo đã đăng nhập tài khoản **Admin hoặc Developer** của
  Mini App. Hết 60 giây chưa quét xong thì bấm đăng nhập lại để lấy mã mới
  — **CHƯA XÁC MINH** có đúng là bấm lại để lấy mã mới không (nguồn chỉ ghi
  "quét QR trong 60 giây", không ghi bước tiếp theo nếu quá giờ).
- Kiểm tra phiên bản CLI trước khi deploy lần đầu trên máy mới:
  `zmp --version` — ghi số phiên bản thật vào RUNBOOK. Phiên bản mới nhất
  mâu thuẫn giữa các nguồn thứ cấp (4.0.7 vs 4.0.1) — **CHƯA XÁC MINH**.

## 3. Chọn loại phiên bản — Development hay Testing?

| Loại | Hiện trên Quản lý phiên bản? | Đánh số + lưu lại? | Dùng khi nào |
|---|---|---|---|
| **Development** | Không | Không — bị ghi đè bởi bản phát triển mới mỗi khi deploy | Kiểm tra nhanh trong lúc đang làm |
| **Testing** | Có | Có — mọi bản Testing đều đánh số + lưu trữ | Bản đã kiểm tra kỹ, sẽ gửi đi xét duyệt |

- Chỉ deploy Testing khi bản đó đã qua checklist bấm thử (§4 SKILL.md) +
  E2E 5 luồng xanh. Quota Testing tính theo **50/tháng cho an toàn**
  (2 nguồn mâu thuẫn: 50 vs 60/tháng — **CHƯA XÁC MINH**); Development tối
  đa 300/tháng; chỉ 10 phiên bản gần nhất được đảm bảo ổn định.
- Bản Testing cần ghi **mô tả thay đổi so với bản trước** (cần cho nộp duyệt
  và rollback).

## 4. Deploy

```bash
zmp deploy
```

- Chờ build (đóng gói) + deploy xong. Khi thành công có báo cáo
  **"Deploy Thành Công"** kèm QR Code và Deep Link làm điểm vào; các bản cũ
  liệt kê trong Version History.
- Deploy bằng VS Code Extension cũng được (Deploy > Login > Deploy, quét QR
  trong 60 giây) — người làm code chọn 1 đường, không dùng cả hai.

## 5. Kiểm tra sau deploy — không tick theo cảm giác

- [ ] Vào mini.zalo.me → Quản lý phiên bản → Danh sách phiên bản: bản
      Testing vừa deploy hiện đúng **số phiên bản, dung lượng, ngày giờ**.
- [ ] Quét QR / bấm deeplink `https://zalo.me/s/<MINI_APP_ID>/` trên điện
      thoại thật (chế độ Device) → bản vừa deploy mở được, nội dung đúng
      như bản chạy thử local, không màn hình trắng.
- [ ] Ghi vào RUNBOOK: số phiên bản + dung lượng + ngày giờ + commit/tag
      GitHub tương ứng (mỗi phiên bản gửi duyệt gắn với 1 commit/tag cụ thể
      để truy vết — đề xuất của file 01, **CHƯA XÁC MINH** có phải chuẩn
      Zalo không).
- [ ] Kiểm tra bundle: dung lượng bản mới vẫn trong bundle budget của
      project (ngưỡng do project tự đặt bằng ADR — không copy 214,2/215 KB
      của VLST sang). CI báo đỏ khi vượt.

## 6. Sau deploy — nộp duyệt / Publish (user bấm)

- Nộp duyệt: bản Testing → **"Submit for review"** → trạng thái **Chờ xét
  duyệt** → Zalo duyệt trong **3 ngày làm việc** (tính theo mốc dài hơn;
  mốc "72 giờ" mâu thuẫn — **CHƯA XÁC MINH**). E2E đỏ thì **cấm bấm
  Submit**.
- Publish: bản **Đã duyệt** → bấm **Publish** → trở thành bản live. Kiểm
  tra sau Publish bằng QR trên điện thoại thật. Cách rollback về bản cũ
  cụ thể bấm nút nào là **CHƯA XÁC MINH**.
- Bị Rejected: đọc phản hồi qua OA → lỗi nội dung/giấy tờ (user sửa) hay
  kỹ thuật (MuseAI sửa, deploy Testing mới, nộp lại từ đầu). Bản live cũ
  vẫn chạy trong lúc sửa bản mới — bị từ chối một bản không làm sập bản
  live.

## CHƯA XÁC MINH (trong checklist này)

- Quét QR quá 60 giây thì làm gì tiếp (bấm lại lấy mã mới?).
- Quota Testing 50 hay 60/tháng; SLA duyệt 72 giờ hay 3 ngày làm việc.
- Các bước bấm nút rollback về bản cũ sau Publish.
- Số lần nộp duyệt phiên bản tối đa mỗi ngày.
- `zmp deploy` có chạy được trong GitHub Actions không — hiện tại coi là
  KHÔNG (chưa có bằng chứng), nên deploy tay.
