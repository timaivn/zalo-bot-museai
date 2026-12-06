# Docs — tài liệu thiết kế + triển khai (lưu trữ)

Tài liệu thiết kế và triển khai của dự án, viết trong đợt chuyển sidecar
2anh sang MuseAI (09–11/11/2026). Đây là **bản lưu trữ theo thời gian** —
đọc để hiểu vì sao hệ thống làm như hiện tại. Hướng dẫn sử dụng hiện tại
nằm ở `../guides/` (cập nhật 06/12/2026), tài liệu vận hành adapter nằm
ở `../adapter/CONNECTOR.md`.

## Mục lục

| File | Nội dung |
|---|---|
| `01-kiem-ke-tools-va-vm.md` | Kiểm kê tools + VM (Phase 0, chỉ đọc). |
| `02-ban-do-chuyen-kien-truc-zalo-sang-museai.md` | Bản đồ chuyển kiến trúc Zalo sang MuseAI. |
| `03-vieneu-lien-quan-va-danh-gia.md` | VieNeu liên quan gì tới bot, có dùng được trên VM không. |
| `04-thiet-ke-thay-the-vieneu-bang-native-piper.md` | Thiết kế thay VieNeu bằng giọng native MuseAI hoặc Piper local. |
| `05-cai-dat-va-doctor.md` | Cài đặt sidecar + doctor (kết quả thật 09/11/2026). |
| `06-dang-nhap-zalo-va-dashboard.md` | Đăng nhập Zalo + kiểm tra sau đăng nhập (Phase 2). |
| `06-thiet-ke-dashboard-zalo-bot-museai.md` | Thiết kế dashboard Zalo Bot của MuseAI (bản chạy thật). |
| `07-adapter-v0-chi-doc.md` | Adapter v0 chỉ-đọc nối sidecar với MuseAI. |
| `08-kiem-thu-gui.md` | Kiểm thử gửi tin thật (Phase 4). |
| `09-chieu-tin-ve-va-bao-ve.md` | Chiều tin về (cron poll) + lớp bảo vệ (Phase 5). |
| `10-tai-lieu-day-du-ve-tools-zalo.md` | Tài liệu đầy đủ về tools Zalo (sidecar + cầu nối + adapter + dashboard). |
| `11-kien-truc-museai-thay-hermes-lam-duoc-gi.md` | Kiến trúc MuseAI thay Hermes làm được gì. |
| `12-ke-hoach-nang-cap-zalo-tools-len-ngang-repo-goc.md` | Kế hoạch nâng cấp Zalo tools lên ngang tính năng gốc của repo. |
| `13-ket-qua-tim-hieu-lai-kha-nang-museai.md` | Kết quả tìm hiểu lại khả năng MuseAI. |
| `14-mo-rong-adapter-p1.md` | Mở rộng adapter P1 (đọc sâu + lớp chặn gửi). |
| `15-tra-loi-pham-vi-hep-p2.md` | Trả lời trong phạm vi hẹp P2, bước 2a (duyệt tay). |
| `16-dashboard-va-tu-chay-lai-24-7-p7.md` | Dashboard nâng cấp + tự chạy lại 24/7 (P7). |
| `17-ke-hoach-nang-cap-toan-dien-zalo-museai.md` | Kế hoạch toàn diện nâng cấp MuseAI + Zalo. |
| `checks.md` | Checklist chuyển 2Anh Zalo Bot sang MuseAI. |
| `plan.md` | Kế hoạch chuyển 2Anh Zalo Bot sang MuseAI (viết adapter mới). |
| `progress.md` | Nhật ký vận hành (gồm điều tra sidecar dừng 09–10/11). |
| `dashboard-data-plan.md` | Tài liệu thiết kế nội bộ của dashboard (đã làm sạch ID/tên thật). |
| `connector-v1.3-archive.md` | **LƯU TRỮ:** tài liệu connector adapter v1.3 (lỗi thời; hiện hành là `../adapter/CONNECTOR.md` v1.7). |

## Lưu ý về đánh số

Số `06` xuất hiện 2 lần (`06-dang-nhap-zalo-va-dashboard.md` và
`06-thiet-ke-dashboard-zalo-bot-museai.md`) vì hai tài liệu này thuộc
hai mạch viết song song trong đợt triển khai, giữ nguyên tên gốc để
đối chiếu với thư mục nguồn. Không đổi tên — tra theo bảng trên.
