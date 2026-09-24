import { describe, it, expect } from "vitest";
import { splitQuestions, joinQuestions, toggleResolved, RESOLVED_PREFIX } from "@/lib/questions";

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
