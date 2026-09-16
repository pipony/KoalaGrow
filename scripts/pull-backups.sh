#!/usr/bin/env bash
# 拉取服务器备份到本机并保留 30 天。手动跑或由 launchd 每日调用。
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
# 服务器地址属私有信息，统一放 gitignored 的 deploy/remote.conf（与 deploy.sh 共用）
. "${SCRIPT_DIR}/../deploy/remote.conf"
DEST="$HOME/Backups/KoalaGrow"
mkdir -p "$DEST"
rsync -az "$REMOTE:/var/backups/koalagrow/" "$DEST/"
find "$DEST" -name "koala-*.db.gz" -mtime +30 -delete
echo "pulled to $DEST:"; ls -t "$DEST" | head -5
