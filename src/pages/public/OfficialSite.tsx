// FRC 7526 官方網站（公開頁，未登入可看）。
// 單頁錨點架構：#about 關於我們 / #teams 組別介紹 / #seasons 賽季歷程 /
// #camp 營隊與推廣 / #sponsors 贊助我們 / #join 加入我們 / #platform 隊員平台入口。
// 公開事實以 official-site-brief（2026-12-14 查證）為準：Welcome to Team、
// 雄中＋雄女聯隊、2018 成立 / FIRST Rookie Year 2019、IG @kskgfrc_7526。
// 個資與內部資料絕不上本頁；模擬賽 / off-season 成績明確標示，
// 不寫成 FIRST 官方獎項。
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bot,
  Cable,
  Code2,
  DraftingCompass,
  ExternalLink,
  Facebook,
  GraduationCap,
  HandHeart,
  Instagram,
  LogIn,
  Megaphone,
  Menu,
  Rocket,
  ShieldCheck,
  Sparkles,
  TentTree,
  Trophy,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useProfile } from "@/context/ProfileContext";
import { Button } from "@/components/ui/button";

const IG_URL = "https://www.instagram.com/kskgfrc_7526/";
const TBA_URL = "https://www.thebluealliance.com/team/7526";

const NAV_ITEMS = [
  { href: "#about", label: "關於我們" },
  { href: "#teams", label: "組別介紹" },
  { href: "#seasons", label: "賽季歷程" },
  { href: "#camp", label: "營隊與推廣" },
  { href: "#sponsors", label: "贊助我們" },
  { href: "#join", label: "加入我們" },
];

const STATS = [
  { value: "2018", label: "隊伍成立" },
  { value: "2019", label: "FIRST Rookie Year" },
  { value: "2 校", label: "雄中＋雄女聯隊" },
  { value: "4 組", label: "設計／加工／配電程式／公關" },
];

// 四組（招生文版本）為公開架構；社團課程的五個教學面向
// （程式、配電、機械加工、繪圖、公關）編入四組運作，避免兩套說法矛盾。
const GROUPS = [
  {
    icon: DraftingCompass,
    title: "設計組",
    en: "Design",
    desc: "用 Fusion 進行 3D 繪圖與機構設計，把賽季策略變成可以製造的圖面，先在電腦裡把機器人「做」一遍。",
    tags: ["Fusion 3D 繪圖", "機構設計", "策略分析"],
    className: "bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300",
  },
  {
    icon: Wrench,
    title: "加工組裝組",
    en: "Fabrication & Assembly",
    desc: "機械加工與組裝的主力：切割、鑽孔、鎖固與調整，讓圖面上的零件變成場上跑得動、撞不壞的機器人。",
    tags: ["機械加工", "組裝調整", "維修保養"],
    className: "bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
  },
  {
    icon: Cable,
    title: "配電程式組",
    en: "Electrical & Programming",
    desc: "負責配電與程式：馬達、感測器與控制系統的接線，以及讓機器人自主行動與受控操作的程式碼。",
    tags: ["配電接線", "Java 程式", "感測器與控制"],
    className: "bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300",
  },
  {
    icon: Megaphone,
    title: "公關組",
    en: "Public Relations",
    desc: "對外窗口：贊助洽談、社群經營、招生與營隊推廣，讓更多人認識 7526，也讓隊伍有資源繼續比賽。",
    tags: ["贊助洽談", "社群經營", "招生推廣"],
    className: "bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300",
  },
];

// 賽季歷程以 The Blue Alliance 公開紀錄為準（brief 2026-12-14 查證）。
const SEASONS = [
  {
    year: "2019",
    title: "Rookie 賽季",
    events: ["Southern Cross Regional", "Taiwan Off-Season"],
    desc: "隊伍的第一個 FRC 賽季，正式站上國際賽場。",
  },
  {
    year: "2020",
    title: "INFINITE RECHARGE",
    events: ["Science Park Taichung Regional（取消）", "5G 模擬賽"],
    desc: "正式賽事因故取消，改以模擬賽累積實戰經驗。",
  },
  {
    year: "2021",
    title: "INFINITE RECHARGE At Home",
    events: ["INFINITE RECHARGE At Home", "南科模擬賽"],
    desc: "以遠端挑戰與模擬賽延續賽季，維持設計與程式的訓練節奏。",
  },
  {
    year: "2022",
    title: "重返實體賽場",
    events: ["New Taipei City x Hon Hai Regional"],
    desc: "回到實體 Regional 賽場，與來自各地的隊伍同場競技。",
  },
  {
    year: "2025",
    title: "新北賽季",
    events: ["New Taipei City Regional", "Taiwan Playoff"],
    desc: "參與 New Taipei City Regional 與 Taiwan Playoff，持續累積競賽經驗。",
  },
];

