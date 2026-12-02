import { describe, it, expect } from "vitest";
import { splitQuestions, joinQuestions, toggleResolved, allQuestionsMarkdown, RESOLVED_PREFIX } from "@/lib/questions";

describe("splitQuestions", () => {
  it("按行拆分、去空行，保留原文", () => {
    expect(splitQuestions("a\n\n  b  \n\nc")).toEqual([
      { text: "a", resolved: false },
      { text: "b", resolved: false },
      { text: "c", resolved: false },
    ]);
  });

  it("识别 [x] 前缀为已解决，并剥掉前缀", () => {
    expect(splitQuestions(`${RESOLVED_PREFIX}done\nopen`)).toEqual([
      { text: "done", resolved: true },
      { text: "open", resolved: false },
    ]);
  });

  it("空串得到空数组", () => {
    expect(splitQuestions("")).toEqual([]);
  });
});

describe("joinQuestions", () => {
  it("与 splitQuestions 互为往返（含已解决标记）", () => {
    const raw = `a\n${RESOLVED_PREFIX}b\nc`;
    expect(joinQuestions(splitQuestions(raw))).toBe(raw);
  });

  it("已解决行写入 [x] 前缀", () => {
    expect(
      joinQuestions([
        { text: "a", resolved: false },
        { text: "b", resolved: true },
      ]),
    ).toBe(`a\n${RESOLVED_PREFIX}b`);
  });
});

describe("toggleResolved", () => {
  it("把未解决行标记为已解决", () => {
    expect(toggleResolved("a\nb", 1)).toBe(`a\n${RESOLVED_PREFIX}b`);
  });

  it("把已解决行恢复为未解决", () => {
    expect(toggleResolved(`${RESOLVED_PREFIX}a\nb`, 0)).toBe("a\nb");
  });

  it("越界索引原样返回", () => {
    expect(toggleResolved("a\nb", 5)).toBe("a\nb");
  });
});

describe("allQuestionsMarkdown", () => {
  it("首行为「请解答以下问题」请求语（不再是 # 待解决问题）", () => {
    const md = allQuestionsMarkdown([{ title: "t", questions: "q" }]);
    expect(md.split("\n")[0]).toBe("请解答以下问题");
    expect(md).not.toContain("# 待解决问题");
  });

  it("同一任务多条问题按 1. 2. 3. 分点", () => {
    const md = allQuestionsMarkdown([{ title: "MySQL", questions: "gap lock 是什么\n为什么需要 MVCC" }]);
    expect(md).toContain("## MySQL");
    expect(md).toContain("1. gap lock 是什么");
    expect(md).toContain("2. 为什么需要 MVCC");
  });

  it("单条问题保持原样不加序号", () => {
    const md = allQuestionsMarkdown([{ title: "t", questions: "只有一个问题" }]);
    expect(md).toContain("只有一个问题");
    expect(md).not.toContain("1. 只有一个问题");
  });

  it("多任务逐节输出，序号每节重新从 1 开始", () => {
    const md = allQuestionsMarkdown([
      { title: "A", questions: "a1\na2" },
      { title: "B", questions: "b1" },
    ]);
    expect(md.indexOf("## A")).toBeLessThan(md.indexOf("## B"));
    expect(md).toContain("1. a1");
    expect(md).toContain("2. a2");
    expect(md).toContain("## B\n\nb1");
  });

  it("空问题列表只剩请求语", () => {
    expect(allQuestionsMarkdown([])).toBe("请解答以下问题\n");
  });
});
