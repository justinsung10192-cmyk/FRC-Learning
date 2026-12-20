import { radioGroupKeyDown } from "@/lib/quiz-keyboard";
// FRC 7526 官方網站（公開頁，未登入可看），中英雙語 + 互動。
// 公開事實以資料盤點結論（2026-12-15 交叉核對使用者最新事實、Drive 最新公開文件、
// TBA / FIRST 官方 / IG / 學校新聞）為準；個資與內部資料不上本頁。
// 成績分層標示：FIRST 官方紀錄與模擬賽 / off-season 隊伍紀錄分開呈現，
// 絕不把模擬賽成績寫成 FIRST 官方獎項。贊助分級金額未定稿，不公開數字。
// 視覺：Canvas 粒子、捲動進度、方向性 Reveal、3D tilt、時間軸描繪等，
// 動畫僅用 transform / opacity，支援 prefers-reduced-motion。
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Award, Bot, Cable, CalendarClock, ChevronDown, Code2,
  DraftingCompass, ExternalLink, Facebook, Globe, GraduationCap, HandHeart,
  HeartHandshake, Instagram, Lightbulb, LogIn, Megaphone, Menu, Package,
  Mail, Rocket, Route, ShieldCheck, Sparkles, Sprout, Trophy, UserPlus, Users,
  Wrench, X,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { fetchPublicMembers, PUBLIC_GROUPS, type PublicMember } from "@/lib/public-profile-api";
import { countdownParts } from "@/lib/season";
import { dateTimeAttr } from "@/lib/format";
import { fetchSiteContent, fetchDraftPreviewContent, pick, safeHref, DEFAULT_SITE_CONTENT, DEFAULT_SECTION_ORDER, type SiteContent } from "@/lib/site-content";
import { Button } from "@/components/ui/button";
import { LegacySection, RecruitForm, SponsorTiers } from "./legacy-sections";
import { countView } from "@/lib/legacy-api";
import { EXTERNAL_REL, NewWindowHint, isExternalHref } from "@/components/external-link";

/** 遊戲入口卡片：遊戲本體在獨立介面 /game（不嵌官網捲軸、遊玩時無官網導覽列），
 *  官網只放入口，Three.js 完全不在官網載入。CMS 區塊開關仍控制本入口顯示。 */
function RobotGameEntry({ lang }: { lang: Lang }) {
  const href = lang === "en" ? "/game?lang=en" : "/game";
  const steps = [
    L(lang, "🔧 組裝或加工製作部件", "🔧 Build or machine your parts"),
    L(lang, "🧩 拼積木程式（簡單／進階）", "🧩 Block code (simple / advanced)"),
    L(lang, "🏟️ 三打三上場比賽", "🏟️ Play a 3v3 match"),
  ];
  return (
    <div className="overflow-hidden rounded-3xl border bg-slate-950 text-white shadow-2xl">
      <div className="grid md:grid-cols-2">
        <img src="/videos/robot-game-intro-poster.jpg" loading="lazy" decoding="async"
          alt={L(lang, "2026 REBUILT 機器人遊戲比賽畫面", "2026 REBUILT robot game match")}
          className="h-56 w-full object-cover md:h-full md:min-h-80" />
        <div className="flex flex-col justify-center gap-4 p-6 sm:p-8">
          <p className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-amber-500 px-3 py-1 text-xs font-black text-slate-950">
              📱 {L(lang, "建議橫螢幕遊玩", "Landscape recommended")}</span>
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-black">
              {L(lang, "免登入・小孩大人都能玩", "No login · fun for all ages")}</span>
          </p>
          <ol className="grid gap-2 text-base font-black sm:text-lg">
            {steps.map((step, i) => (
              <li key={step} className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 font-black">{i + 1}</span>
                {step}</li>
            ))}
          </ol>
          <p className="text-sm leading-relaxed text-slate-300">
            {L(lang, "點下去進入獨立遊戲介面，畫面佔滿、全螢幕遊玩；你的組裝和程式會自動保存，隨時回來接著玩。",
              "Tap to enter the standalone game — full-screen play, and your build and program are saved automatically.")}</p>
          <Link to={href}
            className="inline-flex min-h-14 items-center justify-center rounded-full bg-amber-500 px-8 text-lg font-black text-slate-950 shadow-lg transition-transform hover:scale-105 hover:bg-amber-400">
            🎮 {L(lang, "進入遊戲，開始玩！", "Enter the game!")}</Link>
        </div>
      </div>
    </div>
  );
}
const IG_URL = "https://www.instagram.com/kskgfrc_7526/";
const FB_URL = "https://www.facebook.com/FRC7526";
const TBA_URL = "https://www.thebluealliance.com/team/7526";
// FIRST 官方 FRC Events 隊伍頁（7526 歷年官方紀錄）
const FIRST_URL = "https://frc-events.firstinspires.org/team/7526";
type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);
const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** CMS 數值呈現夾限：舊資料超出後端範圍時不破版（不改 CMS 本身）。 */
const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
};
/** 外部連結屬性：只有 http(s) 才開新分頁，錨點/mailto 不加。 */
const extProps = (href: string) =>
  isExternalHref(href) ? { target: "_blank", rel: EXTERNAL_REL } as const : {};
/** 外部連結才附「另開新視窗」sr-only 提示（與 extProps 同條件）。 */
const extHint = (href: string, lang: Lang) =>
  isExternalHref(href) ? <NewWindowHint en={lang === "en"} /> : null;

/* ---------- 視覺元件（精簡、transform/opacity only） ---------- */

function Reveal({ children, className = "", delay = 0, dir = "up", block }:
  { children: ReactNode; className?: string; delay?: number; dir?: "up" | "left" | "right" | "zoom"; block?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 無 IntersectionObserver 或使用者要求減少動態：直接顯示，內容不被動畫藏住。
    if (reducedMotion() || typeof IntersectionObserver === "undefined") {
      el.classList.add("is-visible");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { el.classList.add("is-visible"); io.disconnect(); } }),
      { threshold: 0.05, rootMargin: "0px 0px -4% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} data-cms-block={block} className={`official-reveal official-reveal-${dir} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>{children}</div>
  );
}

function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  // 年份類數字（2018/2019）直接顯示，不從 0 數起造成誤讀。
  const isYear = value >= 1900 && value <= 2100;
  const [shown, setShown] = useState(isYear ? value : 0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (isYear || reducedMotion()) { setShown(value); return; }
    let raf = 0;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / 1300);
        setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, isYear]);
  return (
    <span ref={ref}>
      <span aria-hidden>{shown}{suffix}</span>
      <span className="sr-only">{value}{suffix}</span>
    </span>
  );
}

/** Hero 低密度粒子 + 電路連線；依寬度縮減數量，離屏/分頁隱藏時暫停，reduced-motion 關閉。 */
function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reducedMotion()) return;
    // 省流量模式不跑粒子，首屏只留漸層背景。
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0, running = false, inView = false, w = 0, h = 0, last = 0;
    type P = { x: number; y: number; vx: number; vy: number; r: number };
    let pts: P[] = [];
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      w = canvas.width = Math.max(1, Math.floor(rect?.width ?? 0));
      h = canvas.height = Math.max(1, Math.floor(rect?.height ?? 0));
      const lowPower = (navigator.hardwareConcurrency || 4) <= 4;
      const count = Math.min(lowPower ? 36 : 64, Math.max(14, Math.floor(w / (lowPower ? 32 : 20)))); // 手機/低階裝置自動低密度
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.6 + 0.8,
      }));
    };
    const step = (now = 0) => {
      if (!running) return;
      raf = requestAnimationFrame(step);
      if (now - last < 33) return; // 約 30fps 足夠，省電且不搶主執行緒
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
      }
      ctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const a = pts[i], b = pts[j];
          const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < 12100) { // 110px 內連線，近者較亮（電路走線感）
            ctx.strokeStyle = `rgba(125,211,252,${(1 - d2 / 12100) * 0.28})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); // 直角走線
          }
        }
      }
      ctx.fillStyle = "rgba(186,230,253,0.75)";
      for (const p of pts) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
    };
    const setRunning = (on: boolean) => {
      if (on === running) return;
      running = on;
      if (on) raf = requestAnimationFrame(step); else cancelAnimationFrame(raf);
    };
    resize();
    const io = new IntersectionObserver((e) => {
      inView = e[0].isIntersecting;
      setRunning(inView && !document.hidden);
    });
    io.observe(canvas);
    // 分頁恢復時只在 Hero 仍在畫面內才重啟（舊版會在離屏時也重啟）。
    const onVis = () => setRunning(inView && !document.hidden);
    document.addEventListener("visibilitychange", onVis);
    // 手機捲動時網址列伸縮會頻繁觸發 resize：寬度沒變就不重建粒子。
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const width = Math.floor(canvas.parentElement?.getBoundingClientRect().width ?? 0);
        if (Math.abs(width - w) > 24) resize();
      }, 180);
    };
    window.addEventListener("resize", onResize);
    return () => {
      setRunning(false); io.disconnect();
      window.clearTimeout(resizeTimer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full opacity-70" />;
}

/** 桌機 3D tilt + glare（CSS 變數驅動）；觸控與 reduced-motion 不啟用。 */
function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(px - 0.5) * 10}deg`);
      el.style.setProperty("--rx", `${(0.5 - py) * 10}deg`);
      el.style.setProperty("--mx", `${px * 100}%`);
      el.style.setProperty("--my", `${py * 100}%`);
    };
    const leave = () => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, []);
  return <div ref={ref} className={`official-tilt ${className}`}>{children}</div>;
}

