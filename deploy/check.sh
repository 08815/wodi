#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "缺少 .env"
  exit 1
fi

domain=$(grep -E '^SITE_ADDRESS=' .env | head -n1 | cut -d= -f2-)
if [ -z "$domain" ]; then
  echo "未找到 SITE_ADDRESS"
  exit 1
fi

url="https://$domain/healthz"
echo "检查 $url ..."
code=$(curl -s -o /tmp/undercover-health.json -w '%{http_code}' "$url" || true)
echo "HTTP $code"
cat /tmp/undercover-health.json 2>/dev/null || true
echo
if [ "$code" = "200" ]; then
  echo "在线正常"
else
  echo "异常：请查看 docker compose logs app / caddy"
  exit 1
fi
