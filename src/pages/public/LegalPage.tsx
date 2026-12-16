// 法律文件固定頁面（/legal，公開）：使用條款、隱私權政策、免責聲明
// 隨時可查，頁尾連結連到這裡的對應錨點。內容與進入網站彈窗共用
// lib/legal-documents.ts，版本更新只改一處。
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { LegalDocumentBody } from "@/components/LegalNotice";
import {
  LEGAL_DOCUMENTS,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_VERSION,
} from "@/lib/legal-documents";

export default function LegalPage() {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    el?.scrollIntoView({ block: "start" });
  }, [hash]);

  return (
    <div className="min-h-dvh bg-background">
      <main className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-6">
        <Link to="/" className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline-offset-4 hover:underline">
          ← 回到 FRC Team 7526 官方網站
        </Link>
        <h1 className="mt-2 text-3xl font-black">法律文件</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          版本 {LEGAL_VERSION}，{LEGAL_EFFECTIVE_DATE}生效。如有疑問，請洽隊伍管理員或寫信至 frc7526@gmail.com。
        </p>
        <nav aria-label="法律文件目錄" className="mt-5 flex flex-wrap gap-2">
          {LEGAL_DOCUMENTS.map((d) => (
            <a key={d.id} href={`#${d.id}`}
              className="inline-flex min-h-11 items-center rounded-full bg-muted px-4 text-sm font-bold hover:text-primary">
              {d.title}
            </a>
          ))}
        </nav>
        {LEGAL_DOCUMENTS.map((d) => (
          <section key={d.id} id={d.id} className="mt-12 scroll-mt-6 border-t pt-8">
            <h2 className="text-2xl font-black">{d.title}</h2>
            <div className="mt-4">
              <LegalDocumentBody doc={d} />
            </div>
          </section>
        ))}
        <footer className="mt-14 border-t pt-6 text-sm text-muted-foreground">
          <p>
            <Link to="/" className="font-bold text-primary underline-offset-4 hover:underline">官方網站</Link>
            {" · "}
            <Link to="/game" className="font-bold text-primary underline-offset-4 hover:underline">機器人遊戲</Link>
            {" · "}
            <a href="/privacy.html" className="font-bold text-primary underline-offset-4 hover:underline">隱私權政策（靜態版）</a>
          </p>
        </footer>
      </main>
    </div>
  );
}
