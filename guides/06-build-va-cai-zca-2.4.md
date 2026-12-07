# 06 — Build và cài zca-js 2.4 (bản mới nhất trên GitHub)

Sidecar dùng thư viện `zca-js` để nói chuyện với Zalo. File này ghi cách
nâng `zca-js` từ bản đang khóa trong sidecar (2.3.0) lên **2.4 + 2 commit
đăng nhập mới nhất trên GitHub**, đúng các bước đã làm thật và kiểm chứng
ngày **2026-12-07** trên VM MuseAI. Đọc file 01 trước nếu chưa cài sidecar.

## 1. Vì sao phải tự build, không cài thẳng từ GitHub?

Ba mốc phiên bản (đo ngày 2026-12-07):

| Nguồn | Phiên bản | Ghi chú |
|---|---|---|
| `package-lock.json` của sidecar | **2.3.0** | `npm ci` cài đúng bản này — đây là bản cũ đang chạy trước khi nâng cấp |
| npm (`npm view zca-js version`) | **2.4.0** | Bản phát hành mới nhất, phát hành 2026-11-23 |
| GitHub `RFS-ADRENO/zca-js` nhánh `main` | 2.4.0 **+ 2 commit** | Mới hơn cả bản npm — xem dưới |

2 commit trên `main` chưa có trong bản npm 2.4.0:

- `1a718e1` (2026-11-24) — `feat(loginQR): adapt to current Zalo QR login behavior`
- `7d514b9` (2026-11-27) — `feat(login): adjust to latest Zalo Web behavior`

Cả hai đều sửa **đăng nhập / đăng nhập QR** theo hành vi mới của Zalo Web
(chạm `src/apis/login.ts`, `src/apis/loginQR.ts`, `src/zalo.ts`). Với tài
khoản mới cần quét QR lần đầu, đây là phần quan trọng nhất — vì vậy nên
dùng bản build từ `main`, không chỉ bản npm. Phần thay đổi ở `src/zalo.ts`
tương thích ngược (thêm trường tùy chọn `viewerKey`), sidecar không phải
sửa code.

**Không cài thẳng bằng `npm install github:RFS-ADRENO/zca-js`**: gói này
khai `main` là `dist/index.js` nhưng script `prepare` chỉ chạy `husky`,
không build — cài từ git sẽ thiếu thư mục `dist/` và sidecar không nạp
được thư viện. Phải tự build ra file `.tgz` rồi cài file đó (mục 3–4).

## 2. Máy cần có gì trước

| Thứ | Yêu cầu | Máy này đang có (đo 2026-12-07) |
|---|---|---|
| Node.js | ≥ 22 (theo sidecar) | v24.22.1 |
| Bun | Cần cho script build của zca-js | 1.4.4 |
| Git | Để clone source zca-js | 2.43.0 |

## 3. Build zca-js từ GitHub main

```sh
git clone https://github.com/RFS-ADRENO/zca-js /tmp/zca-build
cd /tmp/zca-build
git log --oneline -3        # kiểm tra commit đầu là 7d514b9 (hoặc mới hơn)
bun install                 # đo thật: 226 packages
bun run build               # prebuild sinh src/apis.ts, rồi tsc (ESM) + rollup (CJS)
ls dist/index.js dist/cjs/index.cjs   # cả 2 file phải có
npm pack                    # tạo zca-js-2.4.0.tgz (~203 KB)
```

Lưu ý: trường `version` trong `package.json` của bản build này vẫn ghi
`2.4.0` dù đã gồm 2 commit mới — vì vậy khi đặt tên file lưu trữ phải kèm
commit ngắn (`7d514b9`) để phân biệt với bản npm gốc (xem mục 4).

## 4. Cài vào sidecar

Để file `.tgz` ở nơi bền vững trong thư mục sidecar (đừng để trong `/tmp`
— thư mục tạm bị xóa khi VM thay mới):

```sh
cd ~/workspace/tools/repos/2anh-zalo-bot
mkdir -p vendor
cp /tmp/zca-build/zca-js-2.4.0.tgz vendor/zca-js-2.4.0-main-7d514b9.tgz
npm install --save ./vendor/zca-js-2.4.0-main-7d514b9.tgz
```

Sau lệnh này, `package.json` của sidecar ghi:

```json
"zca-js": "file:vendor/zca-js-2.4.0-main-7d514b9.tgz"
```

Thay đổi này nằm ở repo sidecar (fork `timaivn/2anh-zalo-bot`) — có commit
lên fork hay không là quyết định riêng, không tự commit.

## 5. Kiểm chứng sau khi cài (bắt buộc đủ 3 bước)

```sh
# a. Nạp thử thư viện
node -e "import('zca-js').then(m=>console.log('OK', Object.keys(m).length))"

# b. Test đăng nhập QR của sidecar (mock, không đăng nhập thật)
node --test qr-login.test.js     # đo thật 2026-12-07: 10/10 PASS

# c. Khởi động lại sidecar rồi hỏi trạng thái
systemctl restart zalo-sidecar
curl -s http://127.0.0.1:3872/api/status
# Chưa đăng nhập: {"status":"idle","user":null,...} là ĐÚNG.
# Đã đăng nhập:    {"status":"logged-in",...}
```

## 6. Phương án đơn giản hơn (chỉ khi không cần 2 commit đăng nhập)

```sh
cd ~/workspace/tools/repos/2anh-zalo-bot
npm install zca-js@2.4.0
```

Cách này lấy bản phát hành chính thức trên npm, dễ và ổn định, nhưng
**thiếu 2 commit sửa đăng nhập QR** ở mục 1. Chỉ dùng khi tài khoản đã có
phiên đăng nhập sẵn và không phải quét QR lại.

## 7. Khi nào build lại?

Trước mỗi lần nâng cấp, kiểm tra GitHub có gì mới hơn bản đang dùng
không:

```sh
npm view zca-js version
curl -s https://api.github.com/repos/RFS-ADRENO/zca-js/compare/v2.4.0...main
# Trường "ahead_by" > 2, hoặc có release mới hơn v2.4.0 → build lại theo mục 3–5.
```

## Nguồn kiểm chứng

- `npm view zca-js` ngày 2026-12-07: `version = '2.4.0'`,
  `time.modified = 2026-11-23`, repository `RFS-ADRENO/zca-js`.
- GitHub API `compare/v2.4.0...main` ngày 2026-12-07: `ahead_by = 2`
  (chỉ 2 commit đăng nhập kể trên, 3 file thay đổi).
- Build thật trên VM MuseAI ngày 2026-12-07: `bun install` 226 packages,
  build sinh đủ `dist/index.js` + `dist/cjs/index.cjs`, `npm pack` ra
  file 203 KB; cài vào sidecar xong import chạy OK và
  `node --test qr-login.test.js` đạt 10/10.
- `package.json` của zca-js trên GitHub: `main = dist/index.js`,
  `prepare = husky` (căn cứ cho cảnh báo không cài thẳng từ git ở mục 1).
