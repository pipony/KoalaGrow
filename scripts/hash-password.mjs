import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const pwd = process.argv[2];
if (!pwd) {
  console.error("用法: node scripts/hash-password.mjs <密码>");
  process.exit(1);
}
console.log("APP_PASSWORD_HASH=" + (await bcrypt.hash(pwd, 10)));
console.log("SESSION_SECRET=" + crypto.randomBytes(32).toString("hex"));
