// 官網傳承與招募區塊（2026-12-17）：校友牆、歷屆機器人檔案、
// 招募報名表、贊助感謝等級與贊助商資料。中英雙語、手機可用。
// 個資邊界：校友僅顯示本人同意公開者；報名資料僅幹部可見、
// 不公開、不自動建帳號、不寄信，送出後由幹部主動聯繫。
// 贊助等級僅為感謝呈現分類，不對應金額、不承諾回饋。
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, GraduationCap, HeartHandshake, Send, Trophy } from "lucide-react";
import {
  countView, fetchLegacyPublic, submitRecruit,
  RECRUIT_GROUPS, SPONSOR_TIERS,
  type LegacyPublic, type RecruitGroup,
} from "@/lib/legacy-api";
import { Button } from "@/components/ui/button";

type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);
const chip = "rounded-full bg-blue-700/10 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-sky-400/10 dark:text-sky-200";
const inputCls = "min-h-11 w-full rounded-xl border bg-background px-3 py-2 text-base sm:text-sm";
const labelCls = "block text-sm font-bold";

function useLegacyPublic(): LegacyPublic | null {
  const [data, setData] = useState<LegacyPublic | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchLegacyPublic().then((d) => { if (!cancelled) setData(d); });
    return () => { cancelled = true; };
  }, []);
  return data;
}

