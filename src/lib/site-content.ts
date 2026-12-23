// 官網內容管理（2026-12-15）：全部公開內容結構化可編輯，版面骨架寫死。
// 雙語欄位 {zh,en}，英文未填 fallback 中文。後端異常時用 DEFAULT 內容，官網不白畫面。
import { apiGet } from "./api";

export interface Bi { zh: string; en: string }
export const bi = (zh: string, en = ""): Bi => ({ zh, en });
/** 雙語呈現：任一語言未填（或只有空白）時 fallback 另一語言，避免空標題/空卡片。
 * 舊資料欄位型別異常時回空字串，不讓官網白畫面。 */
export const pick = (v: Bi | undefined, lang: "zh" | "en"): string => {
  if (!v || typeof v !== "object") return "";
  const zh = typeof v.zh === "string" && v.zh.trim() ? v.zh : "";
  const en = typeof v.en === "string" && v.en.trim() ? v.en : "";
  return lang === "en" ? (en || zh) : (zh || en);
};

/** 呈現用連結防護：只允許站內錨點/路徑與 https、mailto、tel；
 * CMS 舊資料若含 javascript: 等危險協定，一律改用 fallback。 */
export const safeHref = (href: unknown, fallback = "#top"): string => {
  if (typeof href !== "string") return fallback;
  const h = href.trim();
  if (!h) return fallback;
  if (h.startsWith("#") || (h.startsWith("/") && !h.startsWith("//"))) return h;
  if (/^(https:|mailto:|tel:)/i.test(h)) return h;
  return fallback;
};

export interface SiteSectionCfg { id: string; visible: boolean }
/** 細區塊（2026-12-16）：大區塊再拆小單位，可逐區編輯/刪除/加回。
 * 刪除只把區塊移入可用資源區，內容欄位原樣保留，加回即恢復顯示。 */
export interface BlockCfg { id: string; visible: boolean }
export interface ResourceItem {
  id: string; kind: "block" | "section" | "custom";
  /** block/section 的原始 id；custom 為自訂區塊 id */
  refId: string; label: string; removedAt: string;
  /** custom 刪除時整份快照，加回保留刪除前內容；block/section 內容在原欄位，不需快照 */
  snapshot?: CustomSection;
}
export interface BlockDef { id: string; label: string; parent: string; editorTab: string }
export const BLOCK_CATALOG: BlockDef[] = [
  { id: "hero.construction-notice", label: "首頁・建置中提示", parent: "hero", editorTab: "hero" },
  { id: "hero.badge", label: "Hero・小徽章", parent: "hero", editorTab: "hero" },
  { id: "hero.title", label: "Hero・主標題", parent: "hero", editorTab: "hero" },
  { id: "hero.slogan", label: "Hero・口號", parent: "hero", editorTab: "hero" },
  { id: "hero.desc", label: "Hero・簡介", parent: "hero", editorTab: "hero" },
  { id: "hero.buttons", label: "Hero・按鈕列", parent: "hero", editorTab: "hero" },
  { id: "hero.note", label: "Hero・加入提示", parent: "hero", editorTab: "hero" },
  { id: "hero.stats", label: "Hero・統計數字", parent: "hero", editorTab: "hero" },
  { id: "hero.marquee", label: "Hero・跑馬燈", parent: "hero", editorTab: "hero" },
  { id: "game.panel", label: "機器人遊戲・組裝/程式/比賽", parent: "game", editorTab: "sections" },
  { id: "game.note", label: "機器人遊戲・說明文字", parent: "game", editorTab: "sections" },
  { id: "visitor.cards", label: "訪客分流・卡片", parent: "visitor", editorTab: "visitor" },
  { id: "about.cards", label: "關於我們・卡片", parent: "about", editorTab: "about" },
  { id: "about.history", label: "關於我們・歷史沿革", parent: "about", editorTab: "about" },
  { id: "culture.quote", label: "隊伍理念・口號橫幅", parent: "culture", editorTab: "culture" },
  { id: "culture.cards", label: "隊伍理念・卡片", parent: "culture", editorTab: "culture" },
  { id: "teams.groups", label: "組別介紹・組別卡", parent: "teams", editorTab: "teams" },
  { id: "teams.skill", label: "組別介紹・技能樹", parent: "teams", editorTab: "teams" },
  { id: "seasons.timeline", label: "賽季歷程・年份時間軸", parent: "seasons", editorTab: "seasons" },
  { id: "seasons.records", label: "賽季歷程・官方/模擬紀錄", parent: "seasons", editorTab: "seasons" },
  // 「機構演進」區塊已依使用者指示移除（2026-12-18）：不再列入區塊目錄，
  // 既有 robotSteps/robotTitle 資料保留在內容 JSON 中，未刪除。
  { id: "outreach.cards", label: "推廣活動・卡片", parent: "outreach", editorTab: "outreach" },
  { id: "sponsors.ways", label: "贊助我們・支持方式", parent: "sponsors", editorTab: "sponsors" },
  { id: "sponsors.returns", label: "贊助我們・感謝/需求/用途", parent: "sponsors", editorTab: "sponsors" },
  { id: "sponsors.wall", label: "贊助我們・感謝牆", parent: "sponsors", editorTab: "sponsors" },
  { id: "sponsors.cta", label: "贊助我們・邀請橫幅", parent: "sponsors", editorTab: "sponsors" },
  { id: "join.steps", label: "加入我們・加入流程", parent: "join", editorTab: "join" },
  { id: "join.rhythm", label: "加入我們・培訓節奏", parent: "join", editorTab: "join" },
  { id: "join.links", label: "加入我們・聯絡按鈕", parent: "join", editorTab: "join" },
  { id: "faq.list", label: "常見問題・問答列表", parent: "faq", editorTab: "faq" },
  { id: "faq.cta", label: "常見問題・下方聯絡", parent: "faq", editorTab: "faq" },
  { id: "media.links", label: "媒體紀錄・連結卡片", parent: "media", editorTab: "media" },
  { id: "platform.tags", label: "隊員平台・主線標籤", parent: "platform", editorTab: "platform" },
  { id: "platform.actions", label: "隊員平台・登入按鈕", parent: "platform", editorTab: "platform" },
  { id: "news.list", label: "最新消息・消息列表", parent: "news", editorTab: "news" },
  { id: "photos.list", label: "照片牆・照片列表", parent: "photos", editorTab: "photos" },
];
export const blockLabel = (id: string) =>
  BLOCK_CATALOG.find((b) => b.id === id)?.label || id;
/** 刪除細區塊：移出 blocks、進可用資源區；內容欄位不動。 */
export function deleteBlock(c: SiteContent, blockId: string, now = new Date().toISOString()): SiteContent {
  if (!c.blocks.some((b) => b.id === blockId)) return c;
  return { ...c, blocks: c.blocks.filter((b) => b.id !== blockId),
    resourceBin: [...c.resourceBin, { id: `r-${blockId}-${now}`, kind: "block" as const,
      refId: blockId, label: blockLabel(blockId), removedAt: now }] };
}
/** 刪除大區塊：移出 sections、進可用資源區；內容欄位不動。 */
export function deleteSection(c: SiteContent, sectionId: string, now = new Date().toISOString()): SiteContent {
  if (!c.sections.some((s) => s.id === sectionId)) return c;
  return { ...c, sections: c.sections.filter((s) => s.id !== sectionId),
    resourceBin: [...c.resourceBin, { id: `r-sec-${sectionId}-${now}`, kind: "section" as const,
      refId: sectionId, label: SECTION_LABELS[sectionId] || sectionId, removedAt: now }] };
}
/** 刪除自訂區塊：整份快照進可用資源區，加回保留刪除前內容。 */
export function deleteCustomSection(c: SiteContent, customId: string, now = new Date().toISOString()): SiteContent {
  const target = c.customSections.find((x) => x.id === customId);
  if (!target) return c;
  return { ...c, customSections: c.customSections.filter((x) => x.id !== customId),
    resourceBin: [...c.resourceBin, { id: `r-custom-${customId}-${now}`, kind: "custom" as const,
      refId: customId, label: target.title?.zh || "自訂區塊", removedAt: now,
      snapshot: JSON.parse(JSON.stringify(target)) as CustomSection }] };
}
/** 從可用資源區加回。position="original" 回到目錄原順序位置；"end" 加到最後再自行排序。 */
export function restoreResource(c: SiteContent, itemId: string, position: "original" | "end" = "original"): SiteContent {
  const item = c.resourceBin.find((x) => x.id === itemId);
  if (!item) return c;
  const bin = c.resourceBin.filter((x) => x.id !== itemId);
  if (item.kind === "block") {
    if (c.blocks.some((b) => b.id === item.refId)) return { ...c, resourceBin: bin };
    const blocks = [...c.blocks];
    if (position === "end") blocks.push({ id: item.refId, visible: true });
    else {
      const order = BLOCK_CATALOG.map((b) => b.id);
      const at = blocks.findIndex((b) => order.indexOf(b.id) > order.indexOf(item.refId));
      blocks.splice(at < 0 ? blocks.length : at, 0, { id: item.refId, visible: true });
    }
    return { ...c, blocks, resourceBin: bin };
  }
  if (item.kind === "section") {
    if (c.sections.some((s) => s.id === item.refId)) return { ...c, resourceBin: bin };
    const sections = [...c.sections];
    if (position === "end") sections.push({ id: item.refId, visible: true });
    else {
      const order = DEFAULT_SECTION_ORDER;
      const at = sections.findIndex((s) => order.indexOf(s.id) > order.indexOf(item.refId));
      sections.splice(at < 0 ? sections.length : at, 0, { id: item.refId, visible: true });
    }
    return { ...c, sections, resourceBin: bin };
  }
  const snap = item.snapshot;
  if (!snap || c.customSections.some((x) => x.id === snap.id)) return { ...c, resourceBin: bin };
  return { ...c, customSections: [...c.customSections, snap], resourceBin: bin };
}
export const DEFAULT_SECTION_ORDER = ["hero", "game", "visitor", "about", "culture", "teams", "seasons",
  "outreach", "season-calendar", "sponsors", "members", "join", "faq", "media", "platform", "news", "photos"];
