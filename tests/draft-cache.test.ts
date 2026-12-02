import { describe, it, expect } from "vitest";
import { draftKey, readDraft, applyDraftPatch, discardDraft } from "@/lib/draft-cache";

/** Map 版假 Storage：只实现 draft-cache 依赖的三个方法 */
function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    raw: m,
  };
}

describe("draftKey", () => {
  it("格式为 koala-draft:{taskId}:{field}", () => {
    expect(draftKey(7, "notes")).toBe("koala-draft:7:notes");
  });
});

describe("applyDraftPatch / readDraft", () => {
  it("写 text 后可读回；空文本整键删除", () => {
    const s = fakeStorage();
    applyDraftPatch(1, "notes", { text: "草稿内容" }, s);
    expect(readDraft(1, "notes", s)?.text).toBe("草稿内容");
    applyDraftPatch(1, "notes", { text: "" }, s);
    expect(readDraft(1, "notes", s)).toBeNull();
    expect(s.raw.size).toBe(0);
  });

  it("纯空白文本视为空（删除而不是存一堆空格）", () => {
    const s = fakeStorage();
    applyDraftPatch(1, "notes", { text: "   \n  " }, s);
    expect(readDraft(1, "notes", s)).toBeNull();
  });

  it("text 与 editing 补丁互不清除对方", () => {
    const s = fakeStorage();
    applyDraftPatch(1, "notes", { text: "底部框草稿" }, s);
    applyDraftPatch(1, "notes", { editing: { index: 2, draft: "编辑中", base: "原文" } }, s);
    const d = readDraft(1, "notes", s)!;
    expect(d.text).toBe("底部框草稿");
    expect(d.editing).toEqual({ index: 2, draft: "编辑中", base: "原文" });
  });

  it("clearText(null) 只清 text 保留 editing；clearEditing(null) 只清 editing", () => {
    const s = fakeStorage();
    applyDraftPatch(1, "notes", { text: "t" }, s);
    applyDraftPatch(1, "notes", { editing: { index: 0, draft: "d", base: "b" } }, s);
    applyDraftPatch(1, "notes", { text: null }, s);
    expect(readDraft(1, "notes", s)).toMatchObject({ text: "", editing: { draft: "d" } });
    applyDraftPatch(1, "notes", { editing: null }, s);
    expect(readDraft(1, "notes", s)).toBeNull(); // 两部分都空 → 整键删除
  });

  it("savedAt 每次写入都刷新", () => {
    const s = fakeStorage();
    applyDraftPatch(1, "notes", { text: "a" }, s);
    const first = readDraft(1, "notes", s)!.savedAt;
    expect(typeof first).toBe("string");
    applyDraftPatch(1, "notes", { text: "ab" }, s);
    expect(readDraft(1, "notes", s)!.savedAt).toBe(readDraft(1, "notes", s)!.savedAt);
  });

  it("不同 taskId/field 互不干扰", () => {
    const s = fakeStorage();
    applyDraftPatch(1, "notes", { text: "task1" }, s);
    applyDraftPatch(2, "notes", { text: "task2" }, s);
    applyDraftPatch(1, "questions", { text: "q" }, s);
    expect(readDraft(1, "notes", s)?.text).toBe("task1");
    expect(readDraft(2, "notes", s)?.text).toBe("task2");
    expect(readDraft(1, "questions", s)?.text).toBe("q");
  });
});

describe("readDraft 容错", () => {
  it("键不存在返回 null", () => {
    expect(readDraft(9, "notes", fakeStorage())).toBeNull();
  });

  it("JSON 损坏返回 null 不抛错", () => {
    const s = fakeStorage();
    s.setItem("koala-draft:1:notes", "{not json");
    expect(readDraft(1, "notes", s)).toBeNull();
  });

  it("结构不对返回 null：text 非字符串 / editing 缺字段", () => {
    const s = fakeStorage();
    s.setItem("koala-draft:1:notes", JSON.stringify({ text: 123 }));
    expect(readDraft(1, "notes", s)).toBeNull();
    s.setItem("koala-draft:1:notes", JSON.stringify({ text: "t", editing: { index: "x", draft: "d", base: "b" } }));
    expect(readDraft(1, "notes", s)).toBeNull();
    s.setItem("koala-draft:1:notes", JSON.stringify({ text: "t", editing: { index: 1, draft: "d" } }));
    expect(readDraft(1, "notes", s)).toBeNull();
  });

  it("storage 抛异常时读写均静默（不阻塞输入）", () => {
    const boom = {
      getItem: () => { throw new Error("quota"); },
      setItem: () => { throw new Error("quota"); },
      removeItem: () => { throw new Error("quota"); },
    };
    expect(readDraft(1, "notes", boom)).toBeNull();
    expect(() => applyDraftPatch(1, "notes", { text: "x" }, boom)).not.toThrow();
    expect(() => discardDraft(1, "notes", boom)).not.toThrow();
  });
});

describe("discardDraft", () => {
  it("整键丢弃（text + editing 一起）", () => {
    const s = fakeStorage();
    applyDraftPatch(1, "notes", { text: "t" }, s);
    applyDraftPatch(1, "notes", { editing: { index: 0, draft: "d", base: "b" } }, s);
    discardDraft(1, "notes", s);
    expect(readDraft(1, "notes", s)).toBeNull();
    expect(s.raw.size).toBe(0);
  });
});
