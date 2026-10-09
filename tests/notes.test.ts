import { describe, it, expect } from "vitest";
import { splitNotes, joinNotes, SEGMENT_MARKER } from "@/lib/notes";

describe("splitNotes", () => {
  it("历史内容（无分隔标记）整体视为同一格：段内空行/单换行原样保留", () => {
    const legacy = "# 标题\n\n第一段\n\n第二段\n单行接上段";
    expect(splitNotes(legacy)).toEqual([legacy]);
  });

  it("按标记拆段：标记独占一行，两侧空行吃掉", () => {
    const raw = `历史块\n\n多行\n\n${SEGMENT_MARKER}\n\n新段`;
    expect(splitNotes(raw)).toEqual(["历史块\n\n多行", "新段"]);
  });

  it("连续多个标记视为一个分隔（防手改数据后出现空段）", () => {
    expect(splitNotes(`a${SEGMENT_MARKER}${SEGMENT_MARKER}b`)).toEqual(["a", "b"]);
  });

  it("空字符串与纯空白返回空数组", () => {
    expect(splitNotes("")).toEqual([]);
    expect(splitNotes("  \n\n \n")).toEqual([]);
  });

  it("段首尾空白被裁剪", () => {
    expect(splitNotes(`\n  a  \n\n${SEGMENT_MARKER}\n\n b `)).toEqual(["a", "b"]);
  });
});

describe("joinNotes", () => {
  it("用标记行连接各段，与 splitNotes 往返一致（段内空行不丢）", () => {
    const segs = ["历史块\n\n含空行", "多行\n段落", "第三段"];
    expect(joinNotes(segs)).toBe(`历史块\n\n含空行\n\n${SEGMENT_MARKER}\n\n多行\n段落\n\n${SEGMENT_MARKER}\n\n第三段`);
    expect(splitNotes(joinNotes(segs))).toEqual(segs);
  });

  it("跳过空段（防手滑存出连续标记）", () => {
    expect(joinNotes(["a", "", "  ", "b"])).toBe(`a\n\n${SEGMENT_MARKER}\n\nb`);
  });
});
