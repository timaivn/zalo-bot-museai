#!/usr/bin/env bash
# setup-new-account.sh — tạo file .env mới cho MỘT tài khoản Zalo mới.
#
# Dùng khi triển khai bot lên một VM MuseAI khác, cho một tài khoản Zalo
# khác (xem guides/07-trien-khai-nhieu-tai-khoan-zalo.md).
#
#   bash ops/setup-new-account.sh [thư-mục-sidecar]
#
# Thư mục sidecar mặc định: ~/workspace/tools/repos/2anh-zalo-bot
# (giữ đúng đường này thì các script ops khác không cần sửa gì).
#
# Script CHỈ ghi file .env trong thư mục sidecar trên máy này. Nó không
# đọc .env cũ, không gửi gì đi đâu, không chạm tới session.json hay kho
# tin nhắn. Từ chối ghi đè nếu .env đã tồn tại.
set -euo pipefail

SIDECAR_DIR="${1:-$HOME/workspace/tools/repos/2anh-zalo-bot}"
ENV_FILE="$SIDECAR_DIR/.env"

# 1. Thư mục sidecar phải tồn tại và có server.js (nhận diện đúng repo).
if [ ! -f "$SIDECAR_DIR/server.js" ]; then
  echo "LỖI: không thấy server.js trong $SIDECAR_DIR" >&2
  echo "Ghi đúng thư mục repo sidecar (nơi đã git clone 2anh-zalo-bot)." >&2
  exit 1
fi

# 2. Không ghi đè .env đang có (tránh xóa nhầm phiên/token đang chạy).
if [ -e "$ENV_FILE" ]; then
  echo "LỖI: $ENV_FILE đã tồn tại — script không ghi đè." >&2
  echo "Muốn làm lại từ đầu thì xóa file đó trước rồi chạy lại script." >&2
  exit 1
fi

# 3. Cần openssl để sinh token.
if ! command -v openssl >/dev/null 2>&1; then
  echo "LỖI: không tìm thấy openssl (cần để sinh bridge token)." >&2
  exit 1
fi

# 4. Hỏi UID chủ nhân (dãy số dài 15-21 chữ số, không phải số điện thoại
#    10 chữ số — UID Zalo thật dài 17-21 chữ số, lấy 15 làm ngưỡng dưới
#    cho chắc).
printf 'UID Zalo của chủ tài khoản mới (dãy số 15-21 chữ số): '
read -r OWNER_UID
if ! printf '%s' "$OWNER_UID" | grep -Eq '^[0-9]{15,21}$'; then
  echo "LỖI: UID phải là dãy số 15-21 chữ số (không phải số điện thoại)." >&2
  echo "Lấy UID trong dashboard sau khi đăng nhập, hoặc xem guides/02." >&2
  exit 1
fi

# 5. Hỏi ID nhóm kiểm thử (không bắt buộc — để trống thì điền sau).
printf 'ID nhóm kiểm thử của tài khoản mới (Enter để bỏ trống, điền sau): '
read -r TEST_GROUP_ID
if [ -n "$TEST_GROUP_ID" ] && ! printf '%s' "$TEST_GROUP_ID" | grep -Eq '^[0-9]{15,21}$'; then
  echo "LỖI: ID nhóm phải là dãy số 15-21 chữ số." >&2
  exit 1
fi

# 6. Sinh bridge token mới (64 ký tự hex) — không dùng lại token máy khác.
BRIDGE_TOKEN="$(openssl rand -hex 32)"

# 7. Ghi .env mới, quyền 0600 (chỉ chủ máy đọc được).
{
  echo '# .env cho tài khoản Zalo mới — TẠO BỞI ops/setup-new-account.sh'
  echo '# KHÔNG commit file này (đã có trong .gitignore).'
  echo
  echo '# Token cầu nối sidecar <-> adapter/dashboard. Mỗi tài khoản một token riêng.'
  echo "ZALO_BRIDGE_TOKEN=$BRIDGE_TOKEN"
  echo
  echo '# UID Zalo của chủ nhân (người duy nhất được gửi tin).'
  echo "ZALO_ALLOWED_USERS=$OWNER_UID"
  echo
  echo '# Cổng sidecar (mặc định). Đổi chỉ khi bị trùng cổng trên VM này.'
  echo 'ZALO_BRIDGE_PORT=3873'
  echo 'ZCA_PORT=3872'
  echo
  echo '# Chính sách gửi (mặc định an toàn).'
  echo 'ZALO_DM_POLICY=owner-only'
  echo 'ZALO_GROUP_REPLY_ONLY_TAGGED=true'
  echo
  echo '# Nhóm được phép gửi (mặc định của adapter: chỉ nhóm Tesst).'
  echo '# Đổi thành ID nhóm kiểm thử của tài khoản này.'
  if [ -n "$TEST_GROUP_ID" ]; then
    echo "ZALO_SEND_GROUP_ALLOWLIST=$TEST_GROUP_ID"
  else
    echo '# ZALO_SEND_GROUP_ALLOWLIST=<id-nhom-kiem-thu-cua-tai-khoan-nay>'
  fi
  echo
  echo '# Nhịp gửi (mặc định — thường không cần đổi).'
  echo 'ZALO_RATE_BURST=5'
  echo 'ZALO_RATE_INTERVAL_MS=3000'
} > "$ENV_FILE"
chmod 600 "$ENV_FILE"

# 8. Cảnh báo nếu cổng đã bị chiếm trên VM này.
for port in 3872 3873; do
  if command -v ss >/dev/null 2>&1 && ss -ltn 2>/dev/null | grep -q ":$port "; then
    echo "CẢNH BÁO: cổng $port đã có tiến trình nghe — có thể VM này đã chạy một sidecar khác." >&2
    echo "Mỗi sidecar cần cổng riêng; xem guides/06 mục 'Một VM = một tài khoản'." >&2
  fi
done

echo
echo "XONG: đã tạo $ENV_FILE (quyền 600)."
echo "Bước tiếp theo (xem guides/06):"
echo "  1. Chạy sidecar: systemctl enable --now zalo-sidecar"
echo "  2. Mở dashboard, quét QR bằng điện thoại của chủ tài khoản mới."
echo "  3. Kiểm tra: curl http://127.0.0.1:3872/api/health  (phải trả logged-in + đúng userId)"
echo "  4. Cài adapter + cron watchdog/poll inbox trên VM này."
