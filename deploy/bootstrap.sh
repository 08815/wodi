#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
  echo "未检测到 Docker，正在安装..."
  if [ "$(id -u)" -eq 0 ]; then
    curl -fsSL https://get.docker.com | sh
  else
    curl -fsSL https://get.docker.com | sudo sh
    sudo usermod -aG docker "$USER" || true
  fi
fi

if [ "$(id -u)" -eq 0 ] || docker info >/dev/null 2>&1; then
  DOCKER="docker"
else
  DOCKER="sudo docker"
fi

if ! $DOCKER compose version >/dev/null 2>&1; then
  echo "需要 Docker Compose v2，请先安装 Docker Compose 插件。"
  exit 1
fi

if [ ! -f .env ]; then
  if [ "$#" -lt 2 ]; then
    echo "用法：bash deploy/bootstrap.sh <域名> <DATABASE_URL>"
    echo "示例：bash deploy/bootstrap.sh who.duckdns.org 'postgresql://user:pass@host/db?sslmode=require'"
    exit 1
  fi
  domain="$1"
  db_url="$2"
  printf '%s\n' \
    "SITE_ADDRESS=$domain" \
    "DATABASE_URL=$db_url" \
    "DATABASE_SSL=true" \
    "PORT=3000" \
    "APP_ORIGIN=https://$domain" \
    "REVEAL_SECONDS=60" \
    "DESCRIBE_SECONDS=60" \
    "VOTE_SECONDS=60" > .env
  echo ".env 已生成：$domain"
else
  echo "检测到已有 .env，跳过生成。"
fi

bash deploy/start.sh
