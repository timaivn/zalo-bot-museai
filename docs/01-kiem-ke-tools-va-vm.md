# 01 — Kiểm kê Tools và VM (Phase 0, chỉ đọc)

Ngày kiểm tra: 2026-11-09, khoảng 00:22 +07. Lượt chạy theo prompt
`~/workspace/prompt/2anh-zalo-bot-deploy-va-tich-hop-museai.md`, Phase 0.
Chỉ đọc và kiểm tra — không cài đặt, không sửa file, không chạy bot.
Repo chỉ clone tạm vào `/tmp/2anh-arch-check` để đọc kiến trúc (thư mục tạm,
không phải chỗ cài đặt).

## 1. Kết quả lệnh (bằng chứng)

| Hạng mục | Lệnh đã chạy | Kết quả thật |
|---|---|---|
| Ổ đĩa | `df -h ~/workspace` | 150G tổng, 14G đã dùng, **136G còn trống** (10%) |
| RAM | `free -h` | Tổng 7.7Gi, đã dùng 7.2Gi, **còn trống 129Mi, khả dụng 537Mi**, swap 1.0Gi (đã dùng 377Mi) |
| Node | `node --version` | **v24.22.1** — đạt yêu cầu repo (Node >= 22) |
| npm | `npm --version` | **10.9.4** |
| Hermes | `which hermes` | **KHÔNG TÌM THẤY** (không trả về gì) |
| Thư mục Hermes | `ls ~/.hermes/` | **Không tồn tại** |
| Cổng 3872 / 3873 / 3880 | `ss -ltn` | **Không có tiến trình nào đang nghe** — cả 3 cổng đều trống |
| Tools | `du -sh ~/workspace/tools/` (đo ngày 09/11) | **8.0G** (ngày 28/10 đo là 2.6G — đã tăng, chủ yếu do các repo/tool thêm sau đó) |
| Repo trong tools | `ls ~/workspace/tools/repos/` | OpenMontage, byadsco-meta-ads-mcp, craft-anything, facebook-cli, google-ads-meta-ads-mcp, meta-ads-mcp — **chưa có 2anh-zalo-bot** |
| Repo 2anh (bản clone tạm) | `git clone --depth 1 https://github.com/timaivn/2anh-zalo-bot /tmp/2anh-arch-check` | Thành công. Commit **9ab55105c83487588e66b55f0ef66894224250a7**, ngày 2026-11-03 23:32 +07, phiên bản **v2.66.1**, giấy phép MIT, fork |

## 2. Bảng đã có / thiếu / chưa xác minh

| Thứ | Trạng thái | Ghi chú |
|---|---|---|
| Node 22+ | ĐÃ CÓ (v24.22.1) | Đủ điều kiện chạy sidecar |
| npm | ĐÃ CÓ (10.9.4) | Đủ điều kiện chạy `npm ci` |
| Ổ đĩa trống | ĐÃ CÓ (136G) | Thừa cho repo (repo nhỏ, chưa đo chính xác vì mới clone nông) |
| Cổng 3872/3873/3880 trống | ĐÃ CÓ | Sidecar + bridge + dashboard chưa bị trùng cổng |
| Hermes Agent | THIẾU | Không có binary, không có `~/.hermes/`. Đây là điểm chặn lớn nhất của hướng "cài theo README". |
| Repo đã cài vào tools | THIẾU | Mới chỉ clone tạm vào /tmp để đọc; chưa clone vào `~/workspace/tools/repos/2anh-zalo-bot/` |
| RAM trống | THIẾU — CỜ ĐỎ | Chỉ còn **537Mi khả dụng**. Xem §3. |
| Zalo đã đăng nhập cho bot | CHƯA CÓ | Chưa quét QR, chưa có phiên nào. Cần người dùng quét QR bằng tài khoản đã chọn ở Grill. |
| Tài khoản Zalo dùng làm bot | CHƯA XÁC MINH | Chưa có quyết định: tài khoản phụ hay tài khoản cá nhân. |

## 3. Cờ đỏ: RAM chỉ còn 537Mi

- README của repo nói giọng Việt offline VieNeu cần máy còn khoảng **10 GB RAM trống**.
  VM này chỉ còn **0.5 GB khả dụng** → **VieNeu KHÔNG KHẢ THI trên VM này**.
  Quyết định Grill số 3 (bật VieNeu hay không) coi như đã có đáp án bằng chứng:
  KHÔNG bật, trừ khi RAM được giải phóng hoặc đổi máy.
- Sidecar Node + dashboard nhẹ hơn nhiều (chưa đo chính xác vì chưa chạy), nhưng
  chạy `npm ci` + sidecar + dashboard cùng lúc với các việc khác của Muse trên VM
  này vẫn chật. Khi cài đặt thật phải đo lại RAM trước và sau khi chạy sidecar,
  không đoán.
- Swap đã dùng 377Mi/1.0Gi — máy đang phải dùng ổ đĩa làm RAM phụ, dấu hiệu máy
  đang tải nặng.

## 4. Quyết định Zalo trước đây vẫn còn hiệu lực

Từ `~/workspace/ideas/zalo-ket-noi-va-duy-tri-ket-noi/` (nghiên cứu ngày 29/10)
và goal `zalo-connection-maintenance`:

- **Phương án A — browser live theo từng yêu cầu**: phương án chính đã duyệt.
  Không cần thêm credential, không cần mã, rủi ro khoá tài khoản thấp nhất.
- **Phương án B — Official Account + custom connector**: phương án chính thức
  song song, cần quyết định riêng; nói chuyện với tư cách OA mới, không phải
  tài khoản cá nhân.
- **Phương án C — bọc mã không chính thức (zca-js)**: KHÔNG được đề xuất làm
  phương án chính (rủi ro cao nhất, cookie là credential đầy đủ của tài khoản,
  có thể bị từ chối ở bước đăng ký kết nối).
- Tới nay: chưa gửi tin nào, chưa chạy code nào với tài khoản thật, chưa tạo
  connector hay cron Zalo nào. Zalo không có connector ở bất kỳ tầng nào của MuseAI.

Repo 2anh-zalo-bot về bản chất là Phương án C nhưng đã trưởng thành hơn mã đính
kèm hồi tháng 10: đăng nhập bằng QR (không nhập mật khẩu), lưu phiên, giới hạn
tốc độ gửi, phân quyền theo người gửi. Rủi ro gốc (thư viện không chính thức,
nguy cơ khoá tài khoản, chỉ một listener cho một tài khoản tại một thời điểm)
vẫn còn — xem file 02.

## 5. Kết luận Phase 0

- **Cài sidecar + dashboard (phần Node) là khả thi ngay**: Node đủ, cổng trống,
  ổ đĩa thừa. Phần này không cần Hermes.
- **Cài theo đúng README (cần Hermes) là KHÔNG khả thi ngay**: Hermes vắng mặt.
  Muốn đi tiếp phải chọn một trong các hướng ở file 02 (chuyển kiến trúc sang
  MuseAI, hoặc cài Hermes, hoặc chỉ đánh giá).
- **VieNeu: không khả thi** vì RAM (bằng chứng ở §3).
- **Chưa có gì để đăng nhập Zalo**: cần quyết định Grill trước (tài khoản nào,
  hướng nào, có gửi tin kiểm thử không).
