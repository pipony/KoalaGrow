import { describe, it, expect } from "vitest";
import { taskToMarkdown, taskToJson } from "@/lib/copy";
import type { TaskDetailData } from "@/lib/copy";

const NOW = "2026-09-13T10:00:00.000Z";

function makeData(overrides: Partial<TaskDetailData["task"]> = {}, withChildren = true): TaskDetailData {
  return {
    task: {
      id: 1, title: "MySQL InnoDB", category: "数据库", tags: '["mysql","db"]',
      status: "in_progress", progress: 70, starred: 0,
      notes: "## 索引\n- B+树", questions: "为什么 RR 下有 gap lock？",
      createdAt: NOW, startedAt: NOW, completedAt: null, updatedAt: NOW,
      ...overrides,
    },
    subtasks: withChildren
      ? [{ id: 11, taskId: 1, title: "Buffer Pool", done: 1, notes: "看完了", sortOrder: 0 },
         { id: 12, taskId: 1, title: "LRU", done: 0, notes: "", sortOrder: 1 }]
      : [],
    resources: withChildren
      ? [{ id: 21, taskId: 1, title: "官方文档", url: "https://dev.mysql.com", note: "第14章", sortOrder: 0 }]
      : [],
    events: withChildren
      ? [{ id: 31, taskId: 1, eventDate: "2026-09-10", durationMin: 45, memo: "看了 Buffer Pool", source: "manual", createdAt: NOW },
         { id: 32, taskId: 1, eventDate: "2026-09-12", durationMin: null, memo: "打卡", source: "manual", createdAt: NOW }]
      : [],
  };
}

describe("taskToMarkdown", () => {
  it("完整数据生成 spec §6.5 模板", () => {
    const md = taskToMarkdown(makeData());
    expect(md).toContain("# Learning Task");
    expect(md).toContain("## Topic\nMySQL InnoDB");
    expect(md).toContain("## Progress\n70%");
    expect(md).toContain("## Questions\n为什么 RR 下有 gap lock？");
    expect(md).toContain("## What I learned\n## 索引\n- B+树");
    expect(md).toContain("- [x] Buffer Pool");
    expect(md).toContain("- [ ] LRU");
    expect(md).toContain("笔记: 看完了");
    expect(md).toContain("- [官方文档](https://dev.mysql.com) — 第14章");
    expect(md).toContain("- 2026-09-10 · 45min · 看了 Buffer Pool");
    expect(md).toContain("- 2026-09-12 · 打卡");
    expect(md).toContain("## My current confusion\n为什么 RR 下有 gap lock？");
  });
  it("空子任务/资源/事件/笔记/问题有占位", () => {
    const md = taskToMarkdown(
      makeData({ notes: "", questions: "" }, false),
    );
    expect(md).toContain("## What I learned\n（暂无）");
    expect(md).toContain("（暂无）");
    expect(md).toContain("## Subtasks\n（暂无）");
    expect(md).toContain("## Resources\n（暂无）");
    expect(md).toContain("## Learning History\n（暂无）");
  });
});

describe("taskToJson", () => {
  it("tags 解析回数组，包含子任务/资源/事件", () => {
    const parsed = JSON.parse(taskToJson(makeData()));
    expect(parsed.title).toBe("MySQL InnoDB");
    expect(parsed.tags).toEqual(["mysql", "db"]);
    expect(parsed.subtasks).toHaveLength(2);
    expect(parsed.resources).toHaveLength(1);
    expect(parsed.events).toHaveLength(2);
  });
});
