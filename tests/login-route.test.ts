import { describe, it, expect, beforeAll } from "vitest";
import bcrypt from "bcryptjs";
import { POST } from "@/app/api/auth/login/route";

beforeAll(() => {
  process.env.APP_PASSWORD_HASH = bcrypt.hashSync("right-password", 4);
  process.env.SESSION_SECRET = "unit-test-secret-unit-test-secret-32";
});

function req(password: string, ip = "9.9.9.9") {
  return new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ password }),
  }) as unknown as Parameters<typeof POST>[0];
}

describe("POST /api/auth/login", () => {
  it("正确密码返回 200 并设置会话 cookie", async () => {
    const res = await POST(req("right-password", "1.1.1.1"));
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().some((c) => c.startsWith("koala_session="))).toBe(true);
  });

  it("错误密码返回 401", async () => {
    const res = await POST(req("wrong-password", "2.2.2.2"));
    expect(res.status).toBe(401);
  });

  it("参数缺失返回 400", async () => {
    const res = await POST(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "3.3.3.3" },
        body: JSON.stringify({}),
      }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(400);
  });
});