export interface NewsItem { id: string; title: Bi; body: Bi; photoData: string | null; pinned: boolean; date: string }
export interface SeasonItem { year: string; title: Bi; events: string[]; desc: Bi }
export interface SponsorItem { name: string; logoData: string | null }
export interface FaqItem { q: Bi; a: Bi }
export interface GroupItem { title: Bi; desc: Bi; work: Bi; skills: Bi[]; fit: Bi }
export interface HistoryItem { year: string; text: Bi }
export interface CardItem { tag: Bi; title: Bi; desc: Bi }
export interface MediaLink { title: string; url: string; desc: Bi }
/** 通用清單項目（卡片/步驟/條列）：依清單種類使用 tag/title/desc/href/points。 */
export interface ListItem { tag: Bi; title: Bi; desc: Bi; href: string; points: Bi[] }
export interface NavItem { href: string; label: Bi }
export interface CustomSection {
  id: string; type: "text" | "image-text" | "cards" | "faq" | "buttons";
  title: Bi; body: Bi; photoData: string | null;
  cards: CardItem[]; faqs: FaqItem[];
  buttons: { label: Bi; href: string }[];
}

export interface SiteStyle {
  accent: string;          // 預設色票 key
  heroDark: boolean;       // 深色科技風 Hero
  titleScale: number;      // 0.8–1.4
  fontScale: number;       // 0.9–1.15
  radius: number;          // px 0–32（卡片圓角）
  spacing: number;         // 0.8–1.3 區塊間距倍率
  cardStyle: "plain" | "border" | "glow" | "glass";
  bgIntensity: number;     // 0–1 背景效果強度
}
export interface SiteAnimation {
  effect: "fade" | "slide" | "glow" | "float" | "none";
  speed: number;           // 0.5–2（越大越快）
  intensity: number;       // 0–1
  trigger: "scroll" | "load";
}
export interface SiteCountdown {
  enabled: boolean;
  /** 目標時刻 ISO（含 +08:00，Asia/Taipei）；null=未設定，不編造日期 */
  targetAt: string | null;
  title: Bi; desc: Bi; expiredTitle: Bi; expiredDesc: Bi;
}
export interface SiteContent {
  version: number;
  countdown: SiteCountdown;
  theme: { accent: string };
  style: SiteStyle;
  animation: SiteAnimation;
  sections: SiteSectionCfg[];
  blocks: BlockCfg[];
  resourceBin: ResourceItem[];
  hero: {
    badge: Bi; title1: string; title2: string; slogan: string; desc: Bi;
    imageData: string | null;
    buttons: { label: Bi; href: string }[];
  };
  /** auto="activeMembers"：目前在隊成員數，系統自動計算、不可手填（幹部在公開個人資料管理設定在隊狀態）。 */
  stats: { value: number; suffix: Bi; label: Bi; auto?: "activeMembers" }[];
  /** 後端即時計算的在隊人數（公開 API 只回數字）；null=後端異常，前端顯示「—」。 */
  activeMemberCount?: number | null;
  texts: Record<string, Bi>;
  /** 導覽列（標籤雙語、連結可改；順序可調） */
  nav: NavItem[];
  /** 各區塊卡片/步驟/條列清單（見 LIST_FIELDS） */
  lists: Record<string, ListItem[]>;
  history: HistoryItem[];
  groups: GroupItem[];
  seasons: SeasonItem[];
  outreach: CardItem[];
  sponsors: SponsorItem[];
  faqs: FaqItem[];
  news: NewsItem[];
  photos: { photoData: string; caption: Bi }[];
  mediaLinks: MediaLink[];
  contact: { email: string; instagram: string; facebook: string };
  seo: { title: string; description: string; ogTitle: string; ogDescription: string; imageData: string | null };
  logoData: string | null;
  customSections: CustomSection[];
}

export interface StyleTemplate {
  id: string; name: string; desc: string; swatches: [string, string, string];
  style: SiteStyle; animation: SiteAnimation;
}
/** 一鍵造型模板（2026-12-15）：套用到草稿後仍可微調個別項目。 */
export const STYLE_TEMPLATES: StyleTemplate[] = [
  { id: "deep-blue-tech", name: "深藍科技", desc: "深色 Hero＋發光卡片，科技感十足",
    swatches: ["#38bdf8", "#2563eb", "#0f172a"],
    style: { accent: "deep-blue", heroDark: true, titleScale: 1.1, fontScale: 1, radius: 16, spacing: 1, cardStyle: "glow", bgIntensity: 0.8 },
    animation: { effect: "glow", speed: 1, intensity: 0.8, trigger: "scroll" } },
  { id: "emerald-vitality", name: "翠綠活力", desc: "清新綠意＋玻璃卡片，青春有朝氣",
    swatches: ["#34d399", "#059669", "#ecfdf5"],
    style: { accent: "emerald", heroDark: false, titleScale: 1, fontScale: 1, radius: 24, spacing: 1.05, cardStyle: "glass", bgIntensity: 0.6 },
    animation: { effect: "float", speed: 0.9, intensity: 0.6, trigger: "scroll" } },
  { id: "violet-esports", name: "紫色電競", desc: "霓虹紫＋強發光，電競賽場氛圍",
    swatches: ["#c084fc", "#9333ea", "#1e1b4b"],
    style: { accent: "violet-esports", heroDark: true, titleScale: 1.15, fontScale: 1, radius: 12, spacing: 0.95, cardStyle: "glow", bgIntensity: 0.9 },
    animation: { effect: "glow", speed: 1.3, intensity: 1, trigger: "load" } },
  { id: "orange-campus", name: "暖橙校園", desc: "溫暖橙色＋大圓角，親切校園風",
    swatches: ["#fdba74", "#ea580c", "#fff7ed"],
    style: { accent: "orange-campus", heroDark: false, titleScale: 1, fontScale: 1.02, radius: 28, spacing: 1.1, cardStyle: "border", bgIntensity: 0.5 },
    animation: { effect: "fade", speed: 0.9, intensity: 0.5, trigger: "scroll" } },
  { id: "mono-minimal", name: "黑白極簡", desc: "黑白灰階＋小圓角，乾淨俐落",
    swatches: ["#e5e7eb", "#374151", "#111827"],
    style: { accent: "mono", heroDark: true, titleScale: 1.05, fontScale: 1, radius: 8, spacing: 1.1, cardStyle: "plain", bgIntensity: 0.15 },
    animation: { effect: "fade", speed: 0.7, intensity: 0.3, trigger: "scroll" } },
  { id: "red-black-race", name: "紅黑競賽", desc: "紅黑對比＋滑入動畫，競速張力",
    swatches: ["#f87171", "#dc2626", "#0a0a0a"],
    style: { accent: "red-black", heroDark: true, titleScale: 1.15, fontScale: 1, radius: 10, spacing: 0.95, cardStyle: "glow", bgIntensity: 0.85 },
    animation: { effect: "slide", speed: 1.4, intensity: 0.9, trigger: "load" } },
  { id: "ocean-blue", name: "海洋藍", desc: "深海藍綠＋浮動動畫，沉穩流動",
    swatches: ["#22d3ee", "#0369a1", "#082f49"],
    style: { accent: "ocean", heroDark: true, titleScale: 1.05, fontScale: 1, radius: 24, spacing: 1.05, cardStyle: "glass", bgIntensity: 0.7 },
    animation: { effect: "float", speed: 0.8, intensity: 0.7, trigger: "scroll" } },
  { id: "sakura-pink", name: "櫻花粉", desc: "柔和粉色＋超大圓角，溫柔可愛",
    swatches: ["#f9a8d4", "#ec4899", "#fdf2f8"],
    style: { accent: "sakura", heroDark: false, titleScale: 1, fontScale: 1.02, radius: 32, spacing: 1.1, cardStyle: "glass", bgIntensity: 0.55 },
    animation: { effect: "float", speed: 0.7, intensity: 0.5, trigger: "scroll" } },
  { id: "blue-violet-classic", name: "藍紫經典", desc: "7526 經典藍紫，均衡大方",
    swatches: ["#60a5fa", "#7c3aed", "#1e3a8a"],
    style: { accent: "blue-violet", heroDark: false, titleScale: 1, fontScale: 1, radius: 24, spacing: 1, cardStyle: "border", bgIntensity: 0.6 },
    animation: { effect: "fade", speed: 1, intensity: 0.6, trigger: "scroll" } },
  { id: "sky-bright", name: "天空晴朗", desc: "明亮天空藍，開闊清爽",
    swatches: ["#7dd3fc", "#0284c7", "#f0f9ff"],
    style: { accent: "sky", heroDark: false, titleScale: 1.05, fontScale: 1, radius: 20, spacing: 1.05, cardStyle: "border", bgIntensity: 0.65 },
    animation: { effect: "slide", speed: 1, intensity: 0.6, trigger: "scroll" } },
  { id: "rose-stage", name: "玫瑰舞台", desc: "玫瑰紅紫，舞台焦點感",
    swatches: ["#fb7185", "#e11d48", "#4c0519"],
    style: { accent: "rose", heroDark: true, titleScale: 1.1, fontScale: 1, radius: 18, spacing: 1, cardStyle: "glow", bgIntensity: 0.75 },
    animation: { effect: "glow", speed: 1.1, intensity: 0.8, trigger: "scroll" } },
  { id: "amber-sunset", name: "琥珀夕陽", desc: "金黃琥珀，溫暖夕陽色調",
    swatches: ["#fbbf24", "#d97706", "#451a03"],
    style: { accent: "amber", heroDark: false, titleScale: 1, fontScale: 1, radius: 22, spacing: 1.05, cardStyle: "glass", bgIntensity: 0.6 },
    animation: { effect: "fade", speed: 0.85, intensity: 0.55, trigger: "scroll" } },
];

export const SECTION_LABELS: Record<string, string> = {
  hero: "主視覺 Hero", game: "機器人試開遊戲", visitor: "訪客分流卡", about: "關於我們", culture: "隊伍理念",
  teams: "組別介紹", seasons: "賽季歷程", outreach: "推廣活動", "season-calendar": "2027 展望/倒數",
  sponsors: "贊助我們", members: "隊員與指導老師", join: "加入我們", faq: "常見問題",
  media: "媒體紀錄", platform: "隊員平台入口", news: "最新消息", photos: "照片牆",
};

