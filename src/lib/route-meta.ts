// 路由標題與捲動行為（2026-12-15 全站體驗批次）：
// SPA 換頁原本不更新 document.title（分頁/書籤/歷史紀錄全叫官網標題）、
// 也不捲回頂部（從長頁面點連結會停在新頁中段）。此檔放純邏輯供測試，
// 實際副作用在 components/RouteEffects.tsx。

export const OFFICIAL_TITLE = "FRC Team 7526｜Welcome to Team 官方網站";
const PLATFORM_SUFFIX = "｜FRC 7526 隊務與教學平台";

const EXACT_TITLES: Record<string, string> = {
  "/": OFFICIAL_TITLE,
  "/game": "2026 REBUILT 機器人遊戲｜FRC Team 7526",
  "/legal": "法律文件（使用條款／隱私權政策／免責聲明）｜FRC Team 7526",
  "/account": `登入／註冊${PLATFORM_SUFFIX}`,
  // /login、/register 會立刻轉址到 /account，先給正確標題避免閃現 404 標題。
  "/login": `登入／註冊${PLATFORM_SUFFIX}`,
  "/register": `登入／註冊${PLATFORM_SUFFIX}`,
  "/dashboard": `隊員首頁${PLATFORM_SUFFIX}`,
  "/announcements": `站內公告${PLATFORM_SUFFIX}`,
  "/notifications": `訊息匣${PLATFORM_SUFFIX}`,
  "/learn": `技能主線入口${PLATFORM_SUFFIX}`,
  "/learn/fusion": `繪圖主線（Fusion）${PLATFORM_SUFFIX}`,
  "/learn/machining": `加工主線${PLATFORM_SUFFIX}`,
  "/learn/electrical": `配電與氣動主線${PLATFORM_SUFFIX}`,
  "/learn/competition": `比賽實務主線${PLATFORM_SUFFIX}`,
  "/learn/outreach": `公關行政主線${PLATFORM_SUFFIX}`,
  "/learn/assignments": `課程作業${PLATFORM_SUFFIX}`,
  "/ai": `AI 除錯${PLATFORM_SUFFIX}`,
  // /oj 已移除並轉址 /learn，先給正確標題避免閃現 404 標題。
  "/oj": `技能主線入口${PLATFORM_SUFFIX}`,
  "/attendance": `簽到${PLATFORM_SUFFIX}`,
  "/leaderboard": `排行榜與徽章${PLATFORM_SUFFIX}`,
  "/attendance-report": `出席率報表${PLATFORM_SUFFIX}`,
  "/courses": `教材檔案${PLATFORM_SUFFIX}`,
  "/meetings": `集會${PLATFORM_SUFFIX}`,
  "/whiteboards": `白板${PLATFORM_SUFFIX}`,
  "/brainstorming": `集思廣益${PLATFORM_SUFFIX}`,
  "/assignments": `作業${PLATFORM_SUFFIX}`,
  "/season-tools": `賽季工具組${PLATFORM_SUFFIX}`,
  "/learning-hub": `學習強化（錯題本／程式碼審查／成就證書）${PLATFORM_SUFFIX}`,
  "/admin": `帳號管理${PLATFORM_SUFFIX}`,
  "/admin/tracks": `主線簽核與總覽${PLATFORM_SUFFIX}`,
  "/admin/teaching": `教學管理${PLATFORM_SUFFIX}`,
  "/admin/public-profiles": `公開資料管理${PLATFORM_SUFFIX}`,
  "/admin/site-content": `官網內容管理${PLATFORM_SUFFIX}`,
  "/admin/course-content": `課程內容管理${PLATFORM_SUFFIX}`,
  "/admin/legacy": `傳承與招募${PLATFORM_SUFFIX}`,
};

