# KoalaGrow 部署 Runbook（阿里云 ECS + nginx + pm2）

本 runbook 把一台裸阿里云 ECS 带到 KoalaGrow 的 HTTPS 在线状态。`deploy/deploy.sh`
负责**可重复**的日常部署；下面第 0–1 节是**一次性**准备。KoalaGrow 是 Next.js
单体（无独立后端），由 pm2 跑在服务器本地 3200 端口，nginx 全站反代并终结 TLS。

> PWA 安装（加主屏）要求 HTTPS，Let's Encrypt 一步不可省。

---

## 0. 前置

- 本机能 `ssh root@<服务器IP>` **免密登录**（`ssh-copy-id root@<服务器IP>`）。
- DNS 控制台加 **A 记录**：`<域名> → <服务器IP>`。
  生效自检：`dig +short <域名>` 返回该 IP 后再进第 1 节
  （certbot 要校验 DNS 可达）。
- 本机创建 `deploy/remote.conf`（**gitignored，仓库不放服务器地址/域名**，
  `deploy.sh` 与 `scripts/pull-backups.sh` 都读它）：

  ```bash
  cat > deploy/remote.conf <<'EOF'
  REMOTE=root@<服务器IP>
  DOMAIN=<域名>
  EOF
  ```

- 本机装好 Node 18+ / npm，仓库已 `npm install`。

## 1. 一次性设置

### 1a. 服务器基础软件

> ⚠️ 本服务器已运行其他应用（betterwe）。已有 nginx/Node/pm2 的组件**【跳过对应安装】**，绝不重装或升级系统 Node/npm/pm2——只允许"缺什么补什么"（如仅 sqlite3）。

```bash
ssh root@<服务器IP>
apt update
apt install -y nginx certbot python3-certbot-nginx sqlite3   # 已装的项（nginx/certbot）从列表划去，只装缺的
node -v    # 已 ≥20 则跳过。仅当服务器完全无 Node 时才装（改动系统全局，需人工确认）：
#   curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt install -y nodejs
command -v pm2 || npm install -g pm2    # 已有 pm2 则跳过
mkdir -p /opt/koalagrow/data
```

`sqlite3` 供每日备份脚本（`server-backup.sh` 的 `.backup` 一致性快照）使用。

### 1b. 签发 HTTPS 证书（先于首次部署）

```bash
certbot certonly --nginx -d <域名>
```

用 `certonly`：只签证书、**不改任何站点配置**，也不依赖我们的 nginx.conf
（此时它还没部署上去）。证书落在
`/etc/letsencrypt/live/<域名>/`，与 `deploy/nginx.conf.template`
渲染产物（`deploy/nginx.conf`，由 `deploy.sh` 生成、gitignored）里的路径一致；
自动续期交给 certbot 自带的 systemd timer。

### 1c. 生成 deploy/.env.production（本机）

```bash
node scripts/hash-password.mjs "生产密码" >> deploy/.env.production
echo "KOALA_DB_PATH=/opt/koalagrow/data/koala.db" >> deploy/.env.production
cat deploy/.env.production   # 自检：三行齐全
```

- 脚本一次输出 `APP_PASSWORD_HASH`（bcrypt 的 `$` 已按 @next/env 口径转义，
  **勿手改**）和随机 `SESSION_SECRET`（hex）。想换 secret 就用
  `openssl rand -hex 32` 重新生成一个替换。
- 该文件已 gitignore，模板见 `deploy/.env.production.example`。

## 2. 日常部署

```bash
./deploy/deploy.sh
```

幂等，重复执行安全。六步：

1. 本地校验 `deploy/.env.production` 存在；
2. **本机构建** `npm run build`（构建只发生在开发机上）；
3. `rsync --delete` 同步产物与运行所需文件（`.next/ src/ public/ drizzle/
   scripts/ deploy/` 及配置）到 `/opt/koalagrow` —— 排除项（`data/`、`.env`、
   `node_modules/`、`.next/dev`、`.next/cache`）同时受删除保护，**不会清掉服务器数据**；
4. `scp` 生产环境变量为远端 `/opt/koalagrow/.env`；
5. 远端**只装生产依赖** `npm install --omit=dev`（含 better-sqlite3 的 Linux
   原生编译，已实测不伤共存应用），`TZ=Asia/Shanghai` 下 pm2 在 **3200** 端口
   `restart --update-env`（首次则 `start`），并 `pm2 save`；
6. 安装 nginx 站点（`sites-available/koalagrow` + 软链），`nginx -t` 通过才
   `reload`；最后挂每日 03:17 备份 cron。

数据库建表/迁移在应用启动时由 drizzle 自动执行（`drizzle/` 随 rsync 同步），
无需手动 migrate。

## 3. 部署后验证清单

- [ ] `https://<域名>/` → 307 跳 `/login`，输入生产密码可进入；
- [ ] `curl -sI https://<域名>/manifest.webmanifest` → `200`；
- [ ] 手机浏览器打开域名 → 分享 → **添加到主屏幕**，考拉图标出现，离线壳可开；
- [ ] 服务器 `pm2 status`：`koalagrow` 与 `betterwe` 两个应用均 **online**；
- [ ] betterwe 域名仍返回 `200`（确认 reload 没碰坏其他站点）。

