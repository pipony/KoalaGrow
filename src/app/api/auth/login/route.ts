import { NextRequest, NextResponse } from "next/server";
import {
  verifyPassword,
  signSession,
  sessionCookieName,
  sessionCookieMaxAge,
  LoginRateLimiter,
} from "@/lib/auth";

const limiter = new LoginRateLimiter();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limiter.isBlocked(ip)) {
    return NextResponse.json({ error: "尝试次数过多，请 15 分钟后再试" }, { status: 429 });
  }

  const hash = process.env.APP_PASSWORD_HASH;
  const secret = process.env.SESSION_SECRET;
  const body = await req.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : null;

  if (!password) {
    return NextResponse.json({ error: "缺少密码参数" }, { status: 400 });
  }

  if (!hash || !secret || !(await verifyPassword(password, hash))) {
    limiter.recordFail(ip);
    return NextResponse.json({ error: "密码错误" }, { status: 401 });
  }

  limiter.reset(ip);
  const token = await signSession(secret);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    maxAge: sessionCookieMaxAge,
    path: "/",
  });
  return res;
}
