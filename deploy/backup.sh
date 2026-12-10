#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "缺少 .env 文件"
  exit 1
fi

url=$(grep -E '^DATABASE_URL=' .env | head -n1 | cut -d= -f2-)
if [ -z "$url" ]; then
  echo "未在 .env 中找到 DATABASE_URL"
  exit 1
fi

if [ "$(id -u)" -eq 0 ] || docker info >/dev/null 2>&1; then
  DOCKER="docker"
else
  DOCKER="sudo docker"
fi

mkdir -p backups
file="backups/undercover-$(date +%Y%m%d-%H%M%S).sql.gz"
$DOCKER run --rm -e PGURL="$url" postgres:16-alpine sh -c 'pg_dump "$PGURL" | gzip -9' > "$file"
echo "备份完成：$file"
