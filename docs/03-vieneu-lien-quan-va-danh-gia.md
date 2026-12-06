# 03 — VieNeu liên quan gì tới bot Zalo 2anh, và có dùng được trên VM MuseAI không

Ngày nghiên cứu: 2026-11-09. Chỉ nghiên cứu — KHÔNG cài đặt, KHÔNG tải model,
KHÔNG chạy pip/npm install, KHÔNG chạy bot, KHÔNG chạm vào tài khoản Zalo nào.
Nguồn chính: repo 2anh-zalo-bot clone nông vào `/tmp/2anh-vieneu-check`
(commit 9ab55105, v2.66.1), trang PyPI của gói `vieneu` (đọc ngày 2026-11-09),
và các số đo thật trên VM (lệnh `free`, `df`, `ls`).

## Tóm tắt

| Câu hỏi | Trả lời ngắn |
|---|---|
| VieNeu là gì? | Bộ đọc văn bản thành giọng nói tiếng Việt (TTS), chạy offline trên máy, mã nguồn mở Apache-2.0, của tác giả pnnbao97. Bản mặc định là v3 Turbo (48 kHz); bản nhẹ là v3 Nano (24 kHz). |
| VieNeu trong bot Zalo 2anh để làm gì? | Chỉ để **đọc văn bản thành giọng nói** khi bot cần trả lời bằng **tin thoại** trong Zalo, và để đọc lời bình cho video trong Xưởng tạo sản phẩm (Studio). Bot mặc định trả lời bằng chữ — giọng nói là tính năng phụ, có thể không dùng. |
| Chạy được trên VM MuseAI này không? | **KHÔNG.** VM chỉ còn khoảng **0.9 GB RAM khả dụng**, repo yêu cầu máy duy trì khoảng **10 GB RAM trống**. Ổ đĩa thì thừa (136 GB trống, model chỉ ~282 MB). |
| VieNeu trên bvpt03 có phải cùng một thứ không? | **Cùng một họ model** (VieNeu-TTS v3) nhưng **khác bản và khác cách chạy**: bvpt03 dùng bản v3 Turbo qua dịch vụ gen-tts, giọng Trúc Ly; repo 2anh dùng bản v3 Nano cài trực tiếp, giọng Minh Quân. |
| Có nên dùng cho hướng "chuyển sang MuseAI, viết adapter mới"? | **Không nên.** Dùng Piper (đã có sẵn trên VM) để làm tin thoại, hoặc giai đoạn đầu chỉ trả lời bằng chữ. Xem §6. |

## 1. VieNeu là gì

Nói đơn giản: VieNeu là một chương trình biến **chữ thành giọng nói tiếng Việt**,
chạy ngay trên máy của mình, không cần gửi chữ lên mạng.

- **Tên đầy đủ:** VieNeu-TTS. Trang chủ mã nguồn: github.com/pnnbao97/VieNeu-TTS;
  gói Python trên PyPI tên `vieneu`; model lưu trên Hugging Face
  `pnnbao-ump/VieNeu-TTS-v3-Turbo`.
- **Giấy phép:** Apache-2.0 (cho cả model, code và giọng mẫu — dùng thương mại được,
  theo trang PyPI và model card). Nguồn: PyPI `vieneu`, đọc ngày 2026-11-09.
- **Hai bản:**
  - **v3 Turbo (mặc định):** âm thanh 48 kHz, chất lượng cao nhất, có nhân bản
    giọng từ đoạn ghi âm 3–5 giây, có cảm xúc thử nghiệm (`[cười]`, `[thở dài]`),
    chạy bằng ONNX trên CPU (không cần card đồ hoạ), cũng có thể chạy bằng GPU.
  - **v3 Nano (bản xem trước, cho máy yếu):** mô hình nhỏ 48M tham số, âm thanh
    24 kHz, chỉ có **6 giọng mẫu, không nhân bản giọng**, chất lượng thấp hơn
    Turbo, nhất là với tiếng Anh và câu lẫn Anh–Việt. Nhanh gấp ~3 lần Turbo.
- **Phiên bản mới nhất trên PyPI:** 3.8.3 (ngày 23/09/2026). Repo 2anh ghim
  bản **3.6.4** — tức là repo đang dùng bản cũ hơn bản mới nhất (chưa rõ khác
  nhau gì, CHƯA XÁC MINH chi tiết thay đổi giữa 3.6.4 và 3.8.3).

## 2. VieNeu nằm ở đâu trong repo 2anh-zalo-bot

Tìm bằng lệnh `grep -rni "vieneu"` trên toàn bộ repo (commit 9ab55105):

