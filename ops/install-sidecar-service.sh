#!/usr/bin/env bash
# install-sidecar-service.sh — cài (lại) systemd unit zalo-sidecar từ bản
# chính trong home, enable + start, rồi kiểm chứng /api/status.
#
# Vì sao cần script này (sự cố 07/12/2026): khi VM bị thay mới, file unit
# trong /etc/systemd/system bị xoá sạch. Deploy tay từng lệnh dễ sót bước
# enable hoặc sót đăng ký watchdog. Script này idempotent — chạy lại bao
# nhiêu lần cũng an toàn.
#
# Cách dùng:
#   bash ops/install-sidecar-service.sh [UNIT_NGUON]
#   UNIT_NGUON mặc định: ~/workspace/zalo-bot-museai/ops-state/zalo-sidecar.service
#   (bản chính phải luôn nằm trong home — xem ops-state/zalo-sidecar.service
#   và phần đầu file unit để biết bối cảnh.)
#
# Script KHÔNG đăng ký được watchdog cron của Muse — đó là việc của agent
# trên máy đích (xem ops/crons/zalo-sidecar-watchdog-1m.md). Deploy chỉ
# hoàn tất khi CẢ HAI xong: service này + cron watchdog đã đăng ký thật.
set -euo pipefail

UNIT_SRC="${1:-$HOME/workspace/zalo-bot-museai/ops-state/zalo-sidecar.service}"
UNIT_DST="/etc/systemd/system/zalo-sidecar.service"

if [ ! -f "$UNIT_SRC" ]; then
  echo "LỖI: không thấy bản chính của unit tại $UNIT_SRC" >&2
  exit 1
fi

echo "==> Cài unit từ $UNIT_SRC"
sudo cp "$UNIT_SRC" "$UNIT_DST"
sudo chmod 644 "$UNIT_DST"
sudo systemctl daemon-reload
sudo systemctl enable --now zalo-sidecar

echo "==> Kiểm chứng"
systemctl is-active zalo-sidecar
systemctl is-enabled zalo-sidecar
for i in 1 2 3 4 5 6; do
  if curl -s -m 3 http://127.0.0.1:3872/api/status; then
    echo
    echo "OK: sidecar đã lên. Nếu status là idle = đang chờ quét QR (bình thường trước đăng nhập)."
    echo "NHẮC: kiểm tra watchdog cron đã được đăng ký thật trên Muse của máy này chưa"
    echo "(ops/crons/zalo-sidecar-watchdog-1m.md — file mô tả không tự chạy)."
    exit 0
  fi
  sleep 2
done
echo "LỖI: service active nhưng /api/status chưa trả lời sau ~12 giây — xem journalctl -u zalo-sidecar và logs/sidecar.log trong repo sidecar." >&2
exit 1
