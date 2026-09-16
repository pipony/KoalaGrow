#!/usr/bin/env bash
# KoalaGrow 部署：本地构建 → rsync 产物 → 服务器只装依赖+启动 → nginx 站点 → 备份 cron
# 模式照抄 betterwe 的 build-locally-then-deploy：2核1.6G 共存服务器上【绝不跑 next build】
# （2026-09-14 两次事故：on-server turbopack 构建的内存/CPU 风暴把整机压入 swap 死亡螺旋，
#  V8 堆帽与熔断护栏均拦不住——唯一解是从根上不在服务器编译）。
# 前置：完成 deploy/README.md 的一次性设置（DNS/certbot/.env.production）。
set -euo pipefail

REMOTE_ROOT="/opt/koalagrow"
PORT=3200
APP="koalagrow"
LOCAL_ROOT="$(pwd)"
# 该服务器 sshd 偶发 banner 迟钝（构建高峰/半开连接堆积时更甚），所有 ssh 统一加超时与保活
SSH_OPTS="-o ConnectTimeout=90 -o ServerAliveInterval=15 -o ServerAliveCountMax=6"

echo "==> [1/6] 校验本地前置..."
test -f deploy/.env.production || { echo "缺少 deploy/.env.production（见 README）"; exit 1; }
# 服务器地址/域名属私有信息，放 gitignored 的 remote.conf（REMOTE=... DOMAIN=...，见 README）
test -f deploy/remote.conf || { echo "缺少 deploy/remote.conf（REMOTE=root@<服务器IP>; DOMAIN=<域名>，见 README）"; exit 1; }
. ./deploy/remote.conf
test -n "${REMOTE:-}" && test -n "${DOMAIN:-}" || { echo "deploy/remote.conf 缺 REMOTE/DOMAIN"; exit 1; }
# nginx.conf 由模板渲染到本地（gitignored），rsync 上送后远端 step 6 直接 cp
sed "s/__DOMAIN__/${DOMAIN}/g" deploy/nginx.conf.template > deploy/nginx.conf

echo "==> [2/6] 本地构建（Mac 完成，服务器零编译负载）..."
# npm run build = package.json 的 "next build --webpack"（单一事实源，与 Ruling 12 对齐）：
# 首次部署用 webpack 产物全绿验收（2026-09-15）。当时 turbopack 产物叠加 better-sqlite3
# 段错误表现为 render worker 死循环；Node22 修复后 turbopack 未回归验证，保守起见维持 webpack
npm run build

echo "==> [3/6] 同步产物与运行所需文件到 ${REMOTE}:${REMOTE_ROOT}..."
ssh $SSH_OPTS "$REMOTE" "mkdir -p ${REMOTE_ROOT}/data"
# --delete 清旧文件，但绝不碰远端 data/、.env、node_modules（排除项同时受删除保护）。
# 排除模式必须锚定（前导 /）：不锚定的 'node_modules' 会连 .next/node_modules 一起排除——
# 那是 Turbopack 给 serverExternalPackages 原生模块建的软链目录（better-sqlite3-<hash>），
# 缺了它 next start 全部 DB 页面 500（2026-09-15 实测踩坑）。
# .next/dev 与 .next/cache 是构建机本地缓存（dev 残留/增量缓存），不传输。
# deploy/.env.production 也不随 deploy/ 目录上送：secrets 只经 step 4 单独 scp
# 落远端 /opt/koalagrow/.env 一份，服务器上不存第二份。
rsync -az --delete \
  --exclude='/node_modules' --exclude='/data' --exclude='/.env' \
  --exclude='/deploy/.env.production' \
  --exclude='.next/dev' --exclude='.next/cache' \
  ./.next ./src ./public ./drizzle ./scripts ./package.json ./package-lock.json \
  ./next.config.ts ./tsconfig.json ./deploy \
  "${REMOTE}:${REMOTE_ROOT}/"

echo "==> [4/6] 生产环境变量..."
scp -o ConnectTimeout=90 deploy/.env.production "${REMOTE}:${REMOTE_ROOT}/.env"

echo "==> [5/6] 远端装生产依赖 + pm2 重启（koalagrow 专用 Node22）..."
ssh $SSH_OPTS "$REMOTE" bash -s <<EOF
set -euo pipefail
cd ${REMOTE_ROOT}
# koalagrow 运行时用独立 Node 22（/opt/node-v22，纯新增文件）：
# better-sqlite3 v13 预编译二进制在 Node 20 上 new Database() 段错误（上游 #1514，
# 需 Node>=22.14），但绝不升级系统 Node（共存服务器零接触红线）——仅本应用换解释器。
if [ ! -x /opt/node-v22/bin/node ]; then
  cd /opt && curl -fsSL -o node22.tar.xz https://npmmirror.com/mirrors/node/v22.14.0/node-v22.14.0-linux-x64.tar.xz \\
    && tar -xJf node22.tar.xz && mv node-v22.14.0-linux-x64 node-v22 && rm node22.tar.xz
  cd ${REMOTE_ROOT}
fi
NODE22=/opt/node-v22/bin/node
# .next 在 Mac 构建，内嵌的构建机绝对路径改写为服务器路径（next start 读 required-server-files）
sed -i "s|${LOCAL_ROOT}|${REMOTE_ROOT}|g" .next/required-server-files.json .next/required-server-files.js 2>/dev/null || true
# 阿里云服务器直连 nodejs.org 会超时——node-gyp 编译 better-sqlite3 需要的 Node 头文件走 npmmirror 镜像
export npm_config_disturl=https://npmmirror.com/mirrors/node/
npm install --omit=dev
# 重建 pm2 条目以切换解释器（restart --update-env 不会换 interpreter）
pm2 delete ${APP} >/dev/null 2>&1 || true
TZ=Asia/Shanghai pm2 start node_modules/next/dist/bin/next --name ${APP} --interpreter \${NODE22} -- start -p ${PORT}
pm2 save
EOF

echo "==> [6/6] nginx 站点 + 备份 cron（不动其他应用配置）..."
ssh $SSH_OPTS "$REMOTE" bash -s <<EOF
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

echo "部署完成：https://${DOMAIN}/"
