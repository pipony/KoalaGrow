import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  // 构建已只在开发机发生（deploy.sh 本地构建 + rsync 产物），此选项留作兜底：
  // 若有人在 2核1.6G 生产服务器上跑 next build，静态生成 worker 从默认 4 个压到 1 个
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
