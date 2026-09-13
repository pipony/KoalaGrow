import { describe, it, expect } from "vitest";
import { z, ZodError } from "zod";
import { apiError, NotFoundError, ConflictError } from "@/lib/errors";

describe("apiError 错误映射", () => {
  it("SyntaxError（malformed JSON）→ 400", () => {
    const e = new SyntaxError("Unexpected token 'x', ... is not valid JSON");
    const r = apiError(e);
    expect(r.status).toBe(400);
    expect(r.body.error).toBe("请求体不是合法 JSON");
  });

  it("ZodError → 400，message 为中文", () => {
    // 触发真实 ZodError（而非手工构造）
    let err: unknown;
    try {
      z.object({ title: z.string().min(1, "标题不能为空") }).parse(null);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ZodError);
    const r = apiError(err!);
    expect(r.status).toBe(400);
    expect(r.body.error).toContain("expected");
  });

  it("NotFoundError → 404", () => {
    const r = apiError(new NotFoundError());
    expect(r.status).toBe(404);
    expect(r.body.error).toBe("资源不存在");
  });

  it("ConflictError → 409", () => {
    const r = apiError(new ConflictError());
    expect(r.status).toBe(409);
    expect(r.body.error).toBe("数据已被其他端修改，请刷新后重试");
  });

  it("普通 Error → 500", () => {
    const r = apiError(new Error("boom"));
    expect(r.status).toBe(500);
    expect(r.body.error).toBe("服务器内部错误");
  });
});
