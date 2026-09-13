import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";

export const sessionCookieName = "koala_session";
export const sessionCookieMaxAge = 60 * 60 * 24 * 30; // 30 天（秒）

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export async function signSession(secret: string): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({ sub: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key);
}

export async function verifySession(token: string, secret: string): Promise<boolean> {
  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

/** 登录失败限速：每 IP 在窗口期内最多 maxFails 次失败 */
export class LoginRateLimiter {
  private fails = new Map<string, number[]>();

  constructor(private windowMs = 15 * 60_000, private maxFails = 5) {}

  private window(ip: string, now: number): number[] {
    const w = (this.fails.get(ip) ?? []).filter((t) => now - t < this.windowMs);
    this.fails.set(ip, w);
    return w;
  }

  isBlocked(ip: string, now = Date.now()): boolean {
    return this.window(ip, now).length >= this.maxFails;
  }

  recordFail(ip: string, now = Date.now()): void {
    this.window(ip, now).push(now);
  }

  reset(ip: string): void {
    this.fails.delete(ip);
  }
}
