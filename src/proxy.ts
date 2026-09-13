import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

// 与 @/lib/auth 的 sessionCookieName 保持一致（middleware/proxy 不引 bcryptjs）
const SESSION_COOKIE = "koala_session";

async function isValid(token: string | undefined, secret: string): Promise<boolean> {
  if (!token || !secret) return false;
  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

export async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname === "/login") return NextResponse.next();
  if (await isValid(req.cookies.get(SESSION_COOKIE)?.value, process.env.SESSION_SECRET ?? "")) {
    return NextResponse.next();
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  // 只豁免 api/auth/login（登录接口本身必须可达）；其余 /api 路径照常拦截
  matcher: ["/((?!api/auth/login|_next/static|_next/image|favicon.ico).*)"],
};