export const TEXT_FIELDS: { key: string; label: string; group: string }[] = [
  { key: "brandSub", label: "頁首品牌副標", group: "頁首與導覽" },
  { key: "skipToContent", label: "跳到主要內容（無障礙）", group: "頁首與導覽" },
  { key: "memberLogin", label: "隊員登入按鈕", group: "頁首與導覽" },
  { key: "registerApply", label: "註冊申請按鈕", group: "頁首與導覽" },
  { key: "enterPlatform", label: "進入隊員平台按鈕", group: "頁首與導覽" },
  { key: "viewStatus", label: "查看申請狀態按鈕", group: "頁首與導覽" },
  { key: "heroHudLeft", label: "Hero 左上裝飾字", group: "主視覺 Hero" },
  { key: "heroHudRight", label: "Hero 右上裝飾字", group: "主視覺 Hero" },
  { key: "heroWatermark", label: "Hero 背景大字", group: "主視覺 Hero" },
  { key: "heroMarquee", label: "Hero 下方跑馬燈文字", group: "主視覺 Hero" },
  { key: "constructionNotice", label: "首頁建置中提示（清空可隱藏）", group: "主視覺 Hero" },
  { key: "heroIgLabel", label: "Hero Instagram 按鈕文字", group: "主視覺 Hero" },
  { key: "eyebrowVisitor", label: "訪客分流小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowAbout", label: "關於我們小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowCulture", label: "隊伍理念小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowTeams", label: "組別介紹小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowSkill", label: "技能樹小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowSeasons", label: "賽季歷程小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowCountdown", label: "2027 展望小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowOutreach", label: "推廣活動小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowSponsors", label: "贊助我們小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowMembers", label: "隊員與老師小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowJoin", label: "加入我們小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowFaq", label: "FAQ 小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowMedia", label: "媒體紀錄小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowNews", label: "最新消息小標籤", group: "各區塊小標籤與背景字" },
  { key: "eyebrowPhotos", label: "照片牆小標籤", group: "各區塊小標籤與背景字" },
  { key: "platformEyebrow", label: "隊員平台小標籤", group: "各區塊小標籤與背景字" },
  { key: "watermarkAbout", label: "關於我們背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkCulture", label: "隊伍理念背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkTeams", label: "組別介紹背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkSeasons", label: "賽季歷程背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkOutreach", label: "推廣活動背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkSponsor", label: "贊助我們背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkMembers", label: "隊員與老師背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkJoin", label: "加入我們背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkFaq", label: "FAQ 背景大字", group: "各區塊小標籤與背景字" },
  { key: "watermarkMedia", label: "媒體紀錄背景大字", group: "各區塊小標籤與背景字" },
  { key: "visitorTitle", label: "訪客分流標題", group: "訪客分流" },
  { key: "visitorDesc", label: "訪客分流說明", group: "訪客分流" },
  { key: "visitorGoLabel", label: "訪客卡片前往文字", group: "訪客分流" },
  { key: "aboutTitle", label: "關於我們標題", group: "關於我們" },
  { key: "aboutDesc", label: "關於我們內文", group: "關於我們" },
  { key: "historyTitle", label: "歷史沿革標題", group: "關於我們" },
  { key: "cultureTitle", label: "隊伍理念標題", group: "隊伍理念" },
  { key: "cultureDesc", label: "隊伍理念內文", group: "隊伍理念" },
  { key: "teamsTitle", label: "組別區標題", group: "組別介紹" },
  { key: "teamsDesc", label: "組別區說明", group: "組別介紹" },
  { key: "workLabel", label: "組別卡片「工作內容」標籤", group: "組別介紹" },
  { key: "skillsLabel", label: "組別卡片「會學到的技能」標籤", group: "組別介紹" },
  { key: "fitLabel", label: "組別卡片「適合對象」標籤", group: "組別介紹" },
  { key: "skillTitle", label: "技能樹標題", group: "技能樹" },
  { key: "skillDesc", label: "技能樹說明", group: "技能樹" },
  { key: "seasonsTitle", label: "賽季區標題", group: "賽季歷程與成績" },
  { key: "seasonsDesc", label: "賽季區說明", group: "賽季歷程與成績" },
  { key: "recordOfficialTitle", label: "官方紀錄標題", group: "賽季歷程與成績" },
  { key: "recordSimTitle", label: "模擬賽紀錄標題", group: "賽季歷程與成績" },
  { key: "recordSimNote", label: "模擬賽紀錄說明", group: "賽季歷程與成績" },
  { key: "verifyLabel", label: "查證連結標籤", group: "賽季歷程與成績" },
  { key: "verifyTbaLabel", label: "查證連結 TBA 文字", group: "賽季歷程與成績" },
  { key: "verifyFirstLabel", label: "查證連結 FIRST 文字", group: "賽季歷程與成績" },
  { key: "robotTitle", label: "機構演進標題", group: "賽季歷程與成績" },
  { key: "robotDesc", label: "機構演進說明", group: "賽季歷程與成績" },
  { key: "countdownTitle", label: "2027 展望標題", group: "2027 展望與倒數" },
  { key: "countdownDesc", label: "2027 展望說明", group: "2027 展望與倒數" },
  { key: "countdownNextLabel", label: "倒數目標標籤", group: "2027 展望與倒數" },
  { key: "countdownTargetPrefix", label: "倒數目標日期前綴", group: "2027 展望與倒數" },
  { key: "countdownEmptyTitle", label: "無日期時標題", group: "2027 展望與倒數" },
  { key: "countdownEmptyDesc", label: "無日期時說明", group: "2027 展望與倒數" },
  { key: "unitDays", label: "倒數單位：天", group: "2027 展望與倒數" },
  { key: "unitHours", label: "倒數單位：小時", group: "2027 展望與倒數" },
  { key: "unitMinutes", label: "倒數單位：分鐘", group: "2027 展望與倒數" },
  { key: "unitSeconds", label: "倒數單位：秒", group: "2027 展望與倒數" },
  { key: "outreachTitle", label: "推廣區標題", group: "推廣活動" },
  { key: "outreachDesc", label: "推廣區說明", group: "推廣活動" },
  { key: "sponsorTitle", label: "贊助區標題", group: "贊助我們" },
  { key: "sponsorDesc", label: "贊助區說明", group: "贊助我們" },
  { key: "sponsorReturnTitle", label: "我們的感謝標題", group: "贊助我們" },
  { key: "sponsorTierNote", label: "贊助說明備註", group: "贊助我們" },
  { key: "sponsorNeedsTitle", label: "物資需求清單標題", group: "贊助我們" },
  { key: "sponsorUseTitle", label: "經費用途標題", group: "贊助我們" },
  { key: "sponsorCtaTitle", label: "贊助邀請標題", group: "贊助我們" },
  { key: "sponsorCtaDesc", label: "贊助邀請說明", group: "贊助我們" },
  { key: "sponsorCtaBtn", label: "贊助 IG 按鈕文字", group: "贊助我們" },
  { key: "sponsorFbBtn", label: "贊助 FB 按鈕文字", group: "贊助我們" },
  { key: "sponsorWallTitle", label: "感謝牆標題", group: "贊助我們" },
  { key: "sponsorWallNote", label: "感謝牆說明", group: "贊助我們" },
  { key: "membersTitle", label: "隊員與老師標題", group: "隊員與指導老師" },
  { key: "membersDesc", label: "隊員與老師說明", group: "隊員與指導老師" },
  { key: "mentorsHeading", label: "指導老師小標題", group: "隊員與指導老師" },
  { key: "membersHeading", label: "隊員小標題", group: "隊員與指導老師" },
  { key: "membersEmpty", label: "尚無公開隊員時文字", group: "隊員與指導老師" },
  { key: "memberExpand", label: "卡片展開文字", group: "隊員與指導老師" },
  { key: "memberCollapse", label: "卡片收合文字", group: "隊員與指導老師" },
  { key: "memberAllYears", label: "全部屆次篩選文字", group: "隊員與指導老師" },
  { key: "memberUnfilled", label: "未填屆次文字", group: "隊員與指導老師" },
  { key: "memberFilterLabel", label: "屆次篩選標籤（無障礙）", group: "隊員與指導老師" },
  { key: "cohortFormat", label: "屆次顯示格式（{year} 為入學年份）", group: "隊員與指導老師" },
  { key: "groupLabel1", label: "隊員卡組別標籤：程式配電", group: "隊員與指導老師" },
  { key: "groupLabel2", label: "隊員卡組別標籤：加工繪圖", group: "隊員與指導老師" },
  { key: "groupLabel3", label: "隊員卡組別標籤：公關行政", group: "隊員與指導老師" },
  { key: "joinTitle", label: "加入我們標題", group: "加入我們" },
  { key: "joinDesc", label: "招募狀態與說明", group: "加入我們" },
  { key: "joinRhythmTitle", label: "學期培訓節奏標題", group: "加入我們" },
  { key: "joinIgLabel", label: "加入區 IG 連結文字", group: "加入我們" },
  { key: "joinFbLabel", label: "加入區 FB 連結文字", group: "加入我們" },
  { key: "faqTitle", label: "FAQ 標題", group: "常見問題" },
  { key: "mediaTitle", label: "媒體區標題", group: "媒體紀錄" },
  { key: "mediaDesc", label: "媒體區說明", group: "媒體紀錄" },
  { key: "platformTitle", label: "隊員平台標題", group: "隊員平台入口" },
  { key: "platformDesc", label: "隊員平台說明", group: "隊員平台入口" },
  { key: "platformHud", label: "隊員平台裝飾字", group: "隊員平台入口" },
  { key: "platformNote", label: "隊員平台備註", group: "隊員平台入口" },
  { key: "newsTitle", label: "最新消息標題", group: "最新消息與照片牆" },
  { key: "photosTitle", label: "照片牆標題", group: "最新消息與照片牆" },
  { key: "footerBrandTitle", label: "頁尾品牌主標", group: "頁尾" },
  { key: "footerBrandSub", label: "頁尾品牌副標", group: "頁尾" },
  { key: "gameVideoUrl", label: "機器人遊戲・玩法影片連結（mp4 網址，換影片改這裡）", group: "機器人遊戲" },
  { key: "gameVideoPoster", label: "機器人遊戲・影片海報圖連結", group: "機器人遊戲" },
  { key: "gameVideoSubtitle", label: "機器人遊戲・字幕檔連結（WebVTT .vtt，可留空）", group: "機器人遊戲" },
  { key: "footerDesc", label: "頁尾介紹", group: "頁尾" },
  { key: "footerNav", label: "頁尾網站導覽標題", group: "頁尾" },
  { key: "footerContact", label: "頁尾聯絡我們標題", group: "頁尾" },
  { key: "footerIgLabel", label: "頁尾 IG 連結文字", group: "頁尾" },
  { key: "footerFbLabel", label: "頁尾 FB 連結文字", group: "頁尾" },
  { key: "footerTbaLabel", label: "頁尾 TBA 連結文字", group: "頁尾" },
  { key: "footerFirstLabel", label: "頁尾 FIRST 連結文字", group: "頁尾" },
  { key: "privacy", label: "隱私權政策連結文字", group: "頁尾" },
  { key: "footerCopyright", label: "頁尾版權文字（年份自動）", group: "頁尾" },
  { key: "footerNote", label: "頁尾備註", group: "頁尾" },
];

