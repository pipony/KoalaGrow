export async function api(path: string, init?: RequestInit): Promise<unknown> {
  const headers = { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) };
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(d.error ?? `请求失败 (${res.status})`);
  }
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}
