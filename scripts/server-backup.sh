#!/usr/bin/env bash
# KoalaGrow 每日备份：一致性快照 + gzip + 保留 7 天。由 crontab 03:17 调用。
set -euo pipefail
DB="/opt/koalagrow/data/koala.db"
DIR="/var/backups/koalagrow"
STAMP="$(date +%F)"
mkdir -p "$DIR"
sqlite3 "$DB" ".backup '$DIR/koala-$STAMP.db'"
gzip -f "$DIR/koala-$STAMP.db"
find "$DIR" -name "koala-*.db.gz" -mtime +7 -delete
echo "backup ok: $DIR/koala-$STAMP.db.gz"
