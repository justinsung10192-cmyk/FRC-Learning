// 安全 Markdown 渲染（2026-12-17 課程 Markdown 化）：
// 自寫解析器輸出 React 元素，不用 innerHTML 注入（KaTeX 公式
// 除外，trust:false）；原始 HTML 一律當純文字，連結/圖片只允許
// https/http/站內路徑/srv: 校內檔案參照，javascript: 等危險 URL 擋下。
// 支援 GFM 表格、任務清單、刪除線、程式碼高亮、圖片、YouTube/Vimeo
// 與 mp4/webm 影片嵌入、KaTeX 數學公式（$…$ 與 $$…$$）。
import { useEffect, useState, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { apiPost } from "@/lib/api";

// ---------- URL 安全 ----------
const SRV_RE = /^srv:[0-9a-f]{32}$/;
export function isSafeUrl(url: string): boolean {
  const u = url.trim();
  if (SRV_RE.test(u)) return true;
  if (u.startsWith("/") && !u.startsWith("//")) return true;
  if (u.startsWith("#")) return true;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function youtubeId(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
  return m ? m[1] : null;
}
function vimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(\d{5,})/);
  return m ? m[1] : null;
}
function isVideoFile(url: string): boolean {
  return /\.(mp4|webm|mov)(\?|#|$)/i.test(url);
}

// ---------- 校內檔案簽名網址（srv: 參照即時換取，15 分鐘有效） ----------
const signedCache = new Map<string, { url: string; at: number }>();
function useSignedUrl(ref: string | null): { url: string | null; error: string } {
  const [state, setState] = useState<{ url: string | null; error: string }>(
    { url: null, error: "" });
  useEffect(() => {
    if (!ref) return;
    const cached = signedCache.get(ref);
    if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
      setState({ url: cached.url, error: "" });
      return;
    }
    let cancelled = false;
    apiPost<{ ok: boolean; url?: string; message?: string }>("/api/files/sign", { fileRef: ref })
      .then((d) => {
        if (cancelled) return;
        if (d.url) {
          signedCache.set(ref, { url: d.url, at: Date.now() });
          setState({ url: d.url, error: "" });
        } else {
          setState({ url: null, error: d.message || "檔案暫時無法開啟。" });
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setState({
            url: null,
            error: e instanceof Error ? e.message : "校內伺服器離線，檔案暫時無法開啟。",
          });
        }
      });
    return () => { cancelled = true; };
  }, [ref]);
  return state;
}

function SrvMedia({ refUrl, alt, video }: { refUrl: string; alt: string; video: boolean }) {
  const { url, error } = useSignedUrl(refUrl);
  if (error) {
    return (
      <span className="block rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        {alt || "課程檔案"}：{error}
      </span>
    );
  }
  if (!url) {
    return <span className="block p-3 text-sm text-muted-foreground">載入{video ? "影片" : "圖片"}中…</span>;
  }
  return video ? (
    <video controls preload="metadata" playsInline src={url} aria-label={alt}
      className="aspect-video h-auto w-full max-w-full rounded-xl border bg-black" />
  ) : (
    <img src={url} alt={alt} loading="lazy" className="h-auto max-w-full rounded-xl border" />
  );
}

function MediaBlock({ url, alt }: { url: string; alt: string }) {
  if (!isSafeUrl(url)) {
    return <span className="text-sm text-red-600">（已擋下不安全的連結）</span>;
  }
  const yt = youtubeId(url);
  if (yt) {
    return (
      <span className="block overflow-hidden rounded-xl border">
        <iframe
          title={alt || "YouTube 影片"}
          src={`https://www.youtube-nocookie.com/embed/${yt}`}
          className="aspect-video w-full"
          loading="lazy"
          allow="accelerometer; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </span>
    );
  }
  const vm = vimeoId(url);
  if (vm) {
    return (
      <span className="block overflow-hidden rounded-xl border">
        <iframe title={alt || "Vimeo 影片"} src={`https://player.vimeo.com/video/${vm}`}
          className="aspect-video w-full" loading="lazy" allowFullScreen />
      </span>
    );
  }
  if (SRV_RE.test(url)) {
    const video = /video|影片|mp4|webm/i.test(alt);
    return <SrvMedia refUrl={url} alt={alt} video={video} />;
  }
  if (isVideoFile(url)) {
    return (
      <video controls preload="metadata" playsInline src={url} aria-label={alt}
        className="aspect-video h-auto w-full max-w-full rounded-xl border bg-black" />
    );
  }
  return <img src={url} alt={alt} loading="lazy" className="h-auto max-w-full rounded-xl border" />;
}

// ---------- 數學公式（KaTeX，trust:false 不允許 HTML/連結注入） ----------
function MathTex({ tex, display }: { tex: string; display: boolean }) {
  let html = "";
  try {
    html = katex.renderToString(tex, {
      displayMode: display, throwOnError: false, trust: false, strict: false,
    });
  } catch {
    return <code>{tex}</code>;
  }
  return display ? (
    <div className="overflow-x-auto py-1" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span dangerouslySetInnerHTML={{ __html: html }} />
  );
}

