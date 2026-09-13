import { sql } from "drizzle-orm";
import type { Db } from "@/db";
import { tasks, subtasks, learningEvents } from "@/db/schema";

export type SearchHit = {
  kind: "task" | "subtask" | "memo";
  id: number;
  taskId?: number;
  taskTitle?: string;
  title?: string;
  eventDate?: string;
  snippet: string;
};

/** LIKE 元字符转义（配合 ESCAPE '\' 子句，顺手关掉阶段1 deferred 的通配符问题） */
export function escapeLike(q: string): string {
  return q.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function snippet(text: string, q: string, radius = 30): string {
  const i = text.indexOf(q);
  if (i < 0) return text.slice(0, radius * 2);
  const start = Math.max(0, i - radius);
  const end = Math.min(text.length, i + q.length + radius);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

const hit = (kind: SearchHit["kind"], id: number, snippetText: string, q: string, extra: Partial<SearchHit> = {}): SearchHit =>
  ({ kind, id, snippet: snippet(snippetText, q), ...extra });

export function searchAll(db: Db, q: string, limitPerKind = 20) {
  const query = q.trim();
  if (!query) return { tasks: [] as SearchHit[], subtasks: [] as SearchHit[], memos: [] as SearchHit[] };
  const like = `%${escapeLike(query)}%`;
  const likeCol = (col: unknown) => sql`${col} LIKE ${like} ESCAPE '\\'`;

  const taskRows = db
    .select({ id: tasks.id, title: tasks.title, notes: tasks.notes, questions: tasks.questions, category: tasks.category, tags: tasks.tags })
    .from(tasks)
    .where(sql`${likeCol(tasks.title)} OR ${likeCol(tasks.notes)} OR ${likeCol(tasks.questions)} OR ${likeCol(tasks.category)} OR ${likeCol(tasks.tags)}`)
    .limit(limitPerKind)
    .all();

  const subtaskRows = db
    .select({ id: subtasks.id, title: subtasks.title, notes: subtasks.notes, taskId: tasks.id, taskTitle: tasks.title })
    .from(subtasks)
    .innerJoin(tasks, sql`${subtasks.taskId} = ${tasks.id}`)
    .where(sql`${likeCol(subtasks.title)} OR ${likeCol(subtasks.notes)}`)
    .limit(limitPerKind)
    .all();

  const memoRows = db
    .select({ id: learningEvents.id, memo: learningEvents.memo, eventDate: learningEvents.eventDate, taskId: tasks.id, taskTitle: tasks.title })
    .from(learningEvents)
    .innerJoin(tasks, sql`${learningEvents.taskId} = ${tasks.id}`)
    .where(likeCol(learningEvents.memo))
    .limit(limitPerKind)
    .all();

  return {
    tasks: taskRows.map((r) => {
      const inTitle = r.title.includes(query);
      const inNotes = r.notes.includes(query);
      return hit("task", r.id, inTitle ? r.title : inNotes ? r.notes : r.questions, query, {
        title: r.title,
      });
    }),
    subtasks: subtaskRows.map((r) =>
      hit("subtask", r.id, r.title.includes(query) ? r.title : r.notes ?? "", query, {
        taskId: r.taskId, taskTitle: r.taskTitle, title: r.title,
      }),
    ),
    memos: memoRows.map((r) =>
      hit("memo", r.id, r.memo ?? "", query, {
        taskId: r.taskId, taskTitle: r.taskTitle, eventDate: r.eventDate,
      }),
    ),
  };
}
