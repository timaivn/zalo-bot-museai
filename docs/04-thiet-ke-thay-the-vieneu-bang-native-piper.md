# 04 — Thiết kế thay thế VieNeu bằng giọng native MuseAI hoặc Piper local

Ngày kiểm tra: 2026-11-09, khoảng 00:34 +07. Kiểm chứng bằng test thật trên VM
(cả hai đường đều chạy và cho ra file .aac). Nguồn code: bản clone tạm
`/tmp/2anh-voice-check` (commit 9ab55105, v2.66.1) — file `tts/vieneu_provider.py`,
`hermes-plugin/zalo_tools/tools.py` (dòng 1038, 3624), `hermes-bridge.js`;
giọng native: `/opt/hatch/bin/tts` + `~/workspace/mypodcast/scripts/produce_episode_native.py`;
Piper: `~/workspace/tools/venvs/piper/` + `~/workspace/tools/voices/piper/`.

## 1. VieNeu đang làm gì trong repo (để thay đúng chỗ)

- **Hợp đồng của VieNeu** (`tts/vieneu_provider.py`): hàm
  `synthesize_to_wav(text, output_path, voice="Minh Quân", speed=1.0)` trả về
  tên backend đã dùng (`"vieneu"` hoặc `"edge"`). VieNeu chạy model v3 Nano
  (ONNX, CPU), xuất ra file **WAV**. Lỗi thì tự chuyển sang Edge
  (`edge_tts`, giọng vi-VN-NamMinhNeural): Edge tải mp3 rồi dùng ffmpeg đổi
  sang **wav mono 24 kHz**. Nghĩa là: đầu vào là chữ, đầu ra là WAV.
- **VieNeu dùng ở đâu**: (a) làm giọng đọc cho tin thoại Zalo của bot,
  (b) đọc lời bình video trong Xưởng tạo sản phẩm (Studio). Bot mặc định
  trả lời bằng **chữ** — không có VieNeu bot vẫn chạy, chỉ mất khả năng
  trả lời bằng thoại.
- **Tin thoại Zalo cần định dạng gì**: mô tả của công cụ `zalo_send_voice`
  trong repo ghi rõ **định dạng .aac** (`tools.py:3624`). Cách gửi: đưa
  đường dẫn file cục bộ (chỉ chủ nhân được gửi file ngoài kho tài liệu;
  người ngoài chỉ gửi file trong kho) hoặc URL công cộng; sidecar gọi
  `sendVoice` của zca-js để gửi. Chuỗi đầy đủ:
  `chữ → TTS → WAV → ffmpeg → .aac → sidecar gửi`.

## 2. Kết quả test thật ngày 2026-11-09 (cùng một câu tiếng Việt)

Câu test: "Xin chào, tôi là trợ lý AI trong nhóm Zalo. Tôi có thể giúp gì cho bạn?"

| Đường | Lệnh | Kết quả |
|---|---|---|
| Piper local (vais1000-medium) | `piper -m vi_VN-vais1000-medium.onnx` | Thoát 0. WAV 155.180 byte, **3,52 giây**, 22.050 Hz mono. Đổi sang AAC: 33.208 byte, **3,66 giây**, 24 kHz mono, thoát 0. |
| Native (`tts speak`, giọng VI nam trong registry) | `tts speak --language vi --format mp3` | Thoát 0. MP3 39.013 byte, **4,87 giây**, 24 kHz mono. Đổi sang AAC: 45.107 byte, **5,02 giây**, thoát 0. |
| RAM sau cả hai test | `free -h` | Còn khả dụng **533Mi** (trước test 537Mi) — cả hai đường đều nhẹ, không làm RAM đổi đáng kể. |

Cả hai đường đều đã chạy thật tới file .aac trên máy này. Chưa gửi thử lên
Zalo thật (cần đăng nhập Zalo ở Phase 3), nên "Zalo có nhận file .aac này
không" vẫn là **CHƯA XÁC MINH tới khi gửi thật** — tham số AAC (mono, 24 kHz)
đang lấy theo đúng quy ước fallback của chính repo (wav mono 24 kHz).

## 3. Phương án N — Giọng native MuseAI (tuyến chính)

- **Cách gọi**: `/opt/hatch/bin/tts speak --language vi --format mp3
  --output <file> --text <câu>` (dịch vụ Shortwave của Meta, qua mạng).
  Giọng lấy từ registry đã có `~/workspace/mypodcast/config/voices_native_ids.json`
  (chỉ dùng **mô tả** trong tài liệu: VI nam "Vietnamese confident",
  VI nữ "Vietnamese cheerful-easy-listening"; không ghi ID giọng ra file/chat).
- **Quy trình đã chứng minh**: `produce_episode_native.py` (MyPodcast) tổng hợp
  từng đoạn riêng, kiểm tra giọng trả về sau mỗi đoạn, hỏng 3 lần với cùng một
  giọng thì cả việc thất bại (không đổi giọng lén để cho xanh), rồi caller
  chuyển sang Piper. Áp nguyên quy trình này cho tin thoại Zalo.