/** 捲動描繪時間軸：進度線 scaleY + 節點依序點亮（直接操作 DOM，不觸發 re-render）。 */
function HistoryTimeline({ items }: { items: { year: string; text: string }[] }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const line = el.querySelector<HTMLElement>(".official-timeline-line");
    const nodes = Array.from(el.querySelectorAll<HTMLElement>(".official-timeline-node"));
    if (reducedMotion()) {
      if (line) line.style.transform = "scaleY(1)";
      nodes.forEach((n) => n.classList.add("is-lit"));
      return;
    }
    let raf = 0, ticking = false;
    const update = () => {
      ticking = false;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (window.innerHeight * 0.78 - r.top) / Math.max(1, r.height)));
      if (line) line.style.transform = `scaleY(${p})`;
      nodes.forEach((n, i) => n.classList.toggle("is-lit", p >= (i + 0.4) / nodes.length));
    };
    const onScroll = () => { if (!ticking) { ticking = true; raf = requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
    // CMS 非同步載入後節點數會變，依內容鍵重綁（避免舊節點清單）。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.map((h) => h.year).join("|")]);
  return (
    <ol ref={ref} className="relative mt-8 space-y-6 pl-8">
      <span aria-hidden className="absolute bottom-1 left-[7px] top-1 w-0.5 rounded bg-border" />
      <span aria-hidden className="official-timeline-line absolute bottom-1 left-[7px] top-1 w-0.5 origin-top rounded bg-gradient-to-b from-sky-500 to-violet-600" style={{ transform: "scaleY(0)" }} />
      {items.map((h, i) => (
        <li key={`${h.year}-${i}`} className="relative">
          <span aria-hidden className="official-timeline-node absolute -left-8 top-1 h-4 w-4 rounded-full border-4 border-background bg-muted-foreground/40 shadow" />
          <p className="font-mono font-black text-blue-700 dark:text-sky-300">{h.year}</p>
          <p className="mt-0.5 break-words leading-relaxed text-muted-foreground">{h.text}</p>
        </li>
      ))}
    </ol>
  );
}

const GROUP_ICONS = [Cable, Wrench, Megaphone];
const GROUP_COLORS = [
  "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
];
const chip = "rounded-full bg-blue-700/10 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-sky-400/10 dark:text-sky-200";
const eyebrowCls = "text-sm font-bold uppercase tracking-[0.2em] text-blue-700 dark:text-sky-300";
const gradBtn = "official-glow rounded-full bg-gradient-to-r from-blue-700 to-violet-700 px-7 text-white shadow-lg shadow-blue-700/30 transition-transform hover:scale-105 hover:from-blue-600 hover:to-violet-600";

function content(lang: Lang) {
  const zh = lang === "zh";
  return {
    nav: [
      { href: "#about", label: L(lang, "關於我們", "About") },
      { href: "#teams", label: L(lang, "組別介紹", "Teams") },
      { href: "#seasons", label: L(lang, "賽季成績", "Seasons") },
      { href: "#outreach", label: L(lang, "推廣活動", "Outreach") },
      { href: "#season-calendar", label: L(lang, "賽季倒數", "Countdown") },
      { href: "#sponsors", label: L(lang, "贊助我們", "Sponsor") },
      { href: "#members", label: L(lang, "隊員與老師", "Members") },
      { href: "#legacy", label: L(lang, "校友與機器人", "Alumni & Robots") },
      { href: "#join", label: L(lang, "加入我們", "Join Us") },
      { href: "#media", label: L(lang, "媒體紀錄", "Media") },
      { href: "#faq", label: "FAQ" },
    ],
    heroBadge: L(lang, "高雄中學 × 高雄女中 聯隊", "Kaohsiung Senior High × Kaohsiung Girls' Senior High"),
    heroDesc: L(lang,
      "我們是來自高雄的 FIRST Robotics Competition 隊伍。每年賽季，我們在有限時間內完成機器人的設計、加工、配電與程式，與聯盟夥伴一起站上賽場——把想法，做成會動的機器人。",
      "We are a FIRST Robotics Competition team from Kaohsiung, Taiwan. Every season we design, build, wire, and program a competition robot under tight deadlines — turning ideas into a machine that moves."),
    heroSlogan: "WTT, Welcome to the team. A team makes the world of STEM!",
    heroJoin: L(lang, "加入我們", "Join Us"),
    heroAbout: L(lang, "認識 7526", "Meet 7526"),
    heroSponsor: L(lang, "贊助我們", "Sponsor Us"),
    stats: [
      { value: 2018, suffix: "", label: L(lang, "隊伍成立", "Founded") },
      { value: 2019, suffix: "", label: "FIRST Rookie Year" },
      { value: 5, suffix: zh ? " 賽季" : "", label: L(lang, "官方賽參賽賽季", "Official seasons played") },
      { value: -1, suffix: zh ? " 人" : "", label: L(lang, "目前在隊成員", "Active members") },
    ],
    aboutTitle: L(lang, "關於我們", "About Us"),
    aboutDesc: L(lang,
      "FRC 7526「Welcome to Team」由高雄中學與高雄女中學生共同組成，2018 年成立，2019 年以 Rookie 身分首度參與 FIRST Robotics Competition。",
      "FRC 7526 \"Welcome to Team\" brings together students from Kaohsiung Senior High School and Kaohsiung Girls' Senior High School. Founded in 2018, the team entered the FIRST Robotics Competition as a rookie in 2019."),
    aboutCards: [
      { icon: Bot, color: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
        title: L(lang, "什麼是 FRC？", "What is FRC?"),
        desc: L(lang, "FIRST Robotics Competition 是全球高中生參與的機器人競賽。每年公布新的賽季主題，隊伍必須在短時間內完成設計、製造與程式，並在賽場上與其他隊伍組成聯盟合作競技。",
          "The FIRST Robotics Competition is a global high-school robotics program. With a new game every year, teams design, manufacture, and program a robot in a short build season, then compete in alliances with other teams.") },
      { icon: Users, color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
        title: L(lang, "兩校聯隊", "A Two-School Team"),
        desc: L(lang, "7526 由雄中與雄女學生跨校組成。不同學校、不同專長的成員在同一支隊伍裡分工合作，在程式配電、加工繪圖、公關行政三組中一起完成每一台機器人。",
          "Team 7526 unites students from two schools. Members with different strengths work side by side in three teams — programming & electrical, fabrication & design, and PR & administration — to build every robot together.") },
      { icon: Rocket, color: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
        title: L(lang, "學的不只是機器人", "More Than Robots"),
        desc: L(lang, "除了工程實作，隊員也在賽季中練習專案管理、知識傳承與對外溝通：拉贊助、辦推廣活動、寫公關信，把一支學生隊伍真正運作起來。",
          "Beyond engineering, members practice project management, mentorship, and outreach: raising sponsorship, running outreach, and writing to partners — learning to truly run a student team.") },
    ],
    historyTitle: L(lang, "歷史沿革", "Our History"),
    history: [
      { year: "2018", text: L(lang, "隊伍成立，雄中與雄女學生共同組成 7526。", "Team founded by students from both schools.") },
      { year: "2019", text: L(lang, "以 Rookie 身分首度參與 FRC，前往 Southern Cross Regional；同年參與 Taiwan Off-Season。", "Rookie season — first FRC event at the Southern Cross Regional, plus the Taiwan Off-Season.") },
      { year: "2020–2021", text: L(lang, "正式賽事受影響期間，以模擬賽與 At Home 挑戰延續訓練與實戰經驗。", "Kept training through simulation events and the At Home challenge while in-person events were disrupted.") },
      { year: "2022", text: L(lang, "重返實體賽場，參與 New Taipei City x Hon Hai Regional。", "Returned to in-person competition at the New Taipei City x Hon Hai Regional.") },
      { year: "2023–2024", text: L(lang, "雄中、雄女成員與岡山高中 8169 聯隊參賽；2023 年於 San Francisco Regional 獲 Judges' Award（登記於 8169 名下）。", "Members competed jointly with Kangshan Senior High's Team 8169, winning the Judges' Award at the 2023 San Francisco Regional (registered under 8169).") },
      { year: "2025", text: L(lang, "以 7526 名義參與 New Taipei City Regional 與 Taiwan Playoff。", "Competed as Team 7526 at the New Taipei City Regional and Taiwan Playoff.") },
      { year: "2026", text: L(lang, "與 8169 聯隊赴土耳其參賽，未得名。", "Competed in Türkiye jointly with Team 8169; no placement.") },
      { year: "2027", text: L(lang, "計畫參與南科模擬賽，主要完善教學系統與知識傳承。", "Planning to join the STSP simulation event, focusing on our learning system and knowledge transfer.") },
    ],
    cultureTitle: L(lang, "隊伍理念與文化", "Our Culture & Values"),
    cultureDesc: L(lang,
      "隊名「Welcome to Team」不只是名字，更是我們對每一位新成員的邀請：不論你來自哪間學校、有沒有基礎，只要願意投入，這裡就有你的位置。",
      "\"Welcome to Team\" is more than our name — it is our invitation to every new member. Whatever your school or starting point, if you are willing to commit, there is a place for you here."),
    cultureCards: [
      { icon: Sprout, title: L(lang, "天生我材必有用", "Every Talent Has Its Place"),
        desc: L(lang, "程式配電、加工繪圖、公關行政——每種專長都是機器人不可或缺的一環。我們相信每個人都有能發揮的位置，重點是找到它、並把它做到最好。",
          "Programming & electrical, fabrication & design, PR & administration — every skill is essential to the robot. Everyone has a place to shine; the journey is finding it and doing it well.") },
      { icon: HeartHandshake, title: L(lang, "包容・創新・合作", "Inclusion · Innovation · Teamwork"),
        desc: L(lang, "跨校組成的隊伍，讓我們習慣聆聽不同背景的想法；賽季的壓力，則逼我們大膽創新、緊密合作。包容、創新、合作，是 7526 的日常工作方式。",
          "A two-school team teaches us to listen across backgrounds; season pressure pushes us to innovate boldly and cooperate closely. Inclusion, innovation, and teamwork are how 7526 works every day.") },
      { icon: Wrench, title: L(lang, "實作精神", "Learning by Building"),
        desc: L(lang, "我們不只在課堂裡學 STEM，更親手把想法做成機器人：畫圖、加工、接線、寫程式，在試錯與迭代中學會真正的工程。",
          "We do not just study STEM in class — we build it. Drawing, machining, wiring, and coding, we learn real engineering through trial, error, and iteration.") },
      { icon: HandHeart, title: L(lang, "互助與感恩", "Mutual Help & Gratitude"),
        desc: L(lang, "學長姐把知識一代代傳下去，隊員在賽場上互相支援；我們也感謝學校、家長、贊助夥伴與聯盟隊伍，讓學生隊伍能走得更遠。",
          "Senior members pass knowledge down, teammates support each other on and off the field, and we are grateful to our schools, families, sponsors, and alliance partners who help a student team go further.") },
    ],
    teamsTitle: L(lang, "組別介紹與培訓路徑", "Our Teams & Training Path"),
    teamsDesc: L(lang, "目前隊伍分為三組：程式配電、加工繪圖、公關行政。教學平台的程式主線對應程式配電組，繪圖（Fusion）與加工主線對應加工繪圖組；公關行政組則在實作中學習對外溝通與隊務運作。機器人程式使用 Java。",
      "The team has three groups: Programming & Electrical, Fabrication & Design, and PR & Administration. The learning platform's programming track maps to the first group, and its CAD (Fusion) and machining tracks map to the second. Our robot code is written in Java."),
    groups: [
      { title: L(lang, "程式配電組", "Programming & Electrical"), en: "Programming & Electrical",
        desc: L(lang, "負責機器人程式（Java）與電路配置：馬達、感測器與控制系統接線，以及讓機器人自主行動與受控操作的程式碼。對應教學平台的程式主線。",
          "Responsible for robot code (Java) and electrical layout: motors, sensors, control wiring, and the software for autonomous and driver-controlled operation. Maps to the learning platform's programming track."),
        work: L(lang, "Java 程式開發、電路配置與接線、感測器整合、自動模式與操作介面。", "Java programming, electrical layout and wiring, sensor integration, autonomous routines, and driver controls."),
        skills: ["Java", L(lang, "電路配置", "Wiring"), L(lang, "感測器與控制", "Sensors & control")],
        fit: L(lang, "喜歡程式邏輯、電子電路或想學寫程式的人。", "Students into programming logic, electronics, or eager to learn to code.") },
      { title: L(lang, "加工繪圖組", "Fabrication & Design"), en: "Fabrication & Design",
        desc: L(lang, "從 Fusion 3D 繪圖與機構設計，到機械加工與整機組裝：先在電腦裡把機器人做一遍，再把圖面變成場上跑得動的實體。對應教學平台的繪圖與加工主線。",
          "From Fusion 3D modeling and mechanism design to machining and full assembly — building the robot in the computer first, then in real life. Maps to the learning platform's CAD and machining tracks."),
        work: L(lang, "機構設計與 3D 建模、零件加工、整機組裝、賽場維修與保養。", "Mechanism design and 3D modeling, part fabrication, assembly, pit repairs and maintenance."),
        skills: ["Fusion 3D", L(lang, "機械加工", "Machining"), L(lang, "組裝調整", "Assembly")],
        fit: L(lang, "喜歡畫圖、動手做、對機械結構有興趣的人。", "Students who like drawing, building, and mechanical structures.") },
      { title: L(lang, "公關行政組", "PR & Administration"), en: "PR & Administration",
        desc: L(lang, "對外窗口與隊務行政：贊助洽談、社群經營、招生聯繫、推廣活動與文件紀錄，讓更多人認識 7526，也讓隊伍運作順暢。",
          "The team's public face and administration: sponsorship outreach, social media, recruitment contact, outreach events, and documentation."),
        work: L(lang, "贊助洽談、社群內容、招生聯繫、推廣活動籌辦、行政文件與紀錄。", "Sponsorship outreach, social content, recruitment contact, outreach planning, and administration."),
        skills: [L(lang, "溝通協調", "Communication"), L(lang, "社群經營", "Social media"), L(lang, "活動企劃", "Event planning")],
        fit: L(lang, "擅長溝通、寫作、設計或活動企劃的人。", "Students strong in communication, writing, design, or event planning.") },
    ],
    workLabel: L(lang, "工作內容", "What we do"),
    skillsLabel: L(lang, "會學到的技能", "Skills you will learn"),
    fitLabel: L(lang, "適合對象", "Who it suits"),
    skillTitle: L(lang, "技能樹：從入門到賽季實戰", "Skill Tree: From Basics to the Field"),
    skillDesc: L(lang, "教學平台六條技能主線（程式、繪圖、加工、配電與氣動、比賽實務、公關行政）配合 SOP 文件與學長姐帶練進行知識傳承，新成員沿著三個階段逐步成長。",
      "The six learning tracks — programming, CAD, machining, electrical & pneumatics, competition practice, and outreach/administration — are passed down through SOP documents and senior-led practice, in three stages."),
    skillStages: [
      { stage: "LV.1", title: L(lang, "入門", "Foundations"),
        points: [L(lang, "基礎課程與工具安全", "Core lessons & tool safety"), L(lang, "跟著學長姐實作練習", "Guided hands-on practice"), L(lang, "認識賽制與隊伍分工", "Game format & team roles")] },
      { stage: "LV.2", title: L(lang, "進階", "Advanced"),
        points: [L(lang, "專題實作與子系統負責", "Projects & subsystem ownership"), L(lang, "撰寫與維護 SOP 文件", "Writing & maintaining SOPs"), L(lang, "帶領新成員練習", "Mentoring newer members")] },
      { stage: "LV.3", title: L(lang, "賽季實戰", "Season Ready"),
        points: [L(lang, "六週建置期衝刺", "Six-week build sprint"), L(lang, "賽場維修與策略執行", "Pit repairs & match strategy"), L(lang, "對外推廣與活動帶領", "Outreach & leading events")] },
    ],
    seasonsTitle: L(lang, "賽季歷程與成績", "Seasons & Results"),
    seasonsDesc: L(lang, "點選年份查看該賽季。成績分為「FIRST 官方紀錄」與「模擬賽／off-season 隊伍紀錄」兩層標示，並附官方查證連結。",
      "Select a year to view that season. Results are labelled in two tiers — official FIRST records and simulation / off-season team records — with links to verify."),
    seasons: [
      { year: "2019", title: L(lang, "Rookie 賽季", "Rookie Season"), events: ["Southern Cross Regional", "Taiwan Off-Season"],
        desc: L(lang, "隊伍的第一個 FRC 賽季，正式站上國際賽場。", "Our first FRC season, stepping onto the international stage.") },
      { year: "2020", title: "INFINITE RECHARGE", events: [L(lang, "Science Park Taichung Regional（取消）", "Science Park Taichung Regional (cancelled)"), L(lang, "科學園區 5G 數位區域賽（模擬賽）", "Science Park 5G Digital Regional (simulation)")],
        desc: L(lang, "正式賽事因故取消，改以模擬賽累積實戰經驗，並留下聯盟總冠軍的隊伍紀錄（模擬賽）。", "With the official event cancelled, we gained match experience through a simulation event, recording an alliance championship (simulation).") },
      { year: "2021", title: "INFINITE RECHARGE At Home", events: ["INFINITE RECHARGE At Home", L(lang, "南科模擬賽", "STSP Simulation Event")],
        desc: L(lang, "以遠端挑戰與模擬賽延續賽季，南科模擬賽留下冠軍隊伍紀錄（模擬賽）。", "Remote challenges and simulation events kept the season going, including a championship team record at the STSP simulation.") },
      { year: "2022", title: L(lang, "重返實體賽場", "Back In Person"), events: ["New Taipei City x Hon Hai Regional"],
        desc: L(lang, "回到實體 Regional 賽場，資格賽排名 Rank 16 / 35。", "Back at an in-person Regional, finishing qualification Rank 16 of 35.") },
      { year: "2025", title: L(lang, "新北賽季", "New Taipei Season"), events: ["New Taipei City Regional", "Taiwan Playoff", L(lang, "南科模擬賽", "STSP Simulation Event")],
        desc: L(lang, "New Taipei City Regional 資格賽 Rank 27 / 37、進入第五聯盟；同年南科模擬賽留下冠軍隊伍紀錄（模擬賽）。", "Rank 27 of 37 in qualification at the New Taipei City Regional and a spot on Alliance 5; also a championship team record at the STSP simulation.") },
      { year: "2026", title: L(lang, "與 8169 聯隊赴土耳其", "Türkiye with Team 8169"), events: ["Bosphorus Regional", "Yeditepe Regional"],
        desc: L(lang, "2026 年與 8169 聯隊赴土耳其參賽，未得名。", "Competed in Türkiye jointly with Team 8169 in 2026; no placement.") },
      { year: "2027", title: L(lang, "展望：南科模擬賽與傳承", "Outlook: Simulation & Mentorship"), events: [L(lang, "南科模擬賽（計畫）", "STSP Simulation (planned)")],
        desc: L(lang, "2027 年計畫僅參與南科模擬賽，主要完善教學系統及知識傳承，讓新成員更快上手、隊伍走得更穩。", "For 2027 we plan to join only the STSP simulation event, focusing on improving our learning system and passing knowledge to new members.") },
    ],
    recordOfficialTitle: L(lang, "FIRST 官方紀錄", "Official FIRST Record"),
    recordOfficial: [
      L(lang, "2019 年 Rookie 賽季首度參賽", "Rookie season in 2019"),
      L(lang, "累計 5 個賽季、5 場 FIRST 官方賽事", "5 seasons, 5 official FIRST events"),
      L(lang, "2022 New Taipei City x Hon Hai Regional：Rank 16 / 35", "2022 New Taipei City x Hon Hai Regional: Rank 16 of 35"),
      L(lang, "2025 New Taipei City Regional：Rank 27 / 37，第五聯盟", "2025 New Taipei City Regional: Rank 27 of 37, Alliance 5"),
      L(lang, "2023 San Francisco Regional Judges' Award：與 8169 聯隊參賽，獎項登記於 8169 名下", "2023 San Francisco Regional Judges' Award: won jointly with Team 8169, registered under 8169"),
      L(lang, "2026 與 8169 聯隊赴土耳其參賽，未得名", "2026: competed in Türkiye jointly with Team 8169; no placement"),
      L(lang, "FIRST 官方獎項（7526 名下）：目前 0 座——這是我們持續努力的目標", "Official FIRST awards under Team 7526: none yet — a goal we keep working toward"),
    ],
    recordSimTitle: L(lang, "模擬賽／off-season 隊伍紀錄", "Simulation / Off-Season Team Records"),
    recordSimNote: L(lang, "以下為模擬賽與 off-season 賽事成績，屬於隊伍紀錄，並非 FIRST 官方獎項。",
      "The results below come from simulation and off-season events. They are team records, not official FIRST awards."),
    recordSim: [
      L(lang, "2019 Taiwan Off-Season：第四聯盟隊長", "2019 Taiwan Off-Season: Alliance 4 captain"),
      L(lang, "2020 科學園區 5G 數位區域賽（模擬賽）：聯盟總冠軍", "2020 Science Park 5G Digital Regional (simulation): Alliance Champion"),
      L(lang, "2021 南科模擬賽：冠軍（隊伍紀錄・模擬賽）", "2021 STSP simulation: Champion (team record, simulation)"),
      L(lang, "2025 南科模擬賽：冠軍（隊伍紀錄・模擬賽）", "2025 STSP simulation: Champion (team record, simulation)"),
    ],
    verifyLabel: L(lang, "查證連結", "Verify our record"),
    robotTitle: L(lang, "機構演進（整理中）", "Mechanism Evolution (in progress)"),
    robotDesc: L(lang, "歷年機器人機構紀錄陸續整理中，先公開已確認的節點；未確認的名稱與規格不臆測補寫。",
      "We are still compiling our mechanism history. Below are confirmed milestones only — no guessed names or specs."),
    robotSteps: [
      { year: "2020", text: L(lang, "懸吊式爬升機構，挑戰賽季爬升任務。", "A suspension-style climbing mechanism for the season's climb task.") },
      { year: "2025", text: L(lang, "機構培訓方向：Intake 進料、Elevator 升降、藻球處理與 Cage 爬升，作為培訓與設計練習主軸。", "Training focus: intake, elevator, algae handling, and cage climbing mechanisms.") },
    ],
    outreachTitle: L(lang, "推廣活動", "Outreach"),
    outreachDesc: L(lang, "除了比賽，我們也走出校園參與推廣活動，讓更多人認識機器人與工程實作。第一次認識 7526 的你，可以從這裡看見隊伍在賽場外的樣子。", "Beyond competition, we take part in outreach events so more people can discover robotics and hands-on engineering. New to 7526? This is what the team looks like off the field."),
    outreachCards: [
      { tag: L(lang, "2022–2025 參與", "Joined 2022–2025"), title: L(lang, "豐泰盃", "Feng Tai Cup"),
        desc: L(lang, "隊伍於 2022 至 2025 年間參與豐泰盃相關活動，並以照片紀錄留存歷年參與足跡。", "The team took part in Feng Tai Cup activities from 2022 to 2025, keeping photo records of each year.") },
      { tag: L(lang, "計畫中", "In Planning"), title: L(lang, "偏鄉 STEM 教育推廣", "Rural STEM Outreach"),
        desc: L(lang, "規劃把機器人課程與體驗活動帶往資源較少的學校與社區，讓 STEM 教育走得更遠（計畫中，細節確認後公布）。", "We are planning to bring robotics courses to schools and communities with fewer resources (in planning; details to be announced).") },
    ],
    sponsorTitle: L(lang, "贊助我們", "Sponsor Us"),
    sponsorDesc: L(lang, "一支學生隊伍要站上國際賽場，需要競賽報名、材料加工與交通等經費。點選支持方式，看看您可以如何幫助我們。",
      "Taking a student team to international competition takes entry fees, materials, machining, and travel. Select a way to support us and see how you can help."),
    sponsorWays: [
      { title: L(lang, "經費支持", "Financial Support"),
        desc: L(lang, "協助隊伍負擔競賽報名、機器人材料與加工、參賽交通等費用，讓賽季計畫順利推進。",
          "Help cover competition entry, robot materials and machining, and travel so our season plan moves forward."),
        points: [L(lang, "競賽報名費", "Competition entry fees"), L(lang, "材料與加工", "Materials & machining"), L(lang, "參賽交通", "Travel"), L(lang, "推廣活動", "Outreach")] },
      { title: L(lang, "物資與技術", "Materials & Expertise"),
        desc: L(lang, "材料、零件、加工資源或技術指導，都是隊伍非常需要的支持形式。",
          "Materials, parts, machining resources, or technical mentorship are all forms of support we deeply value."),
        points: [L(lang, "材料與零件", "Materials & parts"), L(lang, "加工資源", "Machining access"), L(lang, "工具與設備", "Tools & equipment"), L(lang, "技術指導", "Technical mentorship")] },
      { title: L(lang, "導師與技術諮詢", "Mentors & Technical Advice"),
        desc: L(lang, "歡迎工程師、技師與各領域前輩擔任導師：賽季前幫忙看設計、加工或配電的問題，或安排一次工廠／公司參訪，讓學生知道課本外的工作現場長什麼樣。時間與形式都可以配合您，一次一小時的諮詢也很有幫助。",
          "Engineers, technicians, and professionals are welcome as mentors: review our design, machining, or wiring before the season, or host a factory or company visit so students see real workplaces. Timing and format are flexible — even a one-hour consultation helps."),
        points: [L(lang, "設計／加工／配電諮詢", "Design, machining & wiring advice"), L(lang, "工廠與公司參訪", "Factory & company visits"), L(lang, "賽季期間技術支援", "Technical support during the season"), L(lang, "生涯與升學經驗分享", "Career & study-path sharing")] },
    ],
    sponsorReturnTitle: L(lang, "我們的感謝", "Our Gratitude"),
    sponsorReturns: [
      L(lang, "每一份支持，我們都心懷感謝", "We are grateful for every form of support"),
      L(lang, "捐款可由學校開立捐款證明或感謝狀", "Donation receipts or certificates can be issued through the school"),
      L(lang, "支持的廠商與單位會列在下方感謝牆", "Supporting companies and organizations are listed on the wall below"),
      L(lang, "歡迎與我們保持聯繫，看見學生一步步成長", "Stay in touch and watch our students grow, step by step"),
    ],
    sponsorTierNote: L(lang, "不論金額或形式，支持學生隊伍的心意都一樣珍貴。想了解更多，歡迎與我們聯繫。",
      "Whatever the amount or form, supporting a student team means the world to us. Contact us to learn more."),
    sponsorNeedsTitle: L(lang, "物資需求清單", "Material Needs"),
    sponsorNeeds: DEFAULT_SITE_CONTENT.lists.sponsorNeeds.map((n) => ({
      title: pick(n.title, lang), desc: pick(n.desc, lang),
      points: (n.points || []).map((x) => pick(x, lang)).filter(Boolean),
    })),
    sponsorUseTitle: L(lang, "經費用途", "How Funds Are Used"),
    sponsorUses: [
      L(lang, "競賽報名費", "Competition entry"),
      L(lang, "機器人材料與加工", "Robot materials & machining"),
      L(lang, "參賽交通與住宿", "Competition travel & lodging"),
      L(lang, "STEM 推廣活動", "STEM outreach"),
    ],
    sponsorCtaTitle: L(lang, "想成為 7526 的贊助夥伴？", "Become a 7526 Sponsor"),
    sponsorCtaDesc: L(lang, "歡迎寫信到 frc7526@gmail.com，或透過 Instagram、Facebook 私訊與我們聯繫。",
      "Email us at frc7526@gmail.com, or message us on Instagram or Facebook."),
    sponsorCtaBtn: L(lang, "@kskgfrc_7526 私訊聯繫", "Message @kskgfrc_7526"),
    joinTitle: L(lang, "加入我們", "Join Us"),
    joinDesc: L(lang, "只要是高中生，都歡迎來詢問加入；跨校也可以先問問看。目前暫時沒有說明會，直接私訊我們最快——不論你喜歡程式配電、加工繪圖還是公關行政，7526 都有你的位置。",
      "Any high-school student is welcome to ask about joining, including students from other schools. There is no info session for now — just message us. Whether you love programming & electrical, fabrication & design, or PR & administration, there is a place for you."),
    joinSteps: [
      { step: "01", title: L(lang, "私訊詢問", "Message Us"), desc: L(lang, "透過 IG @kskgfrc_7526、FB「FRC Team7526」私訊，或寫信到 frc7526@gmail.com，告訴我們你的學校與有興趣的組別。", "Message @kskgfrc_7526 on Instagram, or email frc7526@gmail.com with your school and the group you are interested in.") },
      { step: "02", title: L(lang, "認識組別", "Meet the Groups"), desc: L(lang, "我們會回覆目前的加入方式與培訓節奏，也歡迎先看本頁的組別介紹與 FAQ。", "We will reply with how joining currently works and the training rhythm. The group introductions and FAQ on this page are a good start.") },
      { step: "03", title: L(lang, "一起做機器人", "Build Robots With Us"), desc: L(lang, "加入組別後，跟著學長姐從基礎課程一路練到賽季實戰。", "After joining a group, train with senior members from the basics to season-ready skills.") },
    ],
    joinRhythmTitle: L(lang, "學期培訓節奏", "Training Rhythm"),
    joinRhythm: [
      { icon: CalendarClock, title: L(lang, "平時培訓", "Regular Training"), desc: L(lang, "學期中依組別進行課程與實作練習，沿技能樹逐步進階。", "During the semester, teams run lessons and hands-on practice along the skill tree.") },
      { icon: ShieldCheck, title: L(lang, "考試週暫停", "Exam Weeks Pause"), desc: L(lang, "段考等考試週暫停隊務活動，讓隊員專心準備學業——學業與機器人，我們都認真。", "Team activities pause during exam weeks so members can focus on schoolwork — we take both seriously.") },
      { icon: Rocket, title: L(lang, "六週建置期", "Six-Week Build"), desc: L(lang, "賽季公布題目後進入六週建置期，全隊衝刺完成設計、加工、配電與程式。", "Once the season game is revealed, the six-week build sprint covers design, fabrication, wiring, and code.") },
    ],
    faqTitle: L(lang, "常見問題", "FAQ"),
    faqs: [
      { q: L(lang, "沒有基礎可以加入嗎？", "Can I join with no experience?"),
        a: L(lang, "可以。教學平台有程式、繪圖、加工、配電與氣動、比賽實務、公關行政六條技能主線課程，學長姐也會帶練，從基礎學起，並以 SOP 文件輔助傳承。",
          "Yes. Our learning platform has six learning tracks — programming, CAD, machining, electrical & pneumatics, competition practice, and outreach/administration — and senior members mentor newcomers from the basics up, supported by SOP documents.") },
      { q: L(lang, "機器人用什麼程式語言？", "What programming language does the robot use?"),
        a: L(lang, "機器人程式使用 Java，教學平台的程式主線也是 Java，從基礎邏輯一路練到 WPILib 概念；沒有基礎也能從平台課程開始學。",
          "Our robot code is written in Java, and the learning platform's programming track is Java too, from basic logic to WPILib concepts. Beginners can start from the platform courses.") },
      { q: L(lang, "哪些學校的學生可以加入？可以跨校嗎？", "Which students can join? Can I join from another school?"),
        a: L(lang, "只要是高中生都可以來詢問，跨校也可以先問問看。目前暫時沒有說明會，請直接透過 IG、FB 私訊或寫信到 frc7526@gmail.com 聯繫我們。",
          "Any high-school student can ask, including students from other schools. There is no info session for now — message us on Instagram or Facebook, or email frc7526@gmail.com.") },
      { q: L(lang, "加入後可以換組嗎？", "Can I switch teams after joining?"),
        a: L(lang, "可以與幹部討論。我們希望每個人都找到最適合自己的位置（天生我材必有用），換組方式與時機依當學期安排，私訊詢問時我們也會說明。",
          "Talk to our team leaders — we want everyone in the role that fits them best. How and when switching works depends on the semester plan; ask us when you message.") },
      { q: L(lang, "每週要花多少時間？", "How much time does it take each week?"),
        a: L(lang, "培訓時間依學期規劃，考試週會暫停隊務。想了解目前的節奏，歡迎私訊詢問。",
          "Training schedules are set each semester, and activities pause during exam weeks. Message us for the current rhythm.") },
      { q: L(lang, "賽季建置期有多長？", "How long is the build season?"),
        a: L(lang, "賽季題目公布後，我們有六週建置期完成機器人，之後站上賽場與聯盟夥伴合作競技。",
          "After the season game is revealed, we have a six-week build period to finish the robot before competing with our alliance partners.") },
      { q: L(lang, "想支持隊伍，要怎麼聯繫？", "How can we support the team?"),
        a: L(lang, "寫信到 frc7526@gmail.com，或透過 Instagram 私訊 @kskgfrc_7526、Facebook 粉專聯繫我們。不論經費、物資或技術指導，我們都非常感謝。",
          "Email frc7526@gmail.com, or message @kskgfrc_7526 on Instagram or our Facebook page. Financial, material, or technical support is all deeply appreciated.") },
      { q: L(lang, "隊員平台是什麼？外人可以進去嗎？", "What is the member platform? Can the public access it?"),
        a: L(lang, "隊員平台整合六條技能主線教學（程式、繪圖、加工、配電與氣動、比賽實務、公關行政）與隊務管理，僅供隊員登入使用；新註冊帳號需輸入加入金鑰。公開資訊都在本官網頁面。",
          "The member platform hosts our six learning tracks and team management for members only; new accounts require a team join key. All public information is on this site.") },
    ],
    visitorTitle: L(lang, "你想從哪裡開始？", "Where Would You Like to Start?"),
    visitorDesc: L(lang, "第一次認識 7526？依你的身分，快速找到需要的資訊。", "New to 7526? Jump straight to what matters for you."),
    visitorCards: [
      { icon: UserPlus, href: "#join", title: L(lang, "想加入的學生", "Students Who Want to Join"),
        desc: L(lang, "加入方式與培訓節奏，先看加入流程與 FAQ，再私訊我們。", "How to join and the training rhythm — start with the steps and FAQ, then message us.") },
      { icon: HeartHandshake, href: "#sponsors", title: L(lang, "贊助夥伴", "Sponsors & Partners"),
        desc: L(lang, "支持方式與經費用途，一次看懂如何幫助學生隊伍。", "Ways to support and how funds are used — all in one place.") },
      { icon: Users, href: "#faq", title: L(lang, "家長", "Parents"),
        desc: L(lang, "時間投入與考試週安排，常見疑問都在 FAQ。", "Time commitment and exam-week arrangements — answered in the FAQ.") },
      { icon: Bot, href: "#seasons", title: L(lang, "他隊與 FRC 社群", "Other Teams & the FRC Community"),
        desc: L(lang, "賽季歷程與官方查證連結，認識我們的機器人與成績。", "Season history with official verification links — see our robots and results.") },
    ],
    mediaTitle: L(lang, "媒體與公開紀錄", "Media & Public Records"),
    mediaDesc: L(lang, "隊伍日常、賽事紀錄與官方資料，都可以在這些公開管道查證與追蹤。", "Follow team life and verify our record through these public channels."),
    mediaCards: [
      { icon: Instagram, href: IG_URL, title: "Instagram", desc: L(lang, "隊伍日常、訓練與賽事即時紀錄。", "Team life, training, and live event coverage.") },
      { icon: Facebook, href: FB_URL, title: "Facebook", desc: L(lang, "招生、活動與重要公告。", "Recruitment, events, and announcements.") },
      { icon: Trophy, href: TBA_URL, title: "The Blue Alliance", desc: L(lang, "賽季、賽事與聯盟紀錄查證。", "Season, event, and alliance records.") },
      { icon: Award, href: FIRST_URL, title: "FIRST Official", desc: L(lang, "FIRST 官方隊伍與賽事資料。", "Official FIRST team and event data.") },
    ],
    sponsorWallTitle: L(lang, "感謝曾經支持我們的夥伴", "Thank You to Our Supporters"),
    sponsorWallNote: L(lang, "謝謝每一位曾經幫助 7526 的夥伴，讓學生能站上賽場、把想法做成機器人。", "Thank you to everyone who has helped 7526 step onto the field and turn ideas into robots."),
    sponsorNames: ["KGHS 雄女校友會", "LIDA SPECIAL STEEL", "JONNESWAY", L(lang, "高雄市政府青年局", "Kaohsiung City Youth Bureau")],
    skipToContent: L(lang, "跳到主要內容", "Skip to content"),
    platformEyebrow: "Member Platform",
    platformTitle: L(lang, "隊員教學與隊務平台", "Member Learning & Team Platform"),
    platformDesc: L(lang, "程式（Java）、繪圖（Fusion）、加工、配電與氣動、比賽實務、公關行政六條同等主線課程，連同隊務管理都整合在隊員平台中，僅供隊員登入使用。新註冊帳號需輸入加入金鑰，才能進入教學與隊務功能。",
      "Six equal learning tracks — programming (Java), CAD (Fusion), machining, electrical & pneumatics, competition practice, and outreach/administration — plus team management live in the member platform, for members only. New accounts need a team join key before accessing learning and team features."),
    platformTags: [L(lang, "程式主線", "Programming Track"), L(lang, "繪圖主線（Fusion）", "CAD Track (Fusion)"), L(lang, "加工主線", "Machining Track"), L(lang, "配電與氣動主線", "Electrical & Pneumatics Track"), L(lang, "比賽實務主線", "Competition Practice Track"), L(lang, "公關行政主線", "Outreach & Administration Track"), L(lang, "簽到與集會", "Attendance & Meetings")],
    enterPlatform: L(lang, "進入隊員平台", "Enter Member Platform"),
    viewStatus: L(lang, "查看申請狀態", "View Application Status"),
    memberLogin: L(lang, "隊員登入", "Member Login"),
    registerApply: L(lang, "註冊申請", "Apply to Register"),
    platformNote: L(lang, "未登入無法進入教學、判題與隊務功能", "Learning, judge, and team features require sign-in"),
    footerDesc: L(lang, "高雄中學 × 高雄女中聯隊，2018 年成立，2019 年首度參與 FIRST Robotics Competition。WTT, Welcome to the team. A team makes the world of STEM!",
      "A joint team of Kaohsiung Senior High School and Kaohsiung Girls' Senior High School, founded in 2018 and competing in FRC since 2019. WTT, Welcome to the team. A team makes the world of STEM!"),
    footerNav: L(lang, "網站導覽", "Site Map"),
    footerContact: L(lang, "聯絡我們", "Contact"),
    privacy: L(lang, "隱私權政策", "Privacy Policy"),
    footerNote: L(lang, "本站為隊伍官方網站；隊員平台功能需登入後使用，新帳號需加入金鑰。",
      "Official team website. Member platform features require sign-in; new accounts need a join key."),
  };
}

function SectionHeading({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  if (!eyebrow?.trim() && !title?.trim() && !desc?.trim()) return null;
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      {eyebrow?.trim() && (
        <p className={eyebrowCls}><span className="font-mono text-blue-700/70 dark:text-sky-300/70">{"// "}</span>{eyebrow}</p>
      )}
      {title?.trim() && <h2 className="mt-2 break-words text-3xl font-black leading-snug tracking-tight sm:text-4xl">{title}</h2>}
      {desc?.trim() && <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-muted-foreground">{desc}</p>}
    </Reveal>
  );
}

function Watermark({ text, className = "", small = false }: { text: string; className?: string; small?: boolean }) {
  return (
    <div aria-hidden className={`official-watermark pointer-events-none absolute select-none whitespace-nowrap font-black leading-none tracking-tighter ${small ? "text-[3.25rem] sm:text-[4.5rem]" : "text-[7rem] sm:text-[10rem]"} ${className}`}>
      {text}
    </div>
  );
}


/** 倒數（2026-12-15）：由 CMS「倒數設定」驅動——幹部設定目標日期時間
 * （Asia/Taipei）、標題/說明（雙語）、顯示開關、到期文字。
 * 未設定日期不編造，顯示「日期公布後更新」；即時跳動精確到秒，到期不顯示負數。 */
function SeasonCountdown({ lang, cms }: { lang: Lang; cms: SiteContent }) {
  const T = (k: string, zh: string, en: string) => pick(cms.texts?.[k], lang) || L(lang, zh, en);
  const cd = cms.countdown;
  const [now, setNow] = useState(() => Date.now());
  const targetMs = cd?.targetAt ? Date.parse(cd.targetAt) : NaN;
  const ticking = !!cd?.enabled && Number.isFinite(targetMs) && targetMs > now;
  useEffect(() => {
    // 只在「已啟用＋有目標＋未到期」時每秒更新；未設定/已到期不空轉重繪。
    if (!ticking) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);
  const hasTarget = Number.isFinite(targetMs);
  const parts = hasTarget ? countdownParts(targetMs, now) : null;
  const expired = !!parts?.past;
  const units = parts ? [
    { value: parts.days, label: T("unitDays", "天", "Days") },
    { value: parts.hours, label: T("unitHours", "小時", "Hours") },
    { value: parts.minutes, label: T("unitMinutes", "分鐘", "Minutes") },
    { value: parts.seconds, label: T("unitSeconds", "秒", "Seconds") },
  ] : [];
  const targetLabel = hasTarget ? new Intl.DateTimeFormat(lang === "zh" ? "zh-TW" : "en-US", {
    timeZone: "Asia/Taipei", year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).format(new Date(targetMs)) : "";
  const title = pick(cd?.title, lang) || T("countdownTitle", "2027 展望", "2027 Outlook");
  const desc = pick(cd?.desc, lang) || T("countdownDesc", "2027 年我們計畫僅參與南科模擬賽，主要完善教學系統及知識傳承。賽事日期確定後會在此公布。", "For 2027 we plan to join only the STSP simulation event, focusing on our learning system and knowledge transfer. Dates will be posted here once confirmed.");
  return (
    <section id="season-calendar" className="relative scroll-mt-20 overflow-hidden bg-slate-950 py-20 text-white sm:py-24">
      <div aria-hidden className="official-orb absolute -left-24 top-0 h-80 w-80 rounded-full bg-blue-600/30 blur-3xl" />
      <div aria-hidden className="official-orb-slow absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-violet-500/25 blur-3xl" />
      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-sky-300">
            <span className="font-mono text-sky-300/70">{"// "}</span>{T("eyebrowCountdown", "2027 Outlook", "2027 Outlook")}
          </p>
          <h2 className="mt-2 break-words text-3xl font-black leading-snug tracking-tight sm:text-4xl">{title}</h2>
          <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-slate-300">{desc}</p>
        </Reveal>
        {cd?.enabled && (hasTarget && parts ? (
          <Reveal dir="zoom" className="mx-auto mt-10 max-w-3xl">
            <div className="official-gradient-border rounded-3xl bg-slate-900/80 p-6 text-center backdrop-blur sm:p-8" style={{ ["--gb-bg" as string]: "rgb(15 23 42)" }}>
              <p className="inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-medium">
                <CalendarClock className="h-4 w-4 text-sky-300" />
                {T("countdownNextLabel", "倒數目標", "Countdown Target")}：{title}
                <span className="text-sky-200">{T("countdownTargetPrefix", "目標時間", "Target")} {targetLabel}（Asia/Taipei）</span>
              </p>
              {expired ? (
                <div className="mt-6" role="timer" aria-label={pick(cd.expiredTitle, lang)}>
                  <p className="text-3xl font-black sm:text-4xl">{pick(cd.expiredTitle, lang) || L(lang, "時間到了！", "The time has come!")}</p>
                  {pick(cd.expiredDesc, lang) && (
                    <p className="mt-2 break-words text-slate-300">{pick(cd.expiredDesc, lang)}</p>
                  )}
                  <div className="mt-6 grid grid-cols-4 gap-3" aria-hidden>
                    {units.map((u, i) => (
                      <div key={`${u.label}-${i}`} className="rounded-2xl border border-white/15 bg-white/[0.06] px-2 py-4">
                        <p className="font-mono text-3xl font-black tabular-nums tracking-tight sm:text-5xl">00</p>
                        <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-sky-200">{u.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-4 gap-2 sm:gap-3" role="timer"
                  aria-label={`${parts.days} ${units[0].label} ${parts.hours} ${units[1].label} ${parts.minutes} ${units[2].label}`}>
                  {units.map((u, i) => (
                    <div key={`${u.label}-${i}`} className="rounded-2xl border border-white/15 bg-white/[0.06] px-1 py-4 sm:px-2">
                      <p className="font-mono text-2xl font-black tabular-nums tracking-tight sm:text-5xl">
                        {String(u.value).padStart(2, "0")}
                      </p>
                      <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-sky-200">{u.label}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Reveal>
        ) : (
          <Reveal dir="zoom" className="mx-auto mt-10 max-w-xl">
            <div className="rounded-3xl border border-dashed border-white/25 bg-white/[0.04] p-6 text-center">
              <CalendarClock className="mx-auto h-8 w-8 text-sky-300" />
              <p className="mt-3 font-bold">{T("countdownEmptyTitle", "南科模擬賽日期公布後更新", "Simulation dates will be posted once announced")}</p>
              <p className="mt-1 text-sm text-slate-300">
                {T("countdownEmptyDesc", "敬請關注我們的社群消息。", "Follow our social channels for updates.")}
              </p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** 隊員與指導老師公開目錄（opt-in 公開者才出現；資料來自公開 API）。 */
function MembersSection({ lang, cms }: { lang: Lang; cms: SiteContent }) {
  const T = (k: string, zh: string, en: string) => pick(cms.texts?.[k], lang) || L(lang, zh, en);
  const cohort = (y: number) => T("cohortFormat", "{year} 屆", "Enrolled {year}").replace("{year}", String(y));
  const [members, setMembers] = useState<PublicMember[]>([]);
  const [mentors, setMentors] = useState<PublicMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  // 屆次篩選：以入學年份為主，新到舊；"none" = 未填屆次。
  const [yearFilter, setYearFilter] = useState<number | "none" | "all">("all");
  useEffect(() => {
    let cancelled = false;
    fetchPublicMembers().then((d) => {
      if (!cancelled) { setMembers(d.members); setMentors(d.mentors); setLoading(false); }
    });
    return () => { cancelled = true; };
  }, []);
  const groupLabel = (key: string) => {
    const g = PUBLIC_GROUPS.find((x) => x.key === key);
    if (!g) return key;
    const idx = PUBLIC_GROUPS.findIndex((x) => x.key === key) + 1;
    return T(`groupLabel${idx}`, g.zh, g.en);
  };
  const card = (m: PublicMember) => (
    <Reveal key={m.id} dir="up">
      <article className="official-card h-full rounded-3xl border bg-card p-6">
        <div className="flex items-center gap-4">
          {m.photoData
            ? <img src={m.photoData} alt="" loading="lazy" decoding="async" width={64} height={64}
                className="h-16 w-16 shrink-0 rounded-2xl object-cover" />
            : <div aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 text-xl font-black text-white">{m.name.slice(0, 1)}</div>}
          <div className="min-w-0">
            <h3 className="truncate text-lg font-black" title={m.name}>{m.name}</h3>
            {m.officerTitle && <p className="text-sm font-semibold text-blue-800 dark:text-sky-300">{m.officerTitle}</p>}
            {m.enrollmentYear && (
              <p className="mt-0.5 text-sm font-bold text-muted-foreground">
                {cohort(m.enrollmentYear)}
              </p>
            )}
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {(m.groups || []).map((g, i) => <li key={`${g}-${i}`} className={chip}>{groupLabel(g)}</li>)}
            </ul>
          </div>
        </div>
        {m.bio && (
          <p className={`mt-4 whitespace-pre-line break-words leading-relaxed text-muted-foreground ${openId === m.id ? "" : "line-clamp-3"}`}>{m.bio}</p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {(m.socials || []).map((s) => {
            const href = safeHref(s.url, "");
            if (!href) return null;
            return (
              <a key={s.platform + s.url} href={href} {...extProps(href)}
                className="inline-flex min-h-11 items-center gap-1 break-all text-sm font-bold capitalize text-blue-800 underline-offset-4 hover:underline dark:text-sky-200">
                {s.platform}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />{extHint(href, lang)}
              </a>
            );
          })}
          {m.bio && m.bio.length > 90 && (
            <button type="button" onClick={() => setOpenId(openId === m.id ? null : m.id)}
              aria-expanded={openId === m.id}
              className="inline-flex min-h-11 items-center text-sm font-bold text-muted-foreground hover:text-foreground">
              {openId === m.id ? T("memberCollapse", "收合", "Show less") : T("memberExpand", "展開", "Show more")}
            </button>
          )}
        </div>
      </article>
    </Reveal>
  );
  return (
    <section id="members" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
      <Watermark text={T("watermarkMembers", "MEMBERS", "MEMBERS")} className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
        <SectionHeading eyebrow={T("eyebrowMembers", "Members & Mentors", "Members & Mentors")}
          title={T("membersTitle", "隊員與指導老師", "Members & Mentors")}
          desc={T("membersDesc", "以下為自願公開資料的隊員與指導老師；每位隊員都可以自行決定是否公開。", "Members and mentors who chose to share their profiles publicly.")} />
        {loading && (
          <p role="status" aria-busy="true" className="mt-10 text-center text-muted-foreground">
            {L(lang, "隊員資料載入中…", "Loading member profiles…")}
          </p>
        )}
        {mentors.length > 0 && (
          <>
            <h3 className="mt-12 text-xl font-black">{T("mentorsHeading", "指導老師", "Mentors")}</h3>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{mentors.map(card)}</div>
          </>
        )}
        {!loading && <h3 className="mt-12 text-xl font-black">{T("membersHeading", "隊員", "Members")}</h3>}
        {loading ? null : members.length > 0 ? (() => {
          // 依入學年份（屆次）分組，新到舊；未填者歸最後一組，不編造年份。
          const years = [...new Set(members.map((m) => m.enrollmentYear).filter((y): y is number => !!y))]
            .sort((a, b) => b - a);
          const hasUnfilled = members.some((m) => !m.enrollmentYear);
          const visible = yearFilter === "all" ? members
            : members.filter((m) => yearFilter === "none" ? !m.enrollmentYear : m.enrollmentYear === yearFilter);
          const groups: { key: string; label: string; items: PublicMember[] }[] = years.length === 0
            ? [{ key: "all", label: "", items: visible }]
            : [
                ...years.map((y) => ({
                  key: String(y),
                  label: cohort(y),
                  items: visible.filter((m) => m.enrollmentYear === y),
                })),
                ...(hasUnfilled ? [{
                  key: "none",
                  label: T("memberUnfilled", "未填屆次", "Enrollment year not listed"),
                  items: visible.filter((m) => !m.enrollmentYear),
                }] : []),
              ].filter((g) => g.items.length > 0);
          const filterBtn = (value: number | "none" | "all", label: string) => (
            <button key={String(value)} type="button" onClick={() => setYearFilter(value)}
              role="radio" aria-checked={yearFilter === value} tabIndex={yearFilter === value ? 0 : -1}
              className={`min-h-11 rounded-full px-4 py-2 text-sm font-bold transition-colors ${yearFilter === value
                ? "bg-blue-700 text-white" : "border bg-card text-muted-foreground hover:text-foreground"}`}>
              {label}
            </button>
          );
          return (<>
            {years.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2" role="radiogroup" onKeyDown={radioGroupKeyDown}
                aria-label={T("memberFilterLabel", "依屆次篩選", "Filter by enrollment year")}>
                {filterBtn("all", T("memberAllYears", "全部屆次", "All years"))}
                {years.map((y) => filterBtn(y, cohort(y)))}
                {hasUnfilled && filterBtn("none", T("memberUnfilled", "未填屆次", "Not listed"))}
              </div>
            )}
            {groups.map((g) => (
              <div key={g.key}>
                {g.label && <h4 className="mt-8 text-lg font-black">{g.label}</h4>}
                <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{g.items.map(card)}</div>
              </div>
            ))}
          </>);
        })() : <p className="mt-6 text-center text-muted-foreground">
              {T("membersEmpty", "隊員公開資料陸續更新中，敬請期待。", "Member profiles are being added — stay tuned.")}
            </p>}
      </div>
    </section>
  );
}


/** CMS 額外區塊：最新消息 / 照片牆 / 自訂區塊（結構化版型，無任意 HTML）。 */
function CmsExtraSections({ lang, cms }: { lang: Lang; cms: SiteContent }) {
  const news = [...(cms.news || [])]
    .filter((n) => n && (pick(n.title, lang) || pick(n.body, lang) || n.photoData))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const photos = (cms.photos || []).filter((ph) => ph?.photoData);
  const customs = (cms.customSections || []).filter((c) => c && (
    pick(c.title, lang) || pick(c.body, lang) || c.photoData
    || (c.cards || []).some((x) => pick(x.title, lang) || pick(x.desc, lang))
    || (c.faqs || []).some((x) => pick(x.q, lang) || pick(x.a, lang))
    || (c.buttons || []).some((x) => pick(x.label, lang))));
  return (<>
    {news.length > 0 && (
      <section id="news" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
        <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow={pick(cms.texts?.eyebrowNews, lang) || "News"} title={pick(cms.texts.newsTitle, lang) || "最新消息"} desc="" />
          <div data-cms-block="news.list" className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {news.map((n) => (
              <article key={n.id || pick(n.title, lang)} className="official-card overflow-hidden rounded-3xl border bg-card">
                {n.photoData && <img src={n.photoData} alt={pick(n.title, lang) ? "" : L(lang, "新聞照片", "News photo")} loading="lazy" decoding="async" className="h-44 w-full object-cover" />}
                <div className="p-6">
                  {(n.date || n.pinned) && (
                    <p className="text-xs font-bold text-muted-foreground">
                      {n.date && (dateTimeAttr(n.date.slice(0, 10))
                        ? <time dateTime={dateTimeAttr(n.date.slice(0, 10))}>{n.date}</time> : n.date)}
                      {n.pinned ? ` · ${L(lang, "置頂", "Pinned")}` : ""}
                    </p>
                  )}
                  {pick(n.title, lang) && <h3 className="mt-2 break-words font-black">{pick(n.title, lang)}</h3>}
                  {pick(n.body, lang) && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{pick(n.body, lang)}</p>}
                </div>
              </article>))}
          </div>
        </div>
      </section>)}
    {photos.length > 0 && (
      <section id="photos" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
        <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow={pick(cms.texts?.eyebrowPhotos, lang) || "Gallery"} title={pick(cms.texts.photosTitle, lang) || "照片牆"} desc="" />
          <div data-cms-block="photos.list" className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {photos.map((ph, i) => (
              <figure key={i} className="official-card overflow-hidden rounded-3xl border bg-card">
                <img src={ph.photoData} alt={pick(ph.caption, lang) ? "" : L(lang, "7526 活動照片", "Team 7526 activity photo")}
                  loading="lazy" decoding="async" className="h-44 w-full object-cover" />
                {pick(ph.caption, lang) && <figcaption className="break-words p-3 text-sm text-muted-foreground">{pick(ph.caption, lang)}</figcaption>}
              </figure>))}
          </div>
        </div>
      </section>)}
    {customs.map((c, ci) => {
      // CMS 自訂區塊標題為空時 SectionHeading 不渲染 h2，卡片/FAQ 標題
      // 升為 h2 避免資料相依跳級（WCAG 1.3.1）；有標題時維持 h3。
      const CardHeading = pick(c.title, lang)?.trim() ? "h3" : "h2";
      return (
      // 自訂區塊不在 sections 排序清單內：給高 order，避免 CMS 重排時跳到 Hero 前。
      <section key={c.id || ci} id={`custom-${c.id}`} style={{ order: 100 + ci }}
        className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
        <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow="" title={pick(c.title, lang)} desc={c.type === "text" || c.type === "buttons" ? pick(c.body, lang) : ""} />
          {c.type === "image-text" && (
            <div className="mt-10 grid items-center gap-8 lg:grid-cols-2">
              {c.photoData && <img src={c.photoData} alt={pick(c.title, lang) ? "" : L(lang, "區塊照片", "Section photo")} loading="lazy" decoding="async"
                className="official-card aspect-[4/3] max-h-[32rem] w-full rounded-3xl border object-cover" />}
              <p className="whitespace-pre-line break-words leading-relaxed text-muted-foreground">{pick(c.body, lang)}</p>
            </div>)}
          {c.type === "cards" && (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {(c.cards || []).filter((card) => pick(card.title, lang) || pick(card.desc, lang)).map((card, i) => (
                <article key={i} className="official-card rounded-3xl border bg-card p-6">
                  {pick(card.tag, lang) && <p className="text-xs font-bold text-blue-800 dark:text-sky-300">{pick(card.tag, lang)}</p>}
                  {pick(card.title, lang) && <CardHeading className="mt-2 break-words font-black">{pick(card.title, lang)}</CardHeading>}
                  {pick(card.desc, lang) && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{pick(card.desc, lang)}</p>}
                </article>))}
            </div>)}
          {c.type === "faq" && (
            <div className="mx-auto mt-10 max-w-3xl space-y-4">
              {(c.faqs || []).filter((f) => pick(f.q, lang) || pick(f.a, lang)).map((f, i) => (
                <article key={i} className="official-card rounded-3xl border bg-card p-6">
                  {pick(f.q, lang) && <CardHeading className="break-words font-black">{pick(f.q, lang)}</CardHeading>}
                  {pick(f.a, lang) && <p className="mt-2 whitespace-pre-line break-words text-muted-foreground">{pick(f.a, lang)}</p>}
                </article>))}
            </div>)}
          {c.type === "buttons" && (
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {(c.buttons || []).filter((b) => pick(b.label, lang)).map((b, i) => {
                const href = safeHref(b.href);
                return (
                  <Button key={i} asChild size="lg" className="min-h-11 rounded-full px-7">
                    <a href={href} {...extProps(href)}>{pick(b.label, lang)}{extHint(href, lang)}</a>
                  </Button>
                );
              })}
            </div>)}
        </div>
      </section>
      );
    })}
  </>);
}

export default function OfficialSite({ previewContent, previewLang }: {
  previewContent?: SiteContent; previewLang?: Lang;
} = {}) {
  const embedded = !!previewContent;
  const { profile } = useProfile();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [langState, setLang] = useState<Lang>(() => {
    if (typeof window === "undefined") return "zh";
    try {
      const q = new URLSearchParams(window.location.search).get("lang");
      if (q === "en" || q === "zh") return q;
      const saved = localStorage.getItem("frc.siteLang");
      if (saved === "en" || saved === "zh") return saved;
      return navigator.language?.toLowerCase().startsWith("zh") ? "zh" : "en";
    } catch { return "zh"; }
  });
  const lang = previewLang || langState;
  const [groupIdx, setGroupIdx] = useState(0);
  const [seasonIdx, setSeasonIdx] = useState(5); // 預設 2026 賽季
  const [faqOpen, setFaqOpen] = useState<ReadonlySet<number>>(() => new Set([0]));
  const [showMobileCta, setShowMobileCta] = useState(false);
  const [activeNav, setActiveNav] = useState("#about");
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const [cmsState, setCms] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const cms = previewContent || cmsState;
  // 草稿預覽模式（/?preview=draft）：幹部登入後預覽未發布草稿，訪客看不到。
  const [previewState, setPreviewState] = useState<"off" | "draft" | "denied">("off");
  useEffect(() => {
    if (embedded) return;
    let c = false;
    const wantDraft = new URLSearchParams(window.location.search).get("preview") === "draft";
    (async () => {
      if (wantDraft) {
        const draft = await fetchDraftPreviewContent();
        if (c) return;
        if (draft) { setCms(draft); setPreviewState("draft"); return; }
        setPreviewState("denied");
      }
      const d = await fetchSiteContent();
      if (!c) setCms(d);
    })();
    return () => { c = true; };
  }, []);
  // 官網瀏覽計數（給贊助商的曝光統計）：每工作階段計一次、
  // 不蒐集個資；CMS 預覽嵌入不計，避免幹部預覽灌水。
  useEffect(() => {
    if (!embedded) countView("page_view");
  }, [embedded]);
  useEffect(() => {
    if (embedded) return;
    if (cms.seo?.title?.trim()) document.title = cms.seo.title.trim();
    const setMeta = (sel: string, val?: string) => {
      const el = document.querySelector(sel);
      if (el && val?.trim()) el.setAttribute("content", val.trim());
    };
    setMeta('meta[name="description"]', cms.seo?.description);
    setMeta('meta[property="og:title"]', cms.seo?.ogTitle);
    setMeta('meta[property="og:description"]', cms.seo?.ogDescription);
    setMeta('meta[name="twitter:title"]', cms.seo?.ogTitle);
    setMeta('meta[name="twitter:description"]', cms.seo?.ogDescription);
    setMeta('meta[property="og:locale"]', lang === "zh" ? "zh_TW" : "en_US");
    // OG 圖只接受公開 https 網址；data URL 分享爬蟲讀不到，不覆寫預設圖。
    if (cms.seo?.imageData && /^https:\/\//i.test(cms.seo.imageData)) {
      setMeta('meta[property="og:image"]', cms.seo.imageData);
      setMeta('meta[name="twitter:image"]', cms.seo.imageData);
    }
    // FAQ 結構化資料（與頁面可見 FAQ 同步；無 FAQ 時移除）。
    const faqs = (cms.faqs || [])
      .map((f) => ({ q: pick(f.q, lang), a: pick(f.a, lang) }))
      .filter((f) => f.q && f.a);
    let ld = document.getElementById("official-faq-jsonld") as HTMLScriptElement | null;
    if (faqs.length) {
      if (!ld) {
        ld = document.createElement("script");
        ld.type = "application/ld+json";
        ld.id = "official-faq-jsonld";
        document.head.appendChild(ld);
      }
      ld.textContent = JSON.stringify({
        "@context": "https://schema.org", "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question", name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      });
    } else {
      ld?.remove();
    }
    return () => { document.getElementById("official-faq-jsonld")?.remove(); };
  }, [cms, lang, embedded]);
  // 直達錨點（例如 /#members）：內容非同步載入後再捲到目標區塊。
  const hashScrolledRef = useRef(false);
  useEffect(() => {
    if (embedded || hashScrolledRef.current || !window.location.hash) return;
    let id = window.location.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* 用原值查 */ }
    const el = document.getElementById(id);
    if (el) {
      hashScrolledRef.current = true;
      requestAnimationFrame(() => el.scrollIntoView({ behavior: "instant" as ScrollBehavior }));
    }
  }, [cms, embedded]);
  // 區塊開關/排序＋細區塊刪除（CMS 設定驅動，版面骨架不動）。
  // 大區塊不在 sections 清單（已刪除進可用資源區）或 visible=false 都隱藏；
  // 細區塊不在 blocks 清單（已刪除）或 visible=false 隱藏對應元素。
  useEffect(() => {
    const root: ParentNode = embedded && rootRef.current ? rootRef.current : document;
    const secMap = new Map((cms.sections || []).map((x, i) => [x.id, { ...x, i }]));
    for (const id of DEFAULT_SECTION_ORDER) {
      const el = root.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
      if (!el) continue;
      const sec = secMap.get(id);
      el.style.order = sec ? String(sec.i) : "999";
      el.style.display = sec?.visible ? "" : "none";
    }
    const blockMap = new Map((cms.blocks || []).map((x) => [x.id, x.visible]));
    root.querySelectorAll<HTMLElement>("[data-cms-block]").forEach((el) => {
      const id = el.getAttribute("data-cms-block") || "";
      el.style.display = blockMap.get(id) ? "" : "none";
    });
  }, [cms, embedded]);
  const t = content(lang);
  // CMS 內容覆寫（後端已發布內容；失敗時 DEFAULT 內容即現行官網文字）
  if (cms.hero) {
    t.heroBadge = pick(cms.hero.badge, lang) || t.heroBadge;
    t.heroDesc = pick(cms.hero.desc, lang) || t.heroDesc;
    if (cms.hero.slogan) t.heroSlogan = cms.hero.slogan;
    if (cms.hero.buttons?.[0]) t.heroJoin = pick(cms.hero.buttons[0].label, lang) || t.heroJoin;
    if (cms.hero.buttons?.[1]) t.heroAbout = pick(cms.hero.buttons[1].label, lang) || t.heroAbout;
    if (cms.hero.buttons?.[2]) t.heroSponsor = pick(cms.hero.buttons[2].label, lang) || t.heroSponsor;
  }
  if (cms.stats?.length) t.stats = cms.stats.map((x) => ({ value: x.value, suffix: pick(x.suffix, lang), label: pick(x.label, lang) }));
  // 目前在隊成員：自動計算、不可手填。取代 CMS 的 auto 項或舊版「3 組」項；
  // 數字由後端依幹部設定的在隊狀態即時計算，後端異常顯示「—」不編造。
  {
    const activeStat = {
      value: typeof cms.activeMemberCount === "number" ? cms.activeMemberCount : -1,
      suffix: lang === "zh" ? " 人" : "",
      label: L(lang, "目前在隊成員", "Active members"),
    };
    const idx = (cms.stats || []).findIndex((x) => x.auto === "activeMembers"
      || (x.suffix?.zh || "").trim() === "組"
      || (x.label?.zh || "").includes("程式配電／加工繪圖"));
    if (idx >= 0 && t.stats[idx]) t.stats[idx] = activeStat;
    else if (t.stats.length >= 4) t.stats[3] = activeStat;
    else t.stats = [...t.stats, activeStat];
  }
  for (const k of ["aboutTitle","aboutDesc","cultureTitle","cultureDesc","teamsTitle","teamsDesc","seasonsTitle","seasonsDesc","outreachTitle","outreachDesc","sponsorTitle","sponsorDesc","sponsorWallTitle","sponsorWallNote","joinTitle","joinDesc","faqTitle","mediaTitle","mediaDesc","footerDesc","footerNote"] as const) {
    const v = cms.texts?.[k]; if (v && pick(v, lang)) (t as Record<string, unknown>)[k] = pick(v, lang);
  }
  const heroHrefs = [0, 1, 2].map((i) =>
    safeHref(cms.hero?.buttons?.[i]?.href, ["#join", "#about", "#sponsors"][i]));
  const contactIg = safeHref(cms.contact?.instagram, IG_URL);
  const contactFb = safeHref(cms.contact?.facebook, FB_URL);
  if (cms.history?.length) {
    const items = cms.history
      .map((h) => ({ year: h.year || "", text: pick(h.text, lang) }))
      .filter((h) => h.year.trim() || h.text);
    if (items.length) t.history = items;
  }
  if (cms.groups?.length) {
    const items = cms.groups.map((g) => ({
      title: pick(g.title, lang), en: g.title?.en || g.title?.zh || "", desc: pick(g.desc, lang),
      work: pick(g.work, lang),
      // skills 已雙語化；未經 merge 的舊 string 項目仍直接呈現，不消失。
      skills: (g.skills || []).map((x) => typeof x === "string" ? x : pick(x, lang))
        .filter((x) => x.trim()),
      fit: pick(g.fit, lang),
    })).filter((g) => g.title || g.desc);
    if (items.length) t.groups = items as typeof t.groups;
  }
  if (cms.seasons?.length) {
    const items = cms.seasons.map((x) => ({
      year: x.year || "", title: pick(x.title, lang),
      events: (x.events || []).filter((e) => typeof e === "string" && e.trim()),
      desc: pick(x.desc, lang),
    })).filter((x) => x.year.trim() || x.title || x.desc);
    if (items.length) t.seasons = items as typeof t.seasons;
  }
  if (cms.outreach?.length) {
    const items = cms.outreach.map((x) => ({
      tag: pick(x.tag, lang), title: pick(x.title, lang), desc: pick(x.desc, lang),
    })).filter((x) => x.title || x.desc);
    if (items.length) t.outreachCards = items as typeof t.outreachCards;
  }
  const sponsorWall = (cms.sponsors || []).filter((x) => x?.name?.trim() || x?.logoData);
  if (sponsorWall.length) t.sponsorNames = sponsorWall.map((x) => x.name || "");
  if (cms.faqs?.length) {
    const items = cms.faqs.map((f) => ({ q: pick(f.q, lang), a: pick(f.a, lang) }))
      .filter((f) => f.q || f.a);
    if (items.length) t.faqs = items as typeof t.faqs;
  }
  if (cms.mediaLinks?.length) {
    const items = cms.mediaLinks
      .filter((m) => m?.title?.trim() && safeHref(m.url, ""))
      .map((m, i) => ({
        icon: t.mediaCards[i % t.mediaCards.length].icon, title: m.title,
        desc: pick(m.desc, lang), href: safeHref(m.url),
      }));
    if (items.length) t.mediaCards = items as typeof t.mediaCards;
  }
  // 全欄位 CMS 覆寫（2026-12-15 盤點補齊）：texts 標量、nav、lists 卡片/條列。
  const T = (k: string, zh: string, en: string) => pick(cms.texts?.[k], lang) || L(lang, zh, en);
  for (const k of ["historyTitle","workLabel","skillsLabel","fitLabel","skillTitle","skillDesc",
    "recordOfficialTitle","recordSimTitle","recordSimNote","verifyLabel","robotTitle","robotDesc",
    "sponsorReturnTitle","sponsorTierNote","sponsorNeedsTitle","sponsorUseTitle","sponsorCtaTitle",
    "sponsorCtaDesc","sponsorCtaBtn","joinRhythmTitle","visitorTitle","visitorDesc","skipToContent",
    "platformEyebrow","enterPlatform","viewStatus","memberLogin","registerApply","platformNote",
    "footerNav","footerContact","privacy"] as const) {
    const v = cms.texts?.[k]; if (v && pick(v, lang)) (t as Record<string, unknown>)[k] = pick(v, lang);
  }
  if (cms.nav?.length) {
    const items = cms.nav
      .map((n) => ({ href: safeHref(n.href, ""), label: pick(n.label, lang) }))
      .filter((n) => n.href && n.label);
    if (items.length) t.nav = items;
  }
  {
    const hidden = new Set((cms.sections || []).filter((x) => x && !x.visible).map((x) => `#${x.id}`));
    if (hidden.size) t.nav = t.nav.filter((n) => !hidden.has(n.href));
  }
  {
    const lists = cms.lists || {};
    const cards = <K extends "aboutCards" | "cultureCards" | "visitorCards" | "joinRhythm">(key: K) => {
      const items = lists[key]; if (!items?.length) return;
      const mapped = items.map((x, i) => ({
        ...(t[key][i] || t[key][0] || {}),
        title: pick(x.title, lang), desc: pick(x.desc, lang),
        ...(key === "visitorCards" ? { href: safeHref(x.href, "#join") } : {}),
      })).filter((x) => x.title || x.desc);
      if (mapped.length) (t as Record<string, unknown>)[key] = mapped;
    };
    cards("aboutCards"); cards("cultureCards"); cards("visitorCards"); cards("joinRhythm");
    const titles = (items?: { title: { zh: string; en: string } }[]) =>
      (items || []).map((x) => pick(x.title, lang)).filter(Boolean);
    if (lists.skillStages?.length) {
      const items = lists.skillStages.map((x) => ({
        stage: pick(x.tag, lang), title: pick(x.title, lang),
        points: (x.points || []).map((p) => pick(p, lang)).filter(Boolean),
      })).filter((x) => x.title || x.points.length);
      if (items.length) t.skillStages = items;
    }
    if (titles(lists.recordOfficial).length) t.recordOfficial = titles(lists.recordOfficial);
    if (titles(lists.recordSim).length) t.recordSim = titles(lists.recordSim);
    if (lists.robotSteps?.length) {
      const items = lists.robotSteps.map((x) => ({
        year: pick(x.tag, lang), text: pick(x.desc, lang),
      })).filter((x) => x.year || x.text);
      if (items.length) t.robotSteps = items;
    }
    if (lists.sponsorWays?.length) {
      const items = lists.sponsorWays.map((x) => ({
        title: pick(x.title, lang), desc: pick(x.desc, lang),
        points: (x.points || []).map((p) => pick(p, lang)).filter(Boolean),
      })).filter((x) => x.title || x.desc);
      if (items.length) t.sponsorWays = items;
    }
    if (titles(lists.sponsorReturns).length) t.sponsorReturns = titles(lists.sponsorReturns);
    if (lists.sponsorNeeds?.length) {
      const items = lists.sponsorNeeds.map((x) => ({
        title: pick(x.title, lang), desc: pick(x.desc, lang),
        points: (x.points || []).map((pt) => pick(pt, lang)).filter(Boolean),
      })).filter((x) => x.title);
      if (items.length) t.sponsorNeeds = items;
    }
    if (titles(lists.sponsorUses).length) t.sponsorUses = titles(lists.sponsorUses);
    if (lists.joinSteps?.length) {
      const items = lists.joinSteps.map((x) => ({
        step: pick(x.tag, lang), title: pick(x.title, lang), desc: pick(x.desc, lang),
      })).filter((x) => x.title || x.desc);
      if (items.length) t.joinSteps = items;
    }
    if (titles(lists.platformTags).length) t.platformTags = titles(lists.platformTags);
  }
  const approved = !!profile && (!profile.approval_status || profile.approval_status === "approved");
  const pendingOrRejected = !!profile && !approved;

  // 同步 <html lang> 供螢幕閱讀器與搜尋引擎判斷語言（WCAG 3.1.1）；
  // 離開官網（卸載）時還原平台預設 zh-Hant-TW，避免英文官網的 lang="en"
  // 殘留到中文隊員平台，害螢幕閱讀器用英文語音讀中文。
  useEffect(() => {
    if (embedded) return;
    document.documentElement.lang = lang === "zh" ? "zh-Hant-TW" : "en";
    return () => { document.documentElement.lang = "zh-Hant-TW"; };
  }, [lang, embedded]);

  function toggleLang() {
    const next: Lang = lang === "zh" ? "en" : "zh";
    setLang(next);
    try {
      localStorage.setItem("frc.siteLang", next);
      if (!embedded) {
        const url = new URL(window.location.href);
        url.searchParams.set("lang", next);
        window.history.replaceState(null, "", url);
      }
    } catch { /* ignore */ }
  }

  // 捲動進度條 + 背景視差變數（rAF 節流、直接寫 DOM，不 re-render）
  useEffect(() => {
    if (embedded) return;
    let raf = 0, ticking = false;
    const update = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`;
      // 手機底部 CTA：捲過首屏才出現，不跟 Hero 按鈕重複搶注意力。
      const show = window.scrollY > 560;
      setShowMobileCta((prev) => (prev === show ? prev : show));
    };
    const onScroll = () => { if (!ticking) { ticking = true; raf = requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [embedded]);

  // 導覽 active 偵測（底線滑動指示）
  const navKey = t.nav.map((n) => n.href).join("|");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const root = embedded ? rootRef.current : document;
    const sections = navKey.split("|")
      .filter((href) => href.startsWith("#"))
      .map((href) => root?.querySelector(`#${CSS.escape(href.slice(1))}`))
      .filter(Boolean) as Element[];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActiveNav(`#${e.target.id}`); }),
      { rootMargin: "-40% 0px -55% 0px" },
    );
    sections.forEach((sec) => io.observe(sec));
    return () => io.disconnect();
  }, [navKey, embedded, cms]);

  useEffect(() => {
    const nav = navRef.current, ind = indicatorRef.current;
    if (!nav || !ind) return;
    const link = Array.from(nav.querySelectorAll<HTMLElement>("a"))
      .find((a) => a.getAttribute("href") === activeNav);
    if (!link) { ind.style.opacity = "0"; return; }
    ind.style.opacity = "1";
    ind.style.transform = `translateX(${link.offsetLeft + 12}px) scaleX(${(link.offsetWidth - 24) / 100})`;
  }, [activeNav, lang]);

  useEffect(() => {
    if (!menuOpen) return;
    // Esc 關閉手機選單後焦點回復選單鈕，避免焦點落在已卸載的選單連結而掉回 body。
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMenuOpen(false); menuButtonRef.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  // CMS 刪減組別/賽季後索引可能超界：夾限避免整頁崩潰。
  const safeGroupIdx = Math.min(groupIdx, Math.max(0, t.groups.length - 1));
  const safeSeasonIdx = Math.min(seasonIdx, Math.max(0, t.seasons.length - 1));
  const group = t.groups[safeGroupIdx];
  const GroupIcon = GROUP_ICONS[safeGroupIdx % GROUP_ICONS.length];
  const season = t.seasons[safeSeasonIdx];
  // CMS 預覽嵌入管理頁時，官網的 header/main/footer 改用 div，
  // 避免與管理頁自身的 landmark 重複；公開頁維持語意標籤。
  const HeaderTag = embedded ? "div" : "header";
  const MainTag = embedded ? "div" : "main";
  const FooterTag = embedded ? "div" : "footer";

  return (
    <div ref={rootRef} lang={lang === "zh" ? "zh-Hant-TW" : "en"}
      className="official-cms min-h-screen bg-background text-foreground"
      data-accent={cms.style?.accent || "blue-violet"} data-card={cms.style?.cardStyle || "border"}
      data-anim={cms.animation?.effect || "fade"}
      style={{ fontSize: `${clamp(cms.style?.fontScale, 0.9, 1.15, 1) * 100}%`,
        ["--cms-radius" as string]: `${clamp(cms.style?.radius, 0, 32, 24)}px`,
        ["--cms-title-scale" as string]: String(clamp(cms.style?.titleScale, 0.8, 1.4, 1)),
        ["--cms-spacing" as string]: String(clamp(cms.style?.spacing, 0.8, 1.3, 1)),
        ["--cms-bg" as string]: String(clamp(cms.style?.bgIntensity, 0, 1, 0.6)),
        ["--cms-anim-speed" as string]: String(clamp(cms.animation?.speed, 0.5, 2, 1)),
        ["--cms-anim-intensity" as string]: String(clamp(cms.animation?.intensity, 0, 1, 0.6)) }}>
      <style>{`
        .official-cms .official-card{border-radius:var(--cms-radius)}
        .official-cms[data-card="glow"] .official-card{box-shadow:0 0 24px rgb(59 130 246/.35)}
        .official-cms[data-card="glass"] .official-card{backdrop-filter:blur(10px);background:rgb(255 255 255/.06)}
        .official-cms[data-card="plain"] .official-card{border-color:transparent;box-shadow:none}
        .official-cms h1{font-size:calc(clamp(2.25rem,6vw,3.75rem)*var(--cms-title-scale))}
        .official-cms main>section:not(#hero){padding-top:calc(5rem*var(--cms-spacing));padding-bottom:calc(5rem*var(--cms-spacing))}
        .official-cms .official-orb,.official-cms .official-orb-slow{opacity:var(--cms-bg)}
        .official-cms[data-anim="none"] .official-hero-in,.official-cms[data-anim="none"] .official-float{animation:none!important}
        .official-cms[data-anim="glow"] .official-gradient-text{filter:drop-shadow(0 0 calc(18px*var(--cms-anim-intensity)) rgb(56 189 248/.8))}
        .official-cms .official-hero-in{animation-duration:calc(.8s/var(--cms-anim-speed))}
        .official-cms[data-accent="emerald"] .official-gradient-text{background-image:linear-gradient(90deg,#34d399,#059669,#0f766e)}
        .official-cms[data-accent="rose"] .official-gradient-text{background-image:linear-gradient(90deg,#fb7185,#e11d48,#9333ea)}
        .official-cms[data-accent="amber"] .official-gradient-text{background-image:linear-gradient(90deg,#fbbf24,#f59e0b,#ea580c)}
        .official-cms[data-accent="sky"] .official-gradient-text{background-image:linear-gradient(90deg,#7dd3fc,#38bdf8,#2563eb)}
        .official-cms[data-accent="violet-esports"] .official-gradient-text{background-image:linear-gradient(90deg,#e9d5ff,#c084fc,#9333ea)}
        .official-cms[data-accent="orange-campus"] .official-gradient-text{background-image:linear-gradient(90deg,#fdba74,#f97316,#c2410c)}
        .official-cms[data-accent="ocean"] .official-gradient-text{background-image:linear-gradient(90deg,#67e8f9,#0891b2,#075985)}
        .official-cms[data-accent="sakura"] .official-gradient-text{background-image:linear-gradient(90deg,#fbcfe8,#f472b6,#db2777)}
        .official-cms[data-accent="violet-esports"] .official-orb{background-color:rgb(147 51 234/.45)}
        .official-cms[data-accent="orange-campus"] .official-orb{background-color:rgb(249 115 22/.4)}
        .official-cms[data-accent="mono"] .official-orb{background-color:rgb(107 114 128/.35)}
        .official-cms[data-accent="red-black"] .official-orb{background-color:rgb(220 38 38/.45)}
        .official-cms[data-accent="ocean"] .official-orb{background-color:rgb(8 145 178/.45)}
        .official-cms[data-accent="sakura"] .official-orb{background-color:rgb(244 114 182/.4)}
        .official-cms[data-accent="emerald"] .official-orb{background-color:rgb(5 150 105/.4)}
        .official-cms[data-accent="amber"] .official-orb{background-color:rgb(217 119 6/.4)}
        .official-cms[data-accent="rose"] .official-orb{background-color:rgb(225 29 72/.4)}
        .official-cms[data-accent="sky"] .official-orb{background-color:rgb(2 132 199/.4)}
        .official-cms :where(h1,h2,h3,h4,p,li,a,button,figcaption){overflow-wrap:anywhere}
        .official-cms img{max-width:100%}
        .official-cms :focus-visible{outline:3px solid rgb(29 78 216);outline-offset:2px;box-shadow:0 0 0 5px rgb(125 211 252/.85)}
        .official-cms[data-anim="none"] :where(.official-orb,.official-orb-slow,.official-float,.official-hero-grid,.official-marquee,.official-gradient-text,.official-gradient-border){animation:none!important}
        .official-cms[data-anim="none"] .official-hero-in{opacity:1;animation:none!important}
        .official-cms[data-anim="none"] .official-reveal{opacity:1;transform:none;transition:none}
        .official-cms[data-accent="deep-blue"] .official-gradient-text{background-image:linear-gradient(90deg,#7dd3fc,#60a5fa,#93c5fd)}
        .official-cms[data-accent="mono"] .official-gradient-text{background-image:linear-gradient(90deg,#f9fafb,#d1d5db,#9ca3af)}
        .official-cms[data-accent="red-black"] .official-gradient-text{background-image:linear-gradient(90deg,#fecaca,#f87171,#ef4444)}
        @media (max-width:640px){
          .official-cms .official-orb,.official-cms .official-orb-slow{animation:none}
          .official-cms .official-reveal{will-change:auto}
          .official-cms[data-card="glass"] .official-card{backdrop-filter:blur(4px)}
          .official-cms .official-marquee{animation-duration:48s}
        }
        @media (prefers-reduced-motion: reduce){
          .official-cms .official-marquee,.official-cms .official-orb,.official-cms .official-orb-slow{animation:none!important}
        }
      `}</style>
      {!embedded && (
        <div ref={progressRef} aria-hidden
          className="fixed left-0 top-0 z-50 h-1 w-full origin-left bg-gradient-to-r from-sky-400 via-blue-600 to-violet-600"
          style={{ transform: "scaleX(0)" }} />
      )}
      {previewState !== "off" && (
        <div role="status" className="bg-amber-400 px-4 py-2 text-center text-sm font-black text-amber-950">
          {previewState === "draft"
            ? L(lang, "草稿預覽（尚未發布，訪客看不到這個版本）", "Draft preview (not published yet)")
            : L(lang, "無法載入草稿（需幹部/管理員登入），以下顯示已發布內容", "Could not load draft (officer/admin login required); showing published content")}
        </div>
      )}
      {!embedded && <a href="#top" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-blue-700 focus:px-4 focus:py-2 focus:font-bold focus:text-white">{t.skipToContent}</a>}
      <HeaderTag className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center gap-2 py-2 sm:gap-3 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
          <a href="#top" className="flex min-h-11 shrink-0 items-center gap-2.5 sm:gap-3"
            aria-label={L(lang, "FRC Team 7526 首頁", "FRC Team 7526 home")}>
            {cms.logoData
              ? <img src={cms.logoData} alt="" width={40} height={40} loading="eager" decoding="async" className="h-10 w-10 shrink-0 rounded-full bg-white object-contain ring-1 ring-border" />
              : (
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-violet-700 text-white shadow-lg shadow-blue-700/30">
                  <Bot className="h-6 w-6" />
                </span>
              )}
            <span className="min-w-0 leading-tight">
              <span className="hidden whitespace-nowrap font-black tracking-tight min-[480px]:block">{cms.hero?.title2?.trim() || "FRC Team 7526"}</span>
              <span className="hidden truncate text-xs text-muted-foreground lg:block">{T("brandSub", "Welcome to Team", "Welcome to Team")}</span>
            </span>
          </a>
          <nav ref={navRef} className="relative ml-1 hidden min-w-0 items-center gap-0 overflow-x-auto xl:flex px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label={L(lang, "官網導覽", "Official site navigation")}>
            {t.nav.map((item, i) => (
              <a key={`${item.href}-${i}`} href={item.href} {...extProps(item.href)}
                aria-current={activeNav === item.href ? "location" : undefined}
                className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-1.5 py-2 text-[13px] font-medium transition-colors hover:bg-muted hover:text-foreground ${activeNav === item.href ? "text-blue-800 dark:text-sky-200" : "text-muted-foreground"}`}>
                {item.label}{extHint(item.href, lang)}
              </a>
            ))}
            <span ref={indicatorRef} aria-hidden
              className="pointer-events-none absolute bottom-0.5 left-0 h-0.5 w-[100px] origin-left rounded bg-gradient-to-r from-sky-500 to-violet-600 transition-transform duration-300"
              style={{ opacity: 0 }} />
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button variant="outline" size="sm" className="min-h-11 rounded-full px-3" onClick={toggleLang}
              lang={lang === "zh" ? "en" : "zh-Hant-TW"}
              aria-label={L(lang, "EN：Switch to English", "中文：切換為中文")}>
              <Globe className="mr-1 h-4 w-4" />
              {lang === "zh" ? "EN" : "中文"}
            </Button>
            {approved ? (
              <Button asChild className="min-h-11 rounded-full px-3 sm:px-4"><Link to="/dashboard">{t.enterPlatform}<ArrowRight className="ml-1.5 hidden h-4 w-4 sm:block" /></Link></Button>
            ) : pendingOrRejected ? (
              <Button asChild className="min-h-11 rounded-full px-3 sm:px-4"><Link to="/account">{t.viewStatus}</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="hidden rounded-full xl:inline-flex">
                  <Link to="/account?mode=register">{t.registerApply}</Link>
                </Button>
                <Button asChild className="min-h-11 rounded-full px-3 sm:px-4">
                  <Link to="/account"><LogIn className="mr-1 h-4 w-4" />{t.memberLogin}</Link>
                </Button>
              </>
            )}
            <Button ref={menuButtonRef} variant="ghost" size="icon" className="h-11 w-11 rounded-full xl:hidden"
              aria-expanded={menuOpen} aria-controls="official-mobile-nav"
              aria-label={menuOpen ? L(lang, "關閉選單", "Close menu") : L(lang, "開啟選單", "Open menu")}
              onClick={() => setMenuOpen((v) => !v)}>
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>
        {menuOpen && (
          <nav id="official-mobile-nav" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t px-4 py-3 xl:hidden"
            aria-label={L(lang, "官網導覽（手機）", "Official site navigation (mobile)")}>
            <div className="mb-3 grid grid-cols-2 gap-2">
              <a href="#join" onClick={() => setMenuOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-gradient-to-r from-blue-700 to-violet-700 px-4 font-bold text-white">
                {t.heroJoin}
              </a>
              <a href="#sponsors" onClick={() => setMenuOpen(false)}
                className="inline-flex min-h-11 items-center justify-center rounded-full border px-4 font-bold">
                {t.heroSponsor}
              </a>
            </div>
            <div className="grid gap-1">
              {t.nav.map((item, i) => (
                <a key={`${item.href}-${i}`} href={item.href} {...extProps(item.href)} onClick={() => setMenuOpen(false)}
                  aria-current={activeNav === item.href ? "location" : undefined}
                  className={`flex min-h-11 items-center rounded-xl px-3 py-2.5 font-medium transition-colors hover:bg-muted ${activeNav === item.href ? "text-blue-800 dark:text-sky-200" : ""}`}>{item.label}{extHint(item.href, lang)}</a>
              ))}
              {!profile && (
                <Link to="/account?mode=register" onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-xl px-3 py-2.5 font-medium transition-colors hover:bg-muted">{t.registerApply}</Link>
              )}
            </div>
          </nav>
        )}
      </HeaderTag>

      <MainTag id="top" tabIndex={-1} className="flex flex-col outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {/* Hero */}
        <section id="hero" className={`relative overflow-hidden text-white ${cms.style?.heroDark ? "bg-slate-950" : "bg-slate-950"}`}>
          <div aria-hidden className="official-hero-grid absolute inset-0 opacity-[0.14]"
            style={{ backgroundImage: "linear-gradient(to right, rgb(148 163 184) 1px, transparent 1px), linear-gradient(to bottom, rgb(148 163 184) 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
          <HeroCanvas />
          <div aria-hidden className="official-orb absolute -right-24 -top-24 h-96 w-96 rounded-full bg-blue-600/40 blur-3xl" />
          <div aria-hidden className="official-orb-slow absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-violet-500/30 blur-3xl" />
          <div aria-hidden className="official-float pointer-events-none absolute -right-4 bottom-0 select-none text-[11rem] font-black leading-none tracking-tighter text-white/[0.05] sm:text-[17rem]">{T("heroWatermark", "7526", "7526")}</div>
          <span aria-hidden className="official-hud absolute left-4 top-4 hidden font-mono text-xs tracking-widest text-sky-300/80 sm:block">{T("heroHudLeft", "SYS.ONLINE // TEAM_7526", "SYS.ONLINE // TEAM_7526")}</span>
          <span aria-hidden className="official-hud-r absolute right-4 top-4 hidden font-mono text-xs tracking-widest text-sky-300/80 sm:block">{T("heroHudRight", "KAOHSIUNG, TW", "KAOHSIUNG, TW")}</span>
          <div className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24">
            {t.heroBadge?.trim() && (
              <p data-cms-block="hero.badge" className="official-hero-in inline-flex max-w-full items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-medium backdrop-blur">
                <Sparkles aria-hidden className="h-4 w-4 shrink-0 text-sky-300" />
                <span className="break-words">{t.heroBadge}</span>
              </p>
            )}
            <h1 data-cms-block="hero.title" className="mt-6 max-w-3xl text-4xl font-black leading-tight tracking-tight sm:text-6xl">
              <span className="official-hero-in block break-words" style={{ animationDelay: "80ms" }}>{cms.hero?.title1?.trim() || "Welcome to Team"}</span>
              <span className="official-gradient-text official-hero-in mt-2 block break-words" style={{ animationDelay: "180ms" }}>{cms.hero?.title2?.trim() || "FRC Team 7526"}</span>
            </h1>
            {t.heroSlogan?.trim() && (
              <p data-cms-block="hero.slogan" className="official-hero-in mt-4 break-words font-mono text-sm font-semibold tracking-wide text-sky-200 sm:text-base" style={{ animationDelay: "260ms" }}>
                {t.heroSlogan}
              </p>
            )}
            {t.heroDesc?.trim() && (
              <p data-cms-block="hero.desc" className="official-hero-in mt-4 max-w-2xl whitespace-pre-line break-words text-lg leading-relaxed text-slate-200" style={{ animationDelay: "340ms" }}>{t.heroDesc}</p>
            )}
            <div data-cms-block="hero.buttons" className="official-hero-in mt-9 flex flex-wrap gap-3" style={{ animationDelay: "420ms" }}>
              <Button asChild size="lg" className={`${gradBtn} min-h-12`}>
                <a href={heroHrefs[0]} {...extProps(heroHrefs[0])}>{t.heroJoin}<ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />{extHint(heroHrefs[0], lang)}</a>
              </Button>
              <Button asChild size="lg" variant="outline"
                className="min-h-12 rounded-full border-white/30 bg-white/5 px-7 text-white transition-transform hover:scale-105 hover:bg-white/15 hover:text-white">
                <a href={heroHrefs[1]} {...extProps(heroHrefs[1])}>{t.heroAbout}{extHint(heroHrefs[1], lang)}</a>
              </Button>
              <Button asChild size="lg" variant="outline"
                className="min-h-12 rounded-full border-white/30 bg-white/5 px-7 text-white transition-transform hover:scale-105 hover:bg-white/15 hover:text-white">
                <a href={heroHrefs[2]} {...extProps(heroHrefs[2])}>{t.heroSponsor}{extHint(heroHrefs[2], lang)}</a>
              </Button>
              <Button asChild size="lg" variant="ghost"
                className="min-h-12 rounded-full px-5 text-slate-100 hover:bg-white/10 hover:text-white">
                <a href={contactIg} target="_blank" rel="noopener noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{T("heroIgLabel", "@kskgfrc_7526", "@kskgfrc_7526")}<NewWindowHint en={lang === "en"} /></a>
              </Button>
              <Button asChild size="lg" className="min-h-12 rounded-full bg-amber-500 px-6 font-black text-slate-950 shadow-lg transition-transform hover:scale-105 hover:bg-amber-400">
                <Link to={lang === "en" ? "/game?lang=en" : "/game"}>🎮 {L(lang, "玩機器人遊戲", "Play the robot game")}</Link>
              </Button>
            </div>
            <p data-cms-block="hero.note" className="official-hero-in mt-4 text-sm leading-relaxed text-slate-300" style={{ animationDelay: "480ms" }}>
              {L(lang,
                "高中生都歡迎詢問加入，跨校也可以先問問看；目前暫時沒有說明會，直接私訊我們最快。",
                "Any high-school student can ask about joining, including from other schools. No info session for now — messaging us is fastest.")}
            </p>
            <dl data-cms-block="hero.stats" className="mt-14 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {t.stats.filter((stat) => stat.label?.trim()).map((stat, i) => (
                <div key={`${stat.label}-${i}`} className="official-card official-hero-in flex flex-col rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur"
                  style={{ animationDelay: `${500 + i * 90}ms` }}>
                  <dt className="order-2 mt-1 break-words text-sm leading-snug text-slate-200">{stat.label}</dt>
                  <dd className="order-1 font-mono text-2xl font-black tracking-tight sm:text-3xl">{stat.value < 0 ? "—" : <CountUp value={stat.value} suffix={stat.suffix} />}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div data-cms-block="hero.marquee" aria-hidden className="relative overflow-hidden border-t border-white/10 bg-white/[0.03] py-2.5">
            <div className="official-marquee flex w-max gap-8 whitespace-nowrap font-mono text-xs font-bold tracking-[0.25em] text-sky-200/80">
              {[0, 1].map((n) => (
                <span key={n} className="flex gap-8">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <span key={i}>{T("heroMarquee", "WTT ✦ WELCOME TO THE TEAM ✦ A TEAM MAKES THE WORLD OF STEM ✦ 7526 ✦", "WTT ✦ WELCOME TO THE TEAM ✦ A TEAM MAKES THE WORLD OF STEM ✦ 7526 ✦")}</span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 2026 REBUILT 機器人試開遊戲（公開、免登入、全年齡） */}
        <section id="game" aria-label={L(lang, "機器人試開遊戲", "Robot game")} className="relative scroll-mt-20 overflow-hidden bg-gradient-to-b from-amber-50 to-sky-50 py-16 dark:from-slate-950 dark:to-slate-900 sm:py-20">
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="2026 REBUILT 🎮"
              title={L(lang, "組裝你的機器人，上場比賽！", "Build your robot and play!")}
              desc={L(lang, "不用登入、不用經驗：選部件組裝、拼方塊程式，再和 AI 隊友三打三。小孩大人都能玩，幾分鐘就能開打！",
                "No login, no experience needed: pick parts, snap together block code, then play 3v3 with AI teammates. Fun for kids and adults!")} />
            <div data-cms-block="game.panel" className="mt-8">
              <RobotGameEntry lang={lang} />
            </div>
            <p data-cms-block="game.note" className="mt-4 text-center text-sm text-muted-foreground">
              {L(lang, "喜歡這種感覺嗎？真正的 7526 隊員每個賽季都在做一樣的事——歡迎加入我們一起做真的機器人！",
                "Love this feeling? Real 7526 members do this every season — come build a real robot with us!")}
              {" "}<a href="#join" className="font-black text-blue-800 underline dark:text-sky-300">
                {L(lang, "看看怎麼加入 →", "See how to join →")}</a>
            </p>
          </div>
        </section>

        {/* Visitor routing (borrowed pattern: identity-based entry cards) */}
        <section id="visitor" aria-label={t.visitorTitle} className="relative overflow-hidden py-14 sm:py-16">
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowVisitor", "Start Here", "Start Here")} title={t.visitorTitle} desc={t.visitorDesc} />
            <div data-cms-block="visitor.cards" className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {t.visitorCards.map((card, i) => (
                <Reveal key={`${card.title}-${i}`} delay={i * 100} dir="up">
                  <a href={safeHref(card.href, "#join")} {...extProps(safeHref(card.href, "#join"))}
                    className="official-card group block h-full rounded-3xl border bg-card p-6 transition-transform hover:-translate-y-1">
                    <card.icon className="h-8 w-8 text-blue-700 dark:text-sky-300" />
                    {card.title && <h3 className="mt-3 font-black tracking-tight">{card.title}</h3>}
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{card.desc}{extHint(safeHref(card.href, "#join"), lang)}</p>
                    <span className="mt-3 inline-flex items-center text-sm font-bold text-blue-800 dark:text-sky-200">
                      {T("visitorGoLabel", "前往", "Go")}<ArrowRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </a>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* About */}
        <section id="about" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
          <Watermark text={T("watermarkAbout", "ABOUT", "ABOUT")} className="-top-4 right-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowAbout", "About Us", "About Us")} title={t.aboutTitle} desc={t.aboutDesc} />
            <div data-cms-block="about.cards" className="mt-12 grid gap-6 lg:grid-cols-3">
              {t.aboutCards.map((card, i) => (
                <Reveal key={`${card.title}-${i}`} delay={i * 120} dir={i === 0 ? "left" : i === 2 ? "right" : "zoom"}>
                  <Tilt className="h-full">
                    <div className="official-card h-full rounded-3xl border bg-card p-7">
                      <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.color}`}>
                        <card.icon className="h-6 w-6" />
                      </div>
                      {card.title && <h3 className="mt-4 text-lg font-bold">{card.title}</h3>}
                      <p className="mt-2 leading-relaxed text-muted-foreground">{card.desc}</p>
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>
            <Reveal className="mx-auto mt-14 max-w-3xl" dir="up" block="about.history">
              <h3 className="text-center text-xl font-black tracking-tight">{t.historyTitle}</h3>
              <HistoryTimeline items={t.history} />
            </Reveal>
          </div>
        </section>

        {/* Culture */}
        <section id="culture" className="relative scroll-mt-20 overflow-hidden bg-slate-950 py-20 text-white sm:py-24">
          <div aria-hidden className="official-hero-grid absolute inset-0 opacity-[0.08]"
            style={{ backgroundImage: "linear-gradient(to right, rgb(148 163 184) 1px, transparent 1px), linear-gradient(to bottom, rgb(148 163 184) 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
          <div aria-hidden className="official-orb absolute -left-24 top-0 h-80 w-80 rounded-full bg-violet-600/25 blur-3xl" />
          <Watermark text={T("watermarkCulture", "WTT", "WTT")} className="-bottom-6 left-0 text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-sky-300"><span className="font-mono text-sky-300/70">{"// "}</span>{T("eyebrowCulture", "Our Culture", "Our Culture")}</p>
              <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{t.cultureTitle}</h2>
              <p className="mt-3 leading-relaxed text-slate-300">{t.cultureDesc}</p>
            </Reveal>
            <Reveal dir="zoom" className="mx-auto mt-10 max-w-3xl" block="culture.quote">
              <p className="official-gradient-border rounded-3xl px-6 py-5 text-center font-mono text-base font-bold tracking-wide text-sky-100 [--gb-bg:rgb(15_23_42)] sm:text-lg">
                “WTT, Welcome to the team.<br className="sm:hidden" /> A team makes the world of STEM!”
              </p>
            </Reveal>
            <div data-cms-block="culture.cards" className="mt-10 grid gap-6 sm:grid-cols-2">
              {t.cultureCards.map((card, i) => (
                <Reveal key={`${card.title}-${i}`} delay={i * 110} dir={i % 2 ? "right" : "left"}>
                  <Tilt className="h-full">
                    <div className="official-card h-full rounded-3xl border border-white/12 bg-white/[0.05] p-7 backdrop-blur">
                      <card.icon className="h-7 w-7 text-sky-300" />
                      {card.title && <h3 className="mt-3 text-lg font-bold">{card.title}</h3>}
                      <p className="mt-2 leading-relaxed text-slate-300">{card.desc}</p>
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Teams + skill tree */}
        <section id="teams" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
          <Watermark text={T("watermarkTeams", "TEAMS", "TEAMS")} className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowTeams", "Our Teams", "Our Teams")} title={t.teamsTitle} desc={t.teamsDesc} />
            <Reveal className="mt-12" block="teams.groups">
              <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label={t.teamsTitle}
                onKeyDown={(e) => {
                  if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
                  e.preventDefault();
                  const last = t.groups.length - 1;
                  const next = e.key === "Home" ? 0 : e.key === "End" ? last
                    : (safeGroupIdx + (e.key === "ArrowRight" ? 1 : -1) + t.groups.length) % t.groups.length;
                  setGroupIdx(next);
                  document.getElementById(`official-group-tab-${next}`)?.focus();
                }}>
                {t.groups.map((g, i) => {
                  const Icon = GROUP_ICONS[i % GROUP_ICONS.length];
                  return (
                    <button key={`${g.title}-${i}`} type="button" role="tab"
                      id={`official-group-tab-${i}`} aria-controls="official-group-panel"
                      aria-selected={i === safeGroupIdx} tabIndex={i === safeGroupIdx ? 0 : -1}
                      aria-label={g.title || L(lang, `第 ${i + 1} 組`, `Group ${i + 1}`)}
                      onClick={() => setGroupIdx(i)}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 font-bold transition-all ${i === safeGroupIdx ? "scale-105 bg-gradient-to-r from-blue-700 to-violet-700 text-white shadow-lg shadow-blue-700/30" : "border bg-card text-muted-foreground hover:text-foreground"}`}>
                      <Icon className="h-4 w-4 shrink-0" />{g.title}
                    </button>
                  );
                })}
              </div>
              <article key={`${group.title}-${safeGroupIdx}`} role="tabpanel" id="official-group-panel"
                aria-labelledby={`official-group-tab-${safeGroupIdx}`}
                className="official-card official-hud-card mx-auto mt-8 max-w-4xl rounded-3xl border bg-card p-7 sm:p-10">
                <div className="flex items-center gap-4">
                  <div aria-hidden className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${GROUP_COLORS[safeGroupIdx % GROUP_COLORS.length]}`}>
                    <GroupIcon className="h-8 w-8" />
                  </div>
                  <div className="min-w-0">
                    {group.title && <h3 className="break-words text-2xl font-black tracking-tight">{group.title}</h3>}
                    {group.en && <p className="break-words font-mono text-sm text-muted-foreground">{group.en.toUpperCase()}</p>}
                  </div>
                </div>
                {group.desc && <p className="mt-5 whitespace-pre-line break-words text-lg leading-relaxed text-muted-foreground">{group.desc}</p>}
                <div className="mt-7 grid gap-6 sm:grid-cols-3">
                  {group.work && (
                    <div>
                      <h4 className="font-bold text-blue-800 dark:text-sky-300">{t.workLabel}</h4>
                      <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{group.work}</p>
                    </div>
                  )}
                  {group.skills.length > 0 && (
                    <div>
                      <h4 className="font-bold text-blue-800 dark:text-sky-300">{t.skillsLabel}</h4>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {group.skills.map((sk, i) => <li key={`${sk}-${i}`} className={chip}>{sk}</li>)}
                      </ul>
                    </div>
                  )}
                  {group.fit && (
                    <div>
                      <h4 className="font-bold text-blue-800 dark:text-sky-300">{t.fitLabel}</h4>
                      <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{group.fit}</p>
                    </div>
                  )}
                </div>
              </article>
            </Reveal>

            <Reveal className="mx-auto mt-16 max-w-2xl text-center" block="teams.skill">
              <p className={eyebrowCls}><Route className="mr-1.5 inline h-4 w-4" />{T("eyebrowSkill", "Skill Tree", "Skill Tree")}</p>
              <h3 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{t.skillTitle}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{t.skillDesc}</p>
            </Reveal>
            <div data-cms-block="teams.skill" className="relative mx-auto mt-10 grid max-w-5xl gap-6 md:grid-cols-3">
              <div aria-hidden className="absolute left-[16%] right-[16%] top-10 hidden h-1 rounded bg-gradient-to-r from-sky-400 via-blue-600 to-violet-600 opacity-40 md:block" />
              {t.skillStages.map((s, i) => (
                <Reveal key={`${s.stage}-${i}`} delay={i * 160} dir="zoom">
                  <Tilt className="h-full">
                    <div className="official-card relative h-full rounded-3xl border bg-card p-7 text-center">
                      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 font-mono text-sm font-black text-white shadow-lg shadow-blue-700/30">
                        {s.stage}
                      </span>
                      {s.title && <h4 className="mt-4 text-lg font-black">{s.title}</h4>}
                      <ul className="mt-3 space-y-2 text-left">
                        {s.points.map((p, j) => (
                          <li key={`${p}-${j}`} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{p}
                          </li>
                        ))}
                      </ul>
                      {i < 2 && <ArrowRight aria-hidden className="absolute -right-5 top-10 z-10 hidden h-6 w-6 text-blue-700 dark:text-sky-300 md:block" />}
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Seasons + tiered records + robot evolution */}
        <section id="seasons" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
          <Watermark text={T("watermarkSeasons", "SEASONS", "SEASONS")} small className="right-0 top-2 text-slate-900/[0.03] dark:text-white/[0.03]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowSeasons", "Seasons", "Seasons")} title={t.seasonsTitle} desc={t.seasonsDesc} />
            <Reveal className="mx-auto mt-12 max-w-4xl" block="seasons.timeline">
              <div className="relative -mt-1 overflow-x-auto pb-2 pt-1 [-webkit-overflow-scrolling:touch]">
                <div className="relative w-full px-0.5">
                  <div aria-hidden className="absolute left-[7%] right-[7%] top-[1.125rem] h-1 rounded bg-border sm:top-5" />
                  <div aria-hidden className="absolute left-[7%] top-[1.125rem] h-1 origin-left rounded bg-gradient-to-r from-sky-500 to-violet-600 transition-transform duration-500 sm:top-5"
                    style={{ width: "86%", transform: `scaleX(${t.seasons.length > 1 ? safeSeasonIdx / (t.seasons.length - 1) : 0})` }} />
                  <div className="relative flex justify-between" role="radiogroup" aria-label={t.seasonsTitle} onKeyDown={radioGroupKeyDown}>
                    {t.seasons.map((seasonItem, i) => (
                      <button key={`${seasonItem.year}-${i}`} type="button" onClick={() => setSeasonIdx(i)}
                        role="radio" aria-checked={i === safeSeasonIdx} tabIndex={i === safeSeasonIdx ? 0 : -1}
                        aria-label={`${seasonItem.year} ${seasonItem.title}`.trim()}
                        className="group flex min-h-11 min-w-0 flex-1 flex-col items-center gap-2 px-0.5">
                        <span aria-hidden className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all sm:h-11 sm:w-11 ${i === safeSeasonIdx ? "scale-110 border-transparent bg-gradient-to-br from-blue-700 to-violet-700 text-white shadow-lg shadow-blue-700/40" : i < safeSeasonIdx ? "border-blue-700/50 bg-blue-50 text-blue-800 dark:bg-slate-900 dark:text-sky-200" : "border-border bg-card text-muted-foreground group-hover:border-blue-700 group-hover:text-blue-800 dark:group-hover:text-sky-200"}`}>
                          <Trophy className="h-5 w-5" />
                        </span>
                        <span className={`font-mono text-xs font-black sm:text-sm ${i === safeSeasonIdx ? "text-blue-800 dark:text-sky-200" : "text-muted-foreground"}`}>{seasonItem.year}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <article key={`${season.year}-${safeSeasonIdx}`} className="official-card official-hud-card mt-8 rounded-3xl border bg-card p-7 sm:p-10">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="official-gradient-text-ink font-mono text-4xl font-black tracking-tight">{season.year}</span>
                  {season.title && <h3 className="break-words text-xl font-bold">{season.title}</h3>}
                </div>
                {season.events.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {season.events.map((event, i) => <li key={`${event}-${i}`} className={chip}>{event}</li>)}
                  </ul>
                )}
                {season.desc && <p className="mt-4 whitespace-pre-line break-words text-lg leading-relaxed text-muted-foreground">{season.desc}</p>}
              </article>
            </Reveal>

            <div data-cms-block="seasons.records" className="mx-auto mt-10 grid max-w-5xl gap-6 lg:grid-cols-2">
              <Reveal dir="left">
                <div className="official-gradient-border h-full rounded-3xl bg-card p-7">
                  <h3 className="flex items-center gap-2 text-lg font-black">
                    <Award className="h-6 w-6 text-blue-700 dark:text-sky-300" />{t.recordOfficialTitle}
                  </h3>
                  <ul className="mt-4 space-y-2.5">
                    {t.recordOfficial.map((r, i) => (
                      <li key={`${r}-${i}`} className="flex items-start gap-2 leading-relaxed text-muted-foreground">
                        <Sparkles className="mt-1 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{r}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <span className="font-mono font-bold text-muted-foreground">{t.verifyLabel}:</span>
                    <a href={TBA_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 underline-offset-4 hover:underline dark:text-sky-200">
                      {T("verifyTbaLabel", "The Blue Alliance", "The Blue Alliance")}<ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden /><NewWindowHint en={lang === "en"} />
                    </a>
                    <a href={FIRST_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 underline-offset-4 hover:underline dark:text-sky-200">
                      {T("verifyFirstLabel", "FIRST FRC Events", "FIRST FRC Events")}<ExternalLink className="ml-1 inline h-3.5 w-3.5" aria-hidden /><NewWindowHint en={lang === "en"} />
                    </a>
                  </p>
                </div>
              </Reveal>
              <Reveal dir="right" delay={120}>
                <div className="h-full rounded-3xl border border-dashed border-amber-600/50 bg-amber-50/60 p-7 dark:bg-amber-500/5">
                  <h3 className="flex items-center gap-2 text-lg font-black">
                    <Trophy className="h-6 w-6 text-amber-700 dark:text-amber-300" />{t.recordSimTitle}
                  </h3>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-amber-900 dark:text-amber-200">{t.recordSimNote}</p>
                  <ul className="mt-4 space-y-2.5">
                    {t.recordSim.map((r, i) => (
                      <li key={`${r}-${i}`} className="flex items-start gap-2 leading-relaxed text-muted-foreground">
                        <Sparkles className="mt-1 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />{r}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>

            {/* 機構演進區塊已依使用者指示移除（2026-12-18），資料保留未刪 */}
          </div>
        </section>

        {/* Outreach */}
        <section id="outreach" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
          <Watermark text={T("watermarkOutreach", "OUTREACH", "OUTREACH")} className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowOutreach", "Outreach", "Outreach")} title={t.outreachTitle} desc={t.outreachDesc} />
            <div data-cms-block="outreach.cards" className="mt-10 grid gap-6 md:grid-cols-2">
              {t.outreachCards.map((item, i) => (
                <Reveal key={`${item.title}-${i}`} delay={i * 110} dir={i ? "right" : "left"}>
                  <Tilt className="h-full">
                    <div className="official-card h-full rounded-3xl border bg-card p-6">
                      {item.tag && <span className={chip}>{item.tag}</span>}
                      {item.title && <h3 className="mt-3 text-lg font-bold">{item.title}</h3>}
                      <p className="mt-2 leading-relaxed text-muted-foreground">{item.desc}</p>
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <SeasonCountdown lang={lang} cms={cms} />

        {/* Sponsors */}
        <section id="sponsors" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
          <Watermark text={T("watermarkSponsor", "SPONSOR", "SPONSOR")} className="-top-4 right-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowSponsors", "Sponsor Us", "Sponsor Us")} title={t.sponsorTitle} desc={t.sponsorDesc} />
            <div data-cms-block="sponsors.ways" className="mt-12 grid gap-6 md:grid-cols-3">
              {t.sponsorWays.map((way, i) => (
                <Reveal key={`${way.title}-${i}`} delay={i * 110} dir={i === 0 ? "left" : i === 2 ? "right" : "zoom"}>
                  <article className={`official-card h-full rounded-3xl p-7 ${i === 0 ? "official-gradient-border bg-card" : "border bg-card"}`}>
                    <HandHeart aria-hidden className="h-7 w-7 text-blue-700 dark:text-sky-300" />
                    {way.title && <h3 className="mt-3 break-words text-lg font-bold">{way.title}</h3>}
                    {way.desc && <p className="mt-2 whitespace-pre-line break-words leading-relaxed text-muted-foreground">{way.desc}</p>}
                    {way.points.length > 0 && (
                      <ul className="mt-4 space-y-1.5">
                        {way.points.map((point, j) => (
                          <li key={`${point}-${j}`} className="flex items-start gap-2 text-sm font-medium">
                            <Sparkles aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{point}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                </Reveal>
              ))}
            </div>

            <div data-cms-block="sponsors.returns" className="mt-10 grid gap-6 lg:grid-cols-3">
              <Reveal dir="left">
                <div className="official-gradient-border h-full rounded-3xl bg-card p-7">
                  <h3 className="flex items-center gap-2 font-black">
                    <Award className="h-5 w-5 text-blue-700 dark:text-sky-300" />{t.sponsorReturnTitle}
                  </h3>
                  <ul className="mt-4 space-y-2">
                    {t.sponsorReturns.map((r, i) => (
                      <li key={`${r}-${i}`} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{r}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 rounded-2xl bg-muted p-3.5 text-sm font-medium leading-relaxed">{t.sponsorTierNote}</p>
                </div>
              </Reveal>
              <Reveal dir="zoom" delay={110}>
                <div className="h-full rounded-3xl border bg-card p-7">
                  <h3 className="flex items-center gap-2 font-black">
                    <Package className="h-5 w-5 text-blue-700 dark:text-sky-300" />{t.sponsorNeedsTitle}
                  </h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {L(lang, "點選分類，展開查看詳細品項清單。", "Tap a category to see the detailed item list.")}
                  </p>
                  <div className="mt-3 space-y-2">
                    {t.sponsorNeeds.map((n, i) => (
                      <details key={`${n.title}-${i}`} className="group rounded-2xl border bg-muted/40 open:bg-muted/60">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-sm font-bold marker:hidden [&::-webkit-details-marker]:hidden">
                          <span className="break-words">{n.title}</span>
                          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-blue-700 transition-transform group-open:rotate-180 dark:text-sky-300" />
                        </summary>
                        <div className="px-4 pb-4">
                          {n.desc && <p className="text-sm leading-relaxed text-muted-foreground">{n.desc}</p>}
                          {n.points.length > 0 && (
                            <ul className="mt-2.5 space-y-1.5">
                              {n.points.map((pt, j) => (
                                <li key={`${pt}-${j}`} className="flex items-start gap-2 text-sm leading-relaxed">
                                  <Sparkles aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{pt}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              </Reveal>
              <Reveal dir="right" delay={220}>
                <div className="h-full rounded-3xl border bg-card p-7">
                  <h3 className="flex items-center gap-2 font-black">
                    <Lightbulb className="h-5 w-5 text-blue-700 dark:text-sky-300" />{t.sponsorUseTitle}
                  </h3>
                  <ul className="mt-4 space-y-2">
                    {t.sponsorUses.map((u, i) => (
                      <li key={`${u}-${i}`} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{u}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>

            <Reveal className="mt-10 rounded-3xl border border-dashed bg-card/60 p-8 text-center" dir="up" block="sponsors.wall">
              <h3 className="text-xl font-black tracking-tight">{t.sponsorWallTitle}</h3>
              <p className="mx-auto mt-2 max-w-2xl leading-relaxed text-muted-foreground">{t.sponsorWallNote}</p>
              <ul className="mt-6 flex flex-wrap justify-center gap-3">
                {(sponsorWall.length ? sponsorWall : DEFAULT_SITE_CONTENT.sponsors).map((sp, i) => (
                  <li key={`${sp.name}-${i}`} className="flex max-w-full flex-col items-center gap-2 rounded-2xl border bg-card px-5 py-3 font-black tracking-tight">
                    {sp.logoData && (
                      <img src={sp.logoData} alt={sp.name ? "" : L(lang, "贊助單位標誌", "Sponsor logo")} loading="lazy" decoding="async"
                        className="h-12 w-40 max-w-full object-contain" />
                    )}
                    {sp.name && <span className="break-words text-center">{sp.name}</span>}
                  </li>
                ))}
              </ul>
            </Reveal>

            {/* 感謝等級呈現 + 後台維護的贊助商資料（不對應金額/回饋） */}
            <SponsorTiers lang={lang} countEnabled={!embedded} />

            <Reveal className="relative mt-10 overflow-hidden rounded-3xl bg-slate-950 p-8 text-center text-white sm:p-10" dir="zoom" block="sponsors.cta">
              <div aria-hidden className="official-orb absolute -left-16 -top-16 h-56 w-56 rounded-full bg-violet-500/30 blur-3xl" />
              <div aria-hidden className="official-orb-slow absolute -bottom-16 -right-16 h-56 w-56 rounded-full bg-sky-500/30 blur-3xl" />
              <div className="relative">
                <h3 className="text-2xl font-black tracking-tight">{t.sponsorCtaTitle}</h3>
                <p className="mx-auto mt-3 max-w-xl leading-relaxed text-slate-200">{t.sponsorCtaDesc}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Button asChild size="lg" className={`${gradBtn} min-h-12`}>
                    <a href={contactIg} target="_blank" rel="noopener noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{t.sponsorCtaBtn}<NewWindowHint en={lang === "en"} /></a>
                  </Button>
                  <Button asChild size="lg" variant="outline"
                    className="min-h-12 rounded-full border-white/30 bg-white/5 px-7 text-white transition-transform hover:scale-105 hover:bg-white/15 hover:text-white">
                    <a href={contactFb} target="_blank" rel="noopener noreferrer"><Facebook className="mr-1.5 h-4 w-4" />{T("sponsorFbBtn", "Facebook", "Facebook")}<NewWindowHint en={lang === "en"} /></a>
                  </Button>
                  <Button asChild size="lg" variant="outline"
                    className="min-h-12 rounded-full border-white/30 bg-white/5 px-7 text-white transition-transform hover:scale-105 hover:bg-white/15 hover:text-white">
                    <a href={`mailto:${cms.contact?.email || "frc7526@gmail.com"}`}><Mail className="mr-1.5 h-4 w-4" />{cms.contact?.email || "frc7526@gmail.com"}</a>
                  </Button>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        <MembersSection lang={lang} cms={cms} />

        {/* 傳承：校友牆（本人同意公開）+ 歷屆機器人檔案（成績標官方/模擬） */}
        <LegacySection lang={lang} />

        {/* Join */}
        <section id="join" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
          <Watermark text={T("watermarkJoin", "JOIN US", "JOIN US")} className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowJoin", "Join Us", "Join Us")} title={t.joinTitle} desc={t.joinDesc} />
            <div data-cms-block="join.steps" className="mx-auto mt-12 grid max-w-4xl gap-6 sm:grid-cols-3">
              {t.joinSteps.map((item, i) => (
                <Reveal key={`${item.step}-${i}`} delay={i * 130} dir={i === 0 ? "left" : i === 2 ? "right" : "zoom"}>
                  <Tilt className="h-full">
                    <div className="official-card relative h-full overflow-hidden rounded-3xl border bg-card p-7">
                      <span aria-hidden className="absolute -right-2 -top-4 select-none font-mono text-7xl font-black text-blue-700/10 dark:text-sky-300/10">{item.step}</span>
                      <p className="relative font-mono text-sm font-black tracking-widest text-blue-800 dark:text-sky-200">{item.step}</p>
                      {item.title && <h3 className="relative mt-2 text-lg font-bold">{item.title}</h3>}
                      <p className="relative mt-2 leading-relaxed text-muted-foreground">{item.desc}</p>
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>
            <Reveal className="mx-auto mt-12 max-w-4xl text-center">
              <h3 className="text-xl font-black tracking-tight">{t.joinRhythmTitle}</h3>
            </Reveal>
            <div data-cms-block="join.rhythm" className="mx-auto mt-6 grid max-w-4xl gap-6 sm:grid-cols-3">
              {t.joinRhythm.map((item, i) => (
                <Reveal key={`${item.title}-${i}`} delay={i * 110} dir="up">
                  <div className="official-card h-full rounded-3xl border bg-card p-6">
                    <item.icon className="h-7 w-7 text-blue-700 dark:text-sky-300" />
                    {item.title && <h4 className="mt-3 font-bold">{item.title}</h4>}
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <div data-cms-block="join.links" className="mt-10 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className={gradBtn}>
                <a href={contactIg} target="_blank" rel="noopener noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{T("joinIgLabel", "Instagram @kskgfrc_7526", "Instagram @kskgfrc_7526")}<NewWindowHint en={lang === "en"} /></a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-7">
                <a href={contactFb} target="_blank" rel="noopener noreferrer"><Facebook className="mr-1.5 h-4 w-4" />{T("joinFbLabel", "Facebook「FRC Team7526」", "Facebook \"FRC Team7526\"")}<NewWindowHint en={lang === "en"} /></a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-7">
                <a href={`mailto:${cms.contact?.email || "frc7526@gmail.com"}`}><Mail className="mr-1.5 h-4 w-4" />{cms.contact?.email || "frc7526@gmail.com"}</a>
              </Button>
            </div>
            {/* 招募報名表：送出存後台、幹部主動聯繫（不建帳號、不寄信）。
                CMS 預覽嵌入時不顯示真表單，避免預覽誤送。 */}
            {!embedded && <RecruitForm lang={lang} />}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
          <Watermark text={T("watermarkFaq", "FAQ", "FAQ")} className="-top-4 right-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-3xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowFaq", "FAQ", "FAQ")} title={t.faqTitle} />
            <div className="mt-6 flex justify-end">
              <button type="button"
                onClick={() => setFaqOpen(faqOpen.size >= t.faqs.length
                  ? new Set()
                  : new Set(t.faqs.map((_, i) => i)))}
                className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground">
                {faqOpen.size >= t.faqs.length
                  ? L(lang, "全部收合", "Collapse all")
                  : L(lang, "全部展開", "Expand all")}
              </button>
            </div>
            <div data-cms-block="faq.list" className="mt-3 space-y-3">
              {t.faqs.map((faq, i) => {
                const open = faqOpen.has(i);
                return (
                <Reveal key={`${faq.q}-${i}`} delay={Math.min(i, 4) * 70} dir={i % 2 ? "right" : "left"}>
                  <div className={`overflow-hidden rounded-2xl border bg-card ${open ? "official-gradient-border" : ""}`}>
                    <h3>
                      <button type="button" id={`official-faq-btn-${i}`}
                        aria-expanded={open} aria-controls={`official-faq-panel-${i}`}
                        onClick={() => setFaqOpen((prev) => {
                          const next = new Set(prev);
                          if (next.has(i)) next.delete(i); else next.add(i);
                          return next;
                        })}
                        className="flex min-h-11 w-full items-center justify-between gap-4 p-5 text-left font-bold transition-colors hover:bg-muted/60">
                        <span className="break-words"><span aria-hidden className="mr-2 font-mono text-sm text-blue-800 dark:text-sky-200">Q{i + 1}</span>{faq.q}</span>
                        <ChevronDown aria-hidden className={`h-5 w-5 shrink-0 text-blue-800 transition-transform duration-300 dark:text-sky-200 ${open ? "rotate-180" : ""}`} />
                      </button>
                    </h3>
                    <div id={`official-faq-panel-${i}`} role="region" aria-labelledby={`official-faq-btn-${i}`}
                      aria-hidden={!open}
                      className={`grid transition-all duration-300 ${open ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0"}`}>
                      <div className="overflow-hidden">
                        <p className="whitespace-pre-line break-words px-5 pb-5 leading-relaxed text-muted-foreground">{faq.a}</p>
                      </div>
                    </div>
                  </div>
                </Reveal>
                );
              })}
            </div>
            <p data-cms-block="faq.cta" className="mt-8 text-center leading-relaxed text-muted-foreground">
              {L(lang, "還有其他問題？直接私訊我們最快。", "Still have questions? Messaging us is fastest.")}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className={`${gradBtn} min-h-12`}>
                <a href={contactIg} target="_blank" rel="noopener noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{T("joinIgLabel", "Instagram @kskgfrc_7526", "Instagram @kskgfrc_7526")}<NewWindowHint en={lang === "en"} /></a>
              </Button>
              <Button asChild size="lg" variant="outline" className="min-h-12 rounded-full px-7">
                <a href={`mailto:${cms.contact?.email || "frc7526@gmail.com"}`}><Mail className="mr-1.5 h-4 w-4" />{cms.contact?.email || "frc7526@gmail.com"}</a>
              </Button>
            </div>
          </div>
        </section>

        {/* Media & public records */}
        <section id="media" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
          <Watermark text={T("watermarkMedia", "MEDIA", "MEDIA")} className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow={T("eyebrowMedia", "Media", "Media")} title={t.mediaTitle} desc={t.mediaDesc} />
            <div data-cms-block="media.links" className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {t.mediaCards.map((card, i) => (
                <Reveal key={`${card.title}-${i}`} delay={i * 100} dir="up">
                  <a href={safeHref(card.href)} {...extProps(safeHref(card.href))}
                    className="official-card group block h-full rounded-3xl border bg-card p-6 transition-transform hover:-translate-y-1">
                    <card.icon className="h-8 w-8 text-blue-700 dark:text-sky-300" />
                    <h3 className="mt-3 inline-flex items-center gap-1.5 font-black tracking-tight">{card.title}<ExternalLink className="h-4 w-4 opacity-60" /></h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{card.desc}{extHint(safeHref(card.href), lang)}</p>
                  </a>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Member platform */}
        <section id="platform" className="scroll-mt-20 bg-muted/50 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <Reveal className="official-hud-card relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-blue-800 via-blue-700 to-violet-800 p-8 text-white sm:p-12" dir="zoom">
              <div aria-hidden className="official-orb absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
              <span aria-hidden className="absolute right-5 top-5 hidden font-mono text-xs tracking-widest text-white/70 sm:block">{T("platformHud", "MEMBERS_ONLY // JOIN_KEY_REQUIRED", "MEMBERS_ONLY // JOIN_KEY_REQUIRED")}</span>
              <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
                <div>
                  <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-white/85">
                    <Code2 className="h-4 w-4" />{t.platformEyebrow}
                  </p>
                  <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{t.platformTitle}</h2>
                  <p className="mt-3 max-w-2xl leading-relaxed text-white/90">{t.platformDesc}</p>
                  <ul data-cms-block="platform.tags" className="mt-5 flex flex-wrap gap-2 text-sm font-medium">
                    {t.platformTags.map((label, i) => (
                      <li key={`${label}-${i}`} className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">{label}</li>
                    ))}
                  </ul>
                </div>
                <div data-cms-block="platform.actions" className="flex flex-col gap-3">
                  {approved ? (
                    <Button asChild size="lg" variant="secondary" className="rounded-full px-8 transition-transform hover:scale-105">
                      <Link to="/dashboard">{t.enterPlatform}<ArrowRight className="ml-1.5 h-4 w-4" /></Link>
                    </Button>
                  ) : pendingOrRejected ? (
                    <Button asChild size="lg" variant="secondary" className="rounded-full px-8">
                      <Link to="/account">{t.viewStatus}</Link>
                    </Button>
                  ) : (
                    <>
                      <Button asChild size="lg" variant="secondary" className="rounded-full px-8 transition-transform hover:scale-105">
                        <Link to="/account"><LogIn className="mr-1.5 h-4 w-4" />{t.memberLogin}</Link>
                      </Button>
                      <Button asChild size="lg" variant="outline"
                        className="rounded-full border-white/40 bg-transparent px-8 text-white hover:bg-white/10 hover:text-white">
                        <Link to="/account?mode=register">{t.registerApply}</Link>
                      </Button>
                    </>
                  )}
                  <p className="flex items-center justify-center gap-1.5 text-xs text-white/85">
                    <ShieldCheck className="h-3.5 w-3.5" />{t.platformNote}
                  </p>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
        {/* SEO 隊伍介紹（2026-12-17）：給搜尋引擎與第一次認識 7526 的
            訪客看的完整介紹段落，自然帶入隊名/學校/FIRST/六主線關鍵字；
            order 50 固定在平台區塊之後，不進 CMS 排序清單、不動版面骨架。 */}
        <section id="about-frc-7526" style={{ order: 50 }} className="relative overflow-hidden py-16 sm:py-20">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
              {L(lang, "認識 FRC 7526：雄中 × 雄女的機器人隊伍", "Meet FRC 7526: Kaohsiung's Joint Robotics Team")}
            </h2>
            <div className="mt-4 space-y-4 leading-relaxed text-muted-foreground">
              <p>{L(lang,
                "FRC Team 7526「Welcome to Team」是高雄中學與高雄女中合組的聯隊，2018 年成立、2019 年首度參與 FIRST Robotics Competition（FRC）。FRC 是全球高中生參與的機器人競賽：每年公布新賽季題目，隊伍要在六週建置期內設計、加工、配電並寫程式，打造一台能上場與聯盟夥伴合作得分的比賽機器人。",
                "FRC Team 7526 \u201cWelcome to Team\u201d is a joint team of Kaohsiung Senior High School and Kaohsiung Girls' Senior High School, founded in 2018 and competing in the FIRST Robotics Competition (FRC) since 2019. Each season, teams have a six-week build period to design, fabricate, wire, and program a competition robot that scores alongside alliance partners.")}</p>
              <p>{L(lang,
                "為了讓沒有基礎的學生也能一步步學會做機器人，我們建立了隊員教學平台，把訓練分成六條同等重要的技能主線：程式（Java 與 WPILib）、繪圖（Fusion）、加工、配電與氣動、比賽實務、公關行政。學長姐帶練加上 SOP 文件，讓知識能一屆屆傳承下去。公開的 2026 REBUILT 機器人遊戲也讓任何人免登入試開機器人、體驗組裝與寫程式。",
                "So that students with no background can learn to build robots step by step, we run a member learning platform with six equal skill tracks: programming (Java and WPILib), CAD (Fusion), machining, electrical and pneumatics, competition practice, and outreach/administration. Senior members mentor newcomers, supported by SOP documents that pass knowledge down each year. Our public 2026 REBUILT robot game also lets anyone try assembling, coding, and driving a robot with no login required.")}</p>
              <p>{L(lang,
                "只要是高中生都歡迎詢問加入，跨校也可以先問問看；想贊助或提供技術指導的夥伴，也歡迎與我們聯繫。賽季歷程與成績可在本頁查證，模擬賽與正式賽事會清楚標示。",
                "Any high-school student is welcome to ask about joining, including students from other schools, and sponsors or technical mentors are warmly welcomed too. Our season history and results are documented on this page, with simulation events and official competitions clearly labelled.")}</p>
            </div>
          </div>
        </section>
        <CmsExtraSections lang={lang} cms={cms} />
      </MainTag>

      <FooterTag data-footer-cta-clearance={!embedded && !approved ? true : undefined} className="border-t bg-slate-950 text-slate-300">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-3">
              <img src={cms.logoData || "/team-logo.png"} alt="" width={40} height={40} loading="lazy" decoding="async"
                className="h-10 w-10 shrink-0 rounded-full bg-white object-contain" />
              <span className="leading-tight">
                <span className="block font-black tracking-tight text-white">{T("footerBrandTitle", "FRC Team 7526", "FRC Team 7526")}</span>
                <span className="block text-xs text-slate-400">{T("footerBrandSub", "Welcome to Team", "Welcome to Team")}</span>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed">{t.footerDesc}</p>
          </div>
          <nav aria-label={L(lang, "頁尾導覽", "Footer navigation")}>
            <h3 className="font-bold text-white">{t.footerNav}</h3>
            <ul className="mt-3 grid text-sm">
              {t.nav.map((item, i) => (
                <li key={`${item.href}-${i}`}>
                  <a href={item.href} {...extProps(item.href)}
                    className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{item.label}{extHint(item.href, lang)}</a>
                </li>
              ))}
              {/* WCAG 2.4.5：頁首導覽未列的區塊在頁尾網站地圖補齊，避免只能捲動尋找 */}
              <li><a href="#culture" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{L(lang, "隊伍理念與文化", "Our Culture")}</a></li>
              {(cms.news || []).some((n) => n && (pick(n.title, lang) || pick(n.body, lang) || n.photoData)) && (
                <li><a href="#news" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{pick(cms.texts?.newsTitle, lang) || L(lang, "最新消息", "News")}</a></li>
              )}
              {(cms.photos || []).some((ph) => ph?.photoData) && (
                <li><a href="#photos" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{pick(cms.texts?.photosTitle, lang) || L(lang, "照片牆", "Gallery")}</a></li>
              )}
              <li><a href="#game" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{L(lang, "機器人試開遊戲", "Robot Game")}</a></li>
              <li><a href="#platform" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{L(lang, "隊員教學與隊務平台", "Member Platform")}</a></li>
            </ul>
          </nav>
          <div>
            <h3 className="font-bold text-white">{t.footerContact}</h3>
            <ul className="mt-3 grid text-sm">
              <li>
                <a href={contactIg} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 py-1 transition-colors hover:text-white">
                  <Instagram className="h-4 w-4" />{T("footerIgLabel", "Instagram @kskgfrc_7526", "Instagram @kskgfrc_7526")}<NewWindowHint en={lang === "en"} />
                </a>
              </li>
              <li>
                <a href={contactFb} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 py-1 transition-colors hover:text-white">
                  <Facebook className="h-4 w-4" />{T("footerFbLabel", "Facebook「FRC Team7526」", "Facebook \"FRC Team7526\"")}<NewWindowHint en={lang === "en"} />
                </a>
              </li>
              <li>
                <a href={TBA_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 py-1 transition-colors hover:text-white">
                  <Trophy className="h-4 w-4" />{T("footerTbaLabel", "The Blue Alliance — Team 7526", "The Blue Alliance — Team 7526")}<NewWindowHint en={lang === "en"} />
                </a>
              </li>
              <li>
                <a href={FIRST_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 py-1 transition-colors hover:text-white">
                  <Award className="h-4 w-4" />{T("footerFirstLabel", "FIRST FRC Events — Team 7526", "FIRST FRC Events — Team 7526")}<NewWindowHint en={lang === "en"} />
                </a>
              </li>
              <li>
                <Link to={approved ? "/dashboard" : "/account"} className="inline-flex min-h-11 items-center gap-2 py-1 transition-colors hover:text-white">
                  <LogIn className="h-4 w-4" />{approved ? t.enterPlatform : t.memberLogin}
                </Link>
              </li>
              <li>
                <a href={`mailto:${cms.contact?.email || "frc7526@gmail.com"}`}
                  className="inline-flex min-h-11 items-center gap-2 break-all py-1 transition-colors hover:text-white">
                  <Mail className="h-4 w-4 shrink-0" />{cms.contact?.email || "frc7526@gmail.com"}
                </a>
              </li>
              <li><Link to="/legal#terms" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{L(lang, "使用條款", "Terms of Use")}</Link></li>
              <li><Link to="/legal#privacy" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{t.privacy}</Link></li>
              <li><Link to="/legal#disclaimer" className="inline-flex min-h-11 items-center py-1 transition-colors hover:text-white">{L(lang, "免責聲明", "Disclaimer")}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-slate-400 sm:px-6">
            <p>© {new Date().getFullYear()} {T("footerCopyright", "FRC Team 7526 — Welcome to Team", "FRC Team 7526 — Welcome to Team")}</p>
            <p>{t.footerNote}</p>
          </div>
        </div>
      </FooterTag>

      {!embedded && !approved && showMobileCta && !menuOpen && (
        <div data-official-mobile-cta className="print:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 px-4 pt-3 backdrop-blur lg:hidden"
          style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))", paddingLeft: "max(1rem, env(safe-area-inset-left))", paddingRight: "max(1rem, env(safe-area-inset-right))" }}>
          <div className="mx-auto grid max-w-md grid-cols-2 gap-2">
            <a href="#join"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-r from-blue-700 to-violet-700 px-4 font-bold text-white shadow-lg shadow-blue-700/30">
              {t.heroJoin}
            </a>
            <a href="#sponsors"
              className="inline-flex min-h-12 items-center justify-center rounded-full border bg-card px-4 font-bold">
              {t.heroSponsor}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
