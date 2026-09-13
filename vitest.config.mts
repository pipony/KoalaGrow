import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // 只跑仓库自身的测试：默认 glob 会把 .worktrees/ 里的同名测试一并计入
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
