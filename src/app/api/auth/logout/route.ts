import { NextResponse } from "next/server";
import { sessionCookieName } from "@/lib/auth";

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookieName, "", { httpOnly: true, maxAge: 0, path: "/" });
  return res;
}