/** 校友牆 + 歷屆機器人檔案（傳承）。 */
export function LegacySection({ lang }: { lang: Lang }) {
  const data = useLegacyPublic();
  const alumni = data?.alumni ?? [];
  const robots = data?.robots ?? [];
  return (
    <section id="legacy" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-blue-700 dark:text-sky-300">
            <span className="font-mono text-blue-700/60 dark:text-sky-300/60">{"// "}</span>
            {L(lang, "Legacy", "Legacy")}
          </p>
          <h2 className="mt-2 break-words text-3xl font-black leading-snug tracking-tight sm:text-4xl">
            {L(lang, "傳承：校友與歷屆機器人", "Legacy: Alumni & Past Robots")}
          </h2>
          <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-muted-foreground">
            {L(lang,
              "學長姐把經驗一代代傳下去，機器人也留下每一年的足跡。校友資料經本人同意後才公開。",
              "Senior members pass their experience down, and every robot leaves its mark. Alumni profiles are shown only with their consent.")}
          </p>
        </div>

        <h3 className="mt-12 flex items-center gap-2 text-xl font-black">
          <GraduationCap className="h-5 w-5 text-blue-700 dark:text-sky-300" aria-hidden />
          {L(lang, "校友牆", "Alumni Wall")}
        </h3>
        {data === null ? (
          <p role="status" aria-busy="true" className="mt-6 text-muted-foreground">
            {L(lang, "校友資料載入中…", "Loading alumni…")}
          </p>
        ) : alumni.length === 0 ? (
          <p className="mt-6 rounded-3xl border border-dashed bg-card/60 p-8 text-center leading-relaxed text-muted-foreground">
            {L(lang,
              "校友資料經本人同意後陸續公開，敬請期待。",
              "Alumni profiles will appear here as graduates give their consent.")}
          </p>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {alumni.map((a) => (
              <article key={a.id} className="official-card h-full rounded-3xl border bg-card p-6">
                <div className="flex items-center gap-4">
                  {a.photoUrl
                    ? <img src={a.photoUrl} alt="" loading="lazy" decoding="async" width={64} height={64}
                        className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
                    : <div aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 text-xl font-black text-white">
                        {(lang === "en" && a.nameEn ? a.nameEn : a.name).slice(0, 1)}
                      </div>}
                  <div className="min-w-0">
                    <h4 className="truncate text-lg font-black" title={a.name}>
                      {lang === "en" && a.nameEn ? a.nameEn : a.name}
                    </h4>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {a.cohortYear && (
                        <li className={chip}>
                          {L(lang, `${a.cohortYear} 屆`, `Enrolled ${a.cohortYear}`)}
                        </li>
                      )}
                      {(lang === "en" && a.groupLabelEn ? a.groupLabelEn : a.groupLabel) && (
                        <li className={chip}>
                          {lang === "en" && a.groupLabelEn ? a.groupLabelEn : a.groupLabel}
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
                {(lang === "en" && a.destinationEn ? a.destinationEn : a.destination) && (
                  <p className="mt-4 whitespace-pre-line break-words leading-relaxed text-muted-foreground">
                    {lang === "en" && a.destinationEn ? a.destinationEn : a.destination}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}

        <h3 className="mt-14 flex items-center gap-2 text-xl font-black">
          <Bot className="h-5 w-5 text-blue-700 dark:text-sky-300" aria-hidden />
          {L(lang, "歷屆機器人檔案", "Past Robots")}
        </h3>
        {data !== null && robots.length === 0 ? (
          <p className="mt-6 rounded-3xl border border-dashed bg-card/60 p-8 text-center leading-relaxed text-muted-foreground">
            {L(lang,
              "歷屆機器人檔案整理中，確認名稱、規格與成績後陸續公開；未確認的內容不臆測補寫。",
              "Our past-robot archive is being compiled. Names, specs, and results will be published once confirmed — nothing guessed.")}
          </p>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {robots.map((r) => (
              <article key={r.id} className="official-card h-full overflow-hidden rounded-3xl border bg-card">
                {r.photoUrl && (
                  <img src={r.photoUrl} alt="" loading="lazy" decoding="async"
                    className="h-44 w-full object-cover" />
                )}
                <div className="p-6">
                  <p className="font-mono text-sm font-black tracking-widest text-blue-800 dark:text-sky-200">
                    {r.year}
                  </p>
                  <h4 className="mt-1 break-words text-lg font-black">
                    {lang === "en" && r.nameEn ? r.nameEn : r.name}
                  </h4>
                  {(lang === "en" && r.specsEn ? r.specsEn : r.specs) && (
                    <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">
                      <span className="font-bold text-foreground">{L(lang, "規格：", "Specs: ")}</span>
                      {lang === "en" && r.specsEn ? r.specsEn : r.specs}
                    </p>
                  )}
                  {(lang === "en" && r.abilitiesEn ? r.abilitiesEn : r.abilities) && (
                    <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">
                      <span className="font-bold text-foreground">{L(lang, "能力：", "Abilities: ")}</span>
                      {lang === "en" && r.abilitiesEn ? r.abilitiesEn : r.abilities}
                    </p>
                  )}
                  {(lang === "en" && r.resultsEn ? r.resultsEn : r.results) && (
                    <p className="mt-3 flex flex-wrap items-center gap-2 text-sm leading-relaxed">
                      <Trophy className="h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" aria-hidden />
                      <span className={r.resultType === "official"
                        ? "rounded-full bg-emerald-700/10 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:text-emerald-200"
                        : "rounded-full bg-amber-700/10 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-200"}>
                        {r.resultType === "official"
                          ? L(lang, "官方成績", "Official result")
                          : L(lang, "模擬／練習賽成績", "Simulation / off-season result")}
                      </span>
                      <span className="break-words">
                        {lang === "en" && r.resultsEn ? r.resultsEn : r.results}
                      </span>
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** 贊助感謝等級說明 + 後台維護的贊助商資料（沿用既有感謝牆，此為補充）。
 *  等級僅為感謝呈現分類，不對應金額、不承諾回饋。 */
export function SponsorTiers({ lang, countEnabled = true }: { lang: Lang; countEnabled?: boolean }) {
  const data = useLegacyPublic();
  const ref = useRef<HTMLDivElement>(null);
  // 贊助區塊曝光計數：進入畫面才計，每工作階段一次、不蒐集個資。
  // CMS 預覽嵌入時不計數，避免幹部預覽灌水。
  useEffect(() => {
    const el = ref.current;
    if (!countEnabled || !el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        countView("sponsor_view");
        io.disconnect();
      }
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [countEnabled]);
  const sponsors = data?.sponsors ?? [];
  const tierDesc: Record<string, [string, string]> = {
    "special-thanks": [
      "長期陪伴隊伍成長的夥伴，我們以最深的感謝列名致意。",
      "Partners who have stood by the team for the long term, listed with our deepest gratitude."],
    partner: [
      "與隊伍合作交流、共同推動 STEM 教育的夥伴。",
      "Partners who collaborate with us to advance STEM education."],
    supporter: [
      "每一份支持都讓學生走得更遠，我們同樣心懷感謝。",
      "Every contribution helps our students go further — we are equally grateful."],
  };
  return (
    <div ref={ref} className="mt-10">
      <h3 className="flex items-center gap-2 text-xl font-black">
        <HeartHandshake className="h-5 w-5 text-blue-700 dark:text-sky-300" aria-hidden />
        {L(lang, "感謝的呈現方式", "How We Say Thank You")}
      </h3>
      <p className="mt-2 max-w-3xl leading-relaxed text-muted-foreground">
        {L(lang,
          "我們以感謝牆列名、感謝狀（捐款證明由學校開立）等方式表達謝意。以下分類僅為感謝呈現的分組，不依金額分級、也不構成任何回饋承諾；實際致謝方式依學校規定與雙方聯繫確認。",
          "We express gratitude through our thank-you wall and certificates (donation receipts are issued through the school). The groupings below are only for presentation — they are not based on amounts and promise no benefits in return.")}
      </p>
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {SPONSOR_TIERS.map((tier) => {
          const members = sponsors.filter((s) => s.tier === tier.key);
          return (
            <article key={tier.key} className="official-card h-full rounded-3xl border bg-card p-7">
              <h4 className="text-lg font-black">{L(lang, tier.zh, tier.en)}</h4>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {L(lang, tierDesc[tier.key][0], tierDesc[tier.key][1])}
              </p>
              {members.length > 0 && (
                <ul className="mt-4 space-y-3">
                  {members.map((s) => (
                    <li key={s.id} className="flex flex-col items-start gap-1.5">
                      {s.logoUrl && (
                        <img src={s.logoUrl} alt="" loading="lazy" decoding="async"
                          className="h-10 w-36 max-w-full object-contain object-left" />
                      )}
                      <span className="break-words font-black tracking-tight">
                        {lang === "en" && s.nameEn ? s.nameEn : s.name}
                      </span>
                      {(s.yearsLabel || s.year) && (
                        <span className="text-xs font-semibold text-muted-foreground">
                          {s.yearsLabel || s.year}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

/** 招募報名表（官網加入區）。送出後由幹部主動聯繫；不建帳號、不寄信。 */
export function RecruitForm({ lang }: { lang: Lang }) {
  const [form, setForm] = useState({
    name: "", school: "", grade: "", groupInterest: "undecided" as RecruitGroup,
    contact: "", intro: "", consent: false, website: "",
  });
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");
  const set = (k: keyof typeof form, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError("");
    try {
      await submitRecruit(form);
      setState("done");
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message
        : L(lang, "送出失敗，請稍後再試，或直接私訊我們。", "Submission failed. Please try again or message us."));
    }
  };

  if (state === "done") {
    return (
      <div role="status" className="mx-auto mt-12 max-w-2xl rounded-3xl border bg-card p-8 text-center">
        <h3 className="text-xl font-black">{L(lang, "報名已送出，謝謝你！", "Application received — thank you!")}</h3>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {L(lang,
            "幹部會依你留下的聯絡方式主動與你聯繫。本表單不會自動建立帳號，也不會寄送確認信（寄信功能尚未啟用）；若遲遲未收到聯繫，歡迎私訊 IG @kskgfrc_7526 或寫信到 frc7526@gmail.com。",
            "Our team leaders will contact you using the details you provided. This form does not create an account or send a confirmation email (email sending is not enabled yet). If you don't hear from us, message @kskgfrc_7526 on Instagram or email frc7526@gmail.com.")}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} aria-label={L(lang, "招募報名表", "Recruitment application form")}
      className="mx-auto mt-12 max-w-2xl rounded-3xl border bg-card p-6 text-left sm:p-8">
      <h3 className="text-xl font-black">{L(lang, "線上報名", "Apply Online")}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {L(lang,
          "填寫後幹部會主動聯繫你。不會自動建立帳號，也不會寄確認信（寄信功能尚未啟用）。",
          "After you submit, our team leaders will reach out. No account is created and no confirmation email is sent (email is not enabled yet).")}
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="recruit-name" className={labelCls}>{L(lang, "姓名 *", "Name *")}</label>
          <input id="recruit-name" required maxLength={60} autoComplete="name"
            className={inputCls} value={form.name}
            onChange={(e) => set("name", e.target.value)} />
        </div>
        <div>
          <label htmlFor="recruit-school" className={labelCls}>{L(lang, "學校 *", "School *")}</label>
          <input id="recruit-school" required maxLength={80} autoComplete="organization"
            className={inputCls} value={form.school}
            onChange={(e) => set("school", e.target.value)} />
        </div>
        <div>
          <label htmlFor="recruit-grade" className={labelCls}>{L(lang, "年級", "Grade")}</label>
          <select id="recruit-grade" className={inputCls} value={form.grade}
            onChange={(e) => set("grade", e.target.value)}>
            <option value="">{L(lang, "請選擇", "Select")}</option>
            <option value="高一">{L(lang, "高一", "Grade 10")}</option>
            <option value="高二">{L(lang, "高二", "Grade 11")}</option>
            <option value="高三">{L(lang, "高三", "Grade 12")}</option>
            <option value="其他">{L(lang, "其他", "Other")}</option>
          </select>
        </div>
        <div>
          <label htmlFor="recruit-group" className={labelCls}>{L(lang, "想加入的組別 *", "Group you want to join *")}</label>
          <select id="recruit-group" required className={inputCls} value={form.groupInterest}
            onChange={(e) => set("groupInterest", e.target.value)}>
            {RECRUIT_GROUPS.map((g) => (
              <option key={g.key} value={g.key}>{L(lang, g.zh, g.en)}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="recruit-contact" className={labelCls}>
            {L(lang, "聯絡方式 *（IG 帳號、Email 或電話擇一，幹部用這個聯繫你）",
              "Contact * (Instagram, email, or phone — leaders will reach you here)")}
          </label>
          <input id="recruit-contact" required maxLength={120} className={inputCls}
            value={form.contact} onChange={(e) => set("contact", e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="recruit-intro" className={labelCls}>{L(lang, "自我介紹", "About yourself")}</label>
          <textarea id="recruit-intro" rows={4} maxLength={2000} className={inputCls}
            placeholder={L(lang, "興趣、經驗、為什麼想加入 7526…", "Your interests, experience, and why you want to join 7526…")}
            value={form.intro} onChange={(e) => set("intro", e.target.value)} />
        </div>
      </div>
      {/* 蜜罐：真人看不到，機器人填了會被靜默擋下。 */}
      <div aria-hidden className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
        <label htmlFor="recruit-website">Website</label>
        <input id="recruit-website" tabIndex={-1} autoComplete="off" value={form.website}
          onChange={(e) => set("website", e.target.value)} />
      </div>
      <div className="mt-5 rounded-2xl bg-muted p-4 text-sm leading-relaxed text-muted-foreground">
        <p className="font-bold text-foreground">{L(lang, "個資蒐集說明", "Privacy notice")}</p>
        <p className="mt-1">
          {L(lang,
            "我們蒐集姓名、學校、年級、想加入組別、聯絡方式與自我介紹，僅用於招募聯繫與審核；資料只供隊伍幹部/管理員查看，不會公開，也不會提供給第三方。你可隨時寫信到 frc7526@gmail.com 要求查詢或刪除你的報名資料。",
            "We collect your name, school, grade, preferred group, contact details, and introduction solely for recruitment contact and review. Only team leaders can view it; it is never published or shared with third parties. Email frc7526@gmail.com anytime to request access or deletion.")}
        </p>
        <label htmlFor="recruit-consent" className="mt-3 flex min-h-11 cursor-pointer items-start gap-2.5 font-bold text-foreground">
          <input id="recruit-consent" type="checkbox" required checked={form.consent}
            onChange={(e) => set("consent", e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0" />
          <span>{L(lang, "我同意上述個資蒐集與使用方式 *", "I agree to the collection and use described above *")}</span>
        </label>
      </div>
      {state === "error" && (
        <p role="alert" className="mt-4 rounded-2xl bg-red-700/10 p-4 text-sm font-semibold text-red-800 dark:text-red-200">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={state === "sending" || !form.consent}
        aria-busy={state === "sending"}
        className="official-glow mt-6 min-h-12 w-full rounded-full bg-gradient-to-r from-blue-700 to-violet-700 text-white shadow-lg shadow-blue-700/30 hover:from-blue-600 hover:to-violet-600 sm:w-auto sm:px-10">
        <Send className="mr-1.5 h-4 w-4" aria-hidden />
        {state === "sending"
          ? L(lang, "送出中…", "Submitting…")
          : L(lang, "送出報名", "Submit application")}
      </Button>
    </form>
  );
}
