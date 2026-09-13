import { describe, it, expect } from "vitest";
import bcrypt from "bcryptjs";
import {
  verifyPassword,
  signSession,
  verifySession,
  LoginRateLimiter,
} from "@/lib/auth";

const SECRET = "test-secret-test-secret-test-secret-1234";

describe("verifyPassword", () => {
  it("正确/错误密码", async () => {
    const hash = bcrypt.hashSync("right-password", 4);
    expect(await verifyPassword("right-password", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });
});

describe("session JWT", () => {
  it("签发后可验证通过", async () => {
    const token = await signSession(SECRET);
    expect(await verifySession(token, SECRET)).toBe(true);
  });
  it("篡改的 token 验证失败", async () => {
    const token = await signSession(SECRET);
    expect(await verifySession(token + "x", SECRET)).toBe(false);
  });
  it("换密钥验证失败", async () => {
    const token = await signSession(SECRET);
    expect(await verifySession(token, "another-secret-another-secret-1234")).toBe(false);
  });
});

describe("LoginRateLimiter", () => {
  it("窗口内 5 次失败后被封锁", () => {
    const limiter = new LoginRateLimiter();
    const ip = "1.2.3.4";
    for (let i = 0; i < 5; i++) {
      expect(limiter.isBlocked(ip)).toBe(false);
      limiter.recordFail(ip);
    }
    expect(limiter.isBlocked(ip)).toBe(true);
  });
  it("成功登录后 reset 解除封锁", () => {
    const limiter = new LoginRateLimiter();
    const ip = "5.6.7.8";
    for (let i = 0; i < 5; i++) limiter.recordFail(ip);
    limiter.reset(ip);
    expect(limiter.isBlocked(ip)).toBe(false);
  });
  it("窗口外的旧失败不计入", () => {
    const limiter = new LoginRateLimiter();
    const ip = "9.9.9.9";
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) limiter.recordFail(ip, t0);
    // 16 分钟后（窗口 15 分钟）
    expect(limiter.isBlocked(ip, t0 + 16 * 60_000)).toBe(false);
  });
});
