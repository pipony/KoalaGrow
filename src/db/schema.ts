import { sqliteTable, integer, text, index } from "drizzle-orm/sqlite-core";

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category").notNull().default(""),
  tags: text("tags").notNull().default("[]"), // JSON string[]
  status: text("status").notNull().default("inbox"), // inbox|planned|in_progress|pending_archiving|completed|paused
  progress: integer("progress").notNull().default(0), // 0-100
  starred: integer("starred").notNull().default(0), // 0/1 星标：学习池高亮 + 首页继续学习置顶
  notes: text("notes").notNull().default(""),
  questions: text("questions").notNull().default(""),
  createdAt: text("created_at").notNull(), // ISO 8601
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  updatedAt: text("updated_at").notNull(),
});

export const subtasks = sqliteTable("subtasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  done: integer("done").notNull().default(0), // 0/1
  notes: text("notes").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const resources = sqliteTable("resources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  url: text("url").notNull(),
  note: text("note").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const learningEvents = sqliteTable(
  "learning_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    taskId: integer("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    eventDate: text("event_date").notNull(), // YYYY-MM-DD
    durationMin: integer("duration_min"), // 可空：纯 memo 打卡
    memo: text("memo"),
    source: text("source").notNull().default("manual"), // manual|timer(阶段2)
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("idx_events_task_date").on(t.taskId, t.eventDate),
    index("idx_events_date").on(t.eventDate),
  ],
);

export const timers = sqliteTable("timers", {
  id: integer("id").primaryKey(), // 固定 1：全局单例计时器
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  startedAt: text("started_at").notNull(), // ISO 8601
});
export type Timer = typeof timers.$inferSelect;

export type Task = typeof tasks.$inferSelect;
export type Subtask = typeof subtasks.$inferSelect;
export type Resource = typeof resources.$inferSelect;
export type LearningEvent = typeof learningEvents.$inferSelect;
