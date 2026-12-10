#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "缺少 .env 文件。请先执行："
  echo "  cp deploy/env.production.example .env"
  echo "然后填写 DATABASE_URL、SITE_ADDRESS、APP_ORIGIN 等。"
  exit 1
fi

docker compose up -d --build
docker compose ps
echo "已启动。首次签发 HTTPS 证书通常需要 10~60 秒。"
