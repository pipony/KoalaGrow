/** 卡壳问题行标记：tasks.questions 按行存，"[x] " 前缀表示已解决 */
export const RESOLVED_PREFIX = "[x] ";

export type QuestionLine = { text: string; resolved: boolean };

/** 拆行：去空行，识别 [x] 前缀为已解决并剥掉前缀 */
export function splitQuestions(raw: string): QuestionLine[] {
  return raw
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((line) =>
      line.startsWith(RESOLVED_PREFIX)
        ? { text: line.slice(RESOLVED_PREFIX.length), resolved: true }
        : { text: line, resolved: false },
    );
}

/** 与 splitQuestions 互为往返：已解决行写回 [x] 前缀 */
export function joinQuestions(lines: QuestionLine[]): string {
  return lines.map((l) => (l.resolved ? RESOLVED_PREFIX + l.text : l.text)).join("\n");
}

/** 翻转第 lineIndex 行的已解决状态，越界原样返回 */
export function toggleResolved(raw: string, lineIndex: number): string {
  const lines = splitQuestions(raw);
  const line = lines[lineIndex];
  if (!line) return raw;
  lines[lineIndex] = { ...line, resolved: !line.resolved };
  return joinQuestions(lines);
}

/** 「复制全部（问 AI）」文案：首行请求语 + 每任务一节（## 标题）；
 *  节内多条问题/要点按 1. 2. 3. 分点，单条保持原样（questions 为未解决行 join，一行一条） */
export function allQuestionsMarkdown(items: { title: string; questions: string }[]): string {
  const lines = ["请解答以下问题", ""];
  for (const q of items) {
    lines.push(`## ${q.title}`, "");
    const points = q.questions.split("\n").map((s) => s.trim()).filter(Boolean);
    if (points.length > 1) {
      lines.push(...points.map((p, i) => `${i + 1}. ${p}`));
    } else {
      lines.push(...points);
    }
    lines.push("");
  }
  return lines.join("\n");
}