// ---------- 程式碼高亮（輕量 tokenizer，輸出 React 元素） ----------
const KEYWORDS = new Set((
  "public private protected static final class interface enum extends implements " +
  "void int long double float boolean char byte short new return if else for while " +
  "do switch case break continue this super import package var let const function " +
  "async await try catch finally throw throws instanceof true false null undefined " +
  "def print in is not and or None True False self"
).split(" "));

function highlightCode(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$][\w$]*)|(\s+)|([^\w\s])/g;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(code)) !== null) {
    const [tok, comment, str, num, word] = m;
    if (comment) out.push(<span key={k++} className="text-slate-400 italic">{tok}</span>);
    else if (str) out.push(<span key={k++} className="text-emerald-300">{tok}</span>);
    else if (num) out.push(<span key={k++} className="text-amber-300">{tok}</span>);
    else if (word && KEYWORDS.has(word)) {
      out.push(<span key={k++} className="font-semibold text-sky-300">{tok}</span>);
    } else out.push(<span key={k++}>{tok}</span>);
  }
  return out;
}

// ---------- 行內解析 ----------
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let k = 0;
  const push = (node: ReactNode) => out.push(<span key={`${keyPrefix}-${k++}`}>{node}</span>);
  while (rest.length > 0) {
    const patterns: [RegExp, (m: RegExpMatchArray) => ReactNode][] = [
      [/^`([^`]+)`/, (m) => (
        <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.85em] dark:bg-slate-800">{m[1]}</code>
      )],
      [/^\$([^$\n]+)\$/, (m) => <MathTex tex={m[1]} display={false} />],
      [/^!\[([^\]]*)\]\(([^)\s]+)\)/, (m) => <MediaBlock url={m[2]} alt={m[1]} />],
      [/^\[([^\]]+)\]\(([^)\s]+)\)/, (m) => isSafeUrl(m[2]) && !SRV_RE.test(m[2]) ? (
        <a href={m[2]} target="_blank" rel="noopener noreferrer"
          className="text-blue-600 underline dark:text-blue-400">
          {renderInline(m[1], `${keyPrefix}-l${k}`)}
        </a>
      ) : <span>{m[1]}</span>],
      [/^\*\*([^*]+)\*\*/, (m) => <strong>{renderInline(m[1], `${keyPrefix}-b${k}`)}</strong>],
      [/^__([^_]+)__/, (m) => <strong>{renderInline(m[1], `${keyPrefix}-b${k}`)}</strong>],
      [/^\*([^*\n]+)\*/, (m) => <em>{renderInline(m[1], `${keyPrefix}-i${k}`)}</em>],
      [/^~~([^~]+)~~/, (m) => <del>{renderInline(m[1], `${keyPrefix}-d${k}`)}</del>],
      [/^(https?:\/\/[^\s<>()]+)/, (m) => (
        <a href={m[1]} target="_blank" rel="noopener noreferrer"
          className="break-all text-blue-600 underline dark:text-blue-400">{m[1]}</a>
      )],
    ];
    let matched = false;
    for (const [re, fn] of patterns) {
      const m = rest.match(re);
      if (m) {
        push(fn(m));
        rest = rest.slice(m[0].length);
        matched = true;
        break;
      }
    }
    if (!matched) {
      // 吃到下一個可能的標記開頭為止
      const next = rest.slice(1).search(/[`$!\[*_~]|https?:\/\//);
      const take = next === -1 ? rest.length : next + 1;
      push(rest.slice(0, take));
      rest = rest.slice(take);
    }
  }
  return out;
}

// ---------- 區塊解析 ----------
interface ListItem { indent: number; ordered: boolean; task: boolean | null; text: string }

function renderList(items: ListItem[], keyPrefix: string): ReactNode {
  // 以縮排分層遞迴組裝
  function build(start: number, indent: number): [ReactNode[], number] {
    const nodes: ReactNode[] = [];
    let i = start;
    let counter = 0;
    while (i < items.length && items[i].indent >= indent) {
      if (items[i].indent > indent) {
        const [children, next] = build(i, items[i].indent);
        nodes.push(<li key={`${keyPrefix}-sub${i}`} className="list-none">{children}</li>);
        i = next;
        continue;
      }
      const item = items[i];
      counter++;
      nodes.push(
        <li key={`${keyPrefix}-${i}`} className={item.task !== null ? "list-none" : undefined}>
          {item.task !== null && (
            <input type="checkbox" checked={item.task} readOnly
              aria-label={item.task ? "已完成" : "未完成"} className="mr-2 align-middle" />
          )}
          {renderInline(item.text, `${keyPrefix}-${i}`)}
        </li>,
      );
      i++;
    }
    return [nodes, i];
  }
  const ordered = items[0]?.ordered;
  const [nodes] = build(0, items[0]?.indent ?? 0);
  return ordered ? (
    <ol className="list-decimal space-y-1 pl-6">{nodes}</ol>
  ) : (
    <ul className="list-disc space-y-1 pl-6">{nodes}</ul>
  );
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") { cur += "|"; i++; }
    else if (trimmed[i] === "|") { cells.push(cur.trim()); cur = ""; }
    else cur += trimmed[i];
  }
  cells.push(cur.trim());
  return cells;
}

