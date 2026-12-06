# KB BĐS Ecopark — Zalo tools (đợt 3, P3.4)

Thư mục KB Markdown cho tool `zalo_search_kb`. Bot chỉ được trả lời từ các mục
dưới đây; mục nào không khớp thì trả cờ `grounded: false` ("chưa có căn cứ"),
không tự bịa câu trả lời.

## Nguồn số liệu duy nhất

Tin nhắn thật trong kho SQLite chỉ đọc
`~/workspace/tools/repos/2anh-zalo-bot/data/zalo.sqlite`, nhóm Zalo
**"CLB Tỷ Phú Ecopark" (899 thành viên)**:
**97 tin nhắn, ngày 09–11/11/2026**. Đã kiểm tra thêm các tin BĐS ở thread
khác trong kho (từ khóa Aqua Bay, Sky Oasis, Onsen, Solforest, Sky Forest,
Westbay, Haven Park, Thuỷ Nguyên, Mimosa, Marina): **không có tin BĐS thật
nào ngoài nhóm CLB** — các kết quả khác là nhóm ô tô, vợt pickleball, việc
làm, hoặc "Rừng Cọ" là sân pickleball, không phải BĐS.

## Quy ước ghi trong từng mục

- **Giá rao / ngân sách tìm thuê / tìm mua**: mọi con số đều là giá rao của
  người đăng hoặc ngân sách khách đang tìm — **không phải giá chốt**. Không
  có tin nào trong kho ghi giá đã chốt/thực giao dịch.
- **Trạng thái**:
  - `GIÁ RAO — không phải giá chốt`: con số có trong tin rao/tìm, chưa có
    bằng chứng giao dịch.
  - `ĐÃ XÁC MINH (có trong kho)`: hành vi/thói quen thấy lặp lại trong
    nhiều tin (vd. xem nhà trong ngày).
  - `CHƯA XÁC MINH`: câu hỏi không có căn cứ trong kho — mục chỉ ghi rõ
    là chưa biết, không bịa đáp án.
- **Không có SĐT/email thật** trong bất kỳ file nào (đã che trước khi ghi;
  tool tìm kiếm che lại lần nữa khi trả kết quả).
- Ngày trong từng mục là ngày của tin nhắn gốc (tháng 11/2026).

## Cấu trúc mỗi mục

Mỗi mục có: câu hỏi/mẫu câu khách hay hỏi + câu trả lời mẫu + căn cứ (trích
đúng số trong tin) + nguồn + trạng thái xác minh + từ khóa cho tìm kiếm.

## File

| File | Chủ đề | Số mục |
|---|---|---|
| `gia-thue.md` | Giá thuê | 8 (KB-T01–T08) |
| `gia-mua.md` | Giá mua | 7 (KB-M01–M07) |
| `khu-vuc-toa-nha.md` | Khu vực / tòa nhà / thuật ngữ | 5 (KB-K01–K05) |
| `quy-trinh-xem-nha-coc.md` | Quy trình xem nhà / cọc | 4 (KB-Q01–Q04) |

**Tổng: 24 mục.** Tạo ngày 11/11/2026 (P3.4, đợt 3).

## Hạn chế đã biết

- Chỉ 3 ngày tin (09–11/11/2026), 97 tin, toàn tin rao/tìm trong 1 nhóm
  môi giới — không đại diện toàn thị trường Ecopark.
- Không có: giá chốt, tiền cọc bao nhiêu tháng, kỳ thanh toán, phí môi
  giới cụ thể, thủ tục giấy tờ mua bán, giá/m² từng tòa.
- Các số "18x tỷ", "13x tỷ", "9,x tỷ" giữ nguyên chữ x như tin gốc (số lẻ
  chưa rõ) — xem KB-M05, KB-M04.
- Tìm kiếm hiện là khớp từ khóa (có/không dấu, không phân biệt hoa-thường)
  + bảng từ đồng nghĩa nhỏ; chưa có vector/RAG, chưa phủ hết từ đồng nghĩa
  (vd. "mướn", "căn hộ chung cư", tên viết tắt tòa).
