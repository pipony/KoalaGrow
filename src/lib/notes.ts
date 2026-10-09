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
