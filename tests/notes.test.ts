import { describe, it, expect } from "vitest";
import { splitNotes, joinNotes, paginateNotes, pageList, SEGMENT_MARKER, NOTES_PAGE_SIZE } from "@/lib/notes";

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

describe("paginateNotes", () => {
  it("按页大小切片，返回安全页码与总页数", () => {
    const segs = Array.from({ length: NOTES_PAGE_SIZE * 2 + 3 }, (_, i) => `s${i}`);
    const p0 = paginateNotes(segs, 0);
    expect(p0).toMatchObject({ page: 0, totalPages: 3 });
    expect(p0.items).toHaveLength(NOTES_PAGE_SIZE);
    expect(p0.items[0]).toBe("s0");
    const p2 = paginateNotes(segs, 2);
    expect(p2.items).toHaveLength(3); // 末页余 3 段
    expect(p2.items[0]).toBe(`s${NOTES_PAGE_SIZE * 2}`);
  });

  it("页码越界回收到最后一页（删除末页唯一段后不出空页）", () => {
    const segs = Array.from({ length: NOTES_PAGE_SIZE + 1 }, (_, i) => `s${i}`);
    const p = paginateNotes(segs.slice(0, -1), 1); // 删掉第 2 页唯一一段
    expect(p.page).toBe(0);
    expect(p.totalPages).toBe(1);
  });

  it("负数页码钳到第 0 页；空列表固定第 0 页共 1 页", () => {
    expect(paginateNotes(["a", "b"], -3).page).toBe(0);
    const empty = paginateNotes([], 5);
    expect(empty).toMatchObject({ page: 0, totalPages: 1, items: [] });
  });

  it("超大页码（跟随最后一页用）也能钳回", () => {
    const p = paginateNotes(["a", "b", "c"], Number.MAX_SAFE_INTEGER, 2);
    expect(p).toMatchObject({ page: 1, totalPages: 2 });
    expect(p.items).toEqual(["c"]);
  });

  it("默认页大小为 5 段/页", () => {
    expect(NOTES_PAGE_SIZE).toBe(5);
    expect(paginateNotes(["1", "2", "3", "4", "5", "6"], 0).items).toHaveLength(5);
    expect(paginateNotes(["1", "2", "3", "4", "5", "6"], 1).items).toEqual(["6"]);
  });
});

describe("pageList", () => {
  it("总页数 ≤9 时全部展示，无省略号", () => {
    expect(pageList(1, 0)).toEqual([0]);
    expect(pageList(9, 4)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("总页数 >9 时收拢为「首页 … 当前±1 … 末页」", () => {
    expect(pageList(12, 5)).toEqual([0, "…", 4, 5, 6, "…", 11]);
  });

  it("当前页在头部/尾部时窗口贴边，不产生多余省略号", () => {
    expect(pageList(12, 0)).toEqual([0, 1, "…", 11]);
    expect(pageList(12, 1)).toEqual([0, 1, 2, "…", 11]);
    expect(pageList(12, 11)).toEqual([0, "…", 10, 11]);
    expect(pageList(12, 10)).toEqual([0, "…", 9, 10, 11]);
  });

  it("总页数恰为 10 时窗口含首页+当前±1，省略号只出现该出现的一侧", () => {
    expect(pageList(10, 4)).toEqual([0, "…", 3, 4, 5, "…", 9]);
    expect(pageList(10, 0)).toEqual([0, 1, "…", 9]);
  });

  it("current 越界不会产生非法页码（越界窗口值被过滤）", () => {
    expect(pageList(12, 99)).toEqual([0, "…", 11]);
    expect(pageList(12, -1)).toEqual([0, "…", 11]);
  });
});
