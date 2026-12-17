// 課程內容 Markdown 化（2026-12-17）：
// 課程文件新增 bodyMarkdown 欄位（additive，課程 ID/進度不變）。
// 有 bodyMarkdown 時學員端渲染 Markdown；沒有時沿用舊 content/details
// 版面（D1 已發布舊內容不需立即遷移，幹部在編輯器一鍵轉換後發布）。
// 本檔提供舊格式 → Markdown 的無損轉換（種子與編輯器共用）。

export interface LegacyDetail {
  kind: string;
  title: string;
  body?: string;
  items?: string[];
  headers?: string[];
  rows?: string[][];
}

export interface LegacyLessonLike {
  content?: string[];
  details?: LegacyDetail[];
  bodyMarkdown?: string;
}

const DETAIL_LABELS: Record<string, string> = {
  concept: "概念",
  why: "為什麼這樣設計",
  steps: "步驟拆解",
  table: "對照表",
  mistake: "常見錯誤",
  tip: "小提醒",
};

function escapeCell(text: string): string {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

/** 舊 content 段落 + details 區塊 → Markdown（表格轉 GFM、步驟轉編號清單）。 */
export function legacyLessonToMarkdown(lesson: LegacyLessonLike): string {
  const parts: string[] = [];
  for (const p of lesson.content || []) {
    const text = String(p ?? "").trim();
    if (text) parts.push(text);
  }
  for (const d of lesson.details || []) {
    const label = DETAIL_LABELS[d.kind] || d.kind;
    parts.push(`## ${label}：${d.title}`);
    if (d.body && d.body.trim()) parts.push(d.body.trim());
    if (d.items && d.items.length > 0) {
      const lines = d.items.map((it, i) =>
        d.kind === "steps" ? `${i + 1}. ${it}` : `- ${it}`);
      parts.push(lines.join("\n"));
    }
    if (d.headers && d.headers.length > 0 && d.rows) {
      const head = `| ${d.headers.map(escapeCell).join(" | ")} |`;
      const sep = `| ${d.headers.map(() => "---").join(" | ")} |`;
      const rows = d.rows.map((row) => {
        const cells = d.headers!.map((_, i) => escapeCell(row[i] ?? ""));
        return `| ${cells.join(" | ")} |`;
      });
      parts.push([head, sep, ...rows].join("\n"));
    }
  }
  return parts.join("\n\n") + "\n";
}

/** 取課程 Markdown：已有 bodyMarkdown 用它，否則由舊格式即時轉換。 */
export function lessonMarkdown(lesson: LegacyLessonLike): string {
  if (typeof lesson.bodyMarkdown === "string" && lesson.bodyMarkdown.trim()) {
    return lesson.bodyMarkdown;
  }
  return legacyLessonToMarkdown(lesson);
}

/** 是否已是 Markdown 格式（編輯器顯示轉換狀態用）。 */
export function hasBodyMarkdown(lesson: LegacyLessonLike): boolean {
  return typeof lesson.bodyMarkdown === "string" && lesson.bodyMarkdown.trim().length > 0;
}
