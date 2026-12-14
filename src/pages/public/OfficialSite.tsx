// FRC 7526 官方網站（公開頁，未登入可看），中英雙語 + 互動。
// 公開事實以 official-site-brief（2026-12-14 查證）為準；個資/內部資料不上本頁；
// 模擬賽 / off-season 成績明確標示，不寫成 FIRST 官方獎項。
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Bot, Cable, ChevronDown, Code2, DraftingCompass, ExternalLink,
  Facebook, Globe, GraduationCap, HandHeart, Instagram, LogIn, Megaphone,
  Menu, Rocket, ShieldCheck, Sparkles, TentTree, Trophy, Users, Wrench, X,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { Button } from "@/components/ui/button";

const IG_URL = "https://www.instagram.com/kskgfrc_7526/";
const TBA_URL = "https://www.thebluealliance.com/team/7526";
type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);

function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { el.classList.add("is-visible"); io.disconnect(); } }),
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`official-reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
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

const GROUP_ICONS = [DraftingCompass, Wrench, Cable, Megaphone];
const GROUP_COLORS = [
  "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
  "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
  "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
];

function content(lang: Lang) {
  const zh = lang === "zh";
  return {
    nav: [
      { href: "#about", label: L(lang, "關於我們", "About") },
      { href: "#teams", label: L(lang, "組別介紹", "Teams") },
      { href: "#seasons", label: L(lang, "賽季歷程", "Seasons") },
      { href: "#camp", label: L(lang, "營隊與推廣", "Camp") },
      { href: "#sponsors", label: L(lang, "贊助我們", "Sponsor") },
      { href: "#join", label: L(lang, "加入我們", "Join Us") },
      { href: "#faq", label: "FAQ" },
    ],
    heroBadge: L(lang, "高雄中學 × 高雄女中 聯隊", "Kaohsiung Senior High × Kaohsiung Girls' Senior High"),
    heroDesc: L(lang,
      "我們是來自高雄的 FIRST Robotics Competition 隊伍。每年賽季，我們在有限時間內完成機器人的設計、加工、配電與程式，與聯盟夥伴一起站上賽場——把想法，做成會動的機器人。",
      "We are a FIRST Robotics Competition team from Kaohsiung, Taiwan. Every season we design, build, wire, and program a competition robot under tight deadlines — turning ideas into a machine that moves."),
    heroJoin: L(lang, "加入我們", "Join Us"),
    heroAbout: L(lang, "認識 7526", "Meet 7526"),
    stats: [
      { value: 2018, suffix: "", label: L(lang, "隊伍成立", "Founded") },
      { value: 2019, suffix: "", label: "FIRST Rookie Year" },
      { value: 2, suffix: zh ? " 校" : "", label: L(lang, "雄中＋雄女聯隊", "Two-school alliance") },
      { value: 4, suffix: zh ? " 組" : "", label: L(lang, "設計／加工／配電程式／公關", "Design / Build / Electrical & Code / PR") },
    ],
    aboutTitle: L(lang, "關於我們", "About Us"),
    aboutDesc: L(lang,
      "FRC 7526「Welcome to Team」由高雄中學與高雄女中學生共同組成，2018 年成立，2019 年以 Rookie 身分首度參與 FIRST Robotics Competition。",
      "FRC 7526 \"Welcome to Team\" brings together students from Kaohsiung Senior High School and Kaohsiung Girls' Senior High School. Founded in 2018, the team entered the FIRST Robotics Competition as a rookie in 2019."),
    aboutCards: [
      { icon: Bot, color: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
        title: L(lang, "什麼是 FRC？", "What is FRC?"),
        desc: L(lang, "FIRST Robotics Competition 是全球高中生參與的機器人競賽。每年公布新的賽季主題，隊伍必須在短時間內完成設計、製造與程式，並在賽場上與其他隊伍組成聯盟合作競技。",
          "The FIRST Robotics Competition is a global high-school robotics program. With a new game every year, teams design, manufacture, and program a robot in a short build season, then compete in alliances with other teams.") },
      { icon: Users, color: "bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
        title: L(lang, "兩校聯隊", "A Two-School Team"),
        desc: L(lang, "7526 由雄中與雄女學生跨校組成。不同學校、不同專長的成員在同一支隊伍裡分工合作，從設計、加工、配電程式到公關，一起完成每一台機器人。",
          "Team 7526 unites students from two schools. Members with different strengths work side by side — design, fabrication, electrical and programming, and public relations — to build every robot together.") },
      { icon: Rocket, color: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
        title: L(lang, "學的不只是機器人", "More Than Robots"),
        desc: L(lang, "除了工程實作，隊員也在賽季中練習專案管理、知識傳承與對外溝通：拉贊助、辦營隊、寫公關信，把一支學生隊伍真正運作起來。",
          "Beyond engineering, members practice project management, mentorship, and outreach: raising sponsorship, running camps, and writing to partners — learning to truly run a student team.") },
    ],
    historyTitle: L(lang, "歷史沿革", "Our History"),
    history: [
      { year: "2018", text: L(lang, "隊伍成立，雄中與雄女學生共同組成 7526。", "Team founded by students from both schools.") },
      { year: "2019", text: L(lang, "以 Rookie 身分首度參與 FRC，前往 Southern Cross Regional。", "Rookie season — first FRC event at the Southern Cross Regional.") },
      { year: "2020–2021", text: L(lang, "正式賽事受影響期間，以模擬賽與 At Home 挑戰延續訓練。", "Kept training through simulation events and the At Home challenge while in-person events were disrupted.") },
      { year: "2022", text: L(lang, "重返實體賽場，參與 New Taipei City x Hon Hai Regional。", "Returned to in-person competition at the New Taipei City x Hon Hai Regional.") },
      { year: "2025", text: L(lang, "參與 New Taipei City Regional 與 Taiwan Playoff。", "Competed at the New Taipei City Regional and Taiwan Playoff.") },
    ],
    teamsTitle: L(lang, "組別介紹", "Our Teams"),
    teamsDesc: L(lang, "點選組別查看工作內容、會學到的技能與適合對象。社團課程的程式、配電、機械加工、繪圖與公關五個教學面向，編入四組中傳承。",
      "Select a team to see its work, the skills you will learn, and who it suits. Our club curriculum — programming, electrical, machining, drafting, and PR — is taught within these four teams."),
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
        desc: L(lang, "負責配電與程式：馬達、感測器與控制系統的接線，以及讓機器人自主行動與受控操作的程式碼。",
          "Responsible for wiring and code: motors, sensors, and control systems, plus the software that lets the robot act autonomously and under driver control."),
        work: L(lang, "配電接線、Java 程式開發、感測器整合、自動模式與操作介面。", "Electrical wiring, Java development, sensor integration, autonomous routines, and driver controls."),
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
    seasonsTitle: L(lang, "賽季歷程", "Seasons"),
    seasonsDesc: L(lang, "點選年份查看該賽季。以下為 The Blue Alliance 公開紀錄的參賽歷程。",
      "Select a year to view that season. Events below follow our public record on The Blue Alliance."),
    seasons: [
      { year: "2019", title: L(lang, "Rookie 賽季", "Rookie Season"), events: ["Southern Cross Regional", "Taiwan Off-Season"],
        desc: L(lang, "隊伍的第一個 FRC 賽季，正式站上國際賽場。", "Our first FRC season, stepping onto the international stage.") },
      { year: "2020", title: "INFINITE RECHARGE", events: [L(lang, "Science Park Taichung Regional（取消）", "Science Park Taichung Regional (cancelled)"), L(lang, "5G 模擬賽", "5G Simulation Event")],
        desc: L(lang, "正式賽事因故取消，改以模擬賽累積實戰經驗。", "With the official event cancelled, we gained match experience through a simulation event.") },
      { year: "2021", title: "INFINITE RECHARGE At Home", events: ["INFINITE RECHARGE At Home", L(lang, "南科模擬賽", "STSP Simulation Event")],
        desc: L(lang, "以遠端挑戰與模擬賽延續賽季，維持設計與程式的訓練節奏。", "Remote challenges and simulation events kept our design and programming training on track.") },
      { year: "2022", title: L(lang, "重返實體賽場", "Back In Person"), events: ["New Taipei City x Hon Hai Regional"],
        desc: L(lang, "回到實體 Regional 賽場，與來自各地的隊伍同場競技。", "Back at an in-person Regional, competing alongside teams from across the region.") },
      { year: "2025", title: L(lang, "新北賽季", "New Taipei Season"), events: ["New Taipei City Regional", "Taiwan Playoff"],
        desc: L(lang, "參與 New Taipei City Regional 與 Taiwan Playoff，持續累積競賽經驗。", "Competed at the New Taipei City Regional and the Taiwan Playoff, continuing to build experience.") },
    ],
    awardsNote: L(lang,
      "成績標示說明：隊史資料中提及的冠軍與 Judges' Award，屬於模擬賽／off-season 賽事成績（例如 2020 年 5G 模擬賽、2021 年南科模擬賽），並非 FIRST 官方 Regional 獎項。完整參賽紀錄可於 The Blue Alliance（Team 7526）查閱。",
      "A note on results: championships and Judges' Awards mentioned in team materials were earned at simulation / off-season events (such as the 2020 5G simulation and the 2021 STSP simulation), not official FIRST Regional awards. Full records are available on The Blue Alliance (Team 7526)."),
    campTitle: L(lang, "營隊與推廣", "Camp & Outreach"),
    campDesc1: L(lang, "我們在高雄中學舉辦為期 4 天的暑期營隊，帶學員親手完成一台仿 FRC 機器人：從木料結構、微控板到小型馬達，一步步把設計變成能上場比賽的作品。",
      "We run a four-day summer camp at Kaohsiung Senior High School where campers build their own mini FRC-style robot — from wooden structure and microcontroller to small motors — step by step into a machine ready to compete."),
    campDesc2: L(lang, "營隊同時是隊伍招募新生與籌募競賽費用的重要管道。透過推廣活動，我們希望讓更多同學認識 FRC，也讓 STEAM 教育走進更多校園。歷年營隊日期與報名資訊以社群公告為準。",
      "The camp also helps recruit new members and raise competition funds. Through outreach, we hope more students discover FRC and STEAM education reaches more campuses. Dates and registration details are announced on our social channels."),
    campAsk: L(lang, "私訊詢問營隊資訊", "Ask about the camp"),
    campJoin: L(lang, "想加入隊伍？", "Want to join the team?"),
    campCards: [
      { icon: TentTree, title: L(lang, "4 天營隊", "Four-Day Camp"), desc: L(lang, "在高雄中學舉行，完整體驗設計到比賽的流程。", "Held at Kaohsiung Senior High School — the full journey from design to competition.") },
      { icon: Bot, title: L(lang, "親手做機器人", "Build Your Own Robot"), desc: L(lang, "木料＋微控板＋小型馬達，完成自己的仿 FRC 機器人。", "Wood, a microcontroller, and small motors — finish your own FRC-style robot.") },
      { icon: GraduationCap, title: L(lang, "隊員親自帶領", "Led by Team Members"), desc: L(lang, "由 7526 隊員規劃課程與擔任隊輔，傳承實作經驗。", "Courses and mentoring by 7526 members, passing on hands-on experience.") },
      { icon: Sparkles, title: L(lang, "認識 FRC", "Discover FRC"), desc: L(lang, "了解國際機器人競賽的賽制、策略與團隊合作。", "Learn the format, strategy, and teamwork behind international robotics.") },
    ],
    sponsorTitle: L(lang, "贊助我們", "Sponsor Us"),
    sponsorDesc: L(lang, "一支學生隊伍要站上國際賽場，需要競賽報名、材料加工與交通等經費。點選支持方式，看看您可以如何幫助我們。",
      "Taking a student team to international competition takes entry fees, materials, machining, and travel. Select a way to support us and see how you can help."),
    sponsorWays: [
      { title: L(lang, "經費支持", "Financial Support"),
        desc: L(lang, "協助隊伍負擔競賽報名、機器人材料與加工、參賽交通等費用，讓賽季計畫順利推進。",
          "Help cover competition entry, robot materials and machining, and travel so our season plan moves forward."),
        points: [L(lang, "競賽報名費", "Competition entry fees"), L(lang, "材料與加工", "Materials & machining"), L(lang, "參賽交通", "Travel")] },
      { title: L(lang, "物資與技術", "Materials & Expertise"),
        desc: L(lang, "材料、零件、加工資源或技術指導，都是隊伍非常需要的支持形式。",
          "Materials, parts, machining resources, or technical mentorship are all forms of support we deeply value."),
        points: [L(lang, "材料與零件", "Materials & parts"), L(lang, "加工資源", "Machining access"), L(lang, "技術指導", "Technical mentorship")] },
      { title: L(lang, "品牌露出", "Brand Visibility"),
        desc: L(lang, "贊助夥伴的露出方式（官網、社群、營隊與活動現場等）可依贊助方案進一步討論。",
          "Partner visibility — on our website, social channels, camps, and events — can be arranged according to the sponsorship plan."),
        points: [L(lang, "官網與社群露出", "Website & social visibility"), L(lang, "營隊與活動現場", "Camps & events"), L(lang, "依方案討論", "Tailored to the plan")] },
    ],
    sponsorCtaTitle: L(lang, "想成為 7526 的贊助夥伴？", "Become a 7526 Sponsor"),
    sponsorCtaDesc: L(lang, "歡迎透過 Instagram 私訊與我們聯繫，我們會提供贊助企劃書與進一步說明。",
      "Message us on Instagram and we will share our sponsorship proposal and further details."),
    sponsorCtaBtn: L(lang, "@kskgfrc_7526 私訊聯繫", "Message @kskgfrc_7526"),
    joinTitle: L(lang, "加入我們", "Join Us"),
    joinDesc: L(lang, "不論你喜歡設計、加工、配電、程式還是公關，7526 都有你的位置。我們透過雄中社團、雄女隊員與各校志願者等管道招募新成員。",
      "Whether you love design, fabrication, electrical work, programming, or PR, there is a place for you on 7526. We recruit through the Kaohsiung Senior High club, Kaohsiung Girls' members, and volunteers from other schools."),
    joinSteps: [
      { step: "01", title: L(lang, "追蹤我們", "Follow Us"), desc: L(lang, "追蹤 IG @kskgfrc_7526 與 FB「FRC Team7526」，掌握招生與營隊消息。", "Follow @kskgfrc_7526 on Instagram and \"FRC Team7526\" on Facebook for recruitment and camp news.") },
      { step: "02", title: L(lang, "私訊詢問", "Ask Us Anything"), desc: L(lang, "對組別或加入方式有疑問，直接私訊粉專，我們會回覆你。", "Questions about teams or how to join? Message our page and we will reply.") },
      { step: "03", title: L(lang, "一起做機器人", "Build Robots With Us"), desc: L(lang, "通過招募後加入組別，跟著學長姐一起完成下一個賽季的機器人。", "After recruitment, join a team and build next season's robot with senior members.") },
    ],
    joinCamp: L(lang, "先來參加營隊", "Start With the Camp"),
    faqTitle: L(lang, "常見問題", "FAQ"),
    faqs: [
      { q: L(lang, "沒有基礎可以加入嗎？", "Can I join with no experience?"),
        a: L(lang, "可以。隊伍有知識傳承的課程安排，程式、配電、機械加工、繪圖與公關都有學長姐帶領，從基礎學起。",
          "Yes. We run structured knowledge-sharing courses in programming, electrical, machining, drafting, and PR, led by senior members from the basics up.") },
      { q: L(lang, "哪些學校的學生可以加入？", "Which students can join?"),
        a: L(lang, "主要由雄中與雄女學生組成，也透過各校志願者管道招募。實際招募對象與時程以社群公告為準，歡迎私訊詢問。",
          "The team is mainly students from Kaohsiung Senior High and Kaohsiung Girls' Senior High, and we also recruit volunteers from other schools. See our social channels for current recruitment details, or message us.") },
      { q: L(lang, "營隊什麼時候舉辦？怎麼報名？", "When is the camp and how do I register?"),
        a: L(lang, "暑期營隊為期 4 天、在高雄中學舉行。歷年日期與報名方式以 IG／FB 公告為準，也可以私訊詢問。",
          "Our summer camp runs for four days at Kaohsiung Senior High School. Dates and registration are announced on Instagram and Facebook — feel free to message us as well.") },
      { q: L(lang, "贊助要怎麼聯繫？", "How can we sponsor the team?"),
        a: L(lang, "透過 Instagram 私訊 @kskgfrc_7526 聯繫，我們會提供贊助企劃書，說明經費、物資與技術等支持方式與回饋。",
          "Message @kskgfrc_7526 on Instagram. We will share our sponsorship proposal covering financial, material, and technical support options and partner benefits.") },
      { q: L(lang, "隊員平台是什麼？外人可以進去嗎？", "What is the member platform? Can the public access it?"),
        a: L(lang, "隊員平台整合程式教學、線上判題與隊務管理，僅供隊員登入使用；新註冊帳號需輸入加入金鑰。公開資訊都在本官網頁面。",
          "The member platform hosts our programming courses, online judge, and team management for members only; new accounts require a team join key. All public information is on this site.") },
    ],
    platformEyebrow: "Member Platform",
    platformTitle: L(lang, "隊員教學與隊務平台", "Member Learning & Team Platform"),
    platformDesc: L(lang, "程式教學課程、線上判題與隊務管理都整合在隊員平台中，僅供隊員登入使用。新註冊帳號需輸入加入金鑰，才能進入教學與隊務功能。",
      "Programming courses, the online judge, and team management live in the member platform, for members only. New accounts need a team join key before accessing learning and team features."),
    platformTags: [L(lang, "程式教學", "Programming Courses"), L(lang, "線上判題", "Online Judge"), L(lang, "簽到與集會", "Attendance & Meetings"), L(lang, "作業與課程", "Assignments & Classes")],
    enterPlatform: L(lang, "進入隊員平台", "Enter Member Platform"),
    viewStatus: L(lang, "查看申請狀態", "View Application Status"),
    memberLogin: L(lang, "隊員登入", "Member Login"),
    registerApply: L(lang, "註冊申請", "Apply to Register"),
    platformNote: L(lang, "未登入無法進入教學、判題與隊務功能", "Learning, judge, and team features require sign-in"),
    footerDesc: L(lang, "高雄中學 × 高雄女中聯隊，2018 年成立，2019 年首度參與 FIRST Robotics Competition。",
      "A joint team of Kaohsiung Senior High School and Kaohsiung Girls' Senior High School, founded in 2018 and competing in FRC since 2019."),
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
      <p className="text-sm font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{title}</h2>
      {desc && <p className="mt-3 leading-relaxed text-muted-foreground">{desc}</p>}
    </Reveal>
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
  const t = content(lang);
  const approved = !!profile && (!profile.approval_status || profile.approval_status === "approved");
  const pendingOrRejected = !!profile && !approved;

  function toggleLang() {
    const next: Lang = lang === "zh" ? "en" : "zh";
    setLang(next);
    try { localStorage.setItem("frc.siteLang", next); } catch { /* ignore */ }
  }

  const group = t.groups[groupIdx];
  const GroupIcon = GROUP_ICONS[groupIdx];
  const season = t.seasons[seasonIdx];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-violet-600 text-white shadow-lg shadow-sky-500/30">
              <Bot className="h-6 w-6" />
            </span>
            <span className="leading-tight">
              <span className="block font-black tracking-tight">FRC Team 7526</span>
              <span className="block text-xs text-muted-foreground">Welcome to Team</span>
            </span>
          </a>
          <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="Official site">
            {t.nav.map((item) => (
              <a key={item.href} href={item.href}
                className="rounded-full px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                {item.label}
              </a>
            ))}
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
                <Button asChild variant="ghost" className="hidden rounded-full sm:inline-flex">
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
          <div aria-hidden className="official-orb absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/40 blur-3xl" />
          <div aria-hidden className="official-orb-slow absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-violet-500/30 blur-3xl" />
          <div aria-hidden className="official-float pointer-events-none absolute -right-4 bottom-0 select-none text-[11rem] font-black leading-none tracking-tighter text-white/[0.05] sm:text-[17rem]">7526</div>
          <div className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-medium backdrop-blur">
              <Sparkles className="h-4 w-4 text-sky-300" />{t.heroBadge}
            </p>
            <h1 className="mt-6 max-w-3xl text-4xl font-black leading-tight tracking-tight sm:text-6xl">
              Welcome to Team
              <span className="official-gradient-text mt-2 block">FRC Team 7526</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">{t.heroDesc}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg" className="rounded-full bg-gradient-to-r from-sky-500 to-violet-600 px-7 shadow-lg shadow-sky-500/30 transition-transform hover:scale-105">
                <a href="#join">{t.heroJoin}<ArrowRight className="ml-1.5 h-4 w-4" /></a>
              </Button>
              <Button asChild size="lg" variant="outline"
                className="rounded-full border-white/30 bg-white/5 px-7 text-white transition-transform hover:scale-105 hover:bg-white/15 hover:text-white">
                <a href="#about">{t.heroAbout}</a>
              </Button>
              <Button asChild size="lg" variant="ghost"
                className="rounded-full px-5 text-slate-200 hover:bg-white/10 hover:text-white">
                <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />@kskgfrc_7526</a>
              </Button>
            </div>
            <dl className="mt-14 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {t.stats.map((stat) => (
                <div key={stat.label} className="official-card rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur">
                  <dd className="text-2xl font-black tracking-tight sm:text-3xl"><CountUp value={stat.value} suffix={stat.suffix} /></dd>
                  <dt className="mt-1 block text-sm text-slate-300">{stat.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* About */}
        <section id="about" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="About Us" title={t.aboutTitle} desc={t.aboutDesc} />
            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {t.aboutCards.map((card, i) => (
                <Reveal key={card.title} delay={i * 120}>
                  <div className="official-card h-full rounded-3xl border bg-card p-7">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.color}`}>
                      <card.icon className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 text-lg font-bold">{card.title}</h3>
                    <p className="mt-2 leading-relaxed text-muted-foreground">{card.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <Reveal className="mx-auto mt-14 max-w-3xl">
              <h3 className="text-center text-xl font-black tracking-tight">{t.historyTitle}</h3>
              <ol className="relative mt-8 space-y-6 border-l-2 border-dashed border-primary/30 pl-8">
                {t.history.map((h) => (
                  <li key={h.year} className="relative">
                    <span aria-hidden className="absolute -left-[2.42rem] top-1 h-4 w-4 rounded-full border-4 border-background bg-primary shadow" />
                    <p className="font-black text-primary">{h.year}</p>
                    <p className="mt-0.5 leading-relaxed text-muted-foreground">{h.text}</p>
                  </li>
                ))}
              </ol>
            </Reveal>
          </div>
        </section>

        {/* Teams (interactive tabs) */}
        <section id="teams" className="scroll-mt-20 bg-muted/50 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Our Teams" title={t.teamsTitle} desc={t.teamsDesc} />
            <Reveal className="mt-12">
              <div className="flex flex-wrap justify-center gap-2" role="tablist" aria-label={t.teamsTitle}>
                {t.groups.map((g, i) => {
                  const Icon = GROUP_ICONS[i];
                  return (
                    <button key={g.title} role="tab" aria-selected={i === groupIdx} onClick={() => setGroupIdx(i)}
                      className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-bold transition-all ${i === groupIdx ? "bg-gradient-to-r from-sky-500 to-violet-600 text-white shadow-lg shadow-sky-500/30 scale-105" : "border bg-card text-muted-foreground hover:text-foreground"}`}>
                      <Icon className="h-4 w-4" />{g.title}
                    </button>
                  );
                })}
              </div>
              <article key={group.title} className="official-card mx-auto mt-8 max-w-4xl rounded-3xl border bg-card p-7 sm:p-10">
                <div className="flex items-center gap-4">
                  <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${GROUP_COLORS[groupIdx]}`}>
                    <GroupIcon className="h-8 w-8" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black tracking-tight">{group.title}</h3>
                    <p className="text-sm text-muted-foreground">{group.en}</p>
                  </div>
                </div>
                <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{group.desc}</p>
                <div className="mt-7 grid gap-6 sm:grid-cols-3">
                  <div>
                    <h4 className="font-bold text-primary">{t.workLabel}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{group.work}</p>
                  </div>
                  <div>
                    <h4 className="font-bold text-primary">{t.skillsLabel}</h4>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {group.skills.map((s) => (
                        <li key={s} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-bold text-primary">{t.fitLabel}</h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{group.fit}</p>
                  </div>
                </div>
              </article>
            </Reveal>
          </div>
        </section>

        {/* Seasons (interactive timeline) */}
        <section id="seasons" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Seasons" title={t.seasonsTitle} desc={t.seasonsDesc} />
            <Reveal className="mx-auto mt-12 max-w-4xl">
              <div className="relative">
                <div aria-hidden className="absolute left-0 right-0 top-5 h-1 rounded bg-border" />
                <div aria-hidden className="absolute left-0 top-5 h-1 rounded bg-gradient-to-r from-sky-500 to-violet-600 transition-all duration-500"
                  style={{ width: `${(seasonIdx / (t.seasons.length - 1)) * 100}%` }} />
                <div className="relative flex justify-between">
                  {t.seasons.map((s, i) => (
                    <button key={s.year} onClick={() => setSeasonIdx(i)} aria-pressed={i === seasonIdx}
                      className="group flex flex-col items-center gap-2">
                      <span className={`flex h-11 w-11 items-center justify-center rounded-full border-2 transition-all ${i === seasonIdx ? "scale-110 border-transparent bg-gradient-to-br from-sky-500 to-violet-600 text-white shadow-lg shadow-sky-500/40" : "border-border bg-card text-muted-foreground group-hover:border-primary group-hover:text-primary"}`}>
                        <Trophy className="h-5 w-5" />
                      </span>
                      <span className={`text-sm font-black ${i === seasonIdx ? "text-primary" : "text-muted-foreground"}`}>{s.year}</span>
                    </button>
                  ))}
                </div>
              </div>
              <article key={season.year} className="official-card mt-8 rounded-3xl border bg-card p-7 sm:p-10">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="official-gradient-text text-4xl font-black tracking-tight">{season.year}</span>
                  <h3 className="text-xl font-bold">{season.title}</h3>
                </div>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {season.events.map((event) => (
                    <li key={event} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{event}</li>
                  ))}
                </ul>
                <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{season.desc}</p>
              </article>
              <p className="mt-8 rounded-2xl bg-muted p-5 text-sm leading-relaxed text-muted-foreground">
                {t.awardsNote}{" "}
                <a href={TBA_URL} target="_blank" rel="noreferrer"
                  className="font-semibold text-primary underline-offset-4 hover:underline">
                  The Blue Alliance<ExternalLink className="ml-1 inline h-3.5 w-3.5" />
                </a>
              </p>
            </Reveal>
          </div>
        </section>

        {/* Camp */}
        <section id="camp" className="scroll-mt-20 bg-muted/50 py-20 sm:py-24">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
            <Reveal>
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-primary">Camp & Outreach</p>
              <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{t.campTitle}</h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">{t.campDesc1}</p>
              <p className="mt-3 leading-relaxed text-muted-foreground">{t.campDesc2}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button asChild className="rounded-full bg-gradient-to-r from-sky-500 to-violet-600 px-6 shadow-lg shadow-sky-500/25 transition-transform hover:scale-105">
                  <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{t.campAsk}</a>
                </Button>
                <Button asChild variant="outline" className="rounded-full px-6"><a href="#join">{t.campJoin}</a></Button>
              </div>
            </Reveal>
            <div className="grid gap-4 sm:grid-cols-2">
              {t.campCards.map((item, i) => (
                <Reveal key={item.title} delay={i * 110}>
                  <div className="official-card h-full rounded-3xl border bg-card p-6">
                    <item.icon className="h-7 w-7 text-primary" />
                    <h3 className="mt-3 font-bold">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Sponsors (interactive) */}
        <section id="sponsors" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Sponsor Us" title={t.sponsorTitle} desc={t.sponsorDesc} />
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {t.sponsorWays.map((way, i) => (
                <Reveal key={way.title} delay={i * 110}>
                  <button onClick={() => setSponsorIdx(i)} aria-pressed={i === sponsorIdx}
                    className={`official-card h-full w-full rounded-3xl border p-7 text-left ${i === sponsorIdx ? "border-primary bg-primary/5 ring-2 ring-primary/40" : "bg-card"}`}>
                    <HandHeart className={`h-7 w-7 ${i === sponsorIdx ? "text-primary" : "text-muted-foreground"}`} />
                    <h3 className="mt-3 text-lg font-bold">{way.title}</h3>
                    <p className="mt-2 leading-relaxed text-muted-foreground">{way.desc}</p>
                    {i === sponsorIdx && (
                      <ul className="mt-4 space-y-1.5">
                        {way.points.map((p) => (
                          <li key={p} className="flex items-center gap-2 text-sm font-medium">
                            <Sparkles className="h-4 w-4 text-primary" />{p}
                          </li>
                        ))}
                      </ul>
                    )}
                  </button>
                </Reveal>
              ))}
            </div>
            <Reveal className="relative mt-10 overflow-hidden rounded-3xl bg-slate-950 p-8 text-center text-white sm:p-10">
              <div aria-hidden className="official-orb absolute -left-16 -top-16 h-56 w-56 rounded-full bg-violet-500/30 blur-3xl" />
              <div aria-hidden className="official-orb-slow absolute -bottom-16 -right-16 h-56 w-56 rounded-full bg-sky-500/30 blur-3xl" />
              <div className="relative">
                <h3 className="text-2xl font-black tracking-tight">{t.sponsorCtaTitle}</h3>
                <p className="mx-auto mt-3 max-w-xl leading-relaxed text-slate-300">{t.sponsorCtaDesc}</p>
                <Button asChild size="lg" className="mt-6 rounded-full bg-gradient-to-r from-sky-500 to-violet-600 px-7 shadow-lg shadow-sky-500/30 transition-transform hover:scale-105">
                  <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />{t.sponsorCtaBtn}</a>
                </Button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Join */}
        <section id="join" className="scroll-mt-20 bg-muted/50 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading eyebrow="Join Us" title={t.joinTitle} desc={t.joinDesc} />
            <div className="mx-auto mt-12 grid max-w-4xl gap-6 sm:grid-cols-3">
              {t.joinSteps.map((item, i) => (
                <Reveal key={item.step} delay={i * 130}>
                  <div className="official-card relative h-full overflow-hidden rounded-3xl border bg-card p-7">
                    <span aria-hidden className="absolute -right-2 -top-4 select-none text-7xl font-black text-primary/10">{item.step}</span>
                    <p className="relative text-sm font-black tracking-widest text-primary">{item.step}</p>
                    <h3 className="relative mt-2 text-lg font-bold">{item.title}</h3>
                    <p className="relative mt-2 leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className="rounded-full bg-gradient-to-r from-sky-500 to-violet-600 px-7 shadow-lg shadow-sky-500/25 transition-transform hover:scale-105">
                <a href={IG_URL} target="_blank" rel="noreferrer"><Instagram className="mr-1.5 h-4 w-4" />Instagram @kskgfrc_7526</a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-7">
                <a href="#camp"><TentTree className="mr-1.5 h-4 w-4" />{t.joinCamp}</a>
              </Button>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
            <SectionHeading eyebrow="FAQ" title={t.faqTitle} />
            <div className="mt-10 space-y-3">
              {t.faqs.map((faq, i) => (
                <Reveal key={faq.q} delay={i * 70}>
                  <div className="overflow-hidden rounded-2xl border bg-card">
                    <button onClick={() => setFaqIdx(faqIdx === i ? null : i)} aria-expanded={faqIdx === i}
                      className="flex w-full items-center justify-between gap-4 p-5 text-left font-bold transition-colors hover:bg-muted/60">
                      {faq.q}
                      <ChevronDown className={`h-5 w-5 shrink-0 text-primary transition-transform duration-300 ${faqIdx === i ? "rotate-180" : ""}`} />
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
            <Reveal className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-sky-600 via-primary to-violet-700 p-8 text-white sm:p-12">
              <div aria-hidden className="official-orb absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
              <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
                <div>
                  <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-white/80">
                    <Code2 className="h-4 w-4" />{t.platformEyebrow}
                  </p>
                  <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{t.platformTitle}</h2>
                  <p className="mt-3 max-w-2xl leading-relaxed text-white/85">{t.platformDesc}</p>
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
                  <p className="flex items-center justify-center gap-1.5 text-xs text-white/75">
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
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-violet-600 text-white">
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
              <li className="inline-flex items-center gap-2"><Facebook className="h-4 w-4" />Facebook「FRC Team7526」</li>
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
