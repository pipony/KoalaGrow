import type { Task, Subtask, Resource, LearningEvent } from "@/db/schema";

export type TaskDetailData = {
  task: Task;
  subtasks: Subtask[];
  resources: Resource[];
  events: LearningEvent[];
};

const orNone = (s: string) => (s.trim() ? s : "（暂无）");

export function taskToMarkdown(d: TaskDetailData): string {
  const { task, subtasks, resources, events } = d;
  const lines: string[] = [
    "# Learning Task",
    "",
    "## Topic",
    task.title,
    "",
    "## Progress",
    `${task.progress}%`,
    "",
    "## Questions",
    orNone(task.questions),
    "",
    "## What I learned",
    orNone(task.notes),
    "",
    "## Subtasks",
  ];
  if (subtasks.length === 0) lines.push("（暂无）");
  for (const s of subtasks) {
    lines.push(`- [${s.done ? "x" : " "}] ${s.title}`);
    if (s.notes.trim()) lines.push(`  - 笔记: ${s.notes.replace(/\n/g, "\n    ")}`);
  }
  lines.push("", "## Resources");
  if (resources.length === 0) lines.push("（暂无）");
  for (const r of resources) {
    lines.push(r.note.trim() ? `- [${r.title}](${r.url}) — ${r.note}` : `- [${r.title}](${r.url})`);
  }
  lines.push("", "## Learning History");
  if (events.length === 0) lines.push("（暂无）");
  for (const e of events) {
    lines.push(`- ${e.eventDate} · ${e.durationMin != null ? `${e.durationMin}min` : "打卡"}${e.memo ? ` · ${e.memo}` : ""}`);
  }
  lines.push("", "## My current confusion", orNone(task.questions), "");
  return lines.join("\n");
}

export function taskToJson(d: TaskDetailData): string {
  return JSON.stringify(
    {
      ...d.task,
      tags: JSON.parse(d.task.tags) as string[],
      subtasks: d.subtasks,
      resources: d.resources,
      events: d.events,
    },
    null,
    2,
  );
}
