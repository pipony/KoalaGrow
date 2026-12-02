/** 笔记草稿本地缓存：防"还没保存就刷新/关页"丢草稿。
 *  localStorage，key = koala-draft:{taskId}:{field}，值 { text, editing?, savedAt }；
 *  读写全程 try/catch（隐私模式/满额）静默降级，不阻塞输入。第一期仅 NotesEditor(notes) 使用。 */

export type DraftEditing = { index: number; draft: string; base: string };
export type NoteDraft = { text: string; editing?: DraftEditing; savedAt: string };

/** 只依赖这三个方法，测试可注入假 Storage */
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function draftKey(taskId: number, field: string): string {
  return `koala-draft:${taskId}:${field}`;
}

function storage(): DraftStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** 读草稿：缺失/损坏/结构不对一律返回 null（宁可丢草稿不抛错） */
export function readDraft(
  taskId: number,
  field: string,
  s: DraftStorage | null = storage(),
): NoteDraft | null {
  try {
    const raw = s?.getItem(draftKey(taskId, field));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<NoteDraft> | null;
    if (!d || typeof d.text !== "string") return null;
    const e = d.editing;
    if (e != null && (typeof e.index !== "number" || typeof e.draft !== "string" || typeof e.base !== "string")) {
      return null;
    }
    return { text: d.text, editing: e ?? undefined, savedAt: typeof d.savedAt === "string" ? d.savedAt : "" };
  } catch {
    return null;
  }
}

/** 补丁式写入：text/editing 互不影响（写一个不清另一个）；null = 显式清除该部分；
 *  两部分都空则整键删除。写入为同步立即落盘——避免 debounce 与"发送成功即清缓存"的竞态 */
export function applyDraftPatch(
  taskId: number,
  field: string,
  patch: { text?: string | null; editing?: DraftEditing | null },
  s: DraftStorage | null = storage(),
): void {
  try {
    const cur = readDraft(taskId, field, s);
    let text = cur?.text ?? "";
    let editing = cur?.editing;
    if (patch.text !== undefined) text = patch.text ?? "";
    if (patch.editing !== undefined) editing = patch.editing ?? undefined;
    const key = draftKey(taskId, field);
    if (!text.trim() && !editing) {
      s?.removeItem(key);
      return;
    }
    s?.setItem(key, JSON.stringify({ text, editing, savedAt: new Date().toISOString() }));
  } catch {
    // 写失败不阻塞输入：下次击键会再试
  }
}

/** 整键丢弃（「放弃」恢复的草稿用） */
export function discardDraft(taskId: number, field: string, s: DraftStorage | null = storage()): void {
  try {
    s?.removeItem(draftKey(taskId, field));
  } catch {
    // 同上：清不掉也不影响主流程
  }
}

/** NotesEditor 用的薄封装（后续 QuestionList / QuickMemo 可复用同一套） */
export function useDraftCache(taskId: number, field: "notes" | "questions") {
  return {
    read: () => readDraft(taskId, field),
    saveText: (text: string) => applyDraftPatch(taskId, field, { text }),
    saveEditing: (editing: DraftEditing) => applyDraftPatch(taskId, field, { editing }),
    clearText: () => applyDraftPatch(taskId, field, { text: null }),
    clearEditing: () => applyDraftPatch(taskId, field, { editing: null }),
    discard: () => discardDraft(taskId, field),
  };
}
