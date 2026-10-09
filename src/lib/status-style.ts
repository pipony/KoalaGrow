/** 任务状态 → 展示名 + 配色：卡片状态胶囊用 soft（浅底深字），筛选 chips 激活态用 solid（实底白字） */
export const STATUS_META: Record<string, { label: string; soft: string; solid: string }> = {
  inbox: { label: "Inbox", soft: "bg-gray-100 text-gray-600", solid: "bg-gray-500" },
  planned: { label: "Planned", soft: "bg-amber-100 text-amber-700", solid: "bg-amber-500" },
  in_progress: { label: "In Progress", soft: "bg-emerald-100 text-emerald-700", solid: "bg-emerald-500" },
  completed: { label: "Completed", soft: "bg-blue-100 text-blue-700", solid: "bg-blue-500" },
  paused: { label: "Paused", soft: "bg-purple-100 text-purple-700", solid: "bg-purple-500" },
};
