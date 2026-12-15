// 官網內容管理（2026-12-15）：全部公開內容結構化可編輯，版面骨架寫死。
// 雙語欄位 {zh,en}，英文未填 fallback 中文。後端異常時用 DEFAULT 內容，官網不白畫面。
import { apiGet } from "./api";

export interface Bi { zh: string; en: string }
export const bi = (zh: string, en = ""): Bi => ({ zh, en });
export const pick = (v: Bi | undefined, lang: "zh" | "en"): string =>
  !v ? "" : lang === "en" ? (v.en || v.zh) : v.zh;

export interface SiteSectionCfg { id: string; visible: boolean }
export interface NewsItem { id: string; title: Bi; body: Bi; photoData: string | null; pinned: boolean; date: string }
export interface SeasonItem { year: string; title: Bi; events: string[]; desc: Bi }
export interface SponsorItem { name: string; logoData: string | null }
export interface FaqItem { q: Bi; a: Bi }
export interface GroupItem { title: Bi; desc: Bi; work: Bi; skills: string[]; fit: Bi }
export interface HistoryItem { year: string; text: Bi }
export interface CardItem { tag: Bi; title: Bi; desc: Bi }
export interface MediaLink { title: string; url: string; desc: Bi }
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
export interface SiteContent {
  version: number;
  theme: { accent: string };
  style: SiteStyle;
  animation: SiteAnimation;
  sections: SiteSectionCfg[];
  hero: {
    badge: Bi; title1: string; title2: string; slogan: string; desc: Bi;
    imageData: string | null;
    buttons: { label: Bi; href: string }[];
  };
  stats: { value: number; suffix: Bi; label: Bi }[];
  texts: Record<string, Bi>;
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

export const SECTION_LABELS: Record<string, string> = {
  hero: "主視覺 Hero", visitor: "訪客分流卡", about: "關於我們", culture: "隊伍理念",
  teams: "組別介紹", seasons: "賽季歷程", outreach: "推廣活動", "season-calendar": "2027 展望/倒數",
  sponsors: "贊助我們", members: "隊員與指導老師", join: "加入我們", faq: "常見問題",
  media: "媒體紀錄", platform: "隊員平台入口", news: "最新消息", photos: "照片牆",
};

export const TEXT_FIELDS: { key: string; label: string }[] = [
  { key: "aboutTitle", label: "關於我們標題" }, { key: "aboutDesc", label: "關於我們內文" },
  { key: "cultureTitle", label: "隊伍理念標題" }, { key: "cultureDesc", label: "隊伍理念內文" },
  { key: "teamsTitle", label: "組別區標題" }, { key: "teamsDesc", label: "組別區說明" },
  { key: "seasonsTitle", label: "賽季區標題" }, { key: "seasonsDesc", label: "賽季區說明" },
  { key: "outreachTitle", label: "推廣區標題" }, { key: "outreachDesc", label: "推廣區說明" },
  { key: "sponsorTitle", label: "贊助區標題" }, { key: "sponsorDesc", label: "贊助區說明" },
  { key: "sponsorWallTitle", label: "感謝牆標題" }, { key: "sponsorWallNote", label: "感謝牆說明" },
  { key: "joinTitle", label: "加入我們標題" }, { key: "joinDesc", label: "招募狀態與說明" },
  { key: "faqTitle", label: "FAQ 標題" },
  { key: "mediaTitle", label: "媒體區標題" }, { key: "mediaDesc", label: "媒體區說明" },
  { key: "footerDesc", label: "頁尾介紹" }, { key: "footerNote", label: "頁尾備註" },
  { key: "platformTitle", label: "隊員平台標題" }, { key: "platformDesc", label: "隊員平台說明" },
  { key: "newsTitle", label: "最新消息標題" }, { key: "photosTitle", label: "照片牆標題" },
];

export const DEFAULT_SITE_CONTENT: SiteContent = {
  version: 1,
  theme: { accent: "blue-violet" },
  style: { accent: "blue-violet", heroDark: false, titleScale: 1, fontScale: 1, radius: 24, spacing: 1, cardStyle: "border", bgIntensity: 0.6 },
  animation: { effect: "fade", speed: 1, intensity: 0.6, trigger: "scroll" },
  sections: ["hero", "visitor", "about", "culture", "teams", "seasons", "outreach",
    "season-calendar", "sponsors", "members", "join", "faq", "media", "platform", "news", "photos"]
    .map((id) => ({ id, visible: true })),
  hero: {
    badge: bi("高雄中學 × 高雄女中 聯隊", "Kaohsiung Senior High × Kaohsiung Girls' Senior High"),
    title1: "Welcome to Team", title2: "FRC Team 7526",
    slogan: "WTT, Welcome to the team. A team makes the world of STEM!",
    desc: bi("我們是來自高雄的 FIRST Robotics Competition 隊伍。每年賽季，我們在有限時間內完成機器人的設計、加工、配電與程式，與聯盟夥伴一起站上賽場——把想法，做成會動的機器人。",
      "We are a FIRST Robotics Competition team from Kaohsiung, Taiwan. Every season we design, build, wire, and program a competition robot under tight deadlines — turning ideas into a machine that moves."),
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
    { value: 3, suffix: bi(" 組"), label: bi("程式配電／加工繪圖／公關行政", "Programming & Electrical / Fabrication & Design / PR & Admin") },
  ],
  texts: {
    aboutTitle: bi("關於我們", "About Us"),
    aboutDesc: bi("FRC 7526「Welcome to Team」由高雄中學與高雄女中學生共同組成，2018 年成立，2019 年以 Rookie 身分首度參與 FIRST Robotics Competition。",
      "FRC 7526 \"Welcome to Team\" brings together students from Kaohsiung Senior High School and Kaohsiung Girls' Senior High School. Founded in 2018, the team entered the FIRST Robotics Competition as a rookie in 2019."),
    cultureTitle: bi("隊伍理念與文化", "Our Culture & Values"),
    cultureDesc: bi("隊名「Welcome to Team」不只是名字，更是我們對每一位新成員的邀請：不論你來自哪間學校、有沒有基礎，只要願意投入，這裡就有你的位置。",
      "\"Welcome to Team\" is more than our name — it is our invitation to every new member."),
    teamsTitle: bi("組別介紹與培訓路徑", "Our Teams & Training Path"),
    teamsDesc: bi("目前隊伍分為三組：程式配電、加工繪圖、公關行政。教學平台的程式主線對應程式配電組，繪圖（Fusion）與加工主線對應加工繪圖組；公關行政組則在實作中學習對外溝通與隊務運作。機器人程式使用 Java。",
      "The team has three groups: Programming & Electrical, Fabrication & Design, and PR & Administration. Our robot code is written in Java."),
    seasonsTitle: bi("賽季歷程與成績", "Seasons & Results"),
    seasonsDesc: bi("點選年份查看該賽季。成績分為「FIRST 官方紀錄」與「模擬賽／off-season 隊伍紀錄」兩層標示，並附官方查證連結。",
      "Select a year to view that season. Results are labelled in two tiers — official FIRST records and simulation / off-season team records."),
    outreachTitle: bi("推廣活動", "Outreach"),
    outreachDesc: bi("除了比賽，我們也走出校園參與推廣活動，讓更多人認識機器人與工程實作。",
      "Beyond competition, we take part in outreach events so more people can discover robotics and hands-on engineering."),
    sponsorTitle: bi("贊助我們", "Sponsor Us"),
    sponsorDesc: bi("一支學生隊伍要站上國際賽場，需要競賽報名、材料加工與交通等經費。點選支持方式，看看您可以如何幫助我們。",
      "Taking a student team to international competition takes entry fees, materials, machining, and travel."),
    sponsorWallTitle: bi("感謝曾經支持我們的夥伴", "Thank You to Our Supporters"),
    sponsorWallNote: bi("謝謝每一位曾經幫助 7526 的夥伴，讓學生能站上賽場、把想法做成機器人。",
      "Thank you to everyone who has helped 7526 step onto the field and turn ideas into robots."),
    joinTitle: bi("加入我們", "Join Us"),
    joinDesc: bi("只要是高中生，都歡迎來詢問加入；跨校也可以先問問看。目前暫時沒有說明會，直接私訊我們最快——不論你喜歡程式配電、加工繪圖還是公關行政，7526 都有你的位置。",
      "Any high-school student is welcome to ask about joining, including students from other schools. There is no info session for now — just message us."),
    faqTitle: bi("常見問題", "FAQ"),
    mediaTitle: bi("媒體與公開紀錄", "Media & Public Records"),
    mediaDesc: bi("隊伍日常、賽事紀錄與官方資料，都可以在這些公開管道查證與追蹤。",
      "Follow team life and verify our record through these public channels."),
    footerDesc: bi("高雄中學 × 高雄女中聯隊，2018 年成立，2019 年首度參與 FIRST Robotics Competition。WTT, Welcome to the team. A team makes the world of STEM!",
      "A joint team of Kaohsiung Senior High School and Kaohsiung Girls' Senior High School, founded in 2018 and competing in FRC since 2019."),
    footerNote: bi("本站為隊伍官方網站；隊員平台功能需登入後使用，新帳號需加入金鑰。",
      "Official team website. Member platform features require sign-in; new accounts need a join key."),
    platformTitle: bi("隊員教學與隊務平台", "Member Learning & Team Platform"),
    platformDesc: bi("程式（Java）、繪圖（Fusion）、加工三條同等主線課程，連同線上判題與隊務管理都整合在隊員平台中，僅供隊員登入使用。新註冊帳號需輸入加入金鑰，才能進入教學與隊務功能。",
      "Three equal learning tracks — programming (Java), CAD (Fusion), and machining — plus the online judge and team management live in the member platform, for members only."),
    newsTitle: bi("最新消息", "Latest News"),
    photosTitle: bi("照片牆", "Photo Wall"),
  },
  history: [
    { year: "2018", text: bi("隊伍成立，雄中與雄女學生共同組成 7526。", "Team founded by students from both schools.") },
    { year: "2019", text: bi("以 Rookie 身分首度參與 FRC，前往 Southern Cross Regional；同年參與 Taiwan Off-Season。", "Rookie season — first FRC event at the Southern Cross Regional, plus the Taiwan Off-Season.") },
    { year: "2020–2021", text: bi("正式賽事受影響期間，以模擬賽與 At Home 挑戰延續訓練與實戰經驗。", "Kept training through simulation events and the At Home challenge.") },
    { year: "2022", text: bi("重返實體賽場，參與 New Taipei City x Hon Hai Regional。", "Returned to in-person competition at the New Taipei City x Hon Hai Regional.") },
    { year: "2023–2024", text: bi("雄中、雄女成員與岡山高中 8169 聯隊參賽；2023 年於 San Francisco Regional 獲 Judges' Award（登記於 8169 名下）。", "Members competed jointly with Team 8169, winning the Judges' Award at the 2023 San Francisco Regional (registered under 8169).") },
    { year: "2025", text: bi("以 7526 名義參與 New Taipei City Regional 與 Taiwan Playoff。", "Competed as Team 7526 at the New Taipei City Regional and Taiwan Playoff.") },
    { year: "2026", text: bi("與 8169 聯隊赴土耳其參賽，未得名。", "Competed in Türkiye jointly with Team 8169; no placement.") },
    { year: "2027", text: bi("計畫參與南科模擬賽，主要完善教學系統與知識傳承。", "Planning to join the STSP simulation event, focusing on our learning system and knowledge transfer.") },
  ],
  groups: [
    { title: bi("程式配電組", "Programming & Electrical"),
      desc: bi("負責機器人程式（Java）與電路配置：馬達、感測器與控制系統接線，以及讓機器人自主行動與受控操作的程式碼。對應教學平台的程式主線。",
        "Responsible for robot code (Java) and electrical layout. Maps to the learning platform's programming track."),
      work: bi("Java 程式開發、電路配置與接線、感測器整合、自動模式與操作介面。",
        "Java programming, electrical layout and wiring, sensor integration, autonomous routines, and driver controls."),
      skills: ["Java", "電路配置", "感測器與控制"],
      fit: bi("喜歡程式邏輯、電子電路或想學寫程式的人。", "Students into programming logic, electronics, or eager to learn to code.") },
    { title: bi("加工繪圖組", "Fabrication & Design"),
      desc: bi("從 Fusion 3D 繪圖與機構設計，到機械加工與整機組裝。對應教學平台的繪圖與加工主線。",
        "From Fusion 3D modeling and mechanism design to machining and full assembly. Maps to the CAD and machining tracks."),
      work: bi("機構設計與 3D 建模、零件加工、整機組裝、賽場維修與保養。",
        "Mechanism design and 3D modeling, part fabrication, assembly, pit repairs and maintenance."),
      skills: ["Fusion 3D", "機械加工", "組裝調整"],
      fit: bi("喜歡畫圖、動手做、對機械結構有興趣的人。", "Students who like drawing, building, and mechanical structures.") },
    { title: bi("公關行政組", "PR & Administration"),
      desc: bi("對外窗口與隊務行政：贊助洽談、社群經營、招生聯繫、推廣活動與文件紀錄。",
        "The team's public face and administration: sponsorship outreach, social media, recruitment contact, outreach events, and documentation."),
      work: bi("贊助洽談、社群內容、招生聯繫、推廣活動籌辦、行政文件與紀錄。",
        "Sponsorship outreach, social content, recruitment contact, outreach planning, and administration."),
      skills: ["溝通協調", "社群經營", "活動企劃"],
      fit: bi("擅長溝通、寫作、設計或活動企劃的人。", "Students strong in communication, writing, design, or event planning.") },
  ],
  seasons: [
    { year: "2019", title: bi("Rookie 賽季", "Rookie Season"), events: ["Southern Cross Regional", "Taiwan Off-Season"],
      desc: bi("隊伍的第一個 FRC 賽季，正式站上國際賽場。", "Our first FRC season, stepping onto the international stage.") },
    { year: "2020", title: bi("INFINITE RECHARGE"), events: ["Science Park Taichung Regional（取消）", "科學園區 5G 數位區域賽（模擬賽）"],
      desc: bi("正式賽事因故取消，改以模擬賽累積實戰經驗，並留下聯盟總冠軍的隊伍紀錄（模擬賽）。", "With the official event cancelled, we gained match experience through a simulation event, recording an alliance championship (simulation).") },
    { year: "2021", title: bi("INFINITE RECHARGE At Home"), events: ["INFINITE RECHARGE At Home", "南科模擬賽"],
      desc: bi("以遠端挑戰與模擬賽延續賽季，南科模擬賽留下冠軍隊伍紀錄（模擬賽）。", "Remote challenges and simulation events kept the season going, including a championship team record at the STSP simulation.") },
    { year: "2022", title: bi("重返實體賽場", "Back In Person"), events: ["New Taipei City x Hon Hai Regional"],
      desc: bi("回到實體 Regional 賽場，資格賽排名 Rank 16 / 35。", "Back at an in-person Regional, finishing qualification Rank 16 of 35.") },
    { year: "2025", title: bi("新北賽季", "New Taipei Season"), events: ["New Taipei City Regional", "Taiwan Playoff", "南科模擬賽"],
      desc: bi("New Taipei City Regional 資格賽 Rank 27 / 37、進入第五聯盟；同年南科模擬賽留下冠軍隊伍紀錄（模擬賽）。", "Rank 27 of 37 in qualification at the New Taipei City Regional and a spot on Alliance 5; also a championship team record at the STSP simulation.") },
    { year: "2026", title: bi("與 8169 聯隊赴土耳其", "Türkiye with Team 8169"), events: ["Bosphorus Regional", "Yeditepe Regional"],
      desc: bi("2026 年與 8169 聯隊赴土耳其參賽，未得名。", "Competed in Türkiye jointly with Team 8169 in 2026; no placement.") },
    { year: "2027", title: bi("展望：南科模擬賽與傳承", "Outlook: Simulation & Mentorship"), events: ["南科模擬賽（計畫）"],
      desc: bi("2027 年計畫僅參與南科模擬賽，主要完善教學系統及知識傳承。", "For 2027 we plan to join only the STSP simulation event, focusing on our learning system and knowledge transfer.") },
  ],
  outreach: [
    { tag: bi("2022–2025 參與", "Joined 2022–2025"), title: bi("豐泰盃", "Feng Tai Cup"),
      desc: bi("隊伍於 2022 至 2025 年間參與豐泰盃相關活動，並以照片紀錄留存歷年參與足跡。", "The team took part in Feng Tai Cup activities from 2022 to 2025, keeping photo records of each year.") },
    { tag: bi("計畫中", "In Planning"), title: bi("偏鄉 STEM 教育推廣", "Rural STEM Outreach"),
      desc: bi("規劃把機器人課程與體驗活動帶往資源較少的學校與社區，讓 STEM 教育走得更遠（計畫中，細節確認後公布）。", "We are planning to bring robotics courses to schools and communities with fewer resources (in planning; details to be announced).") },
  ],
  sponsors: [
    { name: "KGHS 雄女校友會", logoData: null },
    { name: "LIDA SPECIAL STEEL", logoData: null },
    { name: "JONNESWAY", logoData: null },
    { name: "高雄市政府青年局", logoData: null },
  ],
  faqs: [
    { q: bi("沒有基礎可以加入嗎？", "Can I join with no experience?"),
      a: bi("可以。教學平台有程式、繪圖、加工三主線課程，學長姐也會帶練，從基礎學起，並以 SOP 文件輔助傳承。",
        "Yes. Our learning platform has programming, CAD, and machining tracks, and senior members mentor newcomers from the basics up.") },
    { q: bi("機器人用什麼程式語言？", "What programming language does the robot use?"),
      a: bi("機器人程式使用 Java，教學平台的程式主線也是 Java，從基礎邏輯一路練到 WPILib 概念。",
        "Our robot code is written in Java, and the learning platform's programming track is Java too.") },
    { q: bi("哪些學校的學生可以加入？可以跨校嗎？", "Which students can join? Can I join from another school?"),
      a: bi("只要是高中生都可以來詢問，跨校也可以先問問看。目前暫時沒有說明會，請直接透過 IG、FB 私訊或寫信到 frc7526@gmail.com 聯繫我們。",
        "Any high-school student can ask, including students from other schools. Message us on Instagram or Facebook, or email frc7526@gmail.com.") },
    { q: bi("加入後可以換組嗎？", "Can I switch teams after joining?"),
      a: bi("可以與幹部討論。我們希望每個人都找到最適合自己的位置（天生我材必有用），換組方式與時機依當學期安排。",
        "Talk to our team leaders — we want everyone in the role that fits them best.") },
    { q: bi("每週要花多少時間？", "How much time does it take each week?"),
      a: bi("培訓時間依學期規劃，考試週會暫停隊務。想了解目前的節奏，歡迎私訊詢問。",
        "Training schedules are set each semester, and activities pause during exam weeks. Message us for the current rhythm.") },
    { q: bi("想支持隊伍，要怎麼聯繫？", "How can we support the team?"),
      a: bi("寫信到 frc7526@gmail.com，或透過 Instagram 私訊 @kskgfrc_7526、Facebook 粉專聯繫我們。不論經費、物資或技術指導，我們都非常感謝。",
        "Email frc7526@gmail.com, or message @kskgfrc_7526 on Instagram or our Facebook page.") },
    { q: bi("隊員平台是什麼？外人可以進去嗎？", "What is the member platform? Can the public access it?"),
      a: bi("隊員平台整合程式、繪圖、加工三主線教學、線上判題與隊務管理，僅供隊員登入使用；新註冊帳號需輸入加入金鑰。",
        "The member platform hosts our courses, online judge, and team management for members only; new accounts require a team join key.") },
  ],
  news: [],
  photos: [],
  mediaLinks: [
    { title: "Instagram", url: "https://www.instagram.com/kskgfrc_7526/", desc: bi("隊伍日常、訓練與賽事即時紀錄。", "Team life, training, and live event coverage.") },
    { title: "Facebook", url: "https://www.facebook.com/FRC7526", desc: bi("招生、活動與重要公告。", "Recruitment, events, and announcements.") },
    { title: "The Blue Alliance", url: "https://www.thebluealliance.com/team/7526", desc: bi("賽季、賽事與聯盟紀錄查證。", "Season, event, and alliance records.") },
    { title: "FIRST Official", url: "https://frc-events.firstinspires.org/team/7526", desc: bi("FIRST 官方隊伍與賽事資料。", "Official FIRST team and event data.") },
  ],
  contact: {
    email: "frc7526@gmail.com",
    instagram: "https://www.instagram.com/kskgfrc_7526/",
    facebook: "https://www.facebook.com/FRC7526",
  },
  seo: {
    title: "FRC Team 7526｜Welcome to Team 官方網站",
    description: "FRC Team 7526「Welcome to Team」官方網站 — 高雄中學 × 高雄女中聯隊，2018 年成立、2019 年首度參與 FIRST Robotics Competition。",
    ogTitle: "FRC Team 7526｜Welcome to Team 官方網站",
    ogDescription: "雄中 × 雄女聯隊的 FIRST Robotics Competition 隊伍。組別介紹、賽季成績、贊助與加入我們。",
    imageData: null,
  },
  logoData: null,
  customSections: [],
};

export async function fetchSiteContent(): Promise<SiteContent> {
  try {
    const d = await apiGet<{ content: SiteContent | null }>("/api/public/site-content");
    if (d.content && typeof d.content === "object") {
      return { ...DEFAULT_SITE_CONTENT, ...d.content };
    }
  } catch { /* fallback 預設內容 */ }
  return DEFAULT_SITE_CONTENT;
}

/** 草稿預覽：幹部/管理員登入後以 /?preview=draft 開官網，讀未發布草稿。
 * 未登入/無權限回 null，呼叫端改顯示已發布內容並提示。 */
export async function fetchDraftPreviewContent(): Promise<SiteContent | null> {
  try {
    const d = await apiGet<{ published: SiteContent | null; draft: SiteContent | null }>(
      "/api/admin/site-content");
    const c = d.draft || d.published;
    return c && typeof c === "object" ? { ...DEFAULT_SITE_CONTENT, ...c } : null;
  } catch {
    return null;
  }
}
