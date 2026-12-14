// FRC 7526 官方網站（公開頁，未登入可看），中英雙語 + 互動。
// 公開事實以資料盤點結論（2026-12-14 交叉核對 brief、Drive 公開文件、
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
  Rocket, Route, ShieldCheck, Sparkles, Sprout, TentTree, Trophy, Users,
  Wrench, X,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { fetchSeasonTeamEvents, type SeasonTeamEvent } from "@/lib/features-api";
import {
  OFFICIAL_SEASON_EVENTS, FIRST_CALENDAR_URL, countdownParts, nextSeasonEvent,
} from "@/lib/season";
import { Button } from "@/components/ui/button";

const IG_URL = "https://www.instagram.com/kskgfrc_7526/";
const FB_URL = "https://www.facebook.com/FRC7526";
const TBA_URL = "https://www.thebluealliance.com/team/7526";
// FIRST 官方 FRC Events 隊伍頁（2025 賽季，7526 實際參賽年度）
const FIRST_URL = "https://frc-events.firstinspires.org/2025/team/7526";
type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);
const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- 視覺元件（精簡、transform/opacity only） ---------- */

function Reveal({ children, className = "", delay = 0, dir = "up" }:
  { children: ReactNode; className?: string; delay?: number; dir?: "up" | "left" | "right" | "zoom" }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { el.classList.add("is-visible"); io.disconnect(); } }),
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`official-reveal official-reveal-${dir} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}>{children}</div>
  );
}

function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion()) { setShown(value); return; }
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
  }, [value]);
  return <span ref={ref}>{shown}{suffix}</span>;
}

/** Hero 低密度粒子 + 電路連線；依寬度縮減數量，離屏/分頁隱藏時暫停，reduced-motion 關閉。 */
function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reducedMotion()) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0, running = false, w = 0, h = 0;
    type P = { x: number; y: number; vx: number; vy: number; r: number };
    let pts: P[] = [];
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      w = canvas.width = Math.max(1, Math.floor(rect?.width ?? 0));
      h = canvas.height = Math.max(1, Math.floor(rect?.height ?? 0));
      const count = Math.min(64, Math.max(18, Math.floor(w / 20))); // 手機自動低密度
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.6 + 0.8,
      }));
    };
    const step = () => {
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
      if (running) raf = requestAnimationFrame(step);
    };
    const setRunning = (on: boolean) => {
      if (on === running) return;
      running = on;
      if (on) raf = requestAnimationFrame(step); else cancelAnimationFrame(raf);
    };
    resize();
    const io = new IntersectionObserver((e) => setRunning(e[0].isIntersecting && !document.hidden));
    io.observe(canvas);
    const onVis = () => setRunning(!document.hidden);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("resize", resize);
    return () => {
      setRunning(false); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", resize);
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
  }, []);
  return (
    <ol ref={ref} className="relative mt-8 space-y-6 pl-8">
      <span aria-hidden className="absolute bottom-1 left-[7px] top-1 w-0.5 rounded bg-border" />
      <span aria-hidden className="official-timeline-line absolute bottom-1 left-[7px] top-1 w-0.5 origin-top rounded bg-gradient-to-b from-sky-500 to-violet-600" style={{ transform: "scaleY(0)" }} />
      {items.map((h) => (
        <li key={h.year} className="relative">
          <span aria-hidden className="official-timeline-node absolute -left-8 top-1 h-4 w-4 rounded-full border-4 border-background bg-muted-foreground/40 shadow" />
          <p className="font-mono font-black text-blue-700 dark:text-sky-300">{h.year}</p>
          <p className="mt-0.5 leading-relaxed text-muted-foreground">{h.text}</p>
        </li>
      ))}
    </ol>
  );
}

const GROUP_ICONS = [DraftingCompass, Wrench, Cable, Megaphone];
const GROUP_COLORS = [
  "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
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
      { href: "#season-calendar", label: L(lang, "賽季倒數", "Countdown") },
      { href: "#culture", label: L(lang, "理念文化", "Culture") },
      { href: "#teams", label: L(lang, "組別培訓", "Teams") },
      { href: "#seasons", label: L(lang, "賽季歷程", "Seasons") },
      { href: "#camp", label: L(lang, "營隊推廣", "Camp") },
      { href: "#sponsors", label: L(lang, "贊助我們", "Sponsor") },
      { href: "#join", label: L(lang, "加入我們", "Join Us") },
      { href: "#faq", label: "FAQ" },
    ],
    heroBadge: L(lang, "高雄中學 × 高雄女中 聯隊", "Kaohsiung Senior High × Kaohsiung Girls' Senior High"),
    heroDesc: L(lang,
      "我們是來自高雄的 FIRST Robotics Competition 隊伍。每年賽季，我們在有限時間內完成機器人的設計、加工、配電與程式，與聯盟夥伴一起站上賽場——把想法，做成會動的機器人。",
      "We are a FIRST Robotics Competition team from Kaohsiung, Taiwan. Every season we design, build, wire, and program a competition robot under tight deadlines — turning ideas into a machine that moves."),
    heroSlogan: "WTT, Welcome to the team. A team makes the world of STEM!",
    heroJoin: L(lang, "加入我們", "Join Us"),
    heroAbout: L(lang, "認識 7526", "Meet 7526"),
    stats: [
      { value: 2018, suffix: "", label: L(lang, "隊伍成立", "Founded") },
      { value: 2019, suffix: "", label: "FIRST Rookie Year" },
      { value: 5, suffix: zh ? " 賽季" : "", label: L(lang, "官方賽參賽賽季", "Official seasons played") },
      { value: 4, suffix: zh ? " 組" : "", label: L(lang, "設計／加工／配電程式／公關", "Design / Build / Electrical & Code / PR") },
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
        desc: L(lang, "7526 由雄中與雄女學生跨校組成。不同學校、不同專長的成員在同一支隊伍裡分工合作，從設計、加工、配電程式到公關，一起完成每一台機器人。",
          "Team 7526 unites students from two schools. Members with different strengths work side by side — design, fabrication, electrical and programming, and public relations — to build every robot together.") },
      { icon: Rocket, color: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
        title: L(lang, "學的不只是機器人", "More Than Robots"),
        desc: L(lang, "除了工程實作，隊員也在賽季中練習專案管理、知識傳承與對外溝通：拉贊助、辦營隊、寫公關信，把一支學生隊伍真正運作起來。",
          "Beyond engineering, members practice project management, mentorship, and outreach: raising sponsorship, running camps, and writing to partners — learning to truly run a student team.") },
    ],
    historyTitle: L(lang, "歷史沿革", "Our History"),
    history: [
      { year: "2018", text: L(lang, "隊伍成立，雄中與雄女學生共同組成 7526。", "Team founded by students from both schools.") },
      { year: "2019", text: L(lang, "以 Rookie 身分首度參與 FRC，前往 Southern Cross Regional；同年參與 Taiwan Off-Season。", "Rookie season — first FRC event at the Southern Cross Regional, plus the Taiwan Off-Season.") },
      { year: "2020–2021", text: L(lang, "正式賽事受影響期間，以模擬賽與 At Home 挑戰延續訓練與實戰經驗。", "Kept training through simulation events and the At Home challenge while in-person events were disrupted.") },
      { year: "2022", text: L(lang, "重返實體賽場，參與 New Taipei City x Hon Hai Regional。", "Returned to in-person competition at the New Taipei City x Hon Hai Regional.") },
      { year: "2025", text: L(lang, "參與 New Taipei City Regional 與 Taiwan Playoff，並舉辦暑期體驗營。", "Competed at the New Taipei City Regional and Taiwan Playoff, and ran our summer experience camp.") },
    ],
    cultureTitle: L(lang, "隊伍理念與文化", "Our Culture & Values"),
    cultureDesc: L(lang,
      "隊名「Welcome to Team」不只是名字，更是我們對每一位新成員的邀請：不論你來自哪間學校、有沒有基礎，只要願意投入，這裡就有你的位置。",
      "\"Welcome to Team\" is more than our name — it is our invitation to every new member. Whatever your school or starting point, if you are willing to commit, there is a place for you here."),
    cultureCards: [
      { icon: Sprout, title: L(lang, "天生我材必有用", "Every Talent Has Its Place"),
        desc: L(lang, "設計、加工、配電、程式、公關——每種專長都是機器人不可或缺的一環。我們相信每個人都有能發揮的位置，重點是找到它、並把它做到最好。",
          "Design, fabrication, electrical, programming, PR — every skill is essential to the robot. Everyone has a place to shine; the journey is finding it and doing it well.") },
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
    teamsDesc: L(lang, "點選組別查看工作內容、會學到的技能與適合對象。社團課程的程式、配電、機械加工、繪圖與公關五個教學面向，編入四組中傳承；教學平台以 Java 為主。",
      "Select a team to see its work, the skills you will learn, and who it suits. Our curriculum — programming, electrical, machining, drafting, and PR — is taught within these four teams, and our learning platform is Java-based."),
    groups: [
      { title: L(lang, "設計組", "Design"), en: "Design",
        desc: L(lang, "用 Fusion 進行 3D 繪圖與機構設計，把賽季策略變成可以製造的圖面，先在電腦裡把機器人「做」一遍。",
          "Using Fusion for 3D modeling and mechanism design, turning game strategy into manufacturable drawings — building the robot in the computer first."),
        work: L(lang, "賽季策略分析、機構設計、3D 建模、圖面輸出與版本管理。", "Game strategy analysis, mechanism design, 3D modeling, drawing release, and revision control."),
        skills: ["Fusion 3D", L(lang, "機構設計", "Mechanism design"), L(lang, "策略分析", "Strategy")],
        fit: L(lang, "喜歡畫圖、空間想像與解決結構問題的人。", "Students who enjoy drawing, spatial thinking, and solving structural problems.") },
      { title: L(lang, "加工組裝組", "Fabrication & Assembly"), en: "Fabrication & Assembly",
        desc: L(lang, "機械加工與組裝的主力：切割、鑽孔、鎖固與調整，讓圖面上的零件變成場上跑得動、撞不壞的機器人。",
          "The hands-on builders: cutting, drilling, fastening, and tuning — turning drawings into a robot that drives hard and survives the field."),
        work: L(lang, "零件加工、整機組裝、賽場維修與保養、工具與材料管理。", "Part fabrication, full robot assembly, pit repairs and maintenance, tool and material management."),
        skills: [L(lang, "機械加工", "Machining"), L(lang, "組裝調整", "Assembly"), L(lang, "維修保養", "Maintenance")],
        fit: L(lang, "喜歡動手做、對機械結構有興趣的人。", "Students who like working with their hands and mechanical structures.") },
      { title: L(lang, "配電程式組", "Electrical & Programming"), en: "Electrical & Programming",
        desc: L(lang, "負責配電與程式：馬達、感測器與控制系統的接線，以及讓機器人自主行動與受控操作的程式碼。教學平台以 Java 為主，從基礎一路練到賽季實戰。",
          "Responsible for wiring and code: motors, sensors, and control systems, plus the software that lets the robot act autonomously and under driver control. Our learning platform is Java-based, from basics to season-ready code."),
        work: L(lang, "配電接線、程式開發（教學平台以 Java 為主）、感測器整合、自動模式與操作介面。", "Electrical wiring, programming (Java-based learning platform), sensor integration, autonomous routines, and driver controls."),
        skills: [L(lang, "配電接線", "Wiring"), "Java", L(lang, "感測器與控制", "Sensors & control")],
        fit: L(lang, "喜歡程式邏輯、電子電路或想學寫程式的人。", "Students into programming logic, electronics, or eager to learn to code.") },
      { title: L(lang, "公關組", "Public Relations"), en: "Public Relations",
        desc: L(lang, "對外窗口：贊助洽談、社群經營、招生與營隊推廣，讓更多人認識 7526，也讓隊伍有資源繼續比賽。",
          "The team's public face: sponsorship outreach, social media, recruitment, and camp promotion — helping more people discover 7526 and keeping the team resourced."),
        work: L(lang, "贊助企劃與洽談、社群內容、招生宣傳、營隊籌辦與活動紀錄。", "Sponsorship proposals and outreach, social content, recruitment, camp planning, and event documentation."),
        skills: [L(lang, "贊助洽談", "Sponsorship"), L(lang, "社群經營", "Social media"), L(lang, "招生推廣", "Outreach")],
        fit: L(lang, "擅長溝通、寫作、設計或活動企劃的人。", "Students strong in communication, writing, design, or event planning.") },
    ],
    workLabel: L(lang, "工作內容", "What we do"),
    skillsLabel: L(lang, "會學到的技能", "Skills you will learn"),
    fitLabel: L(lang, "適合對象", "Who it suits"),
    skillTitle: L(lang, "技能樹：從入門到賽季實戰", "Skill Tree: From Basics to the Field"),
    skillDesc: L(lang, "五個教學面向（程式、配電、機械加工、繪圖、公關）以 SOP 文件與學長姐帶練進行知識傳承，新成員沿著三個階段逐步成長。",
      "Our five teaching tracks — programming, electrical, machining, drafting, and PR — are passed down through SOP documents and senior-led practice, in three stages."),
    skillStages: [
      { stage: "LV.1", title: L(lang, "入門", "Foundations"),
        points: [L(lang, "基礎課程與工具安全", "Core lessons & tool safety"), L(lang, "跟著學長姐實作練習", "Guided hands-on practice"), L(lang, "認識賽制與隊伍分工", "Game format & team roles")] },
      { stage: "LV.2", title: L(lang, "進階", "Advanced"),
        points: [L(lang, "專題實作與子系統負責", "Projects & subsystem ownership"), L(lang, "撰寫與維護 SOP 文件", "Writing & maintaining SOPs"), L(lang, "帶領新成員練習", "Mentoring newer members")] },
      { stage: "LV.3", title: L(lang, "賽季實戰", "Season Ready"),
        points: [L(lang, "六週建置期衝刺", "Six-week build sprint"), L(lang, "賽場維修與策略執行", "Pit repairs & match strategy"), L(lang, "對外推廣與營隊帶領", "Outreach & leading camps")] },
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
    ],
    recordOfficialTitle: L(lang, "FIRST 官方紀錄", "Official FIRST Record"),
    recordOfficial: [
      L(lang, "2019 年 Rookie 賽季首度參賽", "Rookie season in 2019"),
      L(lang, "累計 5 個賽季、5 場 FIRST 官方賽事", "5 seasons, 5 official FIRST events"),
      L(lang, "2022 New Taipei City x Hon Hai Regional：Rank 16 / 35", "2022 New Taipei City x Hon Hai Regional: Rank 16 of 35"),
      L(lang, "2025 New Taipei City Regional：Rank 27 / 37，第五聯盟", "2025 New Taipei City Regional: Rank 27 of 37, Alliance 5"),
      L(lang, "FIRST 官方獎項：目前 0 座——這是我們持續努力的目標", "Official FIRST awards: none yet — a goal we keep working toward"),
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
    campTitle: L(lang, "營隊與 STEM 教育推廣", "Camp & STEM Education"),
    campDesc1: L(lang, "我們相信 STEM 教育應該從動手做開始。7526 透過暑期體驗營、入校課程與創客培力活動，把 FRC 的實作精神帶給更多年齡層的學生——由隊員親自規劃課程、擔任隊輔。",
      "We believe STEM education starts with building. Through our summer experience camp, in-school courses, and maker programs, 7526 members design lessons and mentor younger students in the FRC spirit."),
    campDesc2: L(lang, "營隊同時是隊伍招募新生與籌募競賽費用的重要管道。歷年紀錄與新一年度企畫分開標示；日期與報名資訊以社群公告為準。",
      "The camp also helps recruit new members and raise competition funds. Past records and upcoming plans are labelled separately; dates and registration follow our social channels."),
    campAsk: L(lang, "私訊詢問營隊資訊", "Ask about the camp"),
    campJoin: L(lang, "想加入隊伍？", "Want to join the team?"),
    ageTitle: L(lang, "分齡課程方向", "Age-Based Course Tracks"),
    ageCards: [
      { title: L(lang, "國小中低年級", "Lower Elementary"), desc: L(lang, "以遊戲與動手組裝為主，認識結構、齒輪與簡單電路，在玩中建立 STEM 興趣。", "Play-based building: structures, gears, and simple circuits that spark STEM curiosity.") },
      { title: L(lang, "國小高年級", "Upper Elementary"), desc: L(lang, "加入微控板與小型馬達，完成能移動、能完成任務的小型機器人作品。", "Microcontrollers and small motors — build a small robot that moves and completes tasks.") },
      { title: L(lang, "國中", "Junior High"), desc: L(lang, "銜接 FRC 思維：機構設計、程式邏輯與團隊合作，體驗仿 FRC 賽制與策略。", "Bridging to FRC thinking: mechanism design, programming logic, teamwork, and game strategy.") },
    ],
    campRecordsTitle: L(lang, "歷年紀錄與實例", "Past Records & Examples"),
    campRecords: [
      { tag: L(lang, "2025 實際紀錄", "2025 Record"), title: L(lang, "暑期體驗營（8/17–8/19，三天）", "Summer Experience Camp (Aug 17–19, 3 days)"),
        desc: L(lang, "在高雄中學舉行，學員親手完成一台仿 FRC 機器人：從木料結構、微控板到小型馬達，一步步把設計變成能上場比賽的作品。",
          "Held at Kaohsiung Senior High School, campers built a mini FRC-style robot — wooden structure, microcontroller, and small motors — ready to compete.") },
      { tag: L(lang, "培力實例", "Program Example"), title: L(lang, "STEAM 創客培力：機械手臂", "STEAM Maker Program: Robotic Arm"),
        desc: L(lang, "以機械手臂為主題的創客培力課程，約 15–20 人規模、單日 7 小時，帶學員完成機構組裝與控制實作。",
          "A robotic-arm maker course for about 15–20 students in a single 7-hour day, covering assembly and control.") },
      { tag: L(lang, "入校課程", "In-School Courses"), title: L(lang, "把 STEM 課程帶進校園", "Bringing STEM Into Schools"),
        desc: L(lang, "依學校需求規劃入校課程與體驗活動，讓更多學生在自己的校園接觸機器人與工程實作。",
          "We plan in-school courses and hands-on sessions with partner schools, bringing robotics to students on their own campuses.") },
    ],
    campPlanTag: L(lang, "2026 企畫方向", "2026 Direction"),
    campPlan: L(lang, "2026 年將延續暑期體驗營與入校推廣方向，擴大分齡課程；確定日期與課表以社群公告為準，尚未公布前不預先承諾。",
      "In 2026 we plan to continue the summer camp and in-school outreach with expanded age tracks. Confirmed dates and schedules will be announced on our social channels."),
    outreachTitle: L(lang, "推廣活動", "Outreach"),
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
        points: [L(lang, "競賽報名費", "Competition entry fees"), L(lang, "材料與加工", "Materials & machining"), L(lang, "參賽交通", "Travel"), L(lang, "營隊與推廣", "Camps & outreach")] },
      { title: L(lang, "物資與技術", "Materials & Expertise"),
        desc: L(lang, "材料、零件、加工資源或技術指導，都是隊伍非常需要的支持形式。",
          "Materials, parts, machining resources, or technical mentorship are all forms of support we deeply value."),
        points: [L(lang, "材料與零件", "Materials & parts"), L(lang, "加工資源", "Machining access"), L(lang, "工具與設備", "Tools & equipment"), L(lang, "技術指導", "Technical mentorship")] },
      { title: L(lang, "品牌露出", "Brand Visibility"),
        desc: L(lang, "贊助夥伴的露出方式（官網、社群、營隊與活動現場等）可依贊助方案進一步討論。",
          "Partner visibility — on our website, social channels, camps, and events — can be arranged according to the sponsorship plan."),
        points: [L(lang, "官網與社群露出", "Website & social visibility"), L(lang, "營隊與活動現場", "Camps & events"), L(lang, "依方案討論", "Tailored to the plan")] },
    ],
    sponsorReturnTitle: L(lang, "贊助回饋", "Partner Benefits"),
    sponsorReturns: [
      L(lang, "感謝狀致贈", "Certificate of appreciation"),
      L(lang, "公關品回饋", "Team merchandise"),
      L(lang, "自媒體（IG／FB）露出", "Social media features (IG / FB)"),
      L(lang, "隊服與機器人 Logo 露出", "Logo on team apparel & robot"),
      L(lang, "賽場維修區海報露出", "Pit-area poster visibility"),
      L(lang, "冠名專場活動", "Named special events"),
    ],
    sponsorTierNote: L(lang, "回饋內容依贊助額度分級，詳情請與我們聯繫，我們會提供贊助企劃書說明。",
      "Benefits are tiered by sponsorship level — contact us for details and our sponsorship proposal."),
    sponsorNeedsTitle: L(lang, "物資需求清單", "Material Needs"),
    sponsorNeeds: [
      L(lang, "鋁材與結構材料", "Aluminum & structural materials"),
      L(lang, "馬達、感測器與電子零件", "Motors, sensors & electronics"),
      L(lang, "加工與切割資源", "Machining & cutting access"),
      L(lang, "手工具與量測設備", "Hand tools & measurement gear"),
      L(lang, "營隊教材與教具", "Camp teaching materials"),
      L(lang, "參賽運輸支援", "Competition transport support"),
    ],
    sponsorUseTitle: L(lang, "經費用途", "How Funds Are Used"),
    sponsorUses: [
      L(lang, "競賽報名費", "Competition entry"),
      L(lang, "機器人材料與加工", "Robot materials & machining"),
      L(lang, "參賽交通", "Competition travel"),
      L(lang, "營隊與 STEM 推廣", "Camps & STEM outreach"),
    ],
    sponsorCtaTitle: L(lang, "想成為 7526 的贊助夥伴？", "Become a 7526 Sponsor"),
    sponsorCtaDesc: L(lang, "歡迎透過 Instagram 或 Facebook 私訊與我們聯繫，我們會提供贊助企劃書與進一步說明。",
      "Message us on Instagram or Facebook and we will share our sponsorship proposal and further details."),
    sponsorCtaBtn: L(lang, "@kskgfrc_7526 私訊聯繫", "Message @kskgfrc_7526"),
    joinTitle: L(lang, "加入我們", "Join Us"),
    joinDesc: L(lang, "不論你喜歡設計、加工、配電、程式還是公關，7526 都有你的位置。我們透過雄中社團、雄女隊員、各校志願者與營隊等管道招募新成員。",
      "Whether you love design, fabrication, electrical work, programming, or PR, there is a place for you on 7526. We recruit through the Kaohsiung Senior High club, Kaohsiung Girls' members, volunteers from other schools, and our camp."),
    joinSteps: [
      { step: "01", title: L(lang, "追蹤我們", "Follow Us"), desc: L(lang, "追蹤 IG @kskgfrc_7526 與 FB「FRC Team7526」，掌握招生、說明會與營隊消息。", "Follow @kskgfrc_7526 on Instagram and \"FRC Team7526\" on Facebook for recruitment, info sessions, and camp news.") },
      { step: "02", title: L(lang, "參加說明會", "Attend the Info Session"), desc: L(lang, "招募說明會介紹各組別、培訓節奏與加入方式；費用、時間等細節於說明會公布，也歡迎先私訊詢問。", "Our info session covers each team, the training rhythm, and how to join; fees and schedules are announced there. Feel free to message us first.") },
      { step: "03", title: L(lang, "一起做機器人", "Build Robots With Us"), desc: L(lang, "通過招募後加入組別，跟著學長姐從基礎課程一路練到賽季六週建置期。", "After recruitment, join a team and train with senior members from the basics to the six-week build season.") },
    ],
    joinRhythmTitle: L(lang, "學期培訓節奏", "Training Rhythm"),
    joinRhythm: [
      { icon: CalendarClock, title: L(lang, "平時培訓", "Regular Training"), desc: L(lang, "學期中依組別進行課程與實作練習，沿技能樹逐步進階。", "During the semester, teams run lessons and hands-on practice along the skill tree.") },
      { icon: ShieldCheck, title: L(lang, "考試週暫停", "Exam Weeks Pause"), desc: L(lang, "段考等考試週暫停隊務活動，讓隊員專心準備學業——學業與機器人，我們都認真。", "Team activities pause during exam weeks so members can focus on schoolwork — we take both seriously.") },
      { icon: Rocket, title: L(lang, "六週建置期", "Six-Week Build"), desc: L(lang, "賽季公布題目後進入六週建置期，全隊衝刺完成設計、加工、配電與程式。", "Once the season game is revealed, the six-week build sprint covers design, fabrication, wiring, and code.") },
    ],
    joinCamp: L(lang, "先來參加營隊", "Start With the Camp"),
    faqTitle: L(lang, "常見問題", "FAQ"),
    faqs: [
      { q: L(lang, "沒有基礎可以加入嗎？", "Can I join with no experience?"),
        a: L(lang, "可以。隊伍有知識傳承的課程安排，程式、配電、機械加工、繪圖與公關都有學長姐帶領，從基礎學起，並以 SOP 文件輔助傳承。",
          "Yes. We run structured knowledge-sharing courses in programming, electrical, machining, drafting, and PR, led by senior members from the basics up, supported by SOP documents.") },
      { q: L(lang, "哪些學校的學生可以加入？可以跨校嗎？", "Which students can join? Can I join from another school?"),
        a: L(lang, "主要由雄中與雄女學生組成，也透過各校志願者管道招募跨校成員。實際招募對象與時程以社群公告為準，歡迎私訊詢問。",
          "The team is mainly students from Kaohsiung Senior High and Kaohsiung Girls' Senior High, and we also recruit volunteers from other schools. See our social channels for current recruitment details, or message us.") },
      { q: L(lang, "加入後可以換組嗎？", "Can I switch teams after joining?"),
        a: L(lang, "可以與幹部討論。我們希望每個人都找到最適合自己的位置（天生我材必有用），換組方式與時機依當學期安排，說明會也會介紹。",
          "Talk to our team leaders — we want everyone in the role that fits them best. How and when switching works depends on the semester plan and is covered at the info session.") },
      { q: L(lang, "需要多少費用？每週要花多少時間？", "What does it cost, and how much time does it take?"),
        a: L(lang, "費用與培訓時間依學期規劃，於招募說明會公布，避免給你過時資訊；考試週會暫停隊務。想先了解大概，歡迎私訊粉專詢問。",
          "Fees and weekly schedules are set each semester and announced at the recruitment info session, so you get current information. Activities pause during exam weeks. Message us for a general idea anytime.") },
      { q: L(lang, "賽季建置期有多長？", "How long is the build season?"),
        a: L(lang, "賽季題目公布後，我們有六週建置期完成機器人，之後站上賽場與聯盟夥伴合作競技。",
          "After the season game is revealed, we have a six-week build period to finish the robot before competing with our alliance partners.") },
      { q: L(lang, "營隊什麼時候舉辦？怎麼報名？", "When is the camp and how do I register?"),
        a: L(lang, "2025 年暑期體驗營於 8/17–8/19 在高雄中學舉行（共三天）。新一年度日期與報名方式以 IG／FB 公告為準，也可以私訊詢問。",
          "Our 2025 summer experience camp ran Aug 17–19 (three days) at Kaohsiung Senior High School. New dates and registration are announced on Instagram and Facebook — feel free to message us.") },
      { q: L(lang, "贊助要怎麼聯繫？回饋有哪些？", "How can we sponsor the team, and what are the benefits?"),
        a: L(lang, "透過 Instagram 私訊 @kskgfrc_7526 或 Facebook 粉專聯繫，我們會提供贊助企劃書。回饋包含感謝狀、公關品、自媒體露出、隊服／機器人 Logo、維修區海報與冠名專場等，依贊助額度分級。",
          "Message @kskgfrc_7526 on Instagram or our Facebook page for the sponsorship proposal. Benefits include certificates, merchandise, social features, logo placement on apparel and the robot, pit posters, and named events, tiered by sponsorship level.") },
      { q: L(lang, "隊員平台是什麼？外人可以進去嗎？", "What is the member platform? Can the public access it?"),
        a: L(lang, "隊員平台整合程式教學、線上判題與隊務管理，僅供隊員登入使用；新註冊帳號需輸入加入金鑰。公開資訊都在本官網頁面。",
          "The member platform hosts our programming courses, online judge, and team management for members only; new accounts require a team join key. All public information is on this site.") },
    ],
    platformEyebrow: "Member Platform",
    platformTitle: L(lang, "隊員教學與隊務平台", "Member Learning & Team Platform"),
    platformDesc: L(lang, "程式教學課程（以 Java 為主）、線上判題與隊務管理都整合在隊員平台中，僅供隊員登入使用。新註冊帳號需輸入加入金鑰，才能進入教學與隊務功能。",
      "Programming courses (Java-based), the online judge, and team management live in the member platform, for members only. New accounts need a team join key before accessing learning and team features."),
    platformTags: [L(lang, "程式教學", "Programming Courses"), L(lang, "線上判題", "Online Judge"), L(lang, "簽到與集會", "Attendance & Meetings"), L(lang, "作業與課程", "Assignments & Classes")],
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
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className={eyebrowCls}><span className="font-mono text-blue-700/70 dark:text-sky-300/70">{"// "}</span>{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{title}</h2>
      {desc && <p className="mt-3 leading-relaxed text-muted-foreground">{desc}</p>}
    </Reveal>
  );
}

function Watermark({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div aria-hidden className={`official-watermark pointer-events-none absolute select-none whitespace-nowrap text-[7rem] font-black leading-none tracking-tighter sm:text-[10rem] ${className}`}>
      {text}
    </div>
  );
}


/** 賽季倒數與日曆（2026-12-14）：FIRST 官方日期寫死於 lib/season.ts
 *（附官方行事曆來源連結），隊伍專屬日期由管理員編輯、公開 API 讀取；
 * 未設定時顯示「日期公布後更新」，不假造日期。倒數每秒更新，
 * reduced-motion 時不做翻牌動畫（僅數字更新）。 */
function SeasonCountdown({ lang }: { lang: Lang }) {
  const [teamEvents, setTeamEvents] = useState<SeasonTeamEvent[]>([]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let cancelled = false;
    fetchSeasonTeamEvents().then((evs) => { if (!cancelled) setTeamEvents(evs); });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);
  const next = nextSeasonEvent(teamEvents, now);
  const parts = next ? countdownParts(next.startMs, now) : null;
  const units = parts ? [
    { value: parts.days, label: L(lang, "天", "Days") },
    { value: parts.hours, label: L(lang, "小時", "Hours") },
    { value: parts.minutes, label: L(lang, "分鐘", "Minutes") },
    { value: parts.seconds, label: L(lang, "秒", "Seconds") },
  ] : [];
  const kindLabel = (kind: SeasonTeamEvent["kind"]) => ({
    regional: L(lang, "區域賽", "Regional"),
    camp: L(lang, "營隊", "Camp"),
    competition: L(lang, "競賽", "Competition"),
    other: L(lang, "隊伍活動", "Team Event"),
  }[kind]);
  return (
    <section id="season-calendar" className="relative scroll-mt-20 overflow-hidden bg-slate-950 py-20 text-white sm:py-24">
      <div aria-hidden className="official-orb absolute -left-24 top-0 h-80 w-80 rounded-full bg-blue-600/30 blur-3xl" />
      <div aria-hidden className="official-orb-slow absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-violet-500/25 blur-3xl" />
      <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-sky-300">
            <span className="font-mono text-sky-300/70">{"// "}</span>Season Countdown
          </p>
          <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            {L(lang, "賽季倒數與重要日期", "Season Countdown & Key Dates")}
          </h2>
          <p className="mt-3 leading-relaxed text-slate-300">
            {L(lang, "FIRST 官方日期以官方行事曆為準；隊伍專屬日期（區域賽、營隊）公布後由管理員更新。",
              "Official FIRST dates follow the FIRST calendar; team dates (regionals, camps) are updated by admins once announced.")}
          </p>
        </Reveal>

        {next && parts && (
          <Reveal dir="zoom" className="mx-auto mt-10 max-w-3xl">
            <div className="official-gradient-border rounded-3xl bg-slate-900/80 p-6 text-center backdrop-blur sm:p-8" style={{ ["--gb-bg" as string]: "rgb(15 23 42)" }}>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-medium">
                <CalendarClock className="h-4 w-4 text-sky-300" />
                {L(lang, "下一個重要日期", "Next Key Date")}：{lang === "zh" ? next.titleZh : next.titleEn}
              </p>
              <div className="mt-6 grid grid-cols-4 gap-3" role="timer"
                aria-label={L(lang, `距離${next.titleZh}還有 ${parts.days} 天 ${parts.hours} 小時`,
                  `${parts.days} days and ${parts.hours} hours until ${next.titleEn}`)}>
                {units.map((u) => (
                  <div key={u.label} className="rounded-2xl border border-white/15 bg-white/[0.06] px-2 py-4">
                    <p className="font-mono text-3xl font-black tabular-nums tracking-tight sm:text-5xl">
                      {String(u.value).padStart(2, "0")}
                    </p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-sky-200">{u.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <Reveal dir="left">
            <h3 className="text-lg font-bold">{L(lang, "FIRST 官方日期", "Official FIRST Dates")}</h3>
            <ul className="mt-4 space-y-3">
              {OFFICIAL_SEASON_EVENTS.map((e) => {
                const past = Date.parse(e.startIso) <= now;
                return (
                  <li key={e.id} className={`official-card rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur ${past ? "opacity-55" : ""}`}>
                    <p className="font-bold">{lang === "zh" ? e.titleZh : e.titleEn}</p>
                    <p className="mt-1 font-mono text-sm text-sky-200">
                      {lang === "zh" ? e.dateLabelZh : e.dateLabelEn}
                      {past ? ` · ${L(lang, "已結束", "Done")}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-slate-300">{lang === "zh" ? e.noteZh : e.noteEn}</p>
                  </li>
                );
              })}
            </ul>
            <a href={FIRST_CALENDAR_URL} target="_blank" rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-300 underline-offset-4 hover:underline">
              {L(lang, "來源：FIRST 官方行事曆", "Source: FIRST Official Calendar")}
              <ExternalLink className="h-4 w-4" />
            </a>
          </Reveal>
          <Reveal dir="right">
            <h3 className="text-lg font-bold">{L(lang, "7526 隊伍日期", "Team 7526 Dates")}</h3>
            {teamEvents.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-white/25 bg-white/[0.04] p-6 text-center">
                <TentTree className="mx-auto h-8 w-8 text-sky-300" />
                <p className="mt-3 font-bold">{L(lang, "區域賽／營隊日期公布後更新", "Regional & camp dates will be posted once announced")}</p>
                <p className="mt-1 text-sm text-slate-300">
                  {L(lang, "日期確定後會在此公布，敬請關注我們的社群。",
                    "Confirmed dates will appear here — follow our social channels for updates.")}
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {teamEvents.map((e) => (
                  <li key={e.id} className="official-card rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur">
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      {lang === "zh" ? e.titleZh : (e.titleEn || e.titleZh)}
                      <span className="rounded-full bg-sky-400/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                        {kindLabel(e.kind)}
                      </span>
                    </p>
                    <p className="mt-1 font-mono text-sm text-sky-200">
                      {e.date}{e.endDate && e.endDate !== e.date ? ` – ${e.endDate}` : ""}
                    </p>
                    {(lang === "zh" ? e.noteZh : (e.noteEn || e.noteZh)) && (
                      <p className="mt-1 text-sm text-slate-300">
                        {lang === "zh" ? e.noteZh : (e.noteEn || e.noteZh)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export default function OfficialSite() {
  const { profile } = useProfile();
  const [menuOpen, setMenuOpen] = useState(false);
  const [lang, setLang] = useState<Lang>(() => {
    try { return localStorage.getItem("frc.siteLang") === "en" ? "en" : "zh"; } catch { return "zh"; }
  });
  const [groupIdx, setGroupIdx] = useState(0);
  const [seasonIdx, setSeasonIdx] = useState(4);
  const [sponsorIdx, setSponsorIdx] = useState(0);
  const [faqIdx, setFaqIdx] = useState<number | null>(0);
  const [activeNav, setActiveNav] = useState("#about");
  const rootRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const t = content(lang);
  const approved = !!profile && (!profile.approval_status || profile.approval_status === "approved");
  const pendingOrRejected = !!profile && !approved;

  function toggleLang() {
    const next: Lang = lang === "zh" ? "en" : "zh";
    setLang(next);
    try { localStorage.setItem("frc.siteLang", next); } catch { /* ignore */ }
  }

  // 捲動進度條 + 背景視差變數（rAF 節流、直接寫 DOM，不 re-render）
  useEffect(() => {
    let raf = 0, ticking = false;
    const update = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${p})`;
      if (rootRef.current && !reducedMotion())
        rootRef.current.style.setProperty("--sy", String(window.scrollY));
    };
    const onScroll = () => { if (!ticking) { ticking = true; raf = requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  // 導覽 active 偵測（底線滑動指示）
  useEffect(() => {
    const sections = t.nav.map((n) => document.querySelector(n.href)).filter(Boolean) as Element[];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActiveNav(`#${e.target.id}`); }),
      { rootMargin: "-40% 0px -55% 0px" },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    const nav = navRef.current, ind = indicatorRef.current;
    if (!nav || !ind) return;
    const link = nav.querySelector<HTMLElement>(`a[href="${activeNav}"]`);
    if (!link) { ind.style.opacity = "0"; return; }
    ind.style.opacity = "1";
    ind.style.transform = `translateX(${link.offsetLeft + 12}px) scaleX(${(link.offsetWidth - 24) / 100})`;
  }, [activeNav, lang]);

  const group = t.groups[groupIdx];
  const GroupIcon = GROUP_ICONS[groupIdx];
  const season = t.seasons[seasonIdx];

  return (
    <div ref={rootRef} className="min-h-screen bg-background text-foreground">
      <div ref={progressRef} aria-hidden
        className="fixed left-0 top-0 z-50 h-1 w-full origin-left bg-gradient-to-r from-sky-400 via-blue-600 to-violet-600"
        style={{ transform: "scaleX(0)" }} />
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-violet-700 text-white shadow-lg shadow-blue-700/30">
              <Bot className="h-6 w-6" />
            </span>
            <span className="leading-tight">
              <span className="block font-black tracking-tight">FRC Team 7526</span>
              <span className="block text-xs text-muted-foreground">Welcome to Team</span>
            </span>
          </a>
          <nav ref={navRef} className="relative ml-2 hidden items-center gap-0.5 lg:flex" aria-label="Official site">
            {t.nav.map((item) => (
              <a key={item.href} href={item.href} aria-current={activeNav === item.href ? "true" : undefined}
                className={`rounded-full px-2 py-2 text-sm font-medium transition-colors hover:bg-muted hover:text-foreground ${activeNav === item.href ? "text-blue-800 dark:text-sky-200" : "text-muted-foreground"}`}>
                {item.label}
              </a>
            ))}
            <span ref={indicatorRef} aria-hidden
              className="pointer-events-none absolute bottom-0.5 left-0 h-0.5 w-[100px] origin-left rounded bg-gradient-to-r from-sky-500 to-violet-600 transition-transform duration-300"
              style={{ opacity: 0 }} />
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" className="rounded-full" onClick={toggleLang} aria-label="Switch language">
              <Globe className="mr-1.5 h-4 w-4" />
              {lang === "zh" ? "EN" : "中文"}
            </Button>
            {approved ? (
              <Button asChild className="rounded-full"><Link to="/dashboard">{t.enterPlatform}<ArrowRight className="ml-1.5 h-4 w-4" /></Link></Button>
            ) : pendingOrRejected ? (
              <Button asChild className="rounded-full"><Link to="/account">{t.viewStatus}</Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="hidden rounded-full xl:inline-flex">
                  <Link to="/account?mode=register">{t.registerApply}</Link>
                </Button>
                <Button asChild className="rounded-full">
                  <Link to="/account"><LogIn className="mr-1.5 h-4 w-4" />{t.memberLogin}</Link>
                </Button>
              </>
            )}
            <Button variant="ghost" size="icon" className="rounded-full lg:hidden"
              aria-label={menuOpen ? "Close menu" : "Open menu"} onClick={() => setMenuOpen((v) => !v)}>
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t px-4 py-3 lg:hidden" aria-label="Official site mobile">
            <div className="grid gap-1">
              {t.nav.map((item) => (
                <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 font-medium transition-colors hover:bg-muted">{item.label}</a>
              ))}
              {!profile && (
                <Link to="/account?mode=register" onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 font-medium transition-colors hover:bg-muted">{t.registerApply}</Link>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="top">
        {/* Hero */}
        <section className="relative overflow-hidden bg-slate-950 text-white">
          <div aria-hidden className="official-hero-grid absolute inset-0 opacity-[0.14]"
            style={{ backgroundImage: "linear-gradient(to right, rgb(148 163 184) 1px, transparent 1px), linear-gradient(to bottom, rgb(148 163 184) 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
          <HeroCanvas />
          <div aria-hidden className="official-orb absolute -right-24 -top-24 h-96 w-96 rounded-full bg-blue-600/40 blur-3xl" />
          <div aria-hidden className="official-orb-slow absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-violet-500/30 blur-3xl" />
          <div aria-hidden className="official-float pointer-events-none absolute -right-4 bottom-0 select-none text-[11rem] font-black leading-none tracking-tighter text-white/[0.05] sm:text-[17rem]">7526</div>
          <span aria-hidden className="official-hud absolute left-4 top-4 hidden font-mono text-xs tracking-widest text-sky-300/80 sm:block">SYS.ONLINE // TEAM_7526</span>
          <span aria-hidden className="official-hud-r absolute right-4 top-4 hidden font-mono text-xs tracking-widest text-sky-300/80 sm:block">KAOHSIUNG, TW</span>
          <div className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24">
            <p className="official-hero-in inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-medium backdrop-blur">
              <Sparkles className="h-4 w-4 text-sky-300" />{t.heroBadge}
            </p>
            <h1 className="mt-6 max-w-3xl text-4xl font-black leading-tight tracking-tight sm:text-6xl">
              <span className="official-hero-in block" style={{ animationDelay: "80ms" }}>Welcome to Team</span>
              <span className="official-gradient-text official-hero-in mt-2 block" style={{ animationDelay: "180ms" }}>FRC Team 7526</span>
            </h1>
            <p className="official-hero-in mt-4 font-mono text-sm font-semibold tracking-wide text-sky-200 sm:text-base" style={{ animationDelay: "260ms" }}>
              {t.heroSlogan}
            </p>
            <p className="official-hero-in mt-4 max-w-2xl text-lg leading-relaxed text-slate-200" style={{ animationDelay: "340ms" }}>{t.heroDesc}</p>
            <div className="official-hero-in mt-9 flex flex-wrap gap-3" style={{ animationDelay: "420ms" }}>
              <Button asChild size="lg" className={gradBtn}>
                <a href="#join">{t.heroJoin}<ArrowRight className="ml-1.5 h-4 w-4" /></a>
              </Button>
              <Button asChild size="lg" variant="outline"
                className="rounded-full border-white/30 bg-white/5 px-7 text-white transition-transform hover:scale-105 hover:bg-white/15 hover:text-white">
                <a href="#about">{t.heroAbout}</a>
              </Button>
              <Button asChild size="lg" variant="ghost"
                className="rounded-full px-5 text-slate-100 hover:bg-white/10 hover:text-white">
                <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />@kskgfrc_7526</a>
              </Button>
            </div>
            <dl className="mt-14 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {t.stats.map((stat, i) => (
                <div key={stat.label} className="official-card official-hero-in rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur"
                  style={{ animationDelay: `${500 + i * 90}ms` }}>
                  <dd className="font-mono text-2xl font-black tracking-tight sm:text-3xl"><CountUp value={stat.value} suffix={stat.suffix} /></dd>
                  <dt className="mt-1 block text-sm text-slate-200">{stat.label}</dt>
                </div>
              ))}
            </dl>
          </div>
          <div aria-hidden className="relative overflow-hidden border-t border-white/10 bg-white/[0.03] py-2.5">
            <div className="official-marquee flex w-max gap-8 whitespace-nowrap font-mono text-xs font-bold tracking-[0.25em] text-sky-200/80">
              {[0, 1].map((n) => (
                <span key={n} className="flex gap-8">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <span key={i}>WTT ✦ WELCOME TO THE TEAM ✦ A TEAM MAKES THE WORLD OF STEM ✦ 7526 ✦</span>
                  ))}
                </span>
              ))}
            </div>
          </div>
        </section>

        <SeasonCountdown lang={lang} />

        {/* About */}
        <section id="about" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
          <Watermark text="ABOUT" className="-top-4 right-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="About Us" title={t.aboutTitle} desc={t.aboutDesc} />
            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {t.aboutCards.map((card, i) => (
                <Reveal key={card.title} delay={i * 120} dir={i === 0 ? "left" : i === 2 ? "right" : "zoom"}>
                  <Tilt className="h-full">
                    <div className="official-card h-full rounded-3xl border bg-card p-7">
                      <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.color}`}>
                        <card.icon className="h-6 w-6" />
                      </div>
                      <h3 className="mt-4 text-lg font-bold">{card.title}</h3>
                      <p className="mt-2 leading-relaxed text-muted-foreground">{card.desc}</p>
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>
            <Reveal className="mx-auto mt-14 max-w-3xl" dir="up">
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
          <Watermark text="WTT" className="-bottom-6 left-0 text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <Reveal className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-sky-300"><span className="font-mono text-sky-300/70">{"// "}</span>Our Culture</p>
              <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{t.cultureTitle}</h2>
              <p className="mt-3 leading-relaxed text-slate-300">{t.cultureDesc}</p>
            </Reveal>
            <Reveal dir="zoom" className="mx-auto mt-10 max-w-3xl">
              <p className="official-gradient-border rounded-3xl px-6 py-5 text-center font-mono text-base font-bold tracking-wide text-sky-100 [--gb-bg:rgb(15_23_42)] sm:text-lg">
                “WTT, Welcome to the team.<br className="sm:hidden" /> A team makes the world of STEM!”
              </p>
            </Reveal>
            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              {t.cultureCards.map((card, i) => (
                <Reveal key={card.title} delay={i * 110} dir={i % 2 ? "right" : "left"}>
                  <Tilt className="h-full">
                    <div className="official-card h-full rounded-3xl border border-white/12 bg-white/[0.05] p-7 backdrop-blur">
                      <card.icon className="h-7 w-7 text-sky-300" />
                      <h3 className="mt-3 text-lg font-bold">{card.title}</h3>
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
          <Watermark text="TEAMS" className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Our Teams" title={t.teamsTitle} desc={t.teamsDesc} />
            <Reveal className="mt-12">
              <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label={t.teamsTitle}>
                {t.groups.map((g, i) => {
                  const Icon = GROUP_ICONS[i];
                  return (
                    <button key={g.title} role="tab" aria-selected={i === groupIdx} onClick={() => setGroupIdx(i)}
                      className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-bold transition-all ${i === groupIdx ? "scale-105 bg-gradient-to-r from-blue-700 to-violet-700 text-white shadow-lg shadow-blue-700/30" : "border bg-card text-muted-foreground hover:text-foreground"}`}>
                      <Icon className="h-4 w-4" />{g.title}
                    </button>
                  );
                })}
              </div>
              <article key={group.title} className="official-card official-hud-card mx-auto mt-8 max-w-4xl rounded-3xl border bg-card p-7 sm:p-10">
                <div className="flex items-center gap-4">
                  <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${GROUP_COLORS[groupIdx]}`}>
                    <GroupIcon className="h-8 w-8" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black tracking-tight">{group.title}</h3>
                    <p className="font-mono text-sm text-muted-foreground">{group.en.toUpperCase()}</p>
                  </div>
                </div>
                <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{group.desc}</p>
                <div className="mt-7 grid gap-6 sm:grid-cols-3">
                  <div>
                    <h4 className="font-bold text-blue-800 dark:text-sky-300">{t.workLabel}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{group.work}</p>
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-800 dark:text-sky-300">{t.skillsLabel}</h4>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {group.skills.map((s) => <li key={s} className={chip}>{s}</li>)}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-800 dark:text-sky-300">{t.fitLabel}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{group.fit}</p>
                  </div>
                </div>
              </article>
            </Reveal>

            <Reveal className="mx-auto mt-16 max-w-2xl text-center">
              <p className={eyebrowCls}><Route className="mr-1.5 inline h-4 w-4" />Skill Tree</p>
              <h3 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{t.skillTitle}</h3>
              <p className="mt-3 leading-relaxed text-muted-foreground">{t.skillDesc}</p>
            </Reveal>
            <div className="relative mx-auto mt-10 grid max-w-5xl gap-6 md:grid-cols-3">
              <div aria-hidden className="absolute left-[16%] right-[16%] top-10 hidden h-1 rounded bg-gradient-to-r from-sky-400 via-blue-600 to-violet-600 opacity-40 md:block" />
              {t.skillStages.map((s, i) => (
                <Reveal key={s.stage} delay={i * 160} dir="zoom">
                  <Tilt className="h-full">
                    <div className="official-card relative h-full rounded-3xl border bg-card p-7 text-center">
                      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 font-mono text-sm font-black text-white shadow-lg shadow-blue-700/30">
                        {s.stage}
                      </span>
                      <h4 className="mt-4 text-lg font-black">{s.title}</h4>
                      <ul className="mt-3 space-y-2 text-left">
                        {s.points.map((p) => (
                          <li key={p} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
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
          <Watermark text="SEASONS" className="-top-4 right-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Seasons" title={t.seasonsTitle} desc={t.seasonsDesc} />
            <Reveal className="mx-auto mt-12 max-w-4xl">
              <div className="relative">
                <div aria-hidden className="absolute left-0 right-0 top-5 h-1 rounded bg-border" />
                <div aria-hidden className="absolute left-0 top-5 h-1 origin-left rounded bg-gradient-to-r from-sky-500 to-violet-600 transition-transform duration-500"
                  style={{ width: "100%", transform: `scaleX(${seasonIdx / (t.seasons.length - 1)})` }} />
                <div className="relative flex justify-between">
                  {t.seasons.map((s, i) => (
                    <button key={s.year} onClick={() => setSeasonIdx(i)} aria-pressed={i === seasonIdx}
                      className="group flex flex-col items-center gap-2">
                      <span className={`flex h-11 w-11 items-center justify-center rounded-full border-2 transition-all ${i === seasonIdx ? "scale-110 border-transparent bg-gradient-to-br from-blue-700 to-violet-700 text-white shadow-lg shadow-blue-700/40" : i < seasonIdx ? "border-blue-700/50 bg-blue-700/10 text-blue-800 dark:text-sky-200" : "border-border bg-card text-muted-foreground group-hover:border-blue-700 group-hover:text-blue-800 dark:group-hover:text-sky-200"}`}>
                        <Trophy className="h-5 w-5" />
                      </span>
                      <span className={`font-mono text-sm font-black ${i === seasonIdx ? "text-blue-800 dark:text-sky-200" : "text-muted-foreground"}`}>{s.year}</span>
                    </button>
                  ))}
                </div>
              </div>
              <article key={season.year} className="official-card official-hud-card mt-8 rounded-3xl border bg-card p-7 sm:p-10">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="official-gradient-text-ink font-mono text-4xl font-black tracking-tight">{season.year}</span>
                  <h3 className="text-xl font-bold">{season.title}</h3>
                </div>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {season.events.map((event) => <li key={event} className={chip}>{event}</li>)}
                </ul>
                <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{season.desc}</p>
              </article>
            </Reveal>

            <div className="mx-auto mt-10 grid max-w-5xl gap-6 lg:grid-cols-2">
              <Reveal dir="left">
                <div className="official-gradient-border h-full rounded-3xl bg-card p-7">
                  <h3 className="flex items-center gap-2 text-lg font-black">
                    <Award className="h-6 w-6 text-blue-700 dark:text-sky-300" />{t.recordOfficialTitle}
                  </h3>
                  <ul className="mt-4 space-y-2.5">
                    {t.recordOfficial.map((r) => (
                      <li key={r} className="flex items-start gap-2 leading-relaxed text-muted-foreground">
                        <Sparkles className="mt-1 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{r}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <span className="font-mono font-bold text-muted-foreground">{t.verifyLabel}:</span>
                    <a href={TBA_URL} target="_blank" rel="noreferrer" className="font-semibold text-blue-800 underline-offset-4 hover:underline dark:text-sky-200">
                      The Blue Alliance<ExternalLink className="ml-1 inline h-3.5 w-3.5" />
                    </a>
                    <a href={FIRST_URL} target="_blank" rel="noreferrer" className="font-semibold text-blue-800 underline-offset-4 hover:underline dark:text-sky-200">
                      FIRST FRC Events<ExternalLink className="ml-1 inline h-3.5 w-3.5" />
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
                    {t.recordSim.map((r) => (
                      <li key={r} className="flex items-start gap-2 leading-relaxed text-muted-foreground">
                        <Sparkles className="mt-1 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />{r}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>

            <Reveal className="mx-auto mt-10 max-w-5xl" dir="up">
              <div className="rounded-3xl border bg-muted/40 p-7 sm:p-8">
                <h3 className="flex items-center gap-2 text-lg font-black">
                  <Bot className="h-6 w-6 text-blue-700 dark:text-sky-300" />{t.robotTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t.robotDesc}</p>
                <ol className="mt-5 grid gap-4 sm:grid-cols-2">
                  {t.robotSteps.map((s) => (
                    <li key={s.year} className="rounded-2xl border bg-card p-5">
                      <p className="font-mono font-black text-blue-800 dark:text-sky-200">{s.year}</p>
                      <p className="mt-1.5 leading-relaxed text-muted-foreground">{s.text}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Camp & outreach */}
        <section id="camp" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
          <Watermark text="STEM" className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid items-start gap-10 lg:grid-cols-2">
              <Reveal dir="left">
                <p className={eyebrowCls}><span className="font-mono text-blue-700/70 dark:text-sky-300/70">{"// "}</span>Camp & Outreach</p>
                <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{t.campTitle}</h2>
                <p className="mt-4 leading-relaxed text-muted-foreground">{t.campDesc1}</p>
                <p className="mt-3 leading-relaxed text-muted-foreground">{t.campDesc2}</p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Button asChild className={gradBtn}>
                    <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{t.campAsk}</a>
                  </Button>
                  <Button asChild variant="outline" className="rounded-full px-6"><a href="#join">{t.campJoin}</a></Button>
                </div>
                <div className="mt-8 rounded-3xl border border-dashed border-blue-700/40 bg-blue-700/5 p-6 dark:bg-sky-400/5">
                  <p className={chip}>{t.campPlanTag}</p>
                  <p className="mt-3 leading-relaxed text-muted-foreground">{t.campPlan}</p>
                </div>
              </Reveal>
              <div>
                <Reveal dir="right">
                  <h3 className="flex items-center gap-2 text-lg font-black">
                    <GraduationCap className="h-6 w-6 text-blue-700 dark:text-sky-300" />{t.ageTitle}
                  </h3>
                </Reveal>
                <div className="mt-4 grid gap-4">
                  {t.ageCards.map((item, i) => (
                    <Reveal key={item.title} delay={i * 110} dir="right">
                      <Tilt>
                        <div className="official-card rounded-3xl border bg-card p-6">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-violet-700 font-mono text-sm font-black text-white">{i + 1}</span>
                            <h4 className="font-bold">{item.title}</h4>
                          </div>
                          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                        </div>
                      </Tilt>
                    </Reveal>
                  ))}
                </div>
              </div>
            </div>

            <Reveal className="mt-14">
              <h3 className="flex items-center gap-2 text-xl font-black tracking-tight">
                <TentTree className="h-6 w-6 text-blue-700 dark:text-sky-300" />{t.campRecordsTitle}
              </h3>
            </Reveal>
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              {t.campRecords.map((item, i) => (
                <Reveal key={item.title} delay={i * 110} dir={i === 0 ? "left" : i === 2 ? "right" : "zoom"}>
                  <Tilt className="h-full">
                    <div className="official-card h-full rounded-3xl border bg-card p-6">
                      <span className={chip}>{item.tag}</span>
                      <h4 className="mt-3 font-bold">{item.title}</h4>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>

            <Reveal className="mt-12">
              <h3 className="flex items-center gap-2 text-xl font-black tracking-tight">
                <Megaphone className="h-6 w-6 text-blue-700 dark:text-sky-300" />{t.outreachTitle}
              </h3>
            </Reveal>
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {t.outreachCards.map((item, i) => (
                <Reveal key={item.title} delay={i * 110} dir={i ? "right" : "left"}>
                  <div className="official-card h-full rounded-3xl border bg-card p-6">
                    <span className={chip}>{item.tag}</span>
                    <h4 className="mt-3 font-bold">{item.title}</h4>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Sponsors */}
        <section id="sponsors" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
          <Watermark text="SPONSOR" className="-top-4 right-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Sponsor Us" title={t.sponsorTitle} desc={t.sponsorDesc} />
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {t.sponsorWays.map((way, i) => (
                <Reveal key={way.title} delay={i * 110} dir={i === 0 ? "left" : i === 2 ? "right" : "zoom"}>
                  <button onClick={() => setSponsorIdx(i)} aria-pressed={i === sponsorIdx}
                    className={`official-card h-full w-full rounded-3xl p-7 text-left ${i === sponsorIdx ? "official-gradient-border bg-card" : "border bg-card"}`}>
                    <HandHeart className={`h-7 w-7 ${i === sponsorIdx ? "text-blue-700 dark:text-sky-300" : "text-muted-foreground"}`} />
                    <h3 className="mt-3 text-lg font-bold">{way.title}</h3>
                    <p className="mt-2 leading-relaxed text-muted-foreground">{way.desc}</p>
                    {i === sponsorIdx && (
                      <ul className="mt-4 space-y-1.5">
                        {way.points.map((p) => (
                          <li key={p} className="flex items-center gap-2 text-sm font-medium">
                            <Sparkles className="h-4 w-4 text-blue-700 dark:text-sky-300" />{p}
                          </li>
                        ))}
                      </ul>
                    )}
                  </button>
                </Reveal>
              ))}
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              <Reveal dir="left">
                <div className="official-gradient-border h-full rounded-3xl bg-card p-7">
                  <h3 className="flex items-center gap-2 font-black">
                    <Award className="h-5 w-5 text-blue-700 dark:text-sky-300" />{t.sponsorReturnTitle}
                  </h3>
                  <ul className="mt-4 space-y-2">
                    {t.sponsorReturns.map((r) => (
                      <li key={r} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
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
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {t.sponsorNeeds.map((n) => <li key={n} className={chip}>{n}</li>)}
                  </ul>
                </div>
              </Reveal>
              <Reveal dir="right" delay={220}>
                <div className="h-full rounded-3xl border bg-card p-7">
                  <h3 className="flex items-center gap-2 font-black">
                    <Lightbulb className="h-5 w-5 text-blue-700 dark:text-sky-300" />{t.sponsorUseTitle}
                  </h3>
                  <ul className="mt-4 space-y-2">
                    {t.sponsorUses.map((u) => (
                      <li key={u} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-sky-300" />{u}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>

            <Reveal className="relative mt-10 overflow-hidden rounded-3xl bg-slate-950 p-8 text-center text-white sm:p-10" dir="zoom">
              <div aria-hidden className="official-orb absolute -left-16 -top-16 h-56 w-56 rounded-full bg-violet-500/30 blur-3xl" />
              <div aria-hidden className="official-orb-slow absolute -bottom-16 -right-16 h-56 w-56 rounded-full bg-sky-500/30 blur-3xl" />
              <div className="relative">
                <h3 className="text-2xl font-black tracking-tight">{t.sponsorCtaTitle}</h3>
                <p className="mx-auto mt-3 max-w-xl leading-relaxed text-slate-200">{t.sponsorCtaDesc}</p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Button asChild size="lg" className={gradBtn}>
                    <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{t.sponsorCtaBtn}</a>
                  </Button>
                  <Button asChild size="lg" variant="outline"
                    className="rounded-full border-white/30 bg-white/5 px-7 text-white transition-transform hover:scale-105 hover:bg-white/15 hover:text-white">
                    <a href={FB_URL} target="_blank" rel="noreferrer"><Facebook className="mr-1.5 h-4 w-4" />Facebook</a>
                  </Button>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Join */}
        <section id="join" className="relative scroll-mt-20 overflow-hidden bg-muted/50 py-20 sm:py-24">
          <Watermark text="JOIN US" className="-top-4 left-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Join Us" title={t.joinTitle} desc={t.joinDesc} />
            <div className="mx-auto mt-12 grid max-w-4xl gap-6 sm:grid-cols-3">
              {t.joinSteps.map((item, i) => (
                <Reveal key={item.step} delay={i * 130} dir={i === 0 ? "left" : i === 2 ? "right" : "zoom"}>
                  <Tilt className="h-full">
                    <div className="official-card relative h-full overflow-hidden rounded-3xl border bg-card p-7">
                      <span aria-hidden className="absolute -right-2 -top-4 select-none font-mono text-7xl font-black text-blue-700/10 dark:text-sky-300/10">{item.step}</span>
                      <p className="relative font-mono text-sm font-black tracking-widest text-blue-800 dark:text-sky-200">{item.step}</p>
                      <h3 className="relative mt-2 text-lg font-bold">{item.title}</h3>
                      <p className="relative mt-2 leading-relaxed text-muted-foreground">{item.desc}</p>
                    </div>
                  </Tilt>
                </Reveal>
              ))}
            </div>
            <Reveal className="mx-auto mt-12 max-w-4xl text-center">
              <h3 className="text-xl font-black tracking-tight">{t.joinRhythmTitle}</h3>
            </Reveal>
            <div className="mx-auto mt-6 grid max-w-4xl gap-6 sm:grid-cols-3">
              {t.joinRhythm.map((item, i) => (
                <Reveal key={item.title} delay={i * 110} dir="up">
                  <div className="official-card h-full rounded-3xl border bg-card p-6">
                    <item.icon className="h-7 w-7 text-blue-700 dark:text-sky-300" />
                    <h4 className="mt-3 font-bold">{item.title}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className={gradBtn}>
                <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />Instagram @kskgfrc_7526</a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-7">
                <a href={FB_URL} target="_blank" rel="noreferrer"><Facebook className="mr-1.5 h-4 w-4" />Facebook「FRC Team7526」</a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-7">
                <a href="#camp"><TentTree className="mr-1.5 h-4 w-4" />{t.joinCamp}</a>
              </Button>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="relative scroll-mt-20 overflow-hidden py-20 sm:py-24">
          <Watermark text="FAQ" className="-top-4 right-0 text-slate-900/[0.04] dark:text-white/[0.04]" />
          <div className="relative mx-auto w-full max-w-3xl px-4 sm:px-6">
            <SectionHeading eyebrow="FAQ" title={t.faqTitle} />
            <div className="mt-10 space-y-3">
              {t.faqs.map((faq, i) => (
                <Reveal key={faq.q} delay={Math.min(i, 4) * 70} dir={i % 2 ? "right" : "left"}>
                  <div className={`overflow-hidden rounded-2xl border bg-card ${faqIdx === i ? "official-gradient-border" : ""}`}>
                    <button onClick={() => setFaqIdx(faqIdx === i ? null : i)} aria-expanded={faqIdx === i}
                      className="flex w-full items-center justify-between gap-4 p-5 text-left font-bold transition-colors hover:bg-muted/60">
                      <span><span className="mr-2 font-mono text-sm text-blue-800 dark:text-sky-200">Q{i + 1}</span>{faq.q}</span>
                      <ChevronDown className={`h-5 w-5 shrink-0 text-blue-800 transition-transform duration-300 dark:text-sky-200 ${faqIdx === i ? "rotate-180" : ""}`} />
                    </button>
                    <div className={`grid transition-all duration-300 ${faqIdx === i ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <div className="overflow-hidden">
                        <p className="px-5 pb-5 leading-relaxed text-muted-foreground">{faq.a}</p>
                      </div>
                    </div>
                  </div>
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
              <span aria-hidden className="absolute right-5 top-5 hidden font-mono text-xs tracking-widest text-white/70 sm:block">MEMBERS_ONLY // JOIN_KEY_REQUIRED</span>
              <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
                <div>
                  <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-white/85">
                    <Code2 className="h-4 w-4" />{t.platformEyebrow}
                  </p>
                  <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{t.platformTitle}</h2>
                  <p className="mt-3 max-w-2xl leading-relaxed text-white/90">{t.platformDesc}</p>
                  <ul className="mt-5 flex flex-wrap gap-2 text-sm font-medium">
                    {t.platformTags.map((label) => (
                      <li key={label} className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">{label}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-col gap-3">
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
      </main>

      <footer className="border-t bg-slate-950 text-slate-300">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-violet-700 text-white">
                <Bot className="h-6 w-6" />
              </span>
              <span className="leading-tight">
                <span className="block font-black tracking-tight text-white">FRC Team 7526</span>
                <span className="block text-xs text-slate-400">Welcome to Team</span>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed">{t.footerDesc}</p>
          </div>
          <nav aria-label="Footer">
            <h3 className="font-bold text-white">{t.footerNav}</h3>
            <ul className="mt-4 grid gap-2 text-sm">
              {t.nav.map((item) => (
                <li key={item.href}><a href={item.href} className="transition-colors hover:text-white">{item.label}</a></li>
              ))}
            </ul>
          </nav>
          <div>
            <h3 className="font-bold text-white">{t.footerContact}</h3>
            <ul className="mt-4 grid gap-2 text-sm">
              <li>
                <a href={IG_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <Instagram className="h-4 w-4" />Instagram @kskgfrc_7526
                </a>
              </li>
              <li>
                <a href={FB_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <Facebook className="h-4 w-4" />Facebook「FRC Team7526」
                </a>
              </li>
              <li>
                <a href={TBA_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <Trophy className="h-4 w-4" />The Blue Alliance — Team 7526
                </a>
              </li>
              <li>
                <a href={FIRST_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <Award className="h-4 w-4" />FIRST FRC Events — Team 7526
                </a>
              </li>
              <li>
                <Link to={approved ? "/dashboard" : "/account"} className="inline-flex items-center gap-2 transition-colors hover:text-white">
                  <LogIn className="h-4 w-4" />{approved ? t.enterPlatform : t.memberLogin}
                </Link>
              </li>
              <li><a href="/privacy.html" className="transition-colors hover:text-white">{t.privacy}</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-slate-400 sm:px-6">
            <p>© {new Date().getFullYear()} FRC Team 7526 — Welcome to Team</p>
            <p>{t.footerNote}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