export interface ListFieldCfg {
  key: string; label: string; group: string;
  tag?: string; title?: string; desc?: string; href?: boolean; points?: string;
}
export const LIST_FIELDS: ListFieldCfg[] = [
  { key: "visitorCards", label: "訪客分流卡片", group: "訪客分流", title: "卡片標題", desc: "卡片說明", href: true },
  { key: "aboutCards", label: "關於我們卡片", group: "關於我們", title: "卡片標題", desc: "卡片內文" },
  { key: "cultureCards", label: "隊伍理念卡片", group: "隊伍理念", title: "卡片標題", desc: "卡片內文" },
  { key: "skillStages", label: "技能樹階段", group: "技能樹", tag: "階段標籤（如 LV.1）", title: "階段標題", points: "階段要點（一行一項）" },
  { key: "recordOfficial", label: "FIRST 官方紀錄條列", group: "賽季歷程與成績", title: "紀錄文字" },
  { key: "recordSim", label: "模擬賽紀錄條列", group: "賽季歷程與成績", title: "紀錄文字" },
  { key: "robotSteps", label: "機構演進節點", group: "賽季歷程與成績", tag: "年份", desc: "節點說明" },
  { key: "sponsorWays", label: "贊助支持方式卡片", group: "贊助我們", title: "卡片標題", desc: "卡片說明", points: "卡片要點（一行一項）" },
  { key: "sponsorReturns", label: "我們的感謝條列", group: "贊助我們", title: "條列文字" },
  { key: "sponsorNeeds", label: "物資需求清單（點開看詳細品項）", group: "贊助我們", title: "需求分類", desc: "分類說明", points: "詳細品項（一行一項，含規格與用途）" },
  { key: "sponsorUses", label: "經費用途清單", group: "贊助我們", title: "用途項目" },
  { key: "joinSteps", label: "加入流程步驟", group: "加入我們", tag: "步驟編號", title: "步驟標題", desc: "步驟說明" },
  { key: "joinRhythm", label: "培訓節奏卡片", group: "加入我們", title: "卡片標題", desc: "卡片說明" },
  { key: "platformTags", label: "隊員平台標籤", group: "隊員平台入口", title: "標籤文字" },
];

