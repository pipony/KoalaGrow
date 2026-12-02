import { z } from "zod";

export const TASK_STATUSES = ["inbox", "planned", "in_progress", "pending_archiving", "completed", "paused"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200, "标题最长 200 字"),
  category: z.string().trim().max(50, "分类最长 50 字").optional().default(""),
  tags: z.array(z.string().trim().min(1, "标签不能为空").max(30, "单个标签最长 30 字"))
    .max(10, "标签最多 10 个").optional().default([]),
  status: z.enum(TASK_STATUSES).optional().default("inbox"),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200, "标题最长 200 字").optional(),
  category: z.string().trim().max(50, "分类最长 50 字").optional(),
  tags: z.array(z.string().trim().min(1, "标签不能为空").max(30, "单个标签最长 30 字"))
    .max(10, "标签最多 10 个").optional(),
  status: z.enum(TASK_STATUSES).optional(),
  progress: z.number().int("进度必须为整数").min(0, "进度不能为负").max(100, "进度不能超过 100").optional(),
  notes: z.string().max(100_000, "笔记太长").optional(),
  questions: z.string().max(50_000, "问题太长").optional(),
  updatedAt: z.string().min(1, "缺少 updatedAt"), // 乐观锁
});

/** 星标开关：布尔显式置位/复位，不走乐观锁（见 setTaskStarred） */
export const starSchema = z.object({ starred: z.boolean() });

/** 单条 { title } 或批量 { titles }（每行一条，一次最多 100 条；空白行放行，由 service 过滤） */
export const subtaskCreateSchema = z.union([
  z.object({ title: z.string().trim().min(1, "标题不能为空").max(200, "标题最长 200 字") }),
  z.object({
    titles: z.array(z.string().trim().max(200, "标题最长 200 字"))
      .min(1, "至少一行").max(100, "一次最多 100 条"),
  }),
]);

export const subtaskUpdateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200, "标题最长 200 字").optional(),
  done: z.boolean().optional(),
  notes: z.string().max(50_000, "笔记太长").optional(),
});

export const resourceCreateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200, "标题最长 200 字"),
  url: z.string().trim().min(1, "URL 不能为空").max(2000, "URL 最长 2000 字"),
  note: z.string().max(1000, "备注最长 1000 字").optional().default(""),
});

export const resourceUpdateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200, "标题最长 200 字").optional(),
  url: z.string().trim().min(1, "URL 不能为空").max(2000, "URL 最长 2000 字").optional(),
  note: z.string().max(1000, "备注最长 1000 字").optional(),
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const eventCreateSchema = z.object({
  eventDate: z.string().regex(DATE_RE, "日期格式应为 YYYY-MM-DD"),
  durationMin: z.number().int("时长必须为整数分钟").min(0, "时长不能为负").max(24 * 60, "一天最多 1440 分钟").nullable().optional(),
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
});

export const eventUpdateSchema = z.object({
  eventDate: z.string().regex(DATE_RE, "日期格式应为 YYYY-MM-DD").optional(),
  durationMin: z.number().int("时长必须为整数分钟").min(0, "时长不能为负").max(24 * 60, "一天最多 1440 分钟").nullable().optional(),
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
});
