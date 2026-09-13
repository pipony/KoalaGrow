import { ZodError } from "zod";

export class NotFoundError extends Error {
  constructor(msg = "资源不存在") {
    super(msg);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends Error {
  constructor(msg = "数据已被其他端修改，请刷新后重试") {
    super(msg);
    this.name = "ConflictError";
  }
}

/** route handler 统一错误出口 */
export function apiError(e: unknown): { body: { error: string }; status: number } {
  if (e instanceof NotFoundError) return { body: { error: e.message }, status: 404 };
  if (e instanceof ConflictError) return { body: { error: e.message }, status: 409 };
  if (e instanceof ZodError) {
    return { body: { error: e.issues[0]?.message ?? "参数错误" }, status: 400 };
  }
  // req.json() 对 malformed body 抛 SyntaxError，应回 400 而非 500
  if (e instanceof SyntaxError) return { body: { error: "请求体不是合法 JSON" }, status: 400 };
  console.error(e);
  return { body: { error: "服务器内部错误" }, status: 500 };
}
