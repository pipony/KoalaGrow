import { describe, it, expect, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "@/db";
import { createTask } from "@/lib/services/tasks";
import { createEvent } from "@/lib/services/events";
import { heatmapDays, activityLevel } from "@/lib/services/heatmap";

let db: Db;
beforeEach(() => {
  db = createDb(join(tmpdir(), `koala-test-${randomUUID()}.db`));
});

describe("heatmapDays", () => {
  it("区间每天连续填充，无数据补零；聚合分钟/事件数/memo数", () => {
    const t = createTask(db, { title: "t" });
    createEvent(db, t.id, { eventDate: "2026-09-10", durationMin: 45, memo: "a" });
    createEvent(db, t.id, { eventDate: "2026-09-10", memo: "b" }); // 纯 memo
    createEvent(db, t.id, { eventDate: "2026-09-11", durationMin: 20 });
    const days = heatmapDays(db, "2026-09-14", 1); // 一周：09-08..09-14
    expect(days).toHaveLength(7);
    expect(days[0].date).toBe("2026-09-08");
    expect(days[6].date).toBe("2026-09-14");
    const d10 = days.find((d) => d.date === "2026-09-10")!;
    expect(d10.minutes).toBe(45);
    expect(d10.eventCount).toBe(2);
    expect(d10.memoCount).toBe(2);
    const d14 = days.find((d) => d.date === "2026-09-14")!;
    expect(d14.eventCount).toBe(0);
    // 区间外不聚合
    expect(days.every((d) => d.date <= "2026-09-14")).toBe(true);
  });
});

describe("activityLevel", () => {
  const mk = (minutes: number, eventCount = 1) => ({ date: "2026-09-10", minutes, eventCount, memoCount: 0 });
  it("阈值边界：0/15→1档，16/30→2档，31/60→3档，61+→4档；无事件→0档", () => {
    expect(activityLevel({ ...mk(0, 0) })).toBe(0);
    expect(activityLevel(mk(0))).toBe(1);      // 纯 memo 日=1档
    expect(activityLevel(mk(15))).toBe(1);
    expect(activityLevel(mk(16))).toBe(2);
    expect(activityLevel(mk(30))).toBe(2);
    expect(activityLevel(mk(31))).toBe(3);
    expect(activityLevel(mk(60))).toBe(3);
    expect(activityLevel(mk(61))).toBe(4);
  });
});