| File | Dòng | Nội dung |
|---|---|---|
| `README.md` | 309–320 | Mục "Giọng Việt offline tùy chọn": phải hỏi khách trước, nói rõ không cần API key/GPU, model Nano tải ~282 MB ở lần dùng đầu, chạy CPU, phù hợp nhất khi máy còn ~10 GB RAM trống. **Không được tự bật thay khách.** Thêm cờ `--vieneu-tts` mới bật. |
| `AGENTS.md` (của repo) | 9, 21 | Cùng nội dung trên; "Nếu không hỏi được khách thì bỏ `--vieneu-tts`. Mặc định không được thay đổi TTS đang có." |
| `tts/vieneu_provider.py` | 14, 18–21, 50–76 | File duy nhất thật sự gọi VieNeu: `Vieneu(mode="v3nano", backend="onnx")`, giọng mặc định **"Minh Quân"** (nam miền Bắc). Đọc chữ → ghi file âm thanh `.wav`. VieNeu lỗi thì tự chuyển sang **Edge TTS** giọng `vi-VN-NamMinhNeural` (Edge là dịch vụ online của Microsoft, cần mạng — tức là đường dự phòng này KHÔNG offline). |
| `scripts/hermes-install-lib.js` | 22–26, 175–180, 494–559, 802–816 | `VIENEU_VERSION = '3.6.4'`. Chỉ khi có cờ `--vieneu-tts` thì bộ cài mới: tạo môi trường Python riêng ở `<HERMES_HOME>/tts/.venv`, cài `vieneu==3.6.4` + `edge-tts`, chép `vieneu_provider.py` sang, ghi vào `config.yaml` của Hermes `tts.provider = vieneu-local`. Lệnh `doctor` kiểm tra thêm 3 mục: `vieneu-provider` (file script có tồn tại), `vieneu-python` (import được `vieneu` đúng 3.6.4 và `edge_tts`), `vieneu-ffmpeg` (có ffmpeg). |
| `.env.example` | — | **Không có biến nào về VieNeu/TTS.** Cấu hình TTS nằm trong `config.yaml` của Hermes, không nằm trong `.env`. |
| `hermes-plugin/zalo_tools/tools.py` | 1038–1063, 3622–3634 | Công cụ `zalo_send_voice`: **chỉ gửi file âm thanh có sẵn** (định dạng `.aac`, từ URL hoặc đường dẫn file local). Mô tả ghi "kết hợp với công cụ chuyển văn bản thành giọng nói" — nhưng trong `tools.py` **không có công cụ `text_to_speech` nào** (tìm chỉ thấy đúng 1 dòng nhắc tên trong mô tả). Việc biến chữ thành tiếng là do **TTS provider của Hermes** làm, không phải do plugin Zalo làm. |
| `test_zalo_studio.py` | 1566, 2225–2230 | Xưởng tạo sản phẩm (Studio) luôn dùng một giọng VieNeu cho video: không chọn → `thu-giang`; `nu` → `thu-giang`; `nam` → `minh-quan`; `nam-tram` → `thanh-binh`; `mai-anh` → `mai-anh`. Video bài giảng đọc ghi chú bằng VieNeu khi Studio có sẵn giọng. |

**Kết luận §2:** VieNeu trong repo này là **TTS provider của Hermes**, không phải
tính năng của riêng Zalo. Chuỗi hoạt động khi bot trả lời bằng giọng nói là:

```
Chữ trả lời → VieNeu (hoặc Edge nếu VieNeu lỗi) tạo file âm thanh
           → zalo_send_voice gửi file đó vào Zalo dưới dạng tin thoại
```

Không có VieNeu thì bot vẫn chạy bình thường bằng chữ; chỉ mất khả năng trả
lời bằng giọng nói (và mất giọng đọc cho video Studio).

## 3. VieNeu trên máy bvpt03: cùng họ, khác bản, khác cách chạy

Trên máy bvpt03 (máy chạy ComfyUI) cũng có VieNeu, nhưng **không phải cùng
một cách dùng** như trong repo 2anh:

| | Repo 2anh-zalo-bot | Máy bvpt03 |
|---|---|---|
| Model | v3 **Nano** (bản nhẹ, xem trước) | v3 **Turbo** (bản mặc định, chất lượng cao) |
| Âm thanh | 24 kHz | 48 kHz |
| Giọng | Minh Quân (nam miền Bắc) — 1 giọng cấu hình sẵn | Trúc Ly, Mai Anh, Thiện Minh, Adam bựa (dịch vụ gen-tts) |
| Cách chạy | Gói Python `vieneu==3.6.4` cài trong venv của Hermes, gọi trực tiếp từ code | Dịch vụ **gen-tts** chạy ở `127.0.0.1:8302` trên bvpt03; node ComfyUI tên VieNeuTTS gọi sang dịch vụ đó |
| Dùng để làm gì | Tin thoại trong Zalo + đọc lời bình video Studio | Lời dẫn (voiceover) cho video (đã dùng thật ngày 06/11/2026: giọng Trúc Ly, file `voiceover-truc-ly.wav` 6.64 giây) |
| Máy chạy | VM MuseAI này (nếu cài) | bvpt03 (máy khác, RAM 64 GiB) |

