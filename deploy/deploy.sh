#!/usr/bin/env bash
# KoalaGrow 部署：rsync 源码 → 服务器构建 → pm2 3200 → nginx 站点 → 备份 cron
# 前置：完成 deploy/README.md 的一次性设置（DNS/certbot/.env.production）。
set -euo pipefail

REMOTE="root@<服务器IP>"
REMOTE_ROOT="/opt/koalagrow"
PORT=3200
APP="koalagrow"

echo "==> [1/5] 校验本地前置..."
test -f deploy/.env.production || { echo "缺少 deploy/.env.production（见 README）"; exit 1; }

echo "==> [2/5] 同步源码到 ${REMOTE}:${REMOTE_ROOT}..."
ssh "$REMOTE" "mkdir -p ${REMOTE_ROOT}/data"
# --delete 清旧源码，但绝不碰远端 data/、.env、node_modules、.next（排除项同时受删除保护）
rsync -az --delete \
  --exclude='node_modules' --exclude='.next' --exclude='data' --exclude='.env' \
  --exclude='.git' --exclude='.worktrees' --exclude='.superpowers' --exclude='.env*' \
  ./src ./public ./drizzle ./scripts ./package.json ./package-lock.json \
  ./next.config.ts ./tsconfig.json ./vitest.config.mts ./deploy \
  "${REMOTE}:${REMOTE_ROOT}/"

echo "==> [3/5] 生产环境变量..."
scp deploy/.env.production "${REMOTE}:${REMOTE_ROOT}/.env"

echo "==> [4/5] 远端构建 + pm2 重启..."
ssh "$REMOTE" bash -s <<EOF
set -euo pipefail
cd ${REMOTE_ROOT}
# 阿里云服务器直连 nodejs.org 会超时——node-gyp 编译 better-sqlite3 需要的 Node 头文件走 npmmirror 镜像
export npm_config_disturl=https://npmmirror.com/mirrors/node/
# 内存护栏①：所有 Node 进程（npm / build-main / turbopack worker / 静态 worker）V8 堆硬顶 512M
# 服务器 1.6G 内存跑 3 个共存应用，构建不限内存会把整机压入 swap 死亡螺旋（2026-09-14 事故）
export NODE_OPTIONS="--max-old-space-size=512"
# 内存护栏②：构建期间每 5s 采样；RAM 可用<150M 且 swap 已用>1G 时杀构建保服务器。
# pkill 模式均不匹配 pm2 既有应用（betterwe/fortaste/household-items 路径与命令行不同）
rm -f /tmp/koalagrow-build-done
( while [ ! -f /tmp/koalagrow-build-done ]; do
    avail=\$(awk '/MemAvailable/{print int(\$2/1024)}' /proc/meminfo)
    swapf=\$(awk '/SwapFree/{print int(\$2/1024)}' /proc/meminfo)
    echo "\$(date +%H:%M:%S) avail=\${avail}M swapfree=\${swapf}M" >> /tmp/koalagrow-build-mem.log
    if [ "\$avail" -lt 150 ] && [ "\$swapf" -lt 2000 ]; then
      echo "\$(date +%H:%M:%S) GUARD-ABORT avail=\${avail}M swapfree=\${swapf}M" >> /tmp/koalagrow-build-mem.log
      pkill -f "next build" || true
      pkill -f "npm install" || true
      pkill -f "${REMOTE_ROOT}" || true
      pkill -f node-gyp || true
      touch /tmp/koalagrow-build-done
      exit 0
    fi
    sleep 5
  done ) &
GUARD_PID=\$!
# set -e 下构建失败也要先停护栏再退出码传播（否则护栏循环会在服务器上永远空转）
set +e
npm install && npm run build
BUILD_RC=\$?
set -e
touch /tmp/koalagrow-build-done
wait \$GUARD_PID 2>/dev/null || true
[ \$BUILD_RC -eq 0 ] || exit \$BUILD_RC
# 时区口径与端口固化进 pm2 环境
if pm2 describe ${APP} >/dev/null 2>&1; then
  TZ=Asia/Shanghai pm2 restart ${APP} --update-env
else
  TZ=Asia/Shanghai pm2 start node_modules/next/dist/bin/next --name ${APP} -- start -p ${PORT}
fi
pm2 save
EOF

echo "==> [5/5] nginx 站点 + 备份 cron（不动其他应用配置）..."
ssh "$REMOTE" bash -s <<EOF
set -euo pipefail
cp ${REMOTE_ROOT}/deploy/nginx.conf /etc/nginx/sites-available/koalagrow
ln -sf /etc/nginx/sites-available/koalagrow /etc/nginx/sites-enabled/koalagrow
nginx -t   # 校验失败即中止，不会 reload 影响在线站点
systemctl reload nginx

chmod +x ${REMOTE_ROOT}/scripts/server-backup.sh
CRONLINE='17 3 * * * /opt/koalagrow/scripts/server-backup.sh >> /var/log/koalagrow-backup.log 2>&1'
# || true：全新服务器 crontab 为空/仅剩本行时 grep -v 无输出退出 1，
# set -e 会在 echo 前中止子壳（实测会装上空 crontab），必须兜底
( crontab -l 2>/dev/null | grep -v 'server-backup.sh' || true; echo "\$CRONLINE" ) | crontab -
EOF

echo "部署完成：https://<域名>/"