/** 依 pathname 回傳分頁標題；未知路徑視為 404 頁。 */
export function titleForPath(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const exact = EXACT_TITLES[path];
  if (exact) return exact;
  const trackMatch = path.match(
    /^\/learn\/(fusion|machining|electrical|competition|outreach)\/[^/]+$/,
  );
  if (trackMatch) {
    // 標籤與 track-model 的 TRACK_META.label 一致（test-page-titles 比對防漂移）。
    const trackLabel: Record<string, string> = {
      fusion: "繪圖主線（Fusion）",
      machining: "加工主線",
      electrical: "配電與氣動主線",
      competition: "比賽實務主線",
      outreach: "公關行政主線",
    };
    return `${trackLabel[trackMatch[1]]}課程${PLATFORM_SUFFIX}`;
  }
  if (/^\/certificate\/[^/]+$/.test(path)) return "完成證書｜FRC Team 7526";
  if (/^\/oj\/[^/]+$/.test(path)) return `技能主線入口${PLATFORM_SUFFIX}`;
  if (/^\/learn\/[^/]+$/.test(path)) return `程式主線課程${PLATFORM_SUFFIX}`;
  return `找不到這個頁面${PLATFORM_SUFFIX}`;
}

/**
 * 搜尋引擎索引政策（2026-12-17）：只有官網首頁、遊戲、法律文件是
 * 公開內容（與 robots.txt / sitemap 的白名單一致）；其餘路由不是需
 * 登入（教學/隊務/後台）、轉址（/login、/register、/oj），就是帶
 * token 的證書分享頁（/certificate/:token，本人同意公開給拿到連結的
 * 人看，不代表同意被搜尋引擎索引姓名）。robots.txt 的 Disallow 只擋
 * 爬取、擋不了外部連結造成的 URL 索引，故 SPA 換頁時同步寫入
 * meta robots，渲染型爬蟲讀得到 noindex。未知路徑（404）亦 noindex。
 */
const INDEXABLE_PATHS = new Set(["/", "/game", "/legal"]);

export function robotsForPath(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return INDEXABLE_PATHS.has(path) ? "index,follow" : "noindex,nofollow";
}

/**
 * Canonical / og:url（2026-12-17）：index.html 的靜態 canonical 與
 * og:url 指向官網首頁，SPA shell 在每個路由都送同一份，等於宣告
 * /game、/legal（皆在 sitemap）正規化到首頁，搜尋引擎可能因此不
 * 索引這兩頁。公開白名單回自己的絕對 URL；非公開頁回 null，
 * RouteEffects 移除標籤（noindex 頁不需要 canonical，更不該指向
 * 首頁或把證書 token 寫進 og:url）。
 */
export const SITE_ORIGIN = "https://frc7526.com";

export function canonicalForPath(pathname: string): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (!INDEXABLE_PATHS.has(path)) return null;
  return path === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

/**
 * Description / 社群分享 meta（2026-12-17）：index.html 靜態 shell 的
 * description、og:title/description、twitter:title/description 全站
 * 都是官網首頁版，渲染型爬蟲索引 /game、/legal（皆在 sitemap）時
 * 讀到的摘要與分享標題與頁面內容不符。公開頁回自己的標題/摘要；
 * 非公開頁回官網泛稱預設（與靜態 shell 相同，證書 token/姓名不進
 * 分享 meta），同時確保從 /game 換頁離開後不殘留遊戲摘要。官網首頁
 * 之後仍可由 CMS SEO 覆寫（OfficialSite effect 在資料載入後執行）。
 * 預設值須與 index.html 靜態標籤一致（test-robots-sitemap 比對）。
 */
export interface PageMeta {
  title: string;
  description: string;
  ogDescription: string;
  keywords: string;
}

const OFFICIAL_META: PageMeta = {
  title: OFFICIAL_TITLE,
  description:
    "FRC Team 7526「Welcome to Team」官方網站 — 高雄中學 × 高雄女中聯隊，2018 年成立、2019 年首度參與 FIRST Robotics Competition。認識我們的組別、賽季成績與贊助資訊；隊員教學與隊務平台需登入使用。",
  ogDescription:
    "雄中 × 雄女聯隊的 FIRST Robotics Competition 隊伍。組別介紹、賽季成績、贊助與加入我們。",
  keywords:
    "FRC 7526,FRC Team 7526,Welcome to Team,雄中,雄女,高雄中學,高雄女中,FIRST Robotics Competition,FRC,機器人,機器人競賽,程式教學,Java,WPILib,STEM,高雄",
};

