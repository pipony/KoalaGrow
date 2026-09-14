#!/usr/bin/env bash
# 拉取服务器备份到本机并保留 30 天。手动跑或由 launchd 每日调用。
set -euo pipefail
REMOTE="root@<服务器IP>"
DEST="$HOME/Backups/KoalaGrow"
mkdir -p "$DEST"
rsync -az "$REMOTE:/var/backups/koalagrow/" "$DEST/"
find "$DEST" -name "koala-*.db.gz" -mtime +30 -delete
echo "pulled to $DEST:"; ls -t "$DEST" | head -5