Nguồn cho cột bvpt03: memory ngày 2026-11-06 (dịch vụ gen-tts đã chạy và trả
về danh sách giọng; node VieNeuTTS gọi dịch vụ này; voiceover Trúc Ly đã làm
thật cho video Bát Tràng). **Cùng một họ model VieNeu-TTS v3 của cùng tác giả
(pnnbao97), nhưng khác bản (Nano vs Turbo), khác giọng, khác máy, khác cách
chạy.** Không được nhầm "đã có VieNeu trên bvpt03" thành "VM MuseAI đã có
VieNeu" — hai máy khác nhau, và bản Turbo trên bvpt03 cũng không tự chạy được
trên VM này.

## 4. VM MuseAI này có chạy được VieNeu không — số đo thật

Đo lại ngày 2026-11-09 (lệnh `free -h`, `df -h`, `ls`):

| Hạng mục | Số đo | Yêu cầu của VieNeu (theo README repo) | Kết quả |
|---|---|---|---|
| RAM tổng | 7.7 Gi | — | — |
| RAM khả dụng lúc đo | **~0.9 Gi** (909 Mi; lần đo 00:22 là 537 Mi — con số thay đổi theo lúc, nhưng luôn dưới 1 Gi) | Máy duy trì khoảng **10 GB RAM trống** | **KHÔNG ĐẠT — thiếu khoảng 9 GB** |
| Ổ đĩa trống | **136 GB** | Model Nano tải ~282 MB ở lần dùng đầu | ĐẠT, thừa nhiều |
| ffmpeg | Có, **8.1.2** (`/usr/bin/ffmpeg`) | doctor kiểm tra có ffmpeg | ĐẠT |
| Python | **3.12.3** | Cần Python để tạo venv | ĐẠT (chỉ nói về Python, chưa nói về venv Hermes) |
| Hermes | **KHÔNG CÓ** trên VM | Bộ cài VieNeu gắn vào `<HERMES_HOME>/tts/.venv` và ghi `config.yaml` của Hermes | **KHÔNG ĐẠT — không có chỗ để gắn VieNeu vào** |

**Kết luận §4:** VieNeu **không chạy được trên VM này** vì hai lý do độc lập,
mỗi lý do đã đủ để dừng:

1. **RAM không đủ** (thiếu ~9 GB so với mức repo khuyến nghị). Lưu ý: mức
   "10 GB RAM trống" là mức repo khuyến nghị cho "thoải mái", không phải mức
   tối thiểu kỹ thuật ghi trong tài liệu VieNeu (PyPI không ghi con số RAM
   tối thiểu cho Nano). Nhưng VM chỉ còn chưa tới 1 GB khả dụng thì dù mức
   tối thiểu thực tế có thấp hơn 10 GB, nguy cơ hết RAM giữa chừng vẫn rất
   cao — và **không có cách nào kiểm chứng mức tối thiểu thật mà không cài
   và chạy thử**, việc đó lại cần RAM. Ghi rõ đây là kết luận dựa trên mức
   khuyến nghị của repo + số đo RAM thật, không phải đã chạy thử và thất bại.
2. **Không có Hermes** để gắn VieNeu vào: toàn bộ đường cài VieNeu của repo
   (venv riêng, `config.yaml`, lệnh `doctor`) đều giả định đã có Hermes.
   Hướng "chuyển sang MuseAI" vốn đã bỏ Hermes, nên đường cài này không còn
   áp dụng được — muốn dùng VieNeu thì phải tự viết đường gắn khác.

## 5. So sánh với giọng Việt MuseAI đã có

| Giọng | Ở đâu | Offline? | Giọng Việt | Tình trạng |
|---|---|---|---|---|
| **Piper local** | `~/workspace/tools/voices/piper/` — 2 giọng VI: `vi_VN-vais1000-medium` (22.050 Hz) và `vi_VN-25hours_single-low` (16.000 Hz), mỗi file ~63 MB; cả thư mục voices 302 MB | Có, chạy ngay trên VM | Có, đã dùng thật cho MyPodcast | **Đã có sẵn, đã chạy thật.** Là fallback của MyPodcast từ 28/10/2026. |
| **Giọng native của Muse** | Qua kỹ năng `spoken-audio` / `generate_podcast` | Không, gọi API qua mạng | Có, nhưng chất lượng tiếng Việt chưa ổn định (giọng VI trong danh mục có điểm thẩm mỹ thấp; cần nghe thử mới kết luận) | Tuyến chính của MyPodcast từ 29/10/2026 (theo quyết định override ngày 28/10/2026), Piper là fallback. Không có bản ghi đoạn để bấm tua từng câu như Piper. |
| **Edge TTS** (`vi-VN-NamMinhNeural`) | Dịch vụ online của Microsoft, gọi qua gói `edge-tts` | Không, cần mạng | Có | Chỉ là đường dự phòng trong `vieneu_provider.py` khi VieNeu lỗi. Chưa dùng trực tiếp trong MuseAI (CHƯA XÁC MINH có gói `edge-tts` trên VM không). |
| **VieNeu Nano** | Repo 2anh (chưa cài) | Có (sau khi tải model ~282 MB) | 1 giọng cấu hình sẵn: Minh Quân | **Không chạy được trên VM này** (§4). |

