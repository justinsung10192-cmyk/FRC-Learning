// 課程 Markdown 編輯器（2026-12-17）：工具列快捷插入、圖片/影片上傳到
// 校內伺服器後自動插入 srv: 參照、右側即時預覽（手機上下排列）。
import { useRef, useState } from "react";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import {
  startFileUpload, type FileUploadResult, type UploadProgress,
} from "@/lib/file-upload";
import { LessonMarkdownView } from "./lesson-markdown-view";

interface Props {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}

const SNIPPETS: { label: string; insert: string }[] = [
  { label: "標題", insert: "\n## 小標題\n" },
  { label: "粗體", insert: "**粗體文字**" },
  { label: "清單", insert: "\n- 項目一\n- 項目二\n" },
  { label: "編號清單", insert: "\n1. 第一步\n2. 第二步\n" },
  { label: "任務清單", insert: "\n- [ ] 待辦事項\n- [x] 已完成\n" },
  {
    label: "表格",
    insert: "\n| 欄位一 | 欄位二 |\n| --- | --- |\n| 內容 | 內容 |\n",
  },
  { label: "程式碼", insert: "\n```java\n// 程式碼\n```\n" },
  { label: "引用", insert: "\n> 引用文字\n" },
  { label: "公式", insert: "$v = \\omega r$" },
  { label: "公式區塊", insert: "\n$$\nE = mc^2\n$$\n" },
  { label: "YouTube 影片", insert: "\nhttps://www.youtube.com/watch?v=影片ID\n" },
  { label: "分隔線", insert: "\n---\n" },
];

export function MarkdownEditor({ value, onChange, label }: Props) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [uploadError, setUploadError] = useState("");

  function insertAtCursor(text: string) {
    const el = areaRef.current;
    if (!el) { onChange(value + text); return; }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + text.length;
      el.setSelectionRange(pos, pos);
    });
  }

  async function handleUpload(file: File) {
    setUploadError("");
    setProgress(null);
    const isVideo = file.type.startsWith("video/");
    try {
      const handle = startFileUpload(
        file,
        {
          createSession: (f) =>
            apiPost("/api/files/upload-session", {
              fileName: f.name, fileType: f.type || undefined, fileSize: f.size,
            }),
          finalize: (fileId, f) =>
            apiPost<FileUploadResult>("/api/files/finalize", {
              fileId, fileName: f.name, fileType: f.type || undefined, fileSize: f.size,
            }),
        },
        setProgress,
      );
      const uploaded = await handle.promise;
      if (!uploaded?.id) throw new Error("上傳失敗：未取得檔案 ID，請重新上傳。");
      const alt = isVideo ? `影片：${file.name}` : file.name.replace(/\.[^.]+$/, "");
      insertAtCursor(`\n![${alt}](${uploaded.id})\n`);
      toast.success(`${isVideo ? "影片" : "圖片"}已上傳並插入課文（發布後學員即可觀看）`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "上傳失敗。";
      const friendly = /503|離線|offline/i.test(message)
        ? "校內伺服器目前離線，圖片/影片暫時無法上傳；可先寫文字，伺服器上線後再插入，或改貼 YouTube 連結。"
        : message;
      setUploadError(friendly);
      toast.error(friendly);
    } finally {
      setProgress(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="Markdown 工具列">
        {SNIPPETS.map((s) => (
          <button key={s.label} type="button"
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
            onClick={() => insertAtCursor(s.insert)}>
            {s.label}
          </button>
        ))}
        <button type="button"
          className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
          onClick={() => fileRef.current?.click()}>
          上傳圖片/影片
        </button>
        <input ref={fileRef} type="file" accept="image/*,video/*" className="hidden"
          aria-label="上傳課程圖片或影片"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUpload(f);
          }} />
      </div>
      {progress && (
        <p role="status" className="text-xs text-slate-600">
          上傳中… {progress.total > 0
            ? `${Math.round((progress.loaded / progress.total) * 100)}%` : ""}
        </p>
      )}
      {uploadError && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          {uploadError}
        </p>
      )}
      <div className="grid gap-3 xl:grid-cols-2">
        <textarea
          ref={areaRef}
          aria-label={label || "Markdown 課文"}
          className="w-full rounded-lg border p-2 font-mono text-base md:text-sm"
          rows={18}
          value={value}
          autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Tab") {
              e.preventDefault();
              insertAtCursor("  ");
            }
          }}
        />
        <div aria-label="Markdown 即時預覽"
          className="max-h-[32rem] overflow-y-auto rounded-lg border bg-white p-3 dark:bg-slate-900">
          <p className="mb-2 text-xs font-medium text-slate-500">即時預覽（學員看到的樣子）</p>
          {value.trim()
            ? <LessonMarkdownView source={value} />
            : <p className="text-sm text-muted-foreground">尚無內容。</p>}
        </div>
      </div>
      <details className="text-xs text-slate-600 dark:text-slate-300">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium">Markdown 語法說明</summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>標題：<code>## 小標題</code>；粗體 <code>**文字**</code>；斜體 <code>*文字*</code>；刪除線 <code>~~文字~~</code></li>
          <li>表格：<code>| 欄位 | 欄位 |</code> 下一行 <code>| --- | --- |</code>（對齊用 <code>:---:</code> 置中、<code>---:</code> 靠右）</li>
          <li>圖片：<code>![說明](網址)</code>，或按「上傳圖片/影片」自動插入；影片貼 YouTube 連結單獨一行自動嵌入</li>
          <li>程式碼：三個反引號包住並標語言（java/javascript/python），自動上色</li>
          <li>公式：行內 <code>$v = \omega r$</code>，區塊用 <code>$$</code> 包住（KaTeX）</li>
          <li>清單：<code>- 項目</code>、<code>1. 步驟</code>、<code>- [ ] 任務</code>；引用 <code>&gt; 文字</code>；分隔線 <code>---</code></li>
        </ul>
      </details>
    </div>
  );
}
