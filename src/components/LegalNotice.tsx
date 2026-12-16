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
  const shownRef = useRef(false);

  useEffect(() => {
    if (pathname === "/legal" || shownRef.current) return;
    shownRef.current = true;
    // 稍等頁面先呈現再彈，避免首屏閃爍；每次進入都彈，不記住同意。
    const t = window.setTimeout(() => setOpen(true), 400);
    return () => window.clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (open) agreeRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const doc = LEGAL_DOCUMENTS.find((d) => d.id === tab) ?? LEGAL_DOCUMENTS[0];

  const agree = () => setOpen(false);

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog" aria-modal="true" aria-labelledby="legal-notice-title">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-background shadow-2xl sm:rounded-3xl">
        <div className="border-b px-5 py-4 sm:px-7">
          <h2 id="legal-notice-title" className="text-lg font-black sm:text-xl">
            📜 法律文件
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            進入網站前請閱讀使用條款、隱私權政策與免責聲明。版本 {LEGAL_VERSION}，{LEGAL_EFFECTIVE_DATE}生效；每次進入網站都會顯示，閱讀後按同意關閉。
          </p>
          <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="法律文件">
            {LEGAL_DOCUMENTS.map((d) => (
              <button key={d.id} type="button" role="tab" aria-selected={tab === d.id}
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
        <div className="overflow-y-auto px-5 py-4 sm:px-7" tabIndex={0}
          aria-label={`${doc.title}內容`}>
          <LegalDocumentBody doc={doc} />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t px-5 py-4 sm:px-7">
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
