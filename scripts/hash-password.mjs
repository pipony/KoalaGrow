import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const pwd = process.argv[2];
if (!pwd) {
  console.error("用法: node scripts/hash-password.mjs <密码>");
  process.exit(1);
}
// bcrypt 哈希形如 $2b$10$…：@next/env 的 dotenv-expand 会把 $xxx 当变量引用展开损坏值，
// 单/双引号均无法保护，只有 \$ 转义可原样保留（SESSION_SECRET 是 hex，无需转义）
const hash = (await bcrypt.hash(pwd, 10)).replaceAll("$", "\\$");
console.log("APP_PASSWORD_HASH=" + hash);
console.log("SESSION_SECRET=" + crypto.randomBytes(32).toString("hex"));
