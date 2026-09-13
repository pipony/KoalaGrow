import { z } from "zod";

export const TASK_STATUSES = ["inbox", "planned", "in_progress", "completed", "paused"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
  category: z.string().trim().max(50).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional().default([]),
  status: z.enum(TASK_STATUSES).optional().default("inbox"),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200).optional(),
  category: z.string().trim().max(50).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  notes: z.string().max(100_000).optional(),
  questions: z.string().max(50_000).optional(),
  updatedAt: z.string().min(1, "缺少 updatedAt"), // 乐观锁
});

export const subtaskCreateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
});

export const subtaskUpdateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200).optional(),
  done: z.boolean().optional(),
  notes: z.string().max(50_000).optional(),
});

export const resourceCreateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200),
  url: z.string().trim().min(1, "URL 不能为空").max(2000),
  note: z.string().max(1000).optional().default(""),
});

export const resourceUpdateSchema = z.object({
  title: z.string().trim().min(1, "标题不能为空").max(200).optional(),
  url: z.string().trim().min(1, "URL 不能为空").max(2000).optional(),
  note: z.string().max(1000).optional(),
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const eventCreateSchema = z.object({
  eventDate: z.string().regex(DATE_RE, "日期格式应为 YYYY-MM-DD"),
  durationMin: z.number().int().min(0, "时长不能为负").max(24 * 60).nullable().optional(),
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
});

export const eventUpdateSchema = z.object({
  eventDate: z.string().regex(DATE_RE, "日期格式应为 YYYY-MM-DD").optional(),
  durationMin: z.number().int().min(0, "时长不能为负").max(24 * 60).nullable().optional(),
  memo: z.string().max(2000, "memo 太长").nullable().optional(),
});
