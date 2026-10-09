/** 学习笔记分段：按空行拆成独立"格子"（段内单换行保留，支持 Markdown 多行块） */

export type NoteSegment = string;

/** 拆段：连续空行视为一个分隔，段首尾空白裁剪，空段丢弃 */
export function splitNotes(raw: string): NoteSegment[] {
  return raw
    .split(/\n[ \t]*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 与 splitNotes 互为往返：空行连接，空段跳过 */
export function joinNotes(segments: NoteSegment[]): string {
  return segments
    .map((s) => s.trim())
    .filter(Boolean)
    .join("\n\n");
}