- **Ưu điểm**: chất lượng tiếng Việt tốt nhất trong các giọng đang có; đã chạy
  thật hàng ngày trong MyPodcast từ 29/10; có 2 giọng (nam/nữ); không tốn RAM
  hay ổ đĩa trên VM; không cần cài thêm gì.
- **Nhược điểm**: qua mạng (không offline); chi phí/giới hạn **CHƯA XÁC MINH**
  (cùng cảnh báo như MyPodcast ADR 0004: lỗi xác thực hoặc nghi chạm giới hạn
  thì dừng native ngay, chuyển sang Piper, báo lỗi nguyên văn).
- **Giọng mặc định cho bot**: VI nam (giọng đơn mặc định trong MyPodcast cũng
  là nam). Bot trả lời thoại là đơn giọng nên không cần đổi giọng theo lượt;
  giọng nữ để dành cho trường hợp hội thoại hai người sau này.

## 4. Phương án P — Piper local (tuyến dự phòng, offline)

- **Cách gọi**: `~/workspace/tools/venvs/piper/bin/piper -m
  ~/workspace/tools/voices/piper/vi_VN-vais1000-medium.onnx`
  (giọng chính, 22.050 Hz) hoặc `vi_VN-25hours_single-low.onnx`
  (giọng dự phòng, 16.000 Hz). Xuất WAV rồi ffmpeg sang AAC như test ở §2.
- **Ưu điểm**: chạy hoàn toàn offline trên VM, không tốn tiền, không cần mạng,
  đã chạy thật nhiều lần (MyPodcast + video du lịch + test hôm nay).
- **Nhược điểm**: mỗi model chỉ có **một giọng** (không đổi nam/nữ); chất
  lượng thấp hơn native; là tuyến dự phòng, không phải tuyến chính.
- **Ghi chú**: Piper trong repo 2anh không xuất hiện — việc dùng Piper là
  quyết định thay thế của hướng MuseAI, không phải của repo gốc.

## 5. Quyết định: native chính, Piper dự phòng

Giống hệt thứ tự đã duyệt cho MyPodcast (ADR 0004, 28/10): **native trước,
Piper khi native lỗi**. Lý do: chất lượng lên trước, đường offline chữa lỗi
dịch vụ chứ không chữa lỗi nội dung. Quy tắc đi kèm (lấy từ MyPodcast):

- Viết lại số/ngày/tháng sang **dạng đọc** trước khi tổng hợp (ví dụ "3,5 triệu"
  đọc thành "ba phẩy năm triệu") — không để máy đọc ký tự.
- Giữ tin thoại **ngắn** (một câu trả lời thoại nên dưới ~30 giây; giới hạn
  chính xác của Zalo CHƯA XÁC MINH, sẽ đo ở lần gửi thử đầu tiên). Tin dài
  thì tách, không gửi một file dài.
- Mỗi lần gửi thoại tính 1 token trong giới hạn tốc độ của sidecar
  (`sendVoice: 1` trong `hermes-bridge.js`) — gửi dồn vẫn bị giãn nhịp.
- Lỗi giọng (native lỗi, Piper lỗi) chỉ chữa bằng cách đổi **backend**,
  không bao giờ chữa bằng cách đổi nội dung câu trả lời cho "nghe hay hơn".
- **Không dùng**: VieNeu (RAM không đủ, đã kết luận ở file 03); Edge TTS
  (cần mạng ngoài, không cần thiết khi đã có Piper offline làm dự phòng);
  gen-tts trên bvpt03 (dịch vụ nằm ở máy khác, cần Tailscale + phê duyệt
  riêng + nghe thử — chỉ xem xét sau, không nằm trong plan này).

## 6. Giao diện thay thế (để người viết adapter làm theo)

Giữ nguyên tên hàm và hợp đồng của `synthesize_to_wav` trong repo, chỉ đổi
"bộ máy" bên trong:

```
synthesize_to_wav(text, output_path, voice="VI nam", speed=1.0) -> backend
  1. Viết lại text sang dạng đọc (số, ngày, đơn vị).
  2. Thử native: tts speak --language vi --format mp3, kiểm tra giọng trả về,
     tối đa 3 lần. Được thì đổi mp3 sang wav/aac, trả về "native".
  3. Native lỗi thì thử Piper (vais1000-medium, rồi 25hours_single-low),
     trả về "piper".
  4. Cả hai đều lỗi thì báo lỗi nguyên văn, không trả file rỗng, không tự
     bịa giọng khác.
```

File .aac cuối cùng nằm trong thư mục làm việc của adapter (không nằm trong
kho tài liệu công khai), chỉ chủ nhân gửi được (đúng luật của `zalo_send_voice`).
