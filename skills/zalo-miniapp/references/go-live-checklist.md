# Checklist go-live cuối cùng — nhóm A–F, tick theo bằng chứng

Nguồn: `~/workspace/miniapp-zalo/kien-thuc-xay-dung-miniapp/07-huong-dan-golive-cho-nguoi-khong-biet-code.md`
§10.1 (tra cứu 2026-11-28). Dùng checklist này trước khi bấm gửi xét duyệt
phiên bản và trước khi bấm Publish. Mỗi mục phải trả lời được "đã kiểm tra
ở đâu" — không tick theo cảm giác. Copy checklist này vào
`docs/01-product/ZALO_CHECKLIST.md` trong repo project.

## A. Tài khoản và xác thực

- [ ] Đã có tài khoản Zalo của người đại diện pháp luật.
- [ ] Đã có Zalo App; đã tạo Mini App tại mini.zalo.me và có Mini App ID.
- [ ] Xác thực chủ sở hữu đã hoàn tất — trạng thái "Đã xác thực" trên trang
      Quản lý xác thực.
- [ ] Tên, mô tả, logo, banner, loại hình sở hữu, danh mục ứng dụng đã kiểm
      tra kỹ trước khi tạo.
- [ ] Tên Mini App không viết hoa toàn bộ, không dùng danh từ chung, không
      chứa "App"/"Mini App"/"Zalo", ký tự đặc biệt, emoji; có tiền tố/hậu
      tố phân biệt đơn vị sở hữu.
- [ ] Logo chính chủ, phù hợp chức năng, không chứa số điện thoại/QR code,
      không nền trong suốt.
- [ ] Mô tả phản ánh đúng chức năng, đối tượng, mục đích; không chứa đường
      liên kết.

## B. Tính năng và nội dung

- [ ] Mọi tính năng đều hoạt động bình thường, không tính năng nào ở trạng
      thái Demo; không treo, không màn hình trắng/tối.
- [ ] Không điều hướng ra liên kết ngoài (trừ tài liệu Chính sách/Điều khoản
      đã nhúng dạng popup hoặc vô hiệu hóa link ra ngoài).
- [ ] Không banner quảng cáo tự ý treo; không vật phẩm ảo/tiền điện tử/NFT
      chưa cấp phép; không tính năng rút tiền/trả thưởng; không tính năng
      mạng xã hội.
- [ ] Nội dung Chính sách – Điều khoản ghi rõ tên Mini App và đơn vị kinh
      doanh, không chung chung.
- [ ] Nếu có thanh toán + hiển thị giá: đã tích hợp Checkout SDK. Nếu chưa
      tích hợp: không hiển thị giá, nút mua đổi thành "Liên hệ"/"Tư vấn".
- [ ] Ngành đặc thù/kinh doanh có điều kiện (nếu có): đã nộp đủ giấy phép
      liên quan.
- [ ] Mini App có thời hạn (chiến dịch/sự kiện): đã ghi rõ thời gian bắt
      đầu/kết thúc trong mô tả version hoặc trên giao diện.

## C. Quyền riêng tư và đăng nhập

- [ ] Người dùng dùng được dịch vụ mà không cần đăng nhập/đăng ký (trừ Mini
      App nội bộ hoặc trường hợp nền tảng đánh giá cần đăng nhập).
- [ ] Không xin quyền ngay khi vừa vào Mini App; xin quyền có ngữ cảnh rõ
      ràng, có lựa chọn "từ chối", từ chối rồi vẫn dùng được tính năng
      không liên quan.
- [ ] Không giả mạo giao diện xin quyền của nền tảng.
- [ ] Chỉ thu thập dữ liệu cá nhân khi có sự đồng ý rõ ràng, minh bạch;
      không chia sẻ cho bên thứ ba khi chưa được phép.

## D. Hiệu suất

- [ ] Thời gian tải Mini App/tính năng ≤ 10 giây (vượt là vi phạm); mục tiêu
      LCP < 2,5 giây, tải trang < 1,5 giây.
- [ ] Dung lượng bản deploy trong bundle budget của project (giới hạn 10 MB
      là **CHƯA XÁC MINH** nguồn chính thức — xem SKILL.md bước 6).
- [ ] Tài nguyên cache tốt: lần mở thứ hai tải gần như ngay lập tức.

## E. Kỹ thuật và chạy thử

- [ ] Chạy thử local thành công: xem được trên điện thoại thật qua chế độ
      Device (quét QR bằng Zalo thật).
- [ ] Đã chọn template đúng domain và đọc file domain tương ứng.
- [ ] Repo GitHub (nếu có) có đủ mã nguồn, `app-config.json`,
      `package.json` + lockfile, README hướng dẫn chạy; không có
      secret/token/mật khẩu/API key trong repo.
- [ ] Deploy bản Testing thành công; phiên bản Testing đã lưu trong mục
      Quản lý phiên bản.

## F. Phát hành và duy trì

- [ ] Đã gửi yêu cầu xét duyệt từ phiên bản Testing; dự kiến 3 ngày làm
      việc (không tính thứ 7, Chủ nhật, lễ).
- [ ] Sau khi trạng thái Đã duyệt: bấm Publish để phân phối tới người dùng.
- [ ] Sau phát hành: có kế hoạch gửi tin chăm sóc khách hàng qua OA hoặc
      ZBS.
- [ ] Có kế hoạch duy trì tối thiểu 10 lượt truy cập/tháng; theo dõi trong
      3 tháng.
- [ ] Có kế hoạch cập nhật phiên bản mới (lặp lại bước 4 → 6 → 7 → 8 trong
      SKILL.md).