**VieNeu có trùng lặp không?** Có, ở đúng một việc: **đọc chữ tiếng Việt thành
tiếng**. Việc này MuseAI đã làm được bằng Piper (offline) và giọng native
(online). VieNeu không mở ra việc gì mới cho MuseAI — nó chỉ là **một giọng
đọc khác**, hay hơn hay dở hơn thì chưa có bằng chứng nghe thử trên VM này
(và không thể nghe thử vì không chạy được). Nó **không thay thế** được Piper
hay native nếu không chạy được; và nếu có chạy được thì cũng chỉ là giọng thứ
ba, không phải tính năng mới.

## 6. Kết luận và phương án thay thế (cho hướng "chuyển sang MuseAI, viết adapter mới")

**Không dùng VieNeu cho hướng adapter mới.** Lý do, theo thứ tự quan trọng:

1. RAM VM không đủ (thiếu ~9 GB so với mức repo khuyến nghị).
2. Đường cài VieNeu của repo gắn vào Hermes — mà hướng adapter mới đã bỏ Hermes.
3. VieNeu chỉ là một giọng đọc khác, không phải tính năng mới; MuseAI đã có
   Piper và giọng native làm đúng việc đó.
4. Bản Nano trong repo là bản xem trước, chất lượng thấp hơn Turbo, chỉ 6 giọng,
   không nhân bản giọng; repo lại ghim bản SDK cũ 3.6.4 (mới nhất đã là 3.8.3).

**Phương án thay thế cho tin thoại trong Zalo** (xếp theo thứ tự nên làm):

1. **Giai đoạn đầu: không gửi thoại, chỉ trả lời bằng chữ.** Đây là khuyến
   nghị chính. Trả lời bằng chữ là mặc định của bot; tin thoại chỉ là tính
   năng phụ khi người dùng nhờ bot "nói" câu trả lời. Bỏ thoại không ảnh hưởng
   gì tới việc bot nghe, hiểu và trả lời trong nhóm.
2. **Piper local (nếu cần thoại):** đã có sẵn 2 giọng VI trên VM, chạy offline,
   không tốn RAM thêm đáng kể (model ~63 MB, đã dùng thật cho MyPodcast).
   Adapter mới chỉ cần: Piper tạo file `.wav` → `ffmpeg` chuyển sang `.aac`
   (định dạng `zalo_send_voice` yêu cầu) → gửi qua API điều khiển của sidecar.
   Cần kiểm chứng thêm khi làm thật: Zalo có nhận đúng file `.aac` từ đường
   này không (CHƯA XÁC MINH — chỉ mới đọc mô tả công cụ, chưa gửi thử).
3. **Giọng native của Muse (nếu muốn giọng tự nhiên hơn):** đã là tuyến chính
   của MyPodcast; nhược điểm là cần mạng và chất lượng tiếng Việt chưa được
   nghe thử chấp nhận chính thức. Chỉ dùng sau khi người dùng nghe thử và
   đồng ý.
4. **Edge TTS (nếu muốn thêm một giọng online miễn phí):** giọng
   `vi-VN-NamMinhNeural` là đường dự phòng có sẵn trong code repo; nhưng cần
   mạng, phụ thuộc Microsoft, và chưa xác minh gói `edge-tts` có trên VM không.
   Xếp sau Piper và native.
5. **Gọi sang dịch vụ gen-tts trên bvpt03 (giọng Trúc Ly, bản Turbo):**
   **không khuyến nghị làm trước.** Cần bvpt03 đang bật + kết nối Tailscale +
   phê duyệt riêng, và phải đo độ trễ + chất lượng trước. Chỉ xem xét khi
   người dùng nghe thử và thấy giọng Turbo hay hơn hẳn Piper/native, và chấp
   nhận bot phụ thuộc vào một máy khác.

**Việc còn mở (cần quyết định riêng, không làm trong lượt nghiên cứu này):**
người dùng có muốn bot Zalo trả lời bằng giọng nói không, và nếu có thì chọn
giọng nào trong 4 phương án trên để nghe thử trước.
