/** 学习笔记分段：格子间用独占一行的隐藏标记分隔（markdown 渲染不可见），
 *  与"段内空行"显式区分——历史内容不含标记即整体为一格，只有发送过的段才有边界 */

export type NoteSegment = string;

export const SEGMENT_MARKER = "<!--koala-seg-->";

/** 拆段：按标记切分，两侧空白裁剪，空段丢弃（连续标记/首尾标记都安全） */
export function splitNotes(raw: string): NoteSegment[] {
  return raw
    .split(SEGMENT_MARKER)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 与 splitNotes 互为往返：标记独占一行（前后空行）连接，空段跳过 */
export function joinNotes(segments: NoteSegment[]): string {
  return segments
    .map((s) => s.trim())
    .filter(Boolean)
    .join(`\n\n${SEGMENT_MARKER}\n\n`);
}

/** 笔记格子分页大小（NotesEditor 列表每页展示的段数） */
export const NOTES_PAGE_SIZE = 5;

/** 分页：格子按发送顺序每 size 段一页；页码越界回收到最后一页，空列表固定第 0 页 */
export function paginateNotes(
  segments: NoteSegment[],
  page: number,
  size = NOTES_PAGE_SIZE,
): { items: NoteSegment[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(segments.length / size));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  return { items: segments.slice(safePage * size, safePage * size + size), page: safePage, totalPages };
}

/** 页码按钮序列（0 基）：总页数 ≤9 全展示；否则收拢为「首页 … 当前±1 … 末页」，"…" 为省略占位 */
export function pageList(totalPages: number, current: number): (number | "…")[] {
  if (totalPages <= 9) return Array.from({ length: totalPages }, (_, i) => i);
  const pages = [...new Set([0, totalPages - 1, current - 1, current, current + 1])]
    .filter((p) => p >= 0 && p < totalPages)
    .sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  let prev = -1; // 首个页码（0）与 -1 相邻，天然不会带出前置省略号
  for (const p of pages) {
    if (p - prev > 1) out.push("…"); // 不连续处补省略号
    out.push(p);
    prev = p;
  }
  return out;
}
