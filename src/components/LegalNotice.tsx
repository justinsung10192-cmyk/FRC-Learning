// 法律文件內文元件（/legal 固定頁使用）。
// 2026-12-23 使用者指示：移除進站法律彈窗，法律文件只放頁尾連結
// （官網頁尾使用條款／隱私權政策／免責聲明 → /legal#terms 等）。
import type { LegalDocument } from "@/lib/legal-documents";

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
