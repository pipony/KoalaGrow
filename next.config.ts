import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  // 生产服务器仅 2 核 1.6G 内存：静态生成 worker 从默认 4 个压到 1 个，
  // 防止 next build 多进程叠加把共存服务器压入 swap 死亡螺旋
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
