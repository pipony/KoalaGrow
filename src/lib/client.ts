/** api() 抛出的错误携带 HTTP 状态码，调用方可按 409 等状态分支处理 */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api(path: string, init?: RequestInit): Promise<unknown> {
  const headers = { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) };
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(d.error ?? `请求失败 (${res.status})`, res.status);
  }
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}