const PUBLIC_PAGE_META: Record<string, PageMeta> = {
  "/game": {
    title: EXACT_TITLES["/game"],
    description:
      "FRC Team 7526 的 2026 REBUILT 機器人試開遊戲，公開、免登入、全年齡：自己組裝與寫程式，開機器人撿 Fuel 球、射進亮起來的 Hub 得分，最後爬上高塔。",
    ogDescription:
      "公開、免登入、全年齡的 2026 REBUILT 機器人試開遊戲：組裝、寫程式、撿球射 Hub、爬高塔。",
    keywords:
      "FRC 7526,2026 REBUILT,機器人遊戲,FIRST Robotics Competition,積木程式,機器人模擬,STEM 遊戲",
  },
  "/legal": {
    title: EXACT_TITLES["/legal"],
    description:
      "FRC Team 7526 官方網站與隊務／教學平台的法律文件：使用條款、隱私權政策與免責聲明。",
    ogDescription:
      "FRC Team 7526 的使用條款、隱私權政策與免責聲明。",
    keywords: "FRC 7526,使用條款,隱私權政策,免責聲明",
  },
};

export function pageMetaForPath(pathname: string): PageMeta {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return PUBLIC_PAGE_META[path] ?? OFFICIAL_META;
}

export type ScrollDecision =
  | { kind: "none" }
  | { kind: "top" }
  | { kind: "restore"; y: number };

/**
 * 換頁捲動決策：
 * - 同頁面只改 hash（官網錨點）→ 不干預，交給瀏覽器錨點跳轉。
 * - 前進/後退（POP）且有存過的位置 → 還原。
 * - 其餘跨頁導覽 → 回頂部。
 */
export function scrollDecision(args: {
  prevPathname: string | null;
  pathname: string;
  hash: string;
  navigationType: "POP" | "PUSH" | "REPLACE";
  savedY: number | null;
}): ScrollDecision {
  if (args.prevPathname === null) return { kind: "none" }; // 首次載入不動
  if (args.prevPathname === args.pathname) return { kind: "none" };
  if (args.hash) return { kind: "none" }; // 帶錨點進新頁，交給錨點定位
  if (args.navigationType === "POP" && args.savedY !== null) {
    return { kind: "restore", y: args.savedY };
  }
  return { kind: "top" };
}

/**
 * 動態頁（課程/OJ 題目）標題：每堂課、每題都要有自己的分頁標題，
 * 否則多分頁/歷史紀錄全叫同一個泛稱（WCAG 2.4.2）。
 * 格式：{課程或題目標題}｜{所屬主線}｜FRC 7526 隊務與教學平台。
 */
export function detailTitle(detail: string, section: string): string {
  const d = detail.trim();
  return d ? `${d}｜${section}${PLATFORM_SUFFIX}` : `${section}${PLATFORM_SUFFIX}`;
}

// 頁面把自己的詳細標題登記在這裡，RouteEffects 套用時優先取登記值。
// 不能讓頁面直接寫 document.title：子元件 effect 先於父層 RouteEffects
// 執行，換課時會被泛稱標題覆蓋回去。
const detailTitles = new Map<string, string>();
export const DETAIL_TITLE_EVENT = "frc:detail-title";

export function setDetailTitle(pathname: string, title: string | null): void {
  if (title) detailTitles.set(pathname, title);
  else detailTitles.delete(pathname);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DETAIL_TITLE_EVENT, { detail: pathname }));
  }
}

export function getDetailTitle(pathname: string): string | null {
  return detailTitles.get(pathname) ?? null;
}
