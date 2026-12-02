import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  tasks,
  subtasks,
  resources,
  learningEvents,
  type Task,
  type Subtask,
  type Resource,
  type LearningEvent,
} from "@/db/schema";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { escapeLike } from "@/lib/like";

export type TaskWithStats = Task & {
  days: number;
  totalMinutes: number;
  lastEventDate: string | null;
};

export function listTasks(
  db: Db,
  filters: { status?: string; category?: string; tag?: string } = {},
): TaskWithStats[] {
  const conds = [];
  if (filters.status) conds.push(eq(tasks.status, filters.status));
  if (filters.category) conds.push(eq(tasks.category, filters.category));
  // tag 走 LIKE 匹配 JSON 数组文本，须 escapeLike 转义 %/_/\ 元字符（与 search.ts 统一）
  if (filters.tag) conds.push(sql`${tasks.tags} LIKE ${'%"' + escapeLike(filters.tag) + '"%'} ESCAPE '\\'`);

  const rows = db
    .select()
    .from(tasks)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(tasks.updatedAt))
    .all();

  const stats = db
    .select({
      taskId: learningEvents.taskId,
      days: sql<number>`count(distinct ${learningEvents.eventDate})`,
      totalMinutes: sql<number>`coalesce(sum(${learningEvents.durationMin}), 0)`,
      lastEventDate: sql<string | null>`max(${learningEvents.eventDate})`,
    })
    .from(learningEvents)
    .groupBy(learningEvents.taskId)
    .all();
  const byTask = new Map(stats.map((s) => [s.taskId, s]));

  return rows.map((r) => {
    const s = byTask.get(r.id);
    return {
      ...r,
      days: Number(s?.days ?? 0),
      totalMinutes: Number(s?.totalMinutes ?? 0),
      lastEventDate: s?.lastEventDate ?? null,
    };
  });
}

export function getTaskDetail(
  db: Db,
  id: number,
): { task: Task; subtasks: Subtask[]; resources: Resource[]; events: LearningEvent[]; days: number } {
  const [task] = db.select().from(tasks).where(eq(tasks.id, id)).all();
  if (!task) throw new NotFoundError("任务不存在");
  const subs = db.select().from(subtasks).where(eq(subtasks.taskId, id)).orderBy(subtasks.sortOrder, subtasks.id).all();
  const res = db.select().from(resources).where(eq(resources.taskId, id)).orderBy(resources.sortOrder, resources.id).all();
  const evts = db
    .select()
    .from(learningEvents)
    .where(eq(learningEvents.taskId, id))
    .orderBy(desc(learningEvents.eventDate), desc(learningEvents.id))
    .all();
  const days = new Set(evts.map((e) => e.eventDate)).size;
  return { task, subtasks: subs, resources: res, events: evts, days };
}

export function createTask(db: Db, input: { title: string; category?: string; tags?: string[]; status?: string }): Task {
  const now = new Date().toISOString();
  const [row] = db
    .insert(tasks)
    .values({
      title: input.title,
      category: input.category ?? "",
      tags: JSON.stringify(input.tags ?? []),
      status: input.status ?? "inbox",
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .all();
  return row;
}

export function updateTask(
  db: Db,
  id: number,
  patch: {
    title?: string;
    category?: string;
    tags?: string[];
    status?: string;
    progress?: number;
    notes?: string;
    questions?: string;
    updatedAt: string;
  },
): Task {
  const [existing] = db.select().from(tasks).where(eq(tasks.id, id)).all();
  if (!existing) throw new NotFoundError("任务不存在");
  if (existing.updatedAt !== patch.updatedAt) throw new ConflictError();

  const now = new Date().toISOString();
  const values: Partial<Task> = { updatedAt: now };
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.category !== undefined) values.category = patch.category;
  if (patch.tags !== undefined) values.tags = JSON.stringify(patch.tags);
  if (patch.progress !== undefined) values.progress = patch.progress;
  if (patch.notes !== undefined) values.notes = patch.notes;
  if (patch.questions !== undefined) values.questions = patch.questions;

  if (patch.status !== undefined && patch.status !== existing.status) {
    values.status = patch.status;
    if (patch.status === "in_progress" && !existing.startedAt) values.startedAt = now;
    if (patch.status === "completed") values.completedAt = now;
    else values.completedAt = null;
  }

  const [row] = db.update(tasks).set(values).where(eq(tasks.id, id)).returning().all();
  return row;
}

export function deleteTask(db: Db, id: number): void {
  const [row] = db.delete(tasks).where(eq(tasks.id, id)).returning().all();
  if (!row) throw new NotFoundError("任务不存在");
}

/** 星标开关：不走乐观锁、不推动 updatedAt（避免打断打开中的编辑器草稿/引起池内排序跳动） */
export function setTaskStarred(db: Db, id: number, starred: boolean): Task {
  const [row] = db
    .update(tasks)
    .set({ starred: starred ? 1 : 0 })
    .where(eq(tasks.id, id))
    .returning()
    .all();
  if (!row) throw new NotFoundError("任务不存在");
  return row;
}

/** 学习池默认排序：状态优先（进行中 → 待归档 → 计划 → 收集箱 → 暂停 → 已完成），
 *  同状态内 updatedAt 新在前（listTasks 已按 updatedAt 倒序，就地稳定排序保持该次序） */
export const POOL_STATUS_ORDER = [
  "in_progress",
  "pending_archiving",
  "planned",
  "inbox",
  "paused",
  "completed",
] as const;

export function sortTasksForPool<T extends { status: string; updatedAt: string }>(rows: T[]): T[] {
  const order = POOL_STATUS_ORDER as readonly string[];
  const rank = (s: string) => {
    const i = order.indexOf(s);
    return i === -1 ? order.length : i; // 未知状态垫底，不至于丢
  };
  return rows.sort((a, b) => rank(a.status) - rank(b.status) || b.updatedAt.localeCompare(a.updatedAt));
}
