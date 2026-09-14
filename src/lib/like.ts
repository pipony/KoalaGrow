/** LIKE 元字符转义（配合 ESCAPE '\' 子句，顺手关掉阶段1 deferred 的通配符问题） */
export function escapeLike(q: string): string {
  return q.replace(/[\\%_]/g, (m) => `\\${m}`);
}
