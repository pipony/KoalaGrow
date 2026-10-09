import { describe, it, expect } from "vitest";
import { splitNotes, joinNotes } from "@/lib/notes";

describe("splitNotes", () => {
  it("按空行拆段，段内单换行保留", () => {
    const raw = "第一段第一行\n第一段第二行\n\n第二段";
    expect(splitNotes(raw)).toEqual(["第一段第一行\n第一段第二行", "第二段"]);
  });

  it("连续多个空行视为一个分隔", () => {
    expect(splitNotes("a\n\n\n\nb")).toEqual(["a", "b"]);
  });

  it("空字符串与纯空白返回空数组", () => {
    expect(splitNotes("")).toEqual([]);
    expect(splitNotes("  \n\n \n")).toEqual([]);
  });

  it("段首尾空白被裁剪", () => {
    expect(splitNotes("\n  a  \n\n b ")).toEqual(["a", "b"]);
  });
});

describe("joinNotes", () => {
  it("用空行连接各段，与 splitNotes 往返一致", () => {
    const segs = ["第一段", "多行\n段落", "第三段"];
    expect(joinNotes(segs)).toBe("第一段\n\n多行\n段落\n\n第三段");
    expect(splitNotes(joinNotes(segs))).toEqual(segs);
  });

  it("跳过空段（防手滑存出多余空行）", () => {
    expect(joinNotes(["a", "", "  ", "b"])).toBe("a\n\nb");
  });
});
