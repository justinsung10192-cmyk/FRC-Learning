// 法律文件彈窗（2026-12-16 使用者指示：加入法律文件，進入網站時彈窗顯示）。
// 使用者 2026-12-16 更正：每次進入網頁都要彈，不記住同意跳過。
// 每次載入彈出使用條款／隱私權政策／免責聲明，按「我已閱讀並同意」關閉；
// 同一次瀏覽內切換頁面不重複彈（下次重新進入再彈）。官網、遊戲、登入區都涵蓋，
// 只有 /legal 固定頁面本身不彈（正在閱讀文件）。
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LEGAL_DOCUMENTS,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_VERSION,
  type LegalDocument,
} from "@/lib/legal-documents";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";

export function LegalDocumentBody({ doc }: { doc: LegalDocument }) {
  return (
    <div>
      <p className="text-sm leading-relaxed text-muted-foreground">{doc.summary}</p>
      {doc.sections.map((s) => (
        <section key={s.heading} className="mt-5">
          <h3 className="font-bold">{s.heading}</h3>
          {s.paragraphs.map((p, i) => (
            <p key={i} className="mt-2 text-sm leading-relaxed">{p}</p>
          ))}
        </section>
      ))}
    </div>
  );
}

export default function LegalNotice() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<LegalDocument["id"]>("terms");
  const agreeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef(false);

  useEffect(() => {
    if (pathname === "/legal" || shownRef.current) return;
    shownRef.current = true;
    // 稍等頁面先呈現再彈，避免首屏閃爍；每次進入都彈，不記住同意。
    const t = window.setTimeout(() => setOpen(true), 400);
    return () => window.clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const el = dialogRef.current;
    // 焦點管理（aria-modal 自訂 dialog，比照 CMS 全螢幕預覽慣例）：
    // 開啟時記下原焦點並移入同意鈕，Tab 圈閉在彈窗內（aria-modal
    // 承諾背景不可操作，焦點跑到背景連結/按鈕會讓鍵盤與螢幕閱讀器
    // 使用者在看不見的頁面上操作），關閉後回復原焦點；開啟期間鎖
    // 背景捲動（手機底部彈窗滑動不帶動後方頁面）。
    // 刻意不做 Esc 關閉：使用者指示按「我已閱讀並同意」才關閉，
    // Esc 繞過等於沒同意就進入。
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement : null;
    agreeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !el) return;
      const focusables = Array.from(el.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
      )).filter((n) => n.getClientRects().length > 0);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !el.contains(active))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (active === last || !el.contains(active))) {
        e.preventDefault(); first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [open]);

  if (!open) return null;

  const doc = LEGAL_DOCUMENTS.find((d) => d.id === tab) ?? LEGAL_DOCUMENTS[0];

  const agree = () => setOpen(false);

  return (
    <div ref={dialogRef} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog" aria-modal="true" aria-labelledby="legal-notice-title">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-background shadow-2xl sm:rounded-3xl">
        <div className="border-b py-4 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:pl-[max(1.75rem,env(safe-area-inset-left))] sm:pr-[max(1.75rem,env(safe-area-inset-right))]">
          <h2 id="legal-notice-title" className="text-lg font-black sm:text-xl">
            📜 法律文件
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            進入網站前請閱讀使用條款、隱私權政策與免責聲明。版本 {LEGAL_VERSION}，{LEGAL_EFFECTIVE_DATE}生效；每次進入網站都會顯示，閱讀後按同意關閉。
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="法律文件" onKeyDown={radioGroupKeyDown}>
            {LEGAL_DOCUMENTS.map((d, dIdx) => (
              <button key={d.id} type="button" role="radio" aria-checked={tab === d.id}
                tabIndex={radioTabIndex(dIdx, LEGAL_DOCUMENTS.findIndex((x) => x.id === tab) >= 0 ? LEGAL_DOCUMENTS.findIndex((x) => x.id === tab) : null)}
                onClick={() => setTab(d.id)}
                className={`min-h-11 rounded-full px-4 text-sm font-bold transition-colors ${
                  tab === d.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}>
                {d.title}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-y-auto py-4 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:pl-[max(1.75rem,env(safe-area-inset-left))] sm:pr-[max(1.75rem,env(safe-area-inset-right))]" tabIndex={0}
          aria-label={`${doc.title}內容`}>
          <LegalDocumentBody doc={doc} />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t py-4 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:pl-[max(1.75rem,env(safe-area-inset-left))] sm:pr-[max(1.75rem,env(safe-area-inset-right))]" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
          <Link to={`/legal#${doc.id}`} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline-offset-4 hover:underline">
            在新分頁開啟完整文件
          </Link>
          <button ref={agreeRef} type="button" onClick={agree}
            className="ml-auto min-h-12 rounded-full bg-primary px-6 font-black text-primary-foreground transition-opacity hover:opacity-90">
            我已閱讀並同意
          </button>
        </div>
      </div>
    </div>
  );
}
