#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "拉取最新代码..."
git pull --ff-only

echo "重新构建并启动..."
bash deploy/start.sh