export const DEFAULT_SITE_CONTENT: SiteContent = {
  version: 1,
  countdown: {
    enabled: true, targetAt: null,
    title: bi("2027 展望", "2027 Outlook"),
    desc: bi("2027 年只打南科模擬賽，時間拿來把教學系統和傳承做好。日期確定後公布在這裡。", "In 2027 we'll only play the STSP simulation event and spend the time improving our teaching system. Dates will be posted here once confirmed."),
    expiredTitle: bi("時間到了！", "The time has come!"),
    expiredDesc: bi("倒數結束了，最新消息看社群。", "The countdown has ended. Check our social channels for updates."),
  },
  activeMemberCount: null,
  theme: { accent: "blue-violet" },
  style: { accent: "blue-violet", heroDark: false, titleScale: 1, fontScale: 1, radius: 24, spacing: 1, cardStyle: "border", bgIntensity: 0.6 },
  animation: { effect: "fade", speed: 1, intensity: 0.6, trigger: "scroll" },
  sections: DEFAULT_SECTION_ORDER.map((id) => ({ id, visible: true })),
  blocks: BLOCK_CATALOG.map((b) => ({ id: b.id, visible: true })),
  resourceBin: [],
  hero: {
    badge: bi("高雄中學 × 高雄女中 聯隊", "Kaohsiung Senior High × Kaohsiung Girls' Senior High"),
    title1: "Welcome to Team", title2: "FRC Team 7526",
    slogan: "WTT, Welcome to the team. A team makes the world of STEM!",
    desc: bi("雄中、雄女學生合組的 FRC 隊伍。每年賽季公布題目後，我們用六週設計、加工、配電、寫程式，做出一台能上賽場的機器人。",
      "An FRC team from Kaohsiung Senior High and Kaohsiung Girls' Senior High. Each season we get six weeks to design, build, wire, and program a robot, then take it to competition."),
    imageData: null,
    buttons: [
      { label: bi("加入我們", "Join Us"), href: "#join" },
      { label: bi("認識 7526", "Meet 7526"), href: "#about" },
      { label: bi("贊助我們", "Sponsor Us"), href: "#sponsors" },
    ],
  },
  stats: [
    { value: 2018, suffix: bi(""), label: bi("隊伍成立", "Founded") },
    { value: 2019, suffix: bi(""), label: bi("FIRST Rookie Year", "FIRST Rookie Year") },
    { value: 5, suffix: bi(" 賽季"), label: bi("官方賽參賽賽季", "Official seasons played") },
    { value: 0, suffix: bi(" 人"), label: bi("目前在隊成員", "Active members"), auto: "activeMembers" },
  ],
  texts: {
    aboutTitle: bi("關於我們", "About Us"),
    aboutDesc: bi("7526 是雄中與雄女合組的隊伍，2018 年成立，2019 年第一次參加 FRC。",
      "FRC 7526 \"Welcome to Team\" brings together students from Kaohsiung Senior High School and Kaohsiung Girls' Senior High School. Founded in 2018, the team entered the FIRST Robotics Competition as a rookie in 2019."),
    cultureTitle: bi("隊伍理念與文化", "Our Culture & Values"),
    cultureDesc: bi("隊名就是字面意思：歡迎加入。哪間學校、有沒有基礎都沒關係，肯花時間學就好。",
      "\"Welcome to Team\" means what it says: welcome. Any school, any starting point — you just have to be willing to learn."),
    teamsTitle: bi("三個組別", "Our Three Groups"),
    teamsDesc: bi("隊伍分三組。機器人程式用 Java，教學平台的課程就照組別分。",
      "Three groups. The robot runs Java, and the learning platform courses follow the groups."),
    seasonsTitle: bi("歷年賽季", "Past Seasons"),
    seasonsDesc: bi("點年份看該年成績。官方賽和模擬賽分開標示，附查證連結。",
      "Pick a year. Official events and simulation events are labelled separately, with links to verify."),
    outreachTitle: bi("推廣活動", "Outreach"),
    outreachDesc: bi("比賽之外，我們也會去校外辦推廣活動。",
      "Outside competition, we run outreach events off campus."),
    sponsorTitle: bi("贊助我們", "Sponsor Us"),
    sponsorDesc: bi("參賽要花錢：報名費、材料、加工、交通。以下是您可以幫忙的方式。",
      "Competing costs money: entry fees, materials, machining, travel. Here is how you can help."),
    sponsorWallTitle: bi("感謝支持我們的夥伴", "Our Supporters"),
    sponsorWallNote: bi("謝謝幫過 7526 的每一位夥伴。",
      "Thank you to everyone who has helped 7526."),
    joinTitle: bi("加入我們", "Join Us"),
    joinDesc: bi("高中生都可以問，跨校也行。目前沒有說明會，直接私訊最快。",
      "Any high-school student can ask, including from other schools. No info session for now — just message us."),
    faqTitle: bi("常見問題", "FAQ"),
    mediaTitle: bi("社群與紀錄", "Social & Records"),
    mediaDesc: bi("日常和比賽紀錄在這些地方，成績也可以查證。",
      "Team updates and results you can verify."),
    gameVideoUrl: bi("/videos/robot-game-intro.mp4"),
    gameVideoPoster: bi("/videos/robot-game-intro-poster.jpg"),
    gameVideoSubtitle: bi(""),
    footerDesc: bi("雄中 × 雄女聯隊，2018 年成立，2019 年第一次參加 FRC。",
      "A joint team of Kaohsiung Senior High and Kaohsiung Girls' Senior High, founded in 2018, competing in FRC since 2019."),
    footerNote: bi("隊伍官方網站。隊員平台要登入，新帳號要加入金鑰。",
      "Official team site. The member platform needs sign-in; new accounts need a join key."),
    platformTitle: bi("隊員平台", "Member Platform"),
    platformDesc: bi("課程和隊務管理都在隊員平台，只有隊員能登入。新帳號要加入金鑰。",
      "Courses and team management live in the member platform, members only. New accounts need a join key."),
    newsTitle: bi("最新消息", "Latest News"),
    photosTitle: bi("照片牆", "Photo Wall"),
    historyTitle: bi("歷史沿革", "Our History"),
    workLabel: bi("工作內容", "What we do"),
    skillsLabel: bi("會學到的技能", "Skills you will learn"),
    fitLabel: bi("適合對象", "Who it suits"),
    skillTitle: bi("新人怎麼學", "How New Members Learn"),
    skillDesc: bi("教學平台有六條課程主線，學長姐也會帶練。新人照三個階段慢慢學。", "Six course tracks on the learning platform, plus senior members teaching in person. New members work through three stages."),
    recordOfficialTitle: bi("FIRST 官方紀錄", "Official FIRST Record"),
    recordSimTitle: bi("模擬賽／off-season 隊伍紀錄", "Simulation / Off-Season Team Records"),
    recordSimNote: bi("下面是模擬賽和 off-season 的成績，是隊伍紀錄，並非 FIRST 官方獎項。", "Below are simulation and off-season results. They are team records, not official FIRST awards."),
    verifyLabel: bi("查證連結", "Verify our record"),
    robotTitle: bi("機構演進（整理中）", "Mechanism Evolution (in progress)"),
    robotDesc: bi("歷年機構還在整理，先放確認過的。沒確認的不亂寫。", "Still compiling this. Only confirmed entries are listed; nothing guessed."),
    sponsorReturnTitle: bi("我們的感謝", "Our Gratitude"),
    sponsorTierNote: bi("金額大小、形式都沒關係，我們一樣感謝。想多了解就聯繫我們。", "Any amount, any form — we're equally grateful. Contact us to learn more."),
    sponsorNeedsTitle: bi("物資需求清單", "Material Needs"),
    sponsorUseTitle: bi("經費用途", "How Funds Are Used"),
    sponsorCtaTitle: bi("想贊助 7526？", "Sponsor 7526"),
    sponsorCtaDesc: bi("寫信到 frc7526@gmail.com，或用 IG、FB 私訊我們。", "Email frc7526@gmail.com, or message us on Instagram or Facebook."),
    sponsorCtaBtn: bi("@kskgfrc_7526 私訊聯繫", "Message @kskgfrc_7526"),
    joinRhythmTitle: bi("訓練怎麼安排", "Training Schedule"),
    visitorTitle: bi("先看哪裡？", "Where to Start"),
    visitorDesc: bi("第一次來？照你的身分選一個。", "First time here? Pick what fits you."),
    skipToContent: bi("跳到主要內容", "Skip to content"),
    platformEyebrow: bi("Member Platform", ""),
    enterPlatform: bi("進入隊員平台", "Enter Member Platform"),
    viewStatus: bi("查看申請狀態", "View Application Status"),
    memberLogin: bi("隊員登入", "Member Login"),
    registerApply: bi("註冊申請", "Apply to Register"),
    platformNote: bi("未登入無法進入教學、判題與隊務功能", "Learning, judge, and team features require sign-in"),
    footerNav: bi("網站導覽", "Site Map"),
    footerContact: bi("聯絡我們", "Contact"),
    privacy: bi("隱私權政策", "Privacy Policy"),
    brandSub: bi("Welcome to Team", ""),
    heroHudLeft: bi("SYS.ONLINE // TEAM_7526", ""),
    heroHudRight: bi("KAOHSIUNG, TW", ""),
    heroWatermark: bi("7526", ""),
    heroMarquee: bi("WTT ✦ WELCOME TO THE TEAM ✦ A TEAM MAKES THE WORLD OF STEM ✦ 7526 ✦", ""),
    constructionNotice: bi("本站尚在建置中，部分資料尚不齊全請見諒",
      "This site is still under construction — some information is incomplete. Thank you for your understanding."),
    heroIgLabel: bi("@kskgfrc_7526", ""),
    eyebrowVisitor: bi("Start Here", ""),
    eyebrowAbout: bi("About Us", ""),
    eyebrowCulture: bi("Our Culture", ""),
    eyebrowTeams: bi("Our Teams", ""),
    eyebrowSkill: bi("Skill Tree", ""),
    eyebrowSeasons: bi("Seasons", ""),
    eyebrowOutreach: bi("Outreach", ""),
    eyebrowSponsors: bi("Sponsor Us", ""),
    eyebrowJoin: bi("Join Us", ""),
    eyebrowFaq: bi("FAQ", ""),
    eyebrowMedia: bi("Media", ""),
    eyebrowMembers: bi("Members & Mentors", ""),
    eyebrowNews: bi("News", ""),
    eyebrowPhotos: bi("Gallery", ""),
    eyebrowCountdown: bi("Season Countdown", ""),
    watermarkAbout: bi("ABOUT", ""),
    watermarkCulture: bi("WTT", ""),
    watermarkTeams: bi("TEAMS", ""),
    watermarkSeasons: bi("SEASONS", ""),
    watermarkOutreach: bi("OUTREACH", ""),
    watermarkSponsor: bi("SPONSOR", ""),
    watermarkJoin: bi("JOIN US", ""),
    watermarkFaq: bi("FAQ", ""),
    watermarkMedia: bi("MEDIA", ""),
    watermarkMembers: bi("MEMBERS", ""),
    verifyTbaLabel: bi("The Blue Alliance", ""),
    verifyFirstLabel: bi("FIRST FRC Events", ""),
    sponsorFbBtn: bi("Facebook", ""),
    joinIgLabel: bi("Instagram @kskgfrc_7526", ""),
    joinFbLabel: bi("Facebook「FRC Team7526」", "Facebook \"FRC Team7526\""),
    visitorGoLabel: bi("前往", "Go"),
    membersTitle: bi("隊員與指導老師", "Members & Mentors"),
    membersDesc: bi("這裡是自願公開資料的隊員和老師，公開與否自己決定。", "Members and mentors who chose to be listed here."),
    mentorsHeading: bi("指導老師", "Mentors"),
    membersHeading: bi("隊員", "Members"),
    membersEmpty: bi("隊員資料還在整理。", "Member profiles are still being added."),
    memberExpand: bi("展開", "Show more"),
    memberCollapse: bi("收合", "Show less"),
    memberAllYears: bi("全部屆次", "All years"),
    memberUnfilled: bi("未填屆次", "Not listed"),
    memberFilterLabel: bi("依屆次篩選", "Filter by enrollment year"),
    cohortFormat: bi("{year} 屆", "Enrolled {year}"),
    groupLabel1: bi("程式配電", "Programming & Electrical"),
    groupLabel2: bi("加工繪圖", "Fabrication & Design"),
    groupLabel3: bi("公關行政", "PR & Administration"),
    countdownTitle: bi("2027 展望", "2027 Outlook"),
    countdownDesc: bi("2027 年只打南科模擬賽，時間拿來把教學系統和傳承做好。日期確定後公布在這裡。", "In 2027 we'll only play the STSP simulation event and spend the time improving our teaching system. Dates will be posted here once confirmed."),
    countdownNextLabel: bi("倒數目標", "Countdown Target"),
    countdownTargetPrefix: bi("目標時間", "Target"),
    countdownEmptyTitle: bi("日期公布後更新", "Dates will be posted once announced"),
    countdownEmptyDesc: bi("消息會發在社群。", "Updates go on our social channels."),
    unitDays: bi("天", "Days"),
    unitHours: bi("小時", "Hours"),
    unitMinutes: bi("分鐘", "Minutes"),
    unitSeconds: bi("秒", "Seconds"),
    platformHud: bi("MEMBERS_ONLY // JOIN_KEY_REQUIRED", ""),
    footerBrandTitle: bi("FRC Team 7526", ""),
    footerBrandSub: bi("Welcome to Team", ""),
    footerIgLabel: bi("Instagram @kskgfrc_7526", ""),
    footerFbLabel: bi("Facebook「FRC Team7526」", "Facebook \"FRC Team7526\""),
    footerTbaLabel: bi("The Blue Alliance — Team 7526", ""),
    footerFirstLabel: bi("FIRST FRC Events — Team 7526", ""),
    footerCopyright: bi("FRC Team 7526 — Welcome to Team", ""),
  },
  nav: [
    { href: "#about", label: bi("關於我們", "About") },
    { href: "#teams", label: bi("組別介紹", "Teams") },
    { href: "#seasons", label: bi("賽季成績", "Seasons") },
    { href: "#outreach", label: bi("推廣活動", "Outreach") },
    { href: "#season-calendar", label: bi("賽季倒數", "Countdown") },
    { href: "#sponsors", label: bi("贊助我們", "Sponsor") },
    { href: "#members", label: bi("隊員與老師", "Members") },
    { href: "#join", label: bi("加入我們", "Join Us") },
    { href: "#media", label: bi("媒體紀錄", "Media") },
    { href: "#faq", label: bi("FAQ", "") },
  ],
  lists: {
    aboutCards: [
      { title: bi("什麼是 FRC？", "What is FRC?"), desc: bi("FRC 是給高中生的機器人競賽。每年題目不同，隊伍要在六週內把機器人做完，再跟其他隊伍組聯盟上場比賽。", "FRC is a robotics competition for high-school students. The game changes every year; teams have six weeks to build a robot, then compete in alliances with other teams."), tag: bi(""), href: "", points: [] },
      { title: bi("兩校聯隊", "A Two-School Team"), desc: bi("隊員來自兩間學校，分程式配電、加工繪圖、公關行政三組，一起把機器人做完。", "Members come from two schools and split into three groups: programming & electrical, fabrication & design, and PR & administration."), tag: bi(""), href: "", points: [] },
      { title: bi("不只做機器人", "Not Just Robots"), desc: bi("做機器人之外，拉贊助、辦活動、寫信給廠商也都是隊員自己來。", "Besides building the robot, members also handle sponsorship, events, and writing to companies themselves."), tag: bi(""), href: "", points: [] },
    ],
    cultureCards: [
      { title: bi("天生我材必有用", "Every Talent Has Its Place"), desc: bi("三組缺一不可。先找到自己適合的位置，再把它做好。", "All three groups matter. Find the job that fits you, then do it well."), tag: bi(""), href: "", points: [] },
      { title: bi("包容・創新・合作", "Inclusion · Innovation · Teamwork"), desc: bi("兩校的人一起做事，意見不同很正常，講清楚、一起決定就好。", "Two schools working together means different opinions. We talk it out and decide together."), tag: bi(""), href: "", points: [] },
      { title: bi("實作精神", "Learning by Building"), desc: bi("畫圖、加工、接線、寫程式都自己動手。做錯了就改，這就是我們學工程的方式。", "We draw, machine, wire, and code it ourselves. When something breaks, we fix it. That's how we learn engineering."), tag: bi(""), href: "", points: [] },
      { title: bi("互助與感恩", "Mutual Help & Gratitude"), desc: bi("學長姐教新人，賽場上互相支援。學校、家長和贊助夥伴的幫忙，我們都記得。", "Senior members teach the new ones, and we back each other up at events. We're grateful to our schools, families, and sponsors."), tag: bi(""), href: "", points: [] },
    ],
    visitorCards: [
      { title: bi("想加入", "Want to Join"), desc: bi("怎麼加入、訓練怎麼排，先看這裡。", "How to join and how training works."), href: "#join", tag: bi(""), points: [] },
      { title: bi("贊助夥伴", "Sponsors & Partners"), desc: bi("可以怎麼幫、錢花在哪。", "Ways to help and where the money goes."), href: "#sponsors", tag: bi(""), points: [] },
      { title: bi("家長", "Parents"), desc: bi("要花多少時間、考試週怎麼辦，FAQ 有寫。", "Time commitment and exam weeks, answered in the FAQ."), href: "#faq", tag: bi(""), points: [] },
      { title: bi("他隊與 FRC 社群", "Other Teams & the FRC Community"), desc: bi("歷年成績，附官方查證連結。", "Past results with official verification links."), href: "#seasons", tag: bi(""), points: [] },
    ],
    skillStages: [
      { tag: bi("LV.1", ""), title: bi("入門", "Foundations"), points: [bi("基礎課程、工具安全", "Core lessons & tool safety"), bi("跟學長姐一起實作", "Guided hands-on practice"), bi("認識賽制與隊伍分工", "Game format & team roles")], desc: bi(""), href: "" },
      { tag: bi("LV.2", ""), title: bi("進階", "Advanced"), points: [bi("負責一個子系統", "Own a subsystem"), bi("寫 SOP 文件", "Writing & maintaining SOPs"), bi("帶新人練習", "Mentoring newer members")], desc: bi(""), href: "" },
      { tag: bi("LV.3", ""), title: bi("賽季實戰", "Season Ready"), points: [bi("六週建置期", "Six-week build sprint"), bi("賽場維修、比賽策略", "Pit repairs & match strategy"), bi("辦推廣活動", "Outreach & leading events")], desc: bi(""), href: "" },
    ],
    robotSteps: [
      { tag: bi("2020", ""), desc: bi("懸吊式爬升機構。", "A suspension-style climbing mechanism for the season's climb task."), title: bi(""), href: "", points: [] },
      { tag: bi("2025", ""), desc: bi("培訓練習的機構：Intake、Elevator、藻球處理、Cage 爬升。", "Training mechanisms: intake, elevator, algae handling, cage climbing."), title: bi(""), href: "", points: [] },
    ],
    sponsorWays: [
      { title: bi("經費支持", "Financial Support"), desc: bi("幫我們付報名費、材料、加工和交通費。", "Help pay for entry fees, materials, machining, and travel."), points: [bi("競賽報名費", "Competition entry fees"), bi("材料與加工", "Materials & machining"), bi("參賽交通", "Travel"), bi("推廣活動", "Outreach")], tag: bi(""), href: "" },
      { title: bi("物資與技術", "Materials & Expertise"), desc: bi("材料、零件、加工機會、技術指導，都很需要。", "Materials, parts, machining access, technical advice — all of it helps."), points: [bi("材料與零件", "Materials & parts"), bi("加工資源", "Machining access"), bi("工具與設備", "Tools & equipment"), bi("技術指導", "Technical mentorship")], tag: bi(""), href: "" },
      { title: bi("導師與技術諮詢", "Mentors & Technical Advice"), desc: bi("工程師或技師願意當導師的話，賽季前幫我們看設計、加工、配電，或讓我們去工廠參觀，都很有幫助。時間配合您，一小時也好。", "If you're an engineer or technician, reviewing our design, machining, or wiring before the season — or hosting a factory visit — helps a lot. We'll work around your schedule; even one hour counts."), points: [bi("設計／加工／配電諮詢", "Design, machining & wiring advice"), bi("工廠與公司參訪", "Factory & company visits"), bi("賽季期間技術支援", "Technical support during the season"), bi("生涯與升學經驗分享", "Career & study-path sharing")], tag: bi(""), href: "" },
    ],
    joinSteps: [
      { tag: bi("01", ""), title: bi("私訊詢問", "Message Us"), desc: bi("私訊 IG @kskgfrc_7526、FB「FRC Team7526」，或寫信到 frc7526@gmail.com，說一下你的學校和想去的組。", "Message @kskgfrc_7526 on Instagram, or email frc7526@gmail.com with your school and the group you want."), href: "", points: [] },
      { tag: bi("02", ""), title: bi("認識組別", "Meet the Groups"), desc: bi("我們會回你現在怎麼加入、訓練怎麼安排。也可以先看這頁的組別介紹和 FAQ。", "We'll reply with how joining works and the training schedule. The group intros and FAQ on this page help too."), href: "", points: [] },
      { tag: bi("03", ""), title: bi("開始做機器人", "Start Building"), desc: bi("進組之後跟學長姐學，從基礎練到能上場比賽。", "Join a group and learn from senior members, from the basics to competition."), href: "", points: [] },
    ],
    joinRhythm: [
      { title: bi("平時培訓", "Regular Training"), desc: bi("學期中各組上課加實作，照階段往上學。", "During the semester, each group has lessons and hands-on practice."), tag: bi(""), href: "", points: [] },
      { title: bi("考試週暫停", "Exam Weeks Pause"), desc: bi("考試週暫停，先把書讀好。", "We pause during exam weeks so members can study."), tag: bi(""), href: "", points: [] },
      { title: bi("六週建置期", "Six-Week Build"), desc: bi("題目公布後六週，全隊趕工把機器人做完。", "After the game reveal, the whole team has six weeks to finish the robot."), tag: bi(""), href: "", points: [] },
    ],
    recordOfficial: [
      { tag: bi(""), title: bi("2019 年 Rookie 賽季首度參賽", "Rookie season in 2019"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("累計 5 個賽季、5 場 FIRST 官方賽事", "5 seasons, 5 official FIRST events"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("2022 New Taipei City x Hon Hai Regional：Rank 16 / 35", "2022 New Taipei City x Hon Hai Regional: Rank 16 of 35"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("2025 New Taipei City Regional：Rank 27 / 37，第五聯盟", "2025 New Taipei City Regional: Rank 27 of 37, Alliance 5"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("2023 San Francisco Regional Judges' Award：與 8169 聯隊參賽，獎項登記於 8169 名下", "2023 San Francisco Regional Judges' Award: won jointly with Team 8169, registered under 8169"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("2026 與 8169 聯隊赴土耳其參賽，未得名", "2026: competed in Türkiye jointly with Team 8169; no placement"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("FIRST 官方獎項（7526 名下）：目前 0 座", "Official FIRST awards under Team 7526: none yet"), desc: bi(""), href: "", points: [] },
    ],
    recordSim: [
      { tag: bi(""), title: bi("2019 Taiwan Off-Season：第四聯盟隊長", "2019 Taiwan Off-Season: Alliance 4 captain"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("2020 科學園區 5G 數位區域賽（模擬賽）：聯盟總冠軍", "2020 Science Park 5G Digital Regional (simulation): Alliance Champion"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("2021 南科模擬賽：冠軍（隊伍紀錄・模擬賽）", "2021 STSP simulation: Champion (team record, simulation)"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("2025 南科模擬賽：冠軍（隊伍紀錄・模擬賽）", "2025 STSP simulation: Champion (team record, simulation)"), desc: bi(""), href: "", points: [] },
    ],
    sponsorReturns: [
      { tag: bi(""), title: bi("每一份支持我們都感謝", "We're grateful for every bit of support"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("捐款可由學校開立捐款證明或感謝狀", "Donation receipts or certificates can be issued through the school"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("支持的廠商和單位會列在下方感謝牆", "Supporters are listed on the wall below"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("歡迎保持聯繫，看我們比賽和進步", "Stay in touch and follow our seasons"), desc: bi(""), href: "", points: [] },
    ],
    sponsorNeeds: [
      { tag: bi(""), title: bi("鋁材、螺絲與結構材料", "Aluminum, fasteners & structural materials"),
        desc: bi("做車架和機構用的，建置期用量最大。", "For the frame and mechanisms; we use the most during build season."),
        href: "", points: [
          bi("鋁擠型 2020／3030／4040（車架與機構骨架）", "Aluminum extrusion 2020/3030/4040 (frame & structure)"),
          bi("鋁板 2–5 mm（側板、安裝板，雷射／水刀切割用）", "Aluminum plate 2–5 mm (side & mounting plates)"),
          bi("鋁方管 25×25、50×25 mm（底盤與支撐）", "Aluminum tube 25×25, 50×25 mm (chassis & supports)"),
          bi("螺絲螺帽 M3／M4／M5／M6（含防鬆螺帽、墊片）", "Screws & nuts M3/M4/M5/M6 (with lock nuts & washers)"),
          bi("鉚釘與拉釘槍耗材", "Rivets and rivet-gun consumables"),
          bi("壓克力板／PC 板 3–5 mm（護板、電子安裝板）", "Acrylic / polycarbonate sheet 3–5 mm (guards & electronics boards)"),
          bi("束線帶、魔鬼氈束帶（配線整理）", "Cable ties & hook-and-loop straps (wiring)"),
        ] },
      { tag: bi(""), title: bi("馬達、感測器與電子零件", "Motors, sensors & electronics"),
        desc: bi("規格要符合 FRC 規定，捐之前請先跟我們確認型號。", "Parts must be FRC-legal — please check the model with us before donating."),
        href: "", points: [
          bi("FRC 合法馬達（如 NEO、Kraken、Falcon 系列）", "FRC-legal motors (e.g. NEO, Kraken, Falcon)"),
          bi("馬達控制器（Spark MAX、Talon FX 等）", "Motor controllers (Spark MAX, Talon FX, etc.)"),
          bi("編碼器與陀螺儀（定位與自動模式）", "Encoders & gyros (positioning & autonomous)"),
          bi("限位開關、光電／距離感測器", "Limit switches, photoelectric & distance sensors"),
          bi("12V FRC 電池與充電器", "12V FRC batteries & chargers"),
          bi("配電線材 10–22 AWG、Anderson／XT60 接頭", "Wire 10–22 AWG, Anderson / XT60 connectors"),
          bi("氣動元件：電磁閥、氣缸、調壓閥、氣管與快插接頭", "Pneumatics: solenoid valves, cylinders, regulators, tubing & fittings"),
        ] },
      { tag: bi(""), title: bi("加工與切割資源", "Machining & cutting access"),
        desc: bi("校內加工做不完，賽季時外部加工幫忙能省很多時間。", "We can't machine everything at school; outside help during build season saves a lot of time."),
        href: "", points: [
          bi("雷射切割（鋁板、壓克力板下料）", "Laser cutting (aluminum & acrylic sheet)"),
          bi("CNC 銑床加工（精密零件、齒輪箱側板）", "CNC milling (precision parts, gearbox plates)"),
          bi("車床加工（軸類零件、襯套）", "Lathe work (shafts & bushings)"),
          bi("水刀切割（厚鋁板、不規則外形）", "Waterjet cutting (thick plate, complex profiles)"),
          bi("焊接（鋁焊／氬焊，車架補強）", "Welding (aluminum / TIG, frame reinforcement)"),
          bi("3D 列印材料 PLA／PETG／尼龍線材", "3D printing filament: PLA / PETG / nylon"),
        ] },
      { tag: bi(""), title: bi("手工具、卡尺與刀具", "Hand tools, calipers & cutting tools"),
        desc: bi("組裝和賽場維修要用，損耗快，要備品。", "For assembly and pit repairs; they wear out, so spares help."),
        href: "", points: [
          bi("內六角扳手組、套筒組、棘輪扳手", "Hex key sets, socket sets, ratchet wrenches"),
          bi("游標卡尺／數位卡尺 150–200 mm", "Vernier / digital calipers 150–200 mm"),
          bi("電動起子與鑽頭組、攻牙工具 M3–M6", "Electric drivers, drill bits, taps M3–M6"),
          bi("斜口鉗、尖嘴鉗、壓接鉗（端子壓接）", "Side cutters, needle-nose & crimping pliers"),
          bi("鋸片、銼刀、砂紙等耗材", "Saw blades, files, sandpaper and other consumables"),
          bi("萬用電表、電池檢測器", "Multimeters & battery testers"),
          bi("護目鏡、工作手套等安全裝備", "Safety gear: goggles & work gloves"),
        ] },
      { tag: bi(""), title: bi("參賽運輸支援", "Competition transport support"),
        desc: bi("機器人和工具箱很大，參賽要貨車或大車載。", "The robot and toolboxes are big; getting to events takes a truck or large vehicle."),
        href: "", points: [
          bi("機器人運輸（貨車／廂型車，含固定綁帶）", "Robot transport (truck / van with tie-downs)"),
          bi("工具箱與備品運輸", "Toolbox & spare-parts transport"),
          bi("隊員參賽交通（遊覽車／包車）", "Team travel (charter bus)"),
          bi("參賽住宿支援或優惠", "Competition lodging support or discounts"),
          bi("大型木箱／運輸箱材料（合板、角材、腳輪）", "Crate materials (plywood, lumber, casters)"),
        ] },
    ],
    sponsorUses: [
      { tag: bi(""), title: bi("競賽報名費", "Competition entry"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("機器人材料與加工", "Robot materials & machining"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("參賽交通與住宿", "Competition travel & lodging"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("STEM 推廣活動", "STEM outreach"), desc: bi(""), href: "", points: [] },
    ],
    platformTags: [
      { tag: bi(""), title: bi("程式主線", "Programming Track"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("繪圖主線（Fusion）", "CAD Track (Fusion)"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("加工主線", "Machining Track"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("配電與氣動主線", "Electrical & Pneumatics Track"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("比賽實務主線", "Competition Practice Track"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("公關行政主線", "Outreach & Administration Track"), desc: bi(""), href: "", points: [] },
      { tag: bi(""), title: bi("簽到與集會", "Attendance & Meetings"), desc: bi(""), href: "", points: [] },
    ],
  },
  history: [
    { year: "2018", text: bi("隊伍成立。", "Team founded.") },
    { year: "2019", text: bi("第一次參賽：Southern Cross Regional，同年也打了 Taiwan Off-Season。", "First season: Southern Cross Regional, plus the Taiwan Off-Season.") },
    { year: "2020–2021", text: bi("官方賽受影響，改打模擬賽和 At Home 挑戰。", "Official events were disrupted; we played simulation events and the At Home challenge.") },
    { year: "2022", text: bi("回到實體賽：New Taipei City x Hon Hai Regional。", "Returned to in-person competition at the New Taipei City x Hon Hai Regional.") },
    { year: "2023–2024", text: bi("和岡山高中 8169 聯隊參賽；2023 年 San Francisco Regional 拿到 Judges' Award（登記在 8169 名下）。", "Competed jointly with Team 8169; Judges' Award at the 2023 San Francisco Regional (registered under 8169).") },
    { year: "2025", text: bi("以 7526 名義打 New Taipei City Regional 和 Taiwan Playoff。", "Competed as Team 7526 at the New Taipei City Regional and Taiwan Playoff.") },
    { year: "2026", text: bi("與 8169 聯隊赴土耳其參賽，未得名。", "Competed in Türkiye jointly with Team 8169; no placement.") },
    { year: "2027", text: bi("計畫參與南科模擬賽，主要完善教學系統與知識傳承。", "STSP simulation only; time goes into the teaching system.") },
  ],
  groups: [
    { title: bi("程式配電組", "Programming & Electrical"),
      desc: bi("寫機器人的 Java 程式，也負責配電接線：馬達、感測器、控制系統。",
        "Writes the robot's Java code and handles wiring: motors, sensors, and the control system."),
      work: bi("Java 程式、配電接線、感測器、自動模式。",
        "Java code, wiring, sensors, autonomous routines."),
      skills: [bi("Java", "Java"), bi("電路配置", "Wiring"), bi("感測器與控制", "Sensors & control")],
      fit: bi("喜歡寫程式或電路的人。", "Students who like coding or electronics.") },
    { title: bi("加工繪圖組", "Fabrication & Design"),
      desc: bi("用 Fusion 畫圖、設計機構，再加工零件、把整台機器人組起來。",
        "Draws in Fusion, designs mechanisms, machines parts, and assembles the whole robot."),
      work: bi("機構設計、3D 建模、加工、組裝、賽場維修。",
        "Mechanism design, 3D modeling, machining, assembly, pit repairs."),
      skills: [bi("Fusion 3D", "Fusion 3D"), bi("機械加工", "Machining"), bi("組裝調整", "Assembly")],
      fit: bi("喜歡畫圖、動手做東西的人。", "Students who like drawing and building things.") },
    { title: bi("公關行政組", "PR & Administration"),
      desc: bi("對外窗口與隊務行政：贊助洽談、社群經營、招生聯繫、推廣活動與文件紀錄。",
        "The team's public face: sponsorship, social media, recruitment, outreach events, and paperwork."),
      work: bi("贊助洽談、社群、招生、活動、文件。",
        "Sponsorship, social media, recruitment, events, paperwork."),
      skills: [bi("溝通協調", "Communication"), bi("社群經營", "Social media"), bi("活動企劃", "Event planning")],
      fit: bi("擅長溝通、寫作或辦活動的人。", "Students good at communication, writing, or running events.") },
  ],
  seasons: [
    { year: "2019", title: bi("Rookie 賽季", "Rookie Season"), events: ["Southern Cross Regional", "Taiwan Off-Season"],
      desc: bi("第一年參賽。", "Our first season.") },
    { year: "2020", title: bi("INFINITE RECHARGE"), events: ["Science Park Taichung Regional（取消）", "科學園區 5G 數位區域賽（模擬賽）"],
      desc: bi("官方賽取消，改打模擬賽，拿到聯盟冠軍（模擬賽紀錄）。", "The official event was cancelled, so we played a simulation event and won the alliance championship (simulation record).") },
    { year: "2021", title: bi("INFINITE RECHARGE At Home"), events: ["INFINITE RECHARGE At Home", "南科模擬賽"],
      desc: bi("遠端挑戰加模擬賽。南科模擬賽冠軍（模擬賽紀錄）。", "Remote challenges plus simulation events. STSP simulation champions (simulation record).") },
    { year: "2022", title: bi("重返實體賽場", "Back In Person"), events: ["New Taipei City x Hon Hai Regional"],
      desc: bi("回到實體賽，資格賽 Rank 16 / 35。", "Back at an in-person Regional, finishing qualification Rank 16 of 35.") },
    { year: "2025", title: bi("新北賽季", "New Taipei Season"), events: ["New Taipei City Regional", "Taiwan Playoff", "南科模擬賽"],
      desc: bi("新北 Regional 資格賽 Rank 27 / 37，進第五聯盟。同年南科模擬賽冠軍（模擬賽紀錄）。", "Rank 27 of 37 in qualification at the New Taipei City Regional, Alliance 5. STSP simulation champions the same year (simulation record).") },
    { year: "2026", title: bi("與 8169 聯隊赴土耳其", "Türkiye with Team 8169"), events: ["Bosphorus Regional", "Yeditepe Regional"],
      desc: bi("2026 年與 8169 聯隊赴土耳其參賽，未得名。", "Competed in Türkiye jointly with Team 8169 in 2026; no placement.") },
    { year: "2027", title: bi("2027：南科模擬賽", "2027: STSP Simulation"), events: ["南科模擬賽（計畫）"],
      desc: bi("2027 年只打南科模擬賽，時間拿來把教學系統和傳承做好。", "In 2027 we'll only play the STSP simulation event and spend the time improving our teaching system.") },
  ],
  outreach: [
    { tag: bi("2022–2025 參與", "Joined 2022–2025"), title: bi("豐泰盃", "Feng Tai Cup"),
      desc: bi("2022 到 2025 年都有參加豐泰盃。", "We joined the Feng Tai Cup from 2022 to 2025.") },
    { tag: bi("計畫中", "In Planning"), title: bi("偏鄉 STEM 教育推廣", "Rural STEM Outreach"),
      desc: bi("計畫把機器人課程帶去資源較少的學校（還在規劃，確定後公布）。", "Planning to bring robotics courses to schools with fewer resources (still in planning).") },
  ],
  sponsors: [
    // 標誌來源見 docs/sponsor-logo-sources.md；無官方圖檔者維持文字，
    // 取得授權圖檔後由幹部在後台「贊助夥伴牆」上傳更換。
    { name: "KGHS 雄女校友會", logoData: null },
    { name: "LIDA SPECIAL STEEL", logoData: null },
    { name: "JONNESWAY", logoData: "/sponsors/jonnesway.png" },
    { name: "高雄市政府青年局", logoData: "/sponsors/youth-bureau-kaohsiung.png" },
  ],
  faqs: [
    { q: bi("沒有基礎可以加入嗎？", "Can I join with no experience?"),
      a: bi("可以。教學平台有六條課程主線，學長姐也會帶，從基礎學起。",
        "Yes. Six course tracks on the learning platform, and senior members teach you from the basics.") },
    { q: bi("機器人用什麼程式語言？", "What programming language does the robot use?"),
      a: bi("Java。教學平台的程式課也是 Java，沒基礎可以從頭學。",
        "Java. The programming course is Java too, and beginners can start from scratch.") },
    { q: bi("哪些學校的學生可以加入？可以跨校嗎？", "Which students can join? Can I join from another school?"),
      a: bi("高中生都可以問，跨校也行。目前沒有說明會，直接私訊或寫信到 frc7526@gmail.com。",
        "Any high-school student can ask, including students from other schools. Message us on Instagram or Facebook, or email frc7526@gmail.com.") },
    { q: bi("加入後可以換組嗎？", "Can I switch teams after joining?"),
      a: bi("可以，跟幹部講就好。怎麼換、什麼時候換，依當學期安排。",
        "Yes, talk to the team leaders. How and when depends on the semester.") },
    { q: bi("每週要花多少時間？", "How much time does it take each week?"),
      a: bi("看學期安排，考試週暫停。想知道現在的排法，私訊問我們。",
        "It depends on the semester, and we pause for exam weeks. Message us for the current schedule.") },
    { q: bi("想支持隊伍，要怎麼聯繫？", "How can we support the team?"),
      a: bi("寫信到 frc7526@gmail.com，或私訊 IG @kskgfrc_7526、FB 粉專。經費、物資、技術指導都感謝。",
        "Email frc7526@gmail.com, or message @kskgfrc_7526 on Instagram or our Facebook page.") },
    { q: bi("隊員平台是什麼？外人可以進去嗎？", "What is the member platform? Can the public access it?"),
      a: bi("隊員平台放課程和隊務管理，只有隊員能登入，新帳號要加入金鑰。",
        "The member platform holds our courses and team management, members only; new accounts need a join key.") },
  ],
  news: [],
  photos: [],
  mediaLinks: [
    { title: "Instagram", url: "https://www.instagram.com/kskgfrc_7526/", desc: bi("日常、訓練、比賽即時紀錄。", "Team life, training, live event posts.") },
    { title: "Facebook", url: "https://www.facebook.com/FRC7526", desc: bi("招生和重要公告。", "Recruitment and announcements.") },
    { title: "The Blue Alliance", url: "https://www.thebluealliance.com/team/7526", desc: bi("賽季和聯盟紀錄查證。", "Season and alliance records.") },
    { title: "FIRST Official", url: "https://frc-events.firstinspires.org/team/7526", desc: bi("FIRST 官方資料。", "Official FIRST data.") },
  ],
  contact: {
    email: "frc7526@gmail.com",
    instagram: "https://www.instagram.com/kskgfrc_7526/",
    facebook: "https://www.facebook.com/FRC7526",
  },
  seo: {
    title: "FRC Team 7526｜Welcome to Team 官方網站",
    description: "FRC Team 7526 官方網站。雄中 × 雄女聯隊，2018 年成立，2019 年第一次參加 FRC。",
    ogTitle: "FRC Team 7526｜Welcome to Team 官方網站",
    ogDescription: "雄中 × 雄女的 FRC 隊伍。組別、歷年成績、贊助、加入我們。",
    imageData: null,
  },
  // 正式隊徽（2026-12-19 使用者提供）；幹部後台上傳自訂 logo 時以自訂為準
  logoData: "/team-logo.png",
  customSections: [],
};

/** 舊已發布內容缺新欄位時，以預設（現行官網文字）補齊，幹部編輯後以發布版為準。 */
export function mergeSiteContent(c: Partial<SiteContent> | null | undefined): SiteContent {
  const base = DEFAULT_SITE_CONTENT;
  if (!c || typeof c !== "object") return base;
  // 型別防護（僅呈現層）：舊版/異常資料的欄位型別不對時退回預設，
  // 有效資料原樣保留，不改 CMS 資料結構與種子內容語意。
  const arr = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
  const obj = <T extends object>(v: unknown): Partial<T> =>
    (v && typeof v === "object" && !Array.isArray(v) ? (v as Partial<T>) : {});
  const hero = { ...base.hero, ...obj<SiteContent["hero"]>(c.hero) };
  return {
    ...base, ...c,
    texts: { ...base.texts, ...obj<Record<string, Bi>>(c.texts) },
    nav: arr(c.nav, base.nav).length ? arr(c.nav, base.nav) : base.nav,
    hero: { ...hero, buttons: arr(hero.buttons, base.hero.buttons) },
    countdown: { ...base.countdown, ...obj<SiteCountdown>(c.countdown) },
    contact: { ...base.contact, ...obj<SiteContent["contact"]>(c.contact) },
    // 已發布內容 logoData 為 null（未上傳）時用正式隊徽，不退回暫代圖示
    logoData: typeof c.logoData === "string" && c.logoData ? c.logoData : base.logoData,
    seo: { ...base.seo, ...obj<SiteContent["seo"]>(c.seo) },
    style: { ...base.style, ...obj<SiteStyle>(c.style) },
    animation: { ...base.animation, ...obj<SiteAnimation>(c.animation) },
    theme: { ...base.theme, ...obj<SiteContent["theme"]>(c.theme) },
    sections: (() => {
      const bin = arr<ResourceItem>(c.resourceBin, []);
      const inBin = new Set(bin.filter((x) => x?.kind === "section").map((x) => x.refId));
      const cur = arr<SiteSectionCfg>(c.sections, base.sections)
        .filter((x) => x && DEFAULT_SECTION_ORDER.includes(x.id));
      // 新版新增的大區塊（如機器人遊戲）：舊已發布內容沒有時補上（已刪除進資源區的不補）
      for (const id of DEFAULT_SECTION_ORDER)
        if (!cur.some((x) => x.id === id) && !inBin.has(id)) {
          const at = cur.findIndex((x) => DEFAULT_SECTION_ORDER.indexOf(x.id) > DEFAULT_SECTION_ORDER.indexOf(id));
          cur.splice(at < 0 ? cur.length : at, 0, { id, visible: true });
        }
      return cur;
    })(),
    blocks: (() => {
      const bin = arr<ResourceItem>(c.resourceBin, []);
      const inBin = new Set(bin.filter((x) => x?.kind === "block").map((x) => x.refId));
      const cur = arr<BlockCfg>(c.blocks, []).filter((b) => b && BLOCK_CATALOG.some((d) => d.id === b.id));
      // 舊版內容沒有 blocks：補齊全部細區塊（已在資源區的不補，避免刪除被復活）
      for (const d of BLOCK_CATALOG)
        if (!cur.some((b) => b.id === d.id) && !inBin.has(d.id)) cur.push({ id: d.id, visible: true });
      return cur;
    })(),
    resourceBin: arr(c.resourceBin, []),
    stats: arr(c.stats, base.stats),
    history: arr(c.history, base.history),
    // groups[].skills 雙語化（2026-12-17）：舊已發布/暫存資料是 string[]，
    // 載入時正規化為 Bi[]（舊字串視為中文、英文未填 fallback 中文），
    // 不改後端資料、幹部下次存草稿/發布即以新格式寫回；異常項目丟棄不白畫面。
    groups: arr<GroupItem>(c.groups, base.groups).map((g) => ({
      ...g,
      skills: (Array.isArray(g?.skills) ? g.skills : [])
        .map((x): Bi => typeof x === "string" ? bi(x)
          : bi(typeof x?.zh === "string" ? x.zh : "", typeof x?.en === "string" ? x.en : ""))
        .filter((x) => x.zh.trim() || x.en.trim()),
    })),
    seasons: arr(c.seasons, base.seasons),
    outreach: arr(c.outreach, base.outreach),
    // 2026-12-18 使用者回報修正的舊內容升級：已發布內容若仍是舊預設文案
    // （幹部未自訂），自動換新文案/補詳細清單/補官方 logo；幹部自訂過的
    // 內容（文字不同、已有 points、已上傳 logo）一律不動。
    lists: (() => {
      const lists = { ...base.lists, ...obj<Record<string, ListItem[]>>(c.lists) };
      if (Array.isArray(lists.sponsorWays)) {
        lists.sponsorWays = lists.sponsorWays.map((w) =>
          w?.title?.zh === "陪伴與指導" && (w?.desc?.zh || "").startsWith("業界經驗分享")
            ? base.lists.sponsorWays[2] : w);
      }
      if (Array.isArray(lists.sponsorNeeds)) {
        lists.sponsorNeeds = lists.sponsorNeeds.map((n) => {
          const d = base.lists.sponsorNeeds.find((x) => x.title.zh === n?.title?.zh);
          return d && !(n.points || []).length ? { ...n, desc: n.desc?.zh ? n.desc : d.desc, points: d.points } : n;
        });
      }
      return lists;
    })(),
    sponsors: arr<SponsorItem>(c.sponsors, base.sponsors).map((s) => {
      if (s?.logoData) return s;
      const d = base.sponsors.find((x) => x.name === s?.name);
      return d?.logoData ? { ...s, logoData: d.logoData } : s;
    }),
    faqs: arr(c.faqs, base.faqs),
    news: arr(c.news, base.news),
    photos: arr(c.photos, base.photos),
    mediaLinks: arr(c.mediaLinks, base.mediaLinks),
    customSections: arr(c.customSections, base.customSections),
  };
}

export async function fetchSiteContent(): Promise<SiteContent> {
  try {
    const d = await apiGet<{ content: SiteContent | null; activeMemberCount?: number | null }>("/api/public/site-content");
    if (d.content && typeof d.content === "object") {
      return { ...mergeSiteContent(d.content), activeMemberCount: d.activeMemberCount ?? null };
    }
    return { ...DEFAULT_SITE_CONTENT, activeMemberCount: d.activeMemberCount ?? null };
  } catch { /* fallback 預設內容 */ }
  return DEFAULT_SITE_CONTENT;
}

/** 草稿預覽：幹部/管理員登入後以 /?preview=draft 開官網，讀未發布草稿。
 * 未登入/無權限回 null，呼叫端改顯示已發布內容並提示。 */
export async function fetchDraftPreviewContent(): Promise<SiteContent | null> {
  try {
    const d = await apiGet<{ published: SiteContent | null; draft: SiteContent | null; activeMemberCount?: number | null }>(
      "/api/admin/site-content");
    const c = d.draft || d.published;
    return c && typeof c === "object"
      ? { ...mergeSiteContent(c), activeMemberCount: d.activeMemberCount ?? null } : null;
  } catch {
    return null;
  }
}