export default function MarkdownView({ source, className }: { source: string; className?: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let bk = 0;
  const key = () => `md-${bk++}`;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    // 程式碼區塊
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
      i++;
      blocks.push(
        <div key={key()} className="overflow-hidden rounded-xl">
          {fence[1] && (
            <div className="bg-slate-800 px-3 py-1 text-xs text-slate-300">{fence[1]}</div>
          )}
          <pre className="overflow-x-auto bg-slate-900 p-3 text-sm leading-relaxed text-slate-100">
            <code>{highlightCode(buf.join("\n"))}</code>
          </pre>
        </div>,
      );
      continue;
    }

    // 數學區塊
    if (/^\$\$\s*$/.test(line) || /^\$\$.+\$\$\s*$/.test(line)) {
      const single = line.match(/^\$\$(.+)\$\$\s*$/);
      if (single) {
        blocks.push(<MathTex key={key()} tex={single[1]} display />);
        i++;
      } else {
        const buf: string[] = [];
        i++;
        while (i < lines.length && !/^\$\$\s*$/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        blocks.push(<MathTex key={key()} tex={buf.join("\n")} display />);
      }
      continue;
    }

    // 標題
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const cls = level === 1 ? "text-2xl font-bold" : level === 2 ? "text-xl font-bold"
        : level === 3 ? "text-lg font-bold" : "font-bold";
      const Tag = (`h${Math.min(level + 1, 6)}`) as "h2" | "h3" | "h4" | "h5" | "h6";
      blocks.push(
        <Tag key={key()} className={`${cls} pt-2`}>
          {renderInline(heading[2], key())}
        </Tag>,
      );
      i++;
      continue;
    }

    // 分隔線
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr key={key()} className="border-slate-200 dark:border-slate-700" />);
      i++;
      continue;
    }

    // 表格（GFM）
    if (line.includes("|") && i + 1 < lines.length &&
        /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const headers = splitTableRow(line);
      const aligns = splitTableRow(lines[i + 1]).map((c) =>
        c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : "left");
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const bkNow = key();
      blocks.push(
        <div key={bkNow} className="overflow-x-auto" tabIndex={0} role="region"
          aria-label="資料表（可左右捲動）">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {headers.map((h, j) => (
                  <th key={j} scope="col"
                    className="border bg-slate-50 px-2 py-1 dark:bg-slate-800"
                    style={{ textAlign: aligns[j] as "left" | "center" | "right" }}>
                    {renderInline(h, `${bkNow}-h${j}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {headers.map((_, c) => (
                    <td key={c} className="border px-2 py-1"
                      style={{ textAlign: aligns[c] as "left" | "center" | "right" }}>
                      {renderInline(row[c] ?? "", `${bkNow}-${r}-${c}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // 引用
    if (/^\s*>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote key={key()}
          className="border-l-4 border-slate-300 pl-3 text-slate-600 dark:border-slate-600 dark:text-slate-300">
          <MarkdownView source={buf.join("\n")} />
        </blockquote>,
      );
      continue;
    }

    // 清單（含任務清單、巢狀）
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const items: ListItem[] = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/)!;
        const taskM = m[3].match(/^\[([ xX])\]\s+(.*)$/);
        items.push({
          indent: m[1].length,
          ordered: /\d/.test(m[2]),
          task: taskM ? taskM[1].toLowerCase() === "x" : null,
          text: taskM ? taskM[2] : m[3],
        });
        i++;
      }
      blocks.push(<div key={key()}>{renderList(items, key())}</div>);
      continue;
    }

    // 單獨圖片/影片行
    const mediaLine = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (mediaLine) {
      blocks.push(
        <figure key={key()} className="space-y-1">
          <MediaBlock url={mediaLine[2]} alt={mediaLine[1]} />
          {mediaLine[1] && (
            <figcaption className="text-center text-xs text-muted-foreground">
              {mediaLine[1]}
            </figcaption>
          )}
        </figure>,
      );
      i++;
      continue;
    }
    // 單獨 YouTube/Vimeo/影片連結行 → 自動嵌入
    const bare = line.trim();
    if (/^https?:\/\/\S+$/.test(bare) && (youtubeId(bare) || vimeoId(bare) || isVideoFile(bare))) {
      blocks.push(<div key={key()}><MediaBlock url={bare} alt="課程影片" /></div>);
      i++;
      continue;
    }

    // 段落（連續行合併，遇區塊開頭停止）
    const buf: string[] = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() &&
           !/^(#{1,6}\s|```|\$\$|\s*>|\s*([-*+]|\d+[.)])\s)/.test(lines[i]) &&
           !(lines[i].includes("|") && i + 1 < lines.length &&
             /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1]))) {
      buf.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={key()} className="leading-relaxed">
        {renderInline(buf.join(" "), key())}
      </p>,
    );
  }

  return <div className={`space-y-3 text-sm ${className || ""}`}>{blocks}</div>;
}