function SectionHeading({
  eyebrow,
  title,
  desc,
}: {
  eyebrow: string;
  title: string;
  desc?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{title}</h2>
      {desc && <p className="mt-3 leading-relaxed text-muted-foreground">{desc}</p>}
    </div>
  );
}

export default function OfficialSite() {
  const { profile } = useProfile();
  const [menuOpen, setMenuOpen] = useState(false);
  const approved = !!profile && (!profile.approval_status || profile.approval_status === "approved");
  const pendingOrRejected = !!profile && !approved;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* 公開頁獨立版面：不帶隊務側欄，只有官網頂欄 */}
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Bot className="h-6 w-6" />
            </span>
            <span className="leading-tight">
              <span className="block font-black tracking-tight">FRC Team 7526</span>
              <span className="block text-xs text-muted-foreground">Welcome to Team</span>
            </span>
          </a>

          <nav className="ml-6 hidden items-center gap-1 lg:flex" aria-label="官方網站導覽">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-full px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {approved ? (
              <Button asChild className="rounded-full">
                <Link to="/dashboard">
                  進入隊員平台
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            ) : pendingOrRejected ? (
              <Button asChild className="rounded-full">
                <Link to="/account">查看申請狀態</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="hidden rounded-full sm:inline-flex">
                  <Link to="/account?mode=register">註冊申請</Link>
                </Button>
                <Button asChild className="rounded-full">
                  <Link to="/account">
                    <LogIn className="mr-1.5 h-4 w-4" />
                    隊員登入
                  </Link>
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full lg:hidden"
              aria-label={menuOpen ? "關閉選單" : "開啟選單"}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t px-4 py-3 lg:hidden" aria-label="官方網站導覽（行動版）">
            <div className="grid gap-1">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 font-medium transition-colors hover:bg-muted"
                >
                  {item.label}
                </a>
              ))}
              {!profile && (
                <Link
                  to="/account?mode=register"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-xl px-3 py-2.5 font-medium transition-colors hover:bg-muted"
                >
                  註冊申請
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="top">
        {/* Hero */}
        <section className="relative overflow-hidden bg-slate-950 text-white">
          <div
            aria-hidden
            className="absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgb(148 163 184) 1px, transparent 1px), linear-gradient(to bottom, rgb(148 163 184) 1px, transparent 1px)",
              backgroundSize: "44px 44px",
            }}
          />
          <div
            aria-hidden
            className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/40 blur-3xl"
          />
          <div
            aria-hidden
            className="absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-sky-500/25 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-4 bottom-0 select-none text-[11rem] font-black leading-none tracking-tighter text-white/[0.05] sm:text-[17rem]"
          >
            7526
          </div>
          <div className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pb-28 sm:pt-24">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-medium backdrop-blur">
              <Sparkles className="h-4 w-4 text-sky-300" />
              高雄中學 × 高雄女中 聯隊
            </p>
            <h1 className="mt-6 max-w-3xl text-4xl font-black leading-tight tracking-tight sm:text-6xl">
              Welcome to Team
              <span className="mt-2 block text-sky-300">FRC Team 7526</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">
              我們是來自高雄的 FIRST Robotics Competition 隊伍。每年賽季，我們在有限時間內
              完成機器人的設計、加工、配電與程式，與聯盟夥伴一起站上賽場——
              把想法，做成會動的機器人。
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg" className="rounded-full px-7">
                <a href="#join">
                  加入我們
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-white/30 bg-white/5 px-7 text-white hover:bg-white/15 hover:text-white"
              >
                <a href="#about">認識 7526</a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="rounded-full px-5 text-slate-200 hover:bg-white/10 hover:text-white"
              >
                <a href={IG_URL} target="_blank" rel="noreferrer">
                  <Instagram className="mr-1.5 h-4 w-4" />
                  @kskgfrc_7526
                </a>
              </Button>
            </div>

            <dl className="mt-14 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STATS.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur"
                >
                  <dt className="order-2 mt-1 block text-sm text-slate-300">{stat.label}</dt>
                  <dd className="text-2xl font-black tracking-tight sm:text-3xl">{stat.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* 關於我們 */}
        <section id="about" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="About Us"
              title="關於我們"
              desc="FRC 7526「Welcome to Team」由高雄中學與高雄女中學生共同組成，2018 年成立，2019 年以 Rookie 身分首度參與 FIRST Robotics Competition。"
            />
            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              <div className="rounded-3xl border bg-card p-7">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
                  <Bot className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-bold">什麼是 FRC？</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  FIRST Robotics Competition 是全球高中生參與的機器人競賽。每年公布新的賽季主題，
                  隊伍必須在短時間內完成設計、製造與程式，並在賽場上與其他隊伍組成聯盟合作競技。
                </p>
              </div>
              <div className="rounded-3xl border bg-card p-7">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Users className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-bold">兩校聯隊</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  7526 由雄中與雄女學生跨校組成。不同學校、不同專長的成員在同一支隊伍裡
                  分工合作，從設計、加工、配電程式到公關，一起完成每一台機器人。
                </p>
              </div>
              <div className="rounded-3xl border bg-card p-7">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
                  <Rocket className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-lg font-bold">學的不只是機器人</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  除了工程實作，隊員也在賽季中練習專案管理、知識傳承與對外溝通：
                  拉贊助、辦營隊、寫公關信，把一支學生隊伍真正運作起來。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 組別介紹 */}
        <section id="teams" className="scroll-mt-20 bg-muted/50 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Our Teams"
              title="組別介紹"
              desc="隊伍分為四組運作；社團課程的程式、配電、機械加工、繪圖與公關五個教學面向，編入四組中傳承。不論你的興趣在哪一端，都有可以發揮的位置。"
            />
            <div className="mt-12 grid gap-6 sm:grid-cols-2">
              {GROUPS.map((group) => (
                <article key={group.title} className="rounded-3xl border bg-card p-7">
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${group.className}`}
                    >
                      <group.icon className="h-7 w-7" />
                    </div>
                    <div>
                      <h3 className="text-xl font-black tracking-tight">{group.title}</h3>
                      <p className="text-sm text-muted-foreground">{group.en}</p>
                    </div>
                  </div>
                  <p className="mt-4 leading-relaxed text-muted-foreground">{group.desc}</p>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {group.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 賽季歷程 */}
        <section id="seasons" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Seasons"
              title="賽季歷程"
              desc="從 2019 年 Rookie 賽季至今，7526 持續參與國內外賽事。以下為 The Blue Alliance 公開紀錄的參賽歷程。"
            />
            <ol className="relative mx-auto mt-14 max-w-3xl space-y-8 border-l-2 border-border pl-8 sm:pl-10">
              {SEASONS.map((season) => (
                <li key={season.year} className="relative">
                  <span
                    aria-hidden
                    className="absolute -left-[2.65rem] top-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground sm:-left-[3.15rem]"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                  </span>
                  <div className="rounded-3xl border bg-card p-6">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-2xl font-black tracking-tight text-primary">
                        {season.year}
                      </span>
                      <h3 className="text-lg font-bold">{season.title}</h3>
                    </div>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {season.events.map((event) => (
                        <li
                          key={event}
                          className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"
                        >
                          {event}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 leading-relaxed text-muted-foreground">{season.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mx-auto mt-10 max-w-3xl rounded-2xl bg-muted p-5 text-sm leading-relaxed text-muted-foreground">
              成績標示說明：隊史資料中提及的冠軍與 Judges' Award，屬於模擬賽／off-season
              賽事成績（例如 2020 年 5G 模擬賽、2021 年南科模擬賽），並非 FIRST 官方
              Regional 獎項。完整參賽紀錄可於{" "}
              <a
                href={TBA_URL}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                The Blue Alliance（Team 7526）
                <ExternalLink className="ml-1 inline h-3.5 w-3.5" />
              </a>{" "}
              查閱。
            </p>
          </div>
        </section>

        {/* 營隊與推廣 */}
        <section id="camp" className="scroll-mt-20 bg-muted/50 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid items-center gap-10 lg:grid-cols-2">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.2em] text-primary">
                  Camp & Outreach
                </p>
                <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
                  營隊與推廣
                </h2>
                <p className="mt-4 leading-relaxed text-muted-foreground">
                  我們在高雄中學舉辦為期 4 天的暑期營隊，帶學員親手完成一台仿 FRC 機器人：
                  從木料結構、微控板到小型馬達，一步步把設計變成能上場比賽的作品。
                </p>
                <p className="mt-3 leading-relaxed text-muted-foreground">
                  營隊同時是隊伍招募新生與籌募競賽費用的重要管道。透過推廣活動，
                  我們希望讓更多同學認識 FRC，也讓 STEAM 教育走進更多校園。
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Button asChild className="rounded-full px-6">
                    <a href={IG_URL} target="_blank" rel="noreferrer">
                      <Instagram className="mr-1.5 h-4 w-4" />
                      私訊詢問營隊資訊
                    </a>
                  </Button>
                  <Button asChild variant="outline" className="rounded-full px-6">
                    <a href="#join">想加入隊伍？</a>
                  </Button>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  { icon: TentTree, title: "4 天營隊", desc: "在高雄中學舉行，完整體驗設計到比賽的流程。" },
                  { icon: Bot, title: "親手做機器人", desc: "木料＋微控板＋小型馬達，完成自己的仿 FRC 機器人。" },
                  { icon: GraduationCap, title: "隊員親自帶領", desc: "由 7526 隊員規劃課程與擔任隊輔，傳承實作經驗。" },
                  { icon: Sparkles, title: "認識 FRC", desc: "了解國際機器人競賽的賽制、策略與團隊合作。" },
                ].map((item) => (
                  <div key={item.title} className="rounded-3xl border bg-card p-6">
                    <item.icon className="h-7 w-7 text-primary" />
                    <h3 className="mt-3 font-bold">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 贊助我們 */}
        <section id="sponsors" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Sponsor Us"
              title="贊助我們"
              desc="一支學生隊伍要站上國際賽場，需要競賽報名、材料加工與交通等經費。您的支持，能讓高雄的學生把機器人帶到更大的舞台。"
            />
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {[
                {
                  title: "經費支持",
                  desc: "協助隊伍負擔競賽報名、機器人材料與加工、參賽交通等費用，讓賽季計畫順利推進。",
                },
                {
                  title: "物資與技術",
                  desc: "材料、零件、加工資源或技術指導，都是隊伍非常需要的支持形式。",
                },
                {
                  title: "品牌露出",
                  desc: "贊助夥伴的露出方式（官網、社群、營隊與活動現場等）可依贊助方案進一步討論。",
                },
              ].map((item) => (
                <div key={item.title} className="rounded-3xl border bg-card p-7">
                  <HandHeart className="h-7 w-7 text-primary" />
                  <h3 className="mt-3 text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 leading-relaxed text-muted-foreground">{item.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-10 rounded-3xl bg-slate-950 p-8 text-center text-white sm:p-10">
              <h3 className="text-2xl font-black tracking-tight">想成為 7526 的贊助夥伴？</h3>
              <p className="mx-auto mt-3 max-w-xl leading-relaxed text-slate-300">
                歡迎透過 Instagram 私訊與我們聯繫，我們會提供贊助企劃書與進一步說明。
              </p>
              <Button asChild size="lg" className="mt-6 rounded-full px-7">
                <a href={IG_URL} target="_blank" rel="noreferrer">
                  <Instagram className="mr-1.5 h-4 w-4" />
                  @kskgfrc_7526 私訊聯繫
                </a>
              </Button>
            </div>
          </div>
        </section>

        {/* 加入我們 */}
        <section id="join" className="scroll-mt-20 bg-muted/50 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Join Us"
              title="加入我們"
              desc="不論你喜歡設計、加工、配電、程式還是公關，7526 都有你的位置。我們透過雄中社團、雄女隊員與各校志願者等管道招募新成員。"
            />
            <div className="mx-auto mt-12 grid max-w-4xl gap-6 sm:grid-cols-3">
              {[
                {
                  step: "01",
                  title: "追蹤我們",
                  desc: "追蹤 IG @kskgfrc_7526 與 FB「FRC Team7526」，掌握招生與營隊消息。",
                },
                {
                  step: "02",
                  title: "私訊詢問",
                  desc: "對組別或加入方式有疑問，直接私訊粉專，我們會回覆你。",
                },
                {
                  step: "03",
                  title: "一起做機器人",
                  desc: "通過招募後加入組別，跟著學長姐一起完成下一個賽季的機器人。",
                },
              ].map((item) => (
                <div key={item.step} className="rounded-3xl border bg-card p-7">
                  <p className="text-sm font-black tracking-widest text-primary">{item.step}</p>
                  <h3 className="mt-2 text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 leading-relaxed text-muted-foreground">{item.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className="rounded-full px-7">
                <a href={IG_URL} target="_blank" rel="noreferrer">
                  <Instagram className="mr-1.5 h-4 w-4" />
                  Instagram @kskgfrc_7526
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-7">
                <a href="#camp">
                  <TentTree className="mr-1.5 h-4 w-4" />
                  先來參加營隊
                </a>
              </Button>
            </div>
          </div>
        </section>

        {/* 隊員平台入口（官網內附教學平台，登入後使用） */}
        <section id="platform" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="relative overflow-hidden rounded-[2rem] bg-primary p-8 text-primary-foreground sm:p-12">
              <div
                aria-hidden
                className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/15 blur-3xl"
              />
              <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
                <div>
                  <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-primary-foreground/80">
                    <Code2 className="h-4 w-4" />
                    Member Platform
                  </p>
                  <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
                    隊員教學與隊務平台
                  </h2>
                  <p className="mt-3 max-w-2xl leading-relaxed text-primary-foreground/85">
                    程式教學課程、線上判題與隊務管理都整合在隊員平台中，
                    僅供隊員登入使用。新註冊帳號需經管理者核准後，才能進入教學與隊務功能。
                  </p>
                  <ul className="mt-5 flex flex-wrap gap-2 text-sm font-medium">
                    {["程式教學", "線上判題", "簽到與集會", "作業與課程"].map((label) => (
                      <li key={label} className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">
                        {label}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-col gap-3">
                  {approved ? (
                    <Button
                      asChild
                      size="lg"
                      variant="secondary"
                      className="rounded-full px-8"
                    >
                      <Link to="/dashboard">
                        進入隊員平台
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Link>
                    </Button>
                  ) : pendingOrRejected ? (
                    <Button asChild size="lg" variant="secondary" className="rounded-full px-8">
                      <Link to="/account">查看申請狀態</Link>
                    </Button>
                  ) : (
                    <>
                      <Button asChild size="lg" variant="secondary" className="rounded-full px-8">
                        <Link to="/account">
                          <LogIn className="mr-1.5 h-4 w-4" />
                          隊員登入
                        </Link>
                      </Button>
                      <Button
                        asChild
                        size="lg"
                        variant="outline"
                        className="rounded-full border-white/40 bg-transparent px-8 text-primary-foreground hover:bg-white/10 hover:text-primary-foreground"
                      >
                        <Link to="/account?mode=register">註冊申請</Link>
                      </Button>
                    </>
                  )}
                  <p className="flex items-center justify-center gap-1.5 text-xs text-primary-foreground/75">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    未登入無法進入教學、判題與隊務功能
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t bg-slate-950 text-slate-300">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Bot className="h-6 w-6" />
              </span>
              <span className="leading-tight">
                <span className="block font-black tracking-tight text-white">FRC Team 7526</span>
                <span className="block text-xs text-slate-400">Welcome to Team</span>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed">
              高雄中學 × 高雄女中聯隊，2018 年成立，2019 年首度參與
              FIRST Robotics Competition。
            </p>
          </div>
          <nav aria-label="官方網站頁尾導覽">
            <h3 className="font-bold text-white">網站導覽</h3>
            <ul className="mt-4 grid gap-2 text-sm">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="transition-colors hover:text-white">
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <a href="#platform" className="transition-colors hover:text-white">
                  隊員平台
                </a>
              </li>
            </ul>
          </nav>
          <div>
            <h3 className="font-bold text-white">聯絡我們</h3>
            <ul className="mt-4 grid gap-2 text-sm">
              <li>
                <a
                  href={IG_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 transition-colors hover:text-white"
                >
                  <Instagram className="h-4 w-4" />
                  Instagram @kskgfrc_7526
                </a>
              </li>
              <li className="inline-flex items-center gap-2">
                <Facebook className="h-4 w-4" />
                Facebook「FRC Team7526」
              </li>
              <li>
                <Link
                  to={approved ? "/dashboard" : "/account"}
                  className="inline-flex items-center gap-2 transition-colors hover:text-white"
                >
                  <LogIn className="h-4 w-4" />
                  {approved ? "進入隊員平台" : "隊員登入"}
                </Link>
              </li>
              <li>
                <a href="/privacy.html" className="transition-colors hover:text-white">
                  隱私權政策
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-slate-400 sm:px-6">
            <p>© {new Date().getFullYear()} FRC Team 7526 — Welcome to Team</p>
            <p>本站為隊伍官方網站；隊員平台功能需登入並經核准後使用。</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