## 4. 运维

| 任务 | 命令 |
|------|------|
| 看日志（服务器） | `pm2 logs koalagrow` |
| 重启（服务器） | `pm2 restart koalagrow` |
| 状态（服务器） | `pm2 status` |
| 手动备份（服务器） | `/opt/koalagrow/scripts/server-backup.sh` → `/var/backups/koalagrow/`（cron 每日 03:17，留 7 天） |
| 恢复数据库（服务器） | `pm2 stop koalagrow` → `gunzip -c /var/backups/koalagrow/koala-YYYY-MM-DD.db.gz > /opt/koalagrow/data/koala.db` → `rm -f /opt/koalagrow/data/koala.db-wal /opt/koalagrow/data/koala.db-shm`（旧库残留 WAL 会污染恢复库，必做） → `pm2 start koalagrow` |
| 证书续期检查（服务器） | `certbot renew --dry-run` |
| 本机拉取备份 | `scripts/pull-backups.sh`（rsync 到 `~/Backups/KoalaGrow`，留 30 天） |
| 本机每日自动拉取 | launchd，见下 |

> ⚠️ Mac 长时间休眠/合盖或连续未开机超过 7 天会漏拉备份窗口（服务器只保 7 天），
> 开机后手动跑一次 `scripts/pull-backups.sh` 补齐。

launchd 自动拉取（本机，一次性安装；每天 03:40，晚于服务器 03:17 备份）：

```bash
cp deploy/com.koalagrow.pull-backup.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.koalagrow.pull-backup.plist
```

plist 内 `ProgramArguments` 指向主检出 `/Users/huangxindi/ai/KoalaGrow/scripts/pull-backups.sh`；
仓库若挪了位置，改 plist 里这一行后重新 `launchctl unload/load`。

## 5. 注意事项

- **koalagrow 运行时用独立 Node 22**（`/opt/node-v22`，deploy.sh 自动安装）：
  better-sqlite3 v13 预编译二进制在 Node 20 上 `new Database()` 段错误（上游
  [WiseLibs/better-sqlite3#1514](https://github.com/WiseLibs/better-sqlite3/issues/1514)，
  需 Node ≥22.14）。**系统 Node 绝不升级**（共存零接触红线），仅 koalagrow 的
  pm2 条目用 `--interpreter /opt/node-v22/bin/node` 启动，其他应用不受影响。
- **服务器上绝不跑 `next build`（或任何重型编译）**：本机 2核1.6G ECS 与
  betterwe 等应用共存，on-server 构建的内存/CPU 风暴曾两次把整机压入 swap
  死亡螺旋（2026-09-14，V8 堆帽与熔断护栏均拦不住）。构建永远在开发机完成，
  服务器只做 `npm install --omit=dev` + 启动——与 betterwe 的部署模式一致。
- **绝不手改** `/etc/nginx/sites-enabled/`、`sites-available/` 下其他应用的配置；
  本项目只写 `koalagrow` 自己的站点文件，且 `nginx -t` 不过就不 reload。
- 服务器多应用共存约定：**独立端口**（koalagrow=3200）、**独立 pm2 名**
  （`koalagrow`）、**独立站点文件**（`sites-available/koalagrow`），互不触碰。
- `pm2 save` 会把当前全部进程（含 betterwe）写入复活快照——这是期望行为
  （保持现有应用开机自启），不改变任何运行中进程。
- `deploy/.env.production` 永不入库（`.gitignore` 已含）；密码哈希里的 `$`
  转义只认 `scripts/hash-password.mjs` 的输出，手敲必坏。
- SQLite 数据只活在远端 `/opt/koalagrow/data/`，不在 rsync `--delete` 范围；
  恢复/迁移只动 `data/koala.db` 这一个文件。
- 改端口/域名需同步三处：`deploy/deploy.sh` 的 `PORT`、`deploy/nginx.conf.template`
  的 `proxy_pass` 与 `server_name`、`deploy/remote.conf` 的 `DOMAIN`/DNS 记录。

## 6. 部署日志

- **2026-09-15 首次部署成功**（v0.1.0）。域名 <域名>；
  验收全绿：307→/login、密码登录 200、五页面+API 200、manifest/sw.js/
  图标 200、pm2 四应用共存 online、koala.db 自动建表、服务器备份 03:17
  cron + 本机 launchd 03:40 均实测通过。
- 踩坑记录（详见 git log 与 SDD 台账）：
  1. **on-server 构建两次压瘫整机**（turbopack 内存/CPU 风暴，2026-09-14，
     两次控制台强制重启）→ 改本地构建+传产物（betterwe 模式），服务器零编译；
  2. rsync 不锚定的 `--exclude='node_modules'` 误排除 `.next/node_modules`
     软链目录 → 锚定为 `'/node_modules'`；
  3. better-sqlite3 v13 预编译二进制在 Node 20 上段错误（上游 #1514）→
     koalagrow 专用 `/opt/node-v22` 解释器，系统 Node 不动；
  4. 服务器 sshd 偶发 banner 迟钝 → deploy.sh 全部 ssh 加 ConnectTimeout。
