// 官網內容管理（幹部可編輯發布、管理員回復/備份）：內容/造型/動畫/區塊/
// 自訂區塊/AI 介面助理/文件辨識/版本/維護說明。介面全中文、不用寫程式。
import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { useProfile } from "@/context/ProfileContext";
import { processPhotoFile } from "@/lib/public-profile-api";
import { scrollBehavior } from "@/lib/motion";
import { parseJsonInput } from "@/lib/json-input";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { taipeiToday } from "@/lib/format";
import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { DateTime } from "@/components/date-time";
import { AI_KEY_FORMAT_HINT, detectAiProvider, normalizeAiKey, type AiProviderId } from "@/lib/ai-key";
import {
  BLOCK_CATALOG, DEFAULT_SITE_CONTENT, LIST_FIELDS, SECTION_LABELS, STYLE_TEMPLATES, TEXT_FIELDS, bi,
  blockLabel, deleteBlock, deleteCustomSection, deleteSection, mergeSiteContent, restoreResource,
  type Bi, type ListItem, type SiteContent,
} from "@/lib/site-content";
import { matchesQuery } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Plus } from "lucide-react";

interface VersionMeta { id: string; status: string; note: string; created_at: string; published_at: string | null;
  created_by_name?: string | null; summary?: string }
const OfficialSitePreview = lazy(() => import("@/pages/public/OfficialSite"));
interface DocOp { path: string; value: unknown; summary: string; source: string; confidence: string }

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "操作失敗，請檢查網路後再試。");

/** 自動翻譯（單欄）：由 SiteContentAdmin 提供；沒金鑰時後端回中文說明。 */
const TranslateCtx = createContext<((zh: string) => Promise<string>) | null>(null);

function BiField({ label, value, onChange, rows = 2, anchor }: {
  label: string; value: Bi; onChange: (v: Bi) => void; rows?: number; anchor?: string;
}) {
  const translate = useContext(TranslateCtx);
  const [translating, setTranslating] = useState(false);
  const [showEn, setShowEn] = useState(!!(value?.en || "").trim());
  return (
    <div className="grid gap-2" data-field={anchor}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label>{label}</Label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" size="sm" className="min-h-11 rounded-full"
            aria-expanded={showEn} onClick={() => setShowEn((v) => !v)}>
            {showEn ? "收合英文" : (value?.en || "").trim() ? "英文（已填）" : "＋ 英文"}
          </Button>
          {translate && (
            <Button type="button" variant="outline" size="sm" className="min-h-11 rounded-full"
              disabled={translating || !(value?.zh || "").trim()}
              onClick={async () => {
                if ((value?.en || "").trim() &&
                    !window.confirm(`「${label}」英文已有內容，自動翻譯會覆蓋目前英文，確定？`)) return;
                setTranslating(true);
                try {
                  const en = await translate(value.zh);
                  onChange({ zh: value.zh, en }); setShowEn(true);
                  toast.success(`「${label}」已自動翻譯，請檢查後儲存草稿`);
                } catch (err) { toast.error(errMsg(err)); }
                finally { setTranslating(false); }
              }}>
              {translating ? "翻譯中…" : "自動翻譯英文"}
            </Button>
          )}
        </div>
      </div>
      <Textarea rows={rows} value={value?.zh || ""} placeholder="中文（必填）"
        onChange={(e) => onChange({ zh: e.target.value, en: value?.en || "" })} aria-label={`${label}中文`} />
      {showEn && (
        <Textarea rows={rows} value={value?.en || ""} placeholder="English（未填自動顯示中文）"
          aria-label={`${label}英文`}
          onChange={(e) => onChange({ zh: value?.zh || "", en: e.target.value })} lang="en" />
      )}
    </div>
  );
}
function PhotoField({ label, value, onChange }: {
  label: string; value: string | null; onChange: (v: string | null) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}（jpg/png/webp，會自動縮圖）</Label>
      {value && <img src={value} alt={`${label}預覽`} loading="lazy" decoding="async" className="h-28 w-40 max-w-full rounded-xl border bg-muted/40 object-contain" />}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-bold">
          上傳圖片
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              try { onChange(await processPhotoFile(f)); toast.success(`「${label}」上傳成功，記得儲存草稿後發布`); } catch (err) { toast.error(errMsg(err)); }
            }} />
        </label>
        {value && <Button type="button" variant="outline" className="min-h-11 rounded-full" aria-label={`移除${label}`} onClick={() => onChange(null)}>移除</Button>}
      </div>
    </div>
  );
}
function ListShell({ title, children, onAdd, addLabel }: {
  title: string; children: React.ReactNode; onAdd: () => void; addLabel: string;
}) {
  return (
    <Card><CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg">{title}</CardTitle>
        <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={onAdd}><Plus className="mr-1 h-4 w-4" aria-hidden />{addLabel}</Button>
      </CardHeader>
      <CardContent className="grid gap-4">{children}
        <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={onAdd}><Plus className="mr-1 h-4 w-4" aria-hidden />{addLabel}</Button>
      </CardContent></Card>
  );
}
const move = <T,>(arr: T[], i: number, d: number): T[] => {
  const n = [...arr]; const j = i + d;
  if (j < 0 || j >= n.length) return arr;
  [n[i], n[j]] = [n[j], n[i]]; return n;
};
function RowTools({ label, onUp, onDown, onDelete }: { label: string; onUp: () => void; onDown: () => void; onDelete?: () => void }) {
  return (
    <div className="flex gap-2">
      <Button type="button" size="sm" variant="outline" className="min-h-11" aria-label={`上移：${label}`} onClick={onUp}><span aria-hidden>↑</span> 上移</Button>
      <Button type="button" size="sm" variant="outline" className="min-h-11" aria-label={`下移：${label}`} onClick={onDown}><span aria-hidden>↓</span> 下移</Button>
      {onDelete && <Button type="button" size="sm" variant="destructive" className="min-h-11" aria-label={`刪除：${label}`} onClick={onDelete}>刪除</Button>}
    </div>
  );
}

// Office 檔案（docx/pptx/xlsx）在瀏覽器擷取文字：zip + inflate-raw + 去 XML 標籤。
async function extractOfficeText(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const dv = new DataView(buf.buffer);
  const texts: string[] = [];
  let off = 0;
  while (off + 30 <= buf.length && dv.getUint32(off, true) === 0x04034b50) {
    const method = dv.getUint16(off + 8, true);
    const compSize = dv.getUint32(off + 18, true);
    const nameLen = dv.getUint16(off + 26, true);
    const extraLen = dv.getUint16(off + 28, true);
    const name = new TextDecoder().decode(buf.slice(off + 30, off + 30 + nameLen));
    const dataStart = off + 30 + nameLen + extraLen;
    const data = buf.slice(dataStart, dataStart + compSize);
    if (/\.(xml)$/.test(name) && /(document|slide\d+|sharedStrings|sheet\d+)/.test(name)) {
      let raw: Uint8Array = data;
      if (method === 8) {
        const stream = new Blob([data as BlobPart]).stream()
          .pipeThrough(new DecompressionStream("deflate-raw"));
        raw = new Uint8Array(await new Response(stream).arrayBuffer());
      }
      const xml = new TextDecoder().decode(raw);
      texts.push(xml.replace(/<\/(w:p|a:p|row)>/g, "\n").replace(/<[^>]+>/g, " ")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
        .replace(/[ \t]+/g, " ").trim());
    }
    off = dataStart + compSize;
  }
  return texts.filter(Boolean).join("\n\n");
}
const fileToBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1] || "");
  r.onerror = () => reject(new Error("讀取檔案失敗"));
  r.readAsDataURL(file);
});

interface BiPath { path: (string | number)[]; zh: string; en: string }
const isBiNode = (v: unknown): v is Bi =>
  !!v && typeof v === "object" && !Array.isArray(v) &&
  Object.keys(v as object).length === 2 &&
  typeof (v as Bi).zh === "string" && typeof (v as Bi).en === "string";
function collectBiPaths(root: unknown, path: (string | number)[] = [], out: BiPath[] = []): BiPath[] {
  if (isBiNode(root)) { out.push({ path, zh: root.zh, en: root.en }); return out; }
  if (Array.isArray(root)) root.forEach((v, i) => collectBiPaths(v, [...path, i], out));
  else if (root && typeof root === "object") {
    for (const [k, v] of Object.entries(root)) {
      if (k === "photoData" || k === "imageData" || k === "logoData") continue;
      collectBiPaths(v, [...path, k], out);
    }
  }
  return out;
}
const pathLabel = (path: (string | number)[]) => {
  const textKey = path[0] === "texts" && typeof path[1] === "string"
    ? TEXT_FIELDS.find((f) => f.key === path[1]) : undefined;
  if (textKey) return `${textKey.group}・${textKey.label}`;
  const listKey = path[0] === "lists" && typeof path[1] === "string"
    ? LIST_FIELDS.find((f) => f.key === path[1]) : undefined;
  if (listKey) return `${listKey.group}・${listKey.label}`;
  return path.join(" › ");
};


/* ---------- B 方案：官網區塊樹 ---------- */
interface EditorNode { id: string; label: string; anchor?: string; group?: string }
const EDITOR_NODES: EditorNode[] = [
  { id: "hero", label: "主視覺與統計", anchor: "hero", group: "官網區塊" },
  { id: "game", label: "機器人試開遊戲", anchor: "game", group: "官網區塊" },
  { id: "visitor", label: "訪客分流", anchor: "visitor", group: "官網區塊" },
  { id: "about", label: "關於我們", anchor: "about", group: "官網區塊" },
  { id: "culture", label: "隊伍理念", anchor: "culture", group: "官網區塊" },
  { id: "teams", label: "組別與技能樹", anchor: "teams", group: "官網區塊" },
  { id: "seasons", label: "賽季歷程", anchor: "seasons", group: "官網區塊" },
  { id: "countdown", label: "2027 展望與倒數", anchor: "season-calendar", group: "官網區塊" },
  { id: "outreach", label: "推廣活動", anchor: "outreach", group: "官網區塊" },
  { id: "sponsors", label: "贊助我們", anchor: "sponsors", group: "官網區塊" },
  { id: "members", label: "隊員與指導老師", anchor: "members", group: "官網區塊" },
  { id: "join", label: "加入我們（招募）", anchor: "join", group: "官網區塊" },
  { id: "faq", label: "常見問題", anchor: "faq", group: "官網區塊" },
  { id: "media", label: "媒體紀錄", anchor: "media", group: "官網區塊" },
  { id: "platform", label: "隊員平台入口", anchor: "platform", group: "官網區塊" },
  { id: "news", label: "最新消息", anchor: "news", group: "官網區塊" },
  { id: "photos", label: "照片牆", anchor: "photos", group: "官網區塊" },
  { id: "footer", label: "頁首、頁尾與聯絡", group: "官網區塊" },
  { id: "style", label: "造型模板與動畫", group: "工具" },
  { id: "sections", label: "區塊管理與可用資源", group: "工具" },
  { id: "ai", label: "AI 助理與我的金鑰", group: "工具" },
  { id: "doc", label: "文件辨識", group: "工具" },
  { id: "versions", label: "版本與備份", group: "工具" },
  { id: "all", label: "全部文字欄位", group: "工具" },
  { id: "guide", label: "維護說明", group: "工具" },
];
const GROUP_NODE: Record<string, string> = {
  "頁首與導覽": "footer", "主視覺 Hero": "hero", "訪客分流": "visitor",
  "關於我們": "about", "隊伍理念": "culture", "組別介紹": "teams", "技能樹": "teams",
  "賽季歷程與成績": "seasons", "2027 展望與倒數": "countdown", "推廣活動": "outreach",
  "贊助我們": "sponsors", "隊員與指導老師": "members", "加入我們": "join",
  "常見問題": "faq", "媒體紀錄": "media", "隊員平台入口": "platform",
  "最新消息與照片牆": "news", "頁尾": "footer",
};
const KEY_NODE: Record<string, string> = {
  eyebrowVisitor: "visitor", eyebrowAbout: "about", watermarkAbout: "about",
  eyebrowCulture: "culture", watermarkCulture: "culture",
  eyebrowTeams: "teams", watermarkTeams: "teams", eyebrowSkill: "teams",
  eyebrowSeasons: "seasons", watermarkSeasons: "seasons", eyebrowCountdown: "countdown",
  eyebrowOutreach: "outreach", watermarkOutreach: "outreach",
  eyebrowSponsors: "sponsors", watermarkSponsor: "sponsors",
  eyebrowMembers: "members", watermarkMembers: "members",
  eyebrowJoin: "join", watermarkJoin: "join", eyebrowFaq: "faq", watermarkFaq: "faq",
  eyebrowMedia: "media", watermarkMedia: "media", eyebrowNews: "news",
  eyebrowPhotos: "photos", photosTitle: "photos", platformEyebrow: "platform",
};
const textFieldNode = (f: { key: string; group: string }) =>
  KEY_NODE[f.key] || GROUP_NODE[f.group] || "all";

/* ---------- 變更清單（與已發布版比對） ---------- */
const TOP_LABELS: Record<string, string> = {
  hero: "主視覺", stats: "統計數字", countdown: "倒數設定", texts: "區塊文字",
  nav: "導覽列", lists: "卡片清單", news: "最新消息", photos: "照片牆",
  sponsors: "贊助牆", seasons: "賽季歷程", history: "歷史沿革", groups: "組別介紹",
  outreach: "推廣活動", faqs: "常見問題", mediaLinks: "媒體連結", contact: "聯絡方式",
  seo: "分享設定", logoData: "Logo", style: "造型", animation: "動畫", theme: "主題色",
  sections: "區塊開關排序", customSections: "自訂區塊", blocks: "細區塊", resourceBin: "可用資源區",
};
const LEAF_LABELS: Record<string, string> = {
  zh: "中文", en: "英文", title: "標題", desc: "說明", label: "標籤", badge: "徽章",
  title1: "主標題第一行", title2: "主標題第二行", slogan: "口號", href: "連結",
  value: "數字", suffix: "單位", enabled: "顯示開關", targetAt: "目標日期時間",
  expiredTitle: "到期標題", expiredDesc: "到期說明", imageData: "圖片", photoData: "照片",
  logoData: "Logo", accent: "主題色", heroDark: "深色 Hero", titleScale: "標題大小",
  fontScale: "字級", radius: "圓角", spacing: "間距", bgIntensity: "背景強度",
  cardStyle: "卡片樣式", effect: "動畫效果", speed: "動畫速度", intensity: "動畫強度",
  trigger: "動畫觸發", visible: "顯示", pinned: "置頂", date: "日期", body: "內文",
  caption: "照片說明", name: "名稱", year: "年份", events: "賽事", work: "工作內容",
  skills: "技能標籤", fit: "適合對象", q: "問題", a: "回答", url: "網址",
  email: "聯絡信箱", instagram: "Instagram", facebook: "Facebook", tag: "標籤",
  points: "要點", text: "內容", type: "版型", cards: "卡片", buttons: "按鈕",
};
interface ChangeEntry { path: (string | number)[]; label: string }
function changeLabel(path: (string | number)[]): string {
  if (path[0] === "texts" && typeof path[1] === "string") {
    const f = TEXT_FIELDS.find((x) => x.key === path[1]);
    if (f) return `${f.group}・${f.label}${path[2] ? `（${LEAF_LABELS[String(path[2])] || path[2]}）` : ""}`;
  }
  if (path[0] === "lists" && typeof path[1] === "string") {
    const f = LIST_FIELDS.find((x) => x.key === path[1]);
    if (f) return `${f.group}・${f.label}${typeof path[2] === "number" ? ` 第 ${path[2] + 1} 項` : ""}` +
      (path[3] ? `・${LEAF_LABELS[String(path[3])] || path[3]}` : "") +
      (path[4] ? `（${LEAF_LABELS[String(path[4])] || path[4]}）` : "");
  }
  return path.map((k, i) => i === 0 ? (TOP_LABELS[String(k)] || String(k))
    : typeof k === "number" ? `第 ${k + 1} 項` : (LEAF_LABELS[String(k)] || String(k))).join("・");
}
function diffContent(a: unknown, b: unknown, path: (string | number)[], out: ChangeEntry[]) {
  if (out.length >= 200) return;
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  const aObj = a && typeof a === "object", bObj = b && typeof b === "object";
  if (!aObj || !bObj || Array.isArray(a) !== Array.isArray(b)) {
    out.push({ path, label: changeLabel(path) }); return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) { out.push({ path, label: `${changeLabel(path)}（項目數量 ${a.length} → ${b.length}）` }); return; }
    a.forEach((v, i) => diffContent(v, b[i], [...path, i], out));
    return;
  }
  const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
  for (const k of keys) {
    if (k === "activeMemberCount") continue;
    diffContent((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], [...path, k], out);
  }
}
const docPathLabel = (path: string) => {
  const parts = path.split(".");
  if (parts[0] === "texts" && parts[1]) {
    const f = TEXT_FIELDS.find((x) => x.key === parts[1]);
    if (f) return `${f.group}・${f.label}`;
  }
  if (parts[0] === "lists" && parts[1]) {
    const f = LIST_FIELDS.find((x) => x.key === parts[1]);
    if (f) return `${f.group}・${f.label}`;
  }
  return changeLabel(parts.map((x) => /^\d+$/.test(x) ? Number(x) : x));
};
const readableValue = (v: unknown): string => {
  if (isBiNode(v)) return v.en.trim() ? `${v.zh}（英文：${v.en}）` : v.zh;
  if (typeof v === "string") return v.length > 200 ? `${v.slice(0, 200)}…` : v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `共 ${v.length} 項：${v.map(readableValue).join("；").slice(0, 200)}`;
  if (v && typeof v === "object") {
    return Object.entries(v as Record<string, unknown>)
      .filter(([k]) => !/data$/i.test(k))
      .map(([k, val]) => `${LEAF_LABELS[k] || k}：${readableValue(val)}`).join("；").slice(0, 300);
  }
  return "";
};

export default function SiteContentAdmin() {
  const { profile } = useProfile();
  // 自動暫存綁帳號（比照程式草稿）：共用電腦換幹部登入，不會救回前一人
  // 未儲存的官網修改；舊版未綁帳號的暫存不沿用、直接清除。
  const autosaveKey = `frc.cmsAutosave.${profile?.id || "anon"}`;
  const profileIdRef = useRef(profile?.id);
  profileIdRef.current = profile?.id;
  // 載入當下的帳號：跨分頁換帳號後，在重新載入前不把前一人的
  // 未儲存修改寫進新帳號的暫存、也不刪新帳號的暫存（比照課程編輯器）。
  const loadedProfileRef = useRef<string | undefined>(undefined);
  const [content, setContent] = useState<SiteContent>(clone(DEFAULT_SITE_CONTENT));
  const [versions, setVersions] = useState<VersionMeta[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState("hero");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiSummary, setAiSummary] = useState<string[]>([]);
  const [aiKey, setAiKey] = useState("");
  const [showAiKey, setShowAiKey] = useState(false);
  const [aiProvider, setAiProvider] = useState("gemini");
  const [aiModel, setAiModel] = useState("gemini-2.5-flash");
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [aiUsage, setAiUsage] = useState<{ today: number; limit: number } | null>(null);
  const [aiProviders, setAiProviders] = useState<
    { key: string; label: string; defaultModel: string; image: boolean; pdf: boolean }[]>([]);
  const [textSearch, setTextSearch] = useState("");
  const [pendingTr, setPendingTr] = useState<
    { path: (string | number)[]; zh: string; oldEn: string; newEn: string; checked: boolean }[] | null>(null);
  const [docOps, setDocOps] = useState<DocOp[]>([]);
  const [docChecked, setDocChecked] = useState<boolean[]>([]);
  const [docNotes, setDocNotes] = useState<string[]>([]);
  const [docExcluded, setDocExcluded] = useState<{ path: string; reason: string }[]>([]);
  const [keepFile, setKeepFile] = useState(false);
  const [docFiles, setDocFiles] = useState<{ id: string; file_name: string; created_at: string }[]>([]);
  const importRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await apiGet<{ published: SiteContent | null; draft: SiteContent | null;
        versions: VersionMeta[]; aiConfigured: boolean; isAdmin: boolean }>("/api/admin/site-content");
      const normalize = (raw: SiteContent | null) => {
        const loaded = clone(mergeSiteContent(raw || DEFAULT_SITE_CONTENT));
        delete loaded.activeMemberCount; // 自動計算值不進草稿
        loaded.stats = (loaded.stats || []).map((x) =>
          x.auto === "activeMembers" || (x.suffix?.zh || "").trim() === "組"
            || (x.label?.zh || "").includes("程式配電／加工繪圖")
            ? { value: 0, suffix: bi(" 人"), label: bi("目前在隊成員", "Active members"), auto: "activeMembers" as const }
            : x);
        if (!loaded.stats.some((x) => x.auto === "activeMembers")) {
          loaded.stats = [...loaded.stats,
            { value: 0, suffix: bi(" 人"), label: bi("目前在隊成員", "Active members"), auto: "activeMembers" as const }];
        }
        return loaded;
      };
      const loaded = normalize(d.draft || d.published);
      loadedProfileRef.current = profileIdRef.current;
      setContent(loaded);
      setPublishedSnap(normalize(d.published));
      setSavedSnap(loaded);
      // 偵測上次未儲存的自動暫存（每次載入都查，跨分頁換帳號後
      // 也能提示新帳號自己的暫存；與目前草稿相同或損壞就不提示）。
      try {
        try { localStorage.removeItem("frc.cmsAutosave"); } catch { /* ignore */ }
        const rawAuto = localStorage.getItem(
          `frc.cmsAutosave.${profileIdRef.current || "anon"}`);
        const auto = rawAuto ? JSON.parse(rawAuto) as
          { content: SiteContent; at?: string } : null;
        if (auto?.content && typeof auto.content === "object"
          && JSON.stringify(normalize(auto.content)) !== JSON.stringify(loaded)) {
          setAutosaveRestore({ content: normalize(auto.content), at: auto.at });
        } else setAutosaveRestore(null);
      } catch { setAutosaveRestore(null); /* 暫存損壞就忽略 */ }
      setVersions(d.versions || []); setAiConfigured(!!d.aiConfigured); setIsAdmin(!!d.isAdmin);
      try {
        const a = await apiGet<{ aiSettings: {
          configured: boolean; provider: string; model: string; baseUrl: string;
          usageToday: number; dailyLimit: number;
          providers: { key: string; label: string; defaultModel: string; image: boolean; pdf: boolean }[];
        } }>("/api/admin/site-content/ai-settings");
        setAiConfigured(a.aiSettings.configured);
        setAiProvider(a.aiSettings.provider);
        setAiModel(a.aiSettings.model);
        setAiBaseUrl(a.aiSettings.baseUrl || "");
        setAiUsage({ today: a.aiSettings.usageToday, limit: a.aiSettings.dailyLimit });
        setAiProviders(a.aiSettings.providers || []);
      } catch { /* AI 設定載入失敗不擋內容管理 */ }
      setError(null);
    } catch (e) { setError(errMsg(e)); }
  }, [autosaveKey]);
  useEffect(() => { void load(); }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const saveDraft = () => run(async () => {
    await apiPost("/api/admin/site-content/draft", { content });
    // 已存草稿取代舊自動暫存（含救回提示待決的那份），一併清除。
    setAutosaveRestore(null);
    try { localStorage.removeItem(autosaveKey); } catch { /* ignore */ }
    setSavedSnap(clone(content));
    toast.success("草稿已儲存（尚未發布，官網不受影響）"); await load();
  });
  // 全螢幕預覽：同頁全版覆蓋層顯示目前編輯內容（含未儲存修改，即時反映）。
  // 不另開分頁——iOS Safari 對 window.open 後非同步跳轉常開空白頁/被擋，
  // 且新分頁看不到未儲存內容。支援 Fullscreen API 時進真全螢幕，
  // 不支援（iOS Safari）時覆蓋層本身即全版，功能一致。
  const [fullPreview, setFullPreview] = useState(false);
  const fullPreviewRef = useRef<HTMLDivElement>(null);
  const nativeFsRef = useRef(false);
  const openFullPreview = () => setFullPreview(true);
  const closeFullPreview = useCallback(() => {
    nativeFsRef.current = false;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    setFullPreview(false);
  }, []);
  useEffect(() => {
    if (!fullPreview) return;
    const el = fullPreviewRef.current;
    // 焦點管理（aria-modal 自訂 dialog，Radix 以外兩處之一，另一處
    // LegalNotice 法律彈窗）：開啟時記下
    // 觸發元素並把焦點移入關閉鈕，Tab 陷阱在覆蓋層內，關閉後回復觸發元素。
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement : null;
    el?.querySelector<HTMLElement>("[data-full-preview-close]")?.focus();
    // 嘗試真全螢幕；失敗（iOS Safari 等）維持全版覆蓋層，不報錯。
    el?.requestFullscreen?.().then(() => { nativeFsRef.current = true; }).catch(() => {});
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { closeFullPreview(); return; }
      if (e.key !== "Tab" || !el) return;
      const focusables = Array.from(el.querySelectorAll<HTMLElement>(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
      )).filter((n) => n.getClientRects().length > 0);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !el.contains(active))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (active === last || !el.contains(active))) {
        e.preventDefault(); first.focus();
      }
    };
    const onFsChange = () => {
      // 使用者在真全螢幕按 ESC/手勢退出時，同步關閉覆蓋層。
      if (nativeFsRef.current && !document.fullscreenElement) {
        nativeFsRef.current = false;
        setFullPreview(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFsChange);
      // 關閉後焦點回復開啟前的觸發元素（仍在文件內才回復）。
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [fullPreview, closeFullPreview]);
  const publish = () => run(async () => {
    if (!window.confirm("確定發布目前內容到官網？發布後訪客立刻看得到。")) return;
    await apiPost("/api/admin/site-content/publish", { content });
    setAutosaveRestore(null);
    try { localStorage.removeItem(autosaveKey); } catch { /* ignore */ }
    setPublishedSnap(clone(content)); setSavedSnap(clone(content));
    toast.success("已發布到官網"); await load();
  });
  const set = (patch: Partial<SiteContent>) => setContent((c) => ({ ...c, ...patch }));
  const auditOp = (op: string, refId?: string, label?: string) => {
    void apiPost("/api/admin/site-content/editor-op", { op, refId, label }).catch(() => {});
  };
  // 取消編輯：捨棄未儲存變更，回到上次儲存的草稿（或已發布）狀態；已發布內容不受影響。
  const cancelEdit = () => {
    if (!savedSnap) return;
    if (!window.confirm("取消編輯？未儲存的修改會被捨棄，回到上次儲存的狀態。已發布的官網內容不受影響。")) return;
    setContent(clone(savedSnap));
    setPendingTr(null); setShowChanges(false); setAutosaveRestore(null);
    try { localStorage.removeItem(autosaveKey); } catch { /* ignore */ }
    auditOp("cancel");
    toast.success("已取消編輯，回到上次儲存的狀態");
  };
  const removeBlock = (blockId: string) => {
    if (!window.confirm(`刪除「${blockLabel(blockId)}」？刪除後官網不顯示這一小區，內容會保留在「可用資源區」，之後可加回。`)) return;
    setContent((c) => deleteBlock(c, blockId));
    auditOp("block_delete", blockId, blockLabel(blockId));
    toast.success(`已刪除「${blockLabel(blockId)}」，可在可用資源區加回（儲存草稿後生效）`);
  };
  const removeSection = (sectionId: string) => {
    const label = SECTION_LABELS[sectionId] || sectionId;
    if (!window.confirm(`刪除整個「${label}」區塊？刪除後官網不顯示，內容保留在「可用資源區」，之後可加回。`)) return;
    setContent((c) => deleteSection(c, sectionId));
    auditOp("section_delete", sectionId, label);
    toast.success(`已刪除「${label}」，可在可用資源區加回（儲存草稿後生效）`);
  };
  const restoreItem = (itemId: string, position: "original" | "end") => {
    const item = content.resourceBin.find((x) => x.id === itemId);
    if (!item) return;
    setContent((c) => restoreResource(c, itemId, position));
    auditOp(item.kind === "block" ? "block_restore" : item.kind === "section" ? "section_restore" : "custom_restore",
      item.refId, item.label);
    toast.success(`已加回「${item.label}」（內容為刪除前版本，儲存草稿後生效）`);
  };

  // 英文自動翻譯：只產生譯文對照，幹部勾選確認後才套用到目前編輯內容（草稿），不直接發布。
  const translateItems = useCallback(async (items: { id: string; zh: string }[]) => {
    const out = new Map<string, string>();
    for (let i = 0; i < items.length; i += 60) {
      const d = await apiPost<{ translations: { id: string; en: string }[] }>(
        "/api/admin/site-content/translate", { items: items.slice(i, i + 60) });
      for (const t of d.translations || []) out.set(t.id, t.en);
    }
    return out;
  }, []);
  const translateOne = useCallback(async (zh: string) => {
    const m = await translateItems([{ id: "single", zh }]);
    const en = m.get("single");
    if (!en) throw new Error("AI 未回傳譯文，未套用任何翻譯。");
    return en;
  }, [translateItems]);
  const missingEn = useMemo(() =>
    collectBiPaths(content).filter((x) => x.zh.trim() && !x.en.trim()), [content]);
  const translateAll = (overwrite: boolean) => run(async () => {
    const targets = collectBiPaths(content)
      .filter((x) => x.zh.trim() && (overwrite || !x.en.trim()));
    if (!targets.length) { toast.success("沒有需要翻譯的欄位（英文都已填寫）"); return; }
    if (overwrite && !window.confirm(
      `將重新翻譯全部 ${targets.length} 個英文欄位，包含已手動填寫的英文。譯文會先顯示對照，你勾選確認後才套用到草稿，不會直接發布。確定？`)) return;
    const m = await translateItems(targets.map((x, i) => ({ id: String(i), zh: x.zh })));
    const rows = targets
      .map((x, i) => ({ path: x.path, zh: x.zh, oldEn: x.en, newEn: m.get(String(i)) || "", checked: true }))
      .filter((x) => x.newEn && x.newEn !== x.oldEn);
    if (!rows.length) { toast.success("譯文與現有英文相同，沒有需要套用的變更"); return; }
    setPendingTr(rows);
    toast.success(`已翻譯 ${rows.length} 項，請檢查對照後套用到草稿`);
  });
  const applyTranslations = () => {
    if (!pendingTr) return;
    const next = clone(content) as unknown as Record<string, unknown>;
    let applied = 0;
    for (const row of pendingTr) {
      if (!row.checked) continue;
      let cur: unknown = next;
      for (const k of row.path) cur = (cur as Record<string, unknown>)[k as string];
      if (isBiNode(cur)) { (cur as Bi).en = row.newEn; applied++; }
    }
    setContent(next as unknown as SiteContent);
    setPendingTr(null);
    toast.success(`已套用 ${applied} 項譯文到編輯內容，請按「儲存草稿」→「預覽草稿」檢查後再發布`);
  };


  /* ---------- B 方案：狀態、變更清單、未儲存保護、搜尋 ---------- */
  const [publishedSnap, setPublishedSnap] = useState<SiteContent | null>(null);
  const [savedSnap, setSavedSnap] = useState<SiteContent | null>(null);
  const [showChanges, setShowChanges] = useState(false);
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [previewWidth, setPreviewWidth] = useState<"desktop" | "mobile">(
    () => (typeof window !== "undefined" && window.innerWidth < 768 ? "mobile" : "desktop"));
  const [previewLang, setPreviewLang] = useState<"zh" | "en">("zh");
  const [searchQ, setSearchQ] = useState("");
  const [autosaveRestore, setAutosaveRestore] = useState<
    { content: SiteContent; at?: string } | null>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  // 焦點不被遮擋（WCAG 2.4.11）：sticky 工具列高度隨寬度換行變動，
  // 量測後寫入 --cms-scroll-pad-top，globals.css 以 :has() 套到
  // html scroll-padding-top，Tab 捲入的欄位不會停在工具列底下。
  useEffect(() => {
    const measure = () => {
      const el = toolbarRef.current;
      if (!el) return;
      document.documentElement.style.setProperty(
        "--cms-scroll-pad-top", `${el.offsetHeight + 16}px`);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      document.documentElement.style.removeProperty("--cms-scroll-pad-top");
    };
  }, [!!content, aiConfigured]);

  const changes = useMemo<ChangeEntry[]>(() => {
    if (!publishedSnap) return [];
    const out: ChangeEntry[] = [];
    diffContent(publishedSnap, content, [], out);
    return out;
  }, [publishedSnap, content]);
  const dirty = !!savedSnap && JSON.stringify(savedSnap) !== JSON.stringify(content);

  // 自動暫存：改了還沒存草稿就先存在本機瀏覽器，重新整理/當機可救回。
  // 救回提示待決時不刪暫存（再重新整理仍可救）；跨分頁換帳號後、
  // 重新載入前不寫入/刪除新帳號的暫存。
  useEffect(() => {
    if (!savedSnap || autosaveRestore
      || loadedProfileRef.current !== profile?.id) return;
    try {
      if (dirty) localStorage.setItem(autosaveKey,
        JSON.stringify({ content, at: new Date().toISOString() }));
      else localStorage.removeItem(autosaveKey);
    } catch { /* 暫存失敗不擋編輯 */ }
  }, [content, dirty, savedSnap, autosaveKey, autosaveRestore, profile?.id]);
  useUnsavedWarning(dirty);

  const revertChange = (entry: ChangeEntry) => {
    if (!publishedSnap) return;
    const next = clone(content) as unknown as Record<string, unknown>;
    let src: unknown = publishedSnap;
    for (const k of entry.path) src = (src as Record<string, unknown>)?.[k as string];
    let cur: Record<string, unknown> = next;
    for (const k of entry.path.slice(0, -1)) cur = cur[k as string] as Record<string, unknown>;
    const last = entry.path[entry.path.length - 1];
    if (src === undefined) delete cur[last as string];
    else cur[last as string] = clone(src);
    setContent(next as unknown as SiteContent);
    toast.success(`已還原「${entry.label}」為已發布內容`);
  };

  const goNode = useCallback((id: string, fieldKey?: string) => {
    setTab(id); setMobileView("edit"); setSearchQ("");
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
    if (fieldKey) {
      window.setTimeout(() => {
        const el = document.querySelector(`[data-field="${fieldKey}"]`);
        if (el) {
          el.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
          el.classList.add("ring-2", "ring-primary", "rounded-xl");
          window.setTimeout(() => el.classList.remove("ring-2", "ring-primary", "rounded-xl"), 2500);
        }
      }, 150);
    }
  }, []);

  // 預覽自動捲到目前編輯區塊
  useEffect(() => {
    const node = EDITOR_NODES.find((n) => n.id === tab);
    const box = previewScrollRef.current;
    if (!node?.anchor || !box) return;
    const t = window.setTimeout(() => {
      const el = box.querySelector(`#${CSS.escape(node.anchor!)}`);
      if (el) el.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
      else box.scrollTo({ top: 0, behavior: scrollBehavior() });
    }, 250);
    return () => window.clearTimeout(t);
  }, [tab, mobileView, previewWidth]);

  const searchIndex = useMemo(() => {
    const items: { label: string; node: string; fieldKey?: string; keywords: string }[] = [];
    for (const n of EDITOR_NODES) items.push({ label: n.label, node: n.id, keywords: n.label });
    for (const f of TEXT_FIELDS) items.push({
      label: `${f.group}・${f.label}`, node: textFieldNode(f), fieldKey: f.key,
      keywords: `${f.group}${f.label}` });
    for (const f of LIST_FIELDS) items.push({
      label: `${f.group}・${f.label}`, node: GROUP_NODE[f.group] || "all",
      keywords: `${f.group}${f.label}` });
    items.push(
      { label: "招募狀態與說明", node: "join", fieldKey: "joinDesc", keywords: "招募加入說明會" },
      { label: "新增消息", node: "news", keywords: "消息公告新聞" },
      { label: "換照片／照片牆", node: "photos", keywords: "照片圖片上傳" },
      { label: "造型模板", node: "style", keywords: "模板造型顏色主題電競櫻花" },
      { label: "倒數日期設定", node: "countdown", keywords: "倒數日期時間秒" },
      { label: "我的 AI 金鑰", node: "ai", keywords: "金鑰api供應商deepseekgemini" },
      { label: "贊助夥伴牆", node: "sponsors", keywords: "贊助廠商logo感謝牆" },
      { label: "聯絡信箱與社群連結", node: "footer", keywords: "信箱emailigfb聯絡" },
    );
    return items;
  }, []);
  const searchResults = searchQ.trim()
    ? searchIndex.filter((x) => matchesQuery(searchQ, [x.label, x.keywords])).slice(0, 12)
    : [];

  if (error) return <p role="alert" className="p-6 font-medium text-destructive">{error}（此頁限幹部/管理員）</p>;
  const currentNode = EDITOR_NODES.find((n) => n.id === tab) || EDITOR_NODES[0];
  const statusText = dirty ? "有未儲存的修改"
    : changes.length ? `草稿已儲存，${changes.length} 項變更尚未發布`
    : "已發布版本，無待發布變更";

  return (
    <TranslateCtx.Provider value={translateOne}>
    <div className="mx-auto grid w-full max-w-[1600px] gap-4 p-3 pb-36 sm:p-4 [&_button]:[min-height:44px] [&_input]:max-w-full [&_select]:max-w-full [&_textarea]:max-w-full">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black">官網內容管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            左邊選官網區塊、只改一區，右邊即時預覽。改完儲存草稿，確認後發布；改錯可在「版本與備份」回復。
          </p>
        </div>
        <span aria-live="polite" className={`rounded-full px-3 py-2 text-sm font-bold ${
          dirty ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100"
            : changes.length ? "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100"
            : "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100"}`}>
          {statusText}
        </span>
      </div>

      {/* 常駐工具列：搜尋、常用操作、翻譯、變更清單 */}
      <div ref={toolbarRef} data-cms-toolbar className="sticky top-0 z-30 grid gap-2 rounded-2xl border bg-background/95 p-3 shadow-sm backdrop-blur">
        <div className="relative">
          <Input value={searchQ} aria-label="搜尋欄位或功能"
            placeholder="搜尋要改的東西（例如：招募、頁尾、照片、倒數、金鑰）"
            className="min-h-11" onChange={(e) => setSearchQ(e.target.value)} type="search" autoComplete="off" enterKeyHint="search"
            onKeyDown={(e) => { if (e.key === "Escape" && searchQ) setSearchQ(""); if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
          {searchResults.length > 0 && (
            <div className="absolute inset-x-0 top-full z-40 mt-1 grid max-h-80 overflow-y-auto rounded-xl border bg-background shadow-lg">
              {searchResults.map((r, i) => (
                <button key={i} type="button"
                  className="min-h-11 px-4 py-2 text-left text-sm font-medium hover:bg-muted"
                  onClick={() => goNode(r.node, r.fieldKey)}>{r.label}</button>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="rounded-full"
            onClick={() => goNode("join", "joinDesc")}>改招募狀態</Button>
          <Button type="button" variant="outline" className="rounded-full" onClick={() => {
            set({ news: [{ id: `n${Date.now()}`, title: bi(""), body: bi(""), photoData: null,
              pinned: false, date: taipeiToday() }, ...content.news] });
            goNode("news");
          }}><Plus className="mr-1 h-4 w-4" aria-hidden />新增消息</Button>
          <Button type="button" variant="outline" className="rounded-full"
            onClick={() => goNode("photos")}>換照片</Button>
          <Button type="button" variant="outline" className="rounded-full"
            onClick={() => goNode("style")}>套造型模板</Button>
          <Button type="button" variant="outline" className="rounded-full"
            onClick={() => goNode("countdown")}>設倒數</Button>
          <Button type="button" variant="outline" className="rounded-full" disabled={busy}
            onClick={() => translateAll(false)}>
            一鍵翻譯未填英文（{missingEn.length} 項）
          </Button>
          <Button type="button" variant="ghost" className="rounded-full" disabled={busy}
            onClick={() => translateAll(true)}>重翻全部英文</Button>
          <Button type="button" variant={showChanges ? "default" : "outline"}
            className="rounded-full" aria-expanded={showChanges}
            onClick={() => setShowChanges((v) => !v)}>
            變更清單（{changes.length}）
          </Button>
        </div>
        {!aiConfigured && (
          <p className="text-sm text-muted-foreground">
            你尚未設定自己的 AI 金鑰，自動翻譯／AI 助理／文件辨識停用中（人工編輯不受影響）。
            <button type="button" className="ml-1 min-h-11 font-bold underline"
              onClick={() => goNode("ai")}>去設定我的金鑰</button>
          </p>
        )}
      </div>

      {autosaveRestore && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <span className="flex-1 font-bold">偵測到上次未儲存的自動暫存
            {autosaveRestore.at ? <>（<DateTime value={autosaveRestore.at} withTime />）</> : ""}，要救回嗎？</span>
          <Button type="button" className="rounded-full" onClick={() => {
            setContent(autosaveRestore.content); setAutosaveRestore(null);
            toast.success("已救回自動暫存，請檢查後儲存草稿");
          }}>救回暫存</Button>
          <Button type="button" variant="outline" className="rounded-full" onClick={() => {
            setAutosaveRestore(null);
            try { localStorage.removeItem(autosaveKey); } catch { /* ignore */ }
          }}>不用了</Button>
        </div>
      )}

      {showChanges && (
        <Card><CardHeader><CardTitle as="h2" className="text-lg">變更清單（與已發布版比對）</CardTitle>
          <CardDescription>發布前先看改了哪幾項；不想要的項目可逐項還原為已發布內容。</CardDescription></CardHeader>
          <CardContent className="grid gap-2">
            {changes.length === 0 && <p className="text-sm text-muted-foreground">目前沒有待發布變更。</p>}
            {changes.map((c, i) => (
              <div key={i} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border px-3 py-1 text-sm">
                <span className="flex-1 font-medium">{c.label}</span>
                <Button type="button" size="sm" variant="outline" className="rounded-full"
                  onClick={() => revertChange(c)}>還原此項</Button>
              </div>
            ))}
          </CardContent></Card>
      )}

      {pendingTr && (
        <div className="grid gap-3 rounded-2xl border bg-muted/30 p-4">
          <p className="font-bold">譯文對照（{pendingTr.length} 項）——勾選要套用的項目（先進草稿，不直接發布）</p>
          <div className="grid max-h-96 gap-3 overflow-y-auto pr-1">
            {pendingTr.map((row, i) => (
              <label key={i} className="grid cursor-pointer gap-1 rounded-xl border bg-background p-3 text-sm">
                <span className="flex items-center gap-2 font-bold">
                  <input type="checkbox" className="h-5 w-5" checked={row.checked}
                    onChange={(e) => setPendingTr((rows) => rows?.map((r, j) =>
                      j === i ? { ...r, checked: e.target.checked } : r) ?? null)} />
                  {pathLabel(row.path)}
                </span>
                <span>中文：{row.zh}</span>
                {row.oldEn.trim() && <span className="text-muted-foreground">目前英文：{row.oldEn}</span>}
                <span>新譯文：{row.newEn}</span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="rounded-full" onClick={applyTranslations}>
              套用勾選譯文到草稿
            </Button>
            <Button type="button" variant="outline" className="rounded-full"
              onClick={() => setPendingTr(null)}>取消</Button>
          </div>
        </div>
      )}

      {/* 手機：區塊下拉 + 編輯/預覽切換 */}
      <div className="grid gap-2 lg:hidden">
        <Label htmlFor="node-select">選擇要編輯的官網區塊</Label>
        <select id="node-select" className="min-h-11 w-full rounded-md border bg-background px-3"
          value={tab} onChange={(e) => goNode(e.target.value)}>
          {EDITOR_NODES.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
        </select>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="編輯或預覽" onKeyDown={radioGroupKeyDown}>
          <Button type="button" variant={mobileView === "edit" ? "default" : "outline"} role="radio"
            aria-checked={mobileView === "edit"} tabIndex={radioTabIndex(0, mobileView === "edit" ? 0 : 1)}
            className="rounded-full" aria-label="編輯官網內容" onClick={() => setMobileView("edit")}>編輯</Button>
          <Button type="button" variant={mobileView === "preview" ? "default" : "outline"} role="radio"
            aria-checked={mobileView === "preview"} tabIndex={radioTabIndex(1, mobileView === "edit" ? 0 : 1)}
            className="rounded-full" aria-label="即時預覽官網" onClick={() => setMobileView("preview")}>即時預覽</Button>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[220px_minmax(0,1fr)_minmax(340px,440px)]">
        {/* 區塊樹（桌面） */}
        <nav aria-label="官網區塊" className="sticky top-36 hidden max-h-[calc(100vh-160px)] overflow-y-auto rounded-2xl border p-2 lg:block">
          {["官網區塊", "工具"].map((g) => (
            <div key={g} className="mb-2">
              <p className="px-2 py-1 text-xs font-black tracking-wider text-muted-foreground">{g}</p>
              {EDITOR_NODES.filter((n) => n.group === g).map((n) => (
                <button key={n.id} type="button" aria-current={tab === n.id ? "page" : undefined}
                  className={`flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-bold ${
                    tab === n.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                  onClick={() => goNode(n.id)}>{n.label}</button>
              ))}
            </div>
          ))}
        </nav>

        {/* 編輯區：一次只編一區 */}
        <div className={`grid min-w-0 gap-6 ${mobileView === "preview" ? "hidden lg:grid" : ""}`}>
          <h2 className="text-xl font-black">{currentNode.label}</h2>

      <>
        {tab === "hero" && (
        <Card><CardHeader><CardTitle className="text-lg">主視覺 Hero</CardTitle>
          <CardDescription>首頁最上方的大標題區。</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <BiField label="小徽章文字" value={content.hero.badge} rows={1}
              onChange={(v) => set({ hero: { ...content.hero, badge: v } })} />
            <div className="grid gap-2"><Label>主標題第一行</Label>
              <Input aria-label="主標題第一行" value={content.hero.title1} onChange={(e) => set({ hero: { ...content.hero, title1: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>主標題第二行</Label>
              <Input aria-label="主標題第二行" value={content.hero.title2} onChange={(e) => set({ hero: { ...content.hero, title2: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>口號</Label>
              <Input aria-label="口號" value={content.hero.slogan} onChange={(e) => set({ hero: { ...content.hero, slogan: e.target.value } })} /></div>
            <BiField label="簡介" value={content.hero.desc}
              onChange={(v) => set({ hero: { ...content.hero, desc: v } })} />
            <PhotoField label="Hero 圖片" value={content.hero.imageData}
              onChange={(v) => set({ hero: { ...content.hero, imageData: v } })} />
            {content.hero.buttons.map((b, i) => (
              <div key={i} className="grid gap-2 rounded-xl border p-3">
                <BiField label={`按鈕 ${i + 1} 文字`} value={b.label} rows={1} onChange={(v) => {
                  const buttons = clone(content.hero.buttons); buttons[i].label = v;
                  set({ hero: { ...content.hero, buttons } }); }} />
                <Label>按鈕連結（#區塊 或 https://）</Label>
                <Input aria-label={`按鈕 ${i + 1} 連結`} value={b.href} onChange={(e) => {
                  const buttons = clone(content.hero.buttons); buttons[i].href = e.target.value;
                  set({ hero: { ...content.hero, buttons } }); }} inputMode="url" autoComplete="off" />
              </div>))}
          </CardContent></Card>
        )}

        {tab === "hero" && (
        <Card><CardHeader><CardTitle className="text-lg">統計數字</CardTitle>
          <CardDescription>「目前在隊成員」由系統依幹部設定的在隊狀態自動計算、不可手填（在「公開個人資料管理」切換在隊/不在隊）；其餘統計可自由編輯。</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            {content.stats.map((s, i) => s.auto === "activeMembers" ? (
              <div key={i} className="grid gap-1 rounded-xl border border-dashed bg-muted/30 p-3">
                <p className="font-bold">目前在隊成員（自動計算）</p>
                <p className="text-sm text-muted-foreground">
                  數字依隊員在隊狀態即時計算，不可在此手填。請到「公開個人資料管理」切換隊員在隊/不在隊（畢業、離隊設為不在隊）。
                </p>
                <RowTools label={s.auto === "activeMembers" ? "目前在隊成員統計" : (s.label.zh || `統計 ${i + 1}`)} onUp={() => set({ stats: move(content.stats, i, -1) })}
                  onDown={() => set({ stats: move(content.stats, i, 1) })} />
              </div>
            ) : (
              <div key={i} className="grid gap-2 rounded-xl border p-3">
                <Label>數字</Label>
                <Input aria-label={`統計 ${i + 1} 數字`} type="number" value={s.value} onChange={(e) => {
                  const stats = clone(content.stats); stats[i].value = Number(e.target.value) || 0; set({ stats }); }} inputMode="numeric" />
                <BiField label="單位" value={s.suffix} rows={1} onChange={(v) => {
                  const stats = clone(content.stats); stats[i].suffix = v; set({ stats }); }} />
                <BiField label="說明" value={s.label} rows={1} onChange={(v) => {
                  const stats = clone(content.stats); stats[i].label = v; set({ stats }); }} />
                <RowTools label={s.auto === "activeMembers" ? "目前在隊成員統計" : (s.label.zh || `統計 ${i + 1}`)} onUp={() => set({ stats: move(content.stats, i, -1) })}
                  onDown={() => set({ stats: move(content.stats, i, 1) })}
                  onDelete={() => set({ stats: content.stats.filter((_, j) => j !== i) })} />
              </div>))}
            <Button type="button" variant="outline" className="min-h-11 rounded-full"
              onClick={() => set({ stats: [...content.stats, { value: 0, suffix: bi(""), label: bi("") }] })}><Plus className="mr-1 h-4 w-4" aria-hidden />新增統計</Button>
          </CardContent></Card>
        )}


        {tab === "countdown" && (
        <Card><CardHeader><CardTitle className="text-lg">倒數設定</CardTitle>
          <CardDescription>
            設定官網倒數的目標日期與時間（Asia/Taipei 台北時間，精確到秒）。
            未設定日期時官網顯示「日期公布後更新」，不會編造賽事日期；
            到期後顯示下方到期文字，不會出現負數。改完一樣先存草稿、預覽、再發布。
          </CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <label className="flex min-h-11 items-center justify-between gap-3 font-bold">
              顯示倒數
              <Switch checked={content.countdown.enabled} aria-label="顯示倒數"
                onCheckedChange={(v) => set({ countdown: { ...content.countdown, enabled: v } })} />
            </label>
            <div className="grid gap-2">
              <Label htmlFor="countdown-target">目標日期與時間（Asia/Taipei，可設定到秒）</Label>
              <Input id="countdown-target" type="datetime-local" step={1} className="min-h-11"
                value={content.countdown.targetAt ? content.countdown.targetAt.slice(0, 19) : ""}
                onChange={(e) => {
                  const v = e.target.value;
                  set({ countdown: { ...content.countdown,
                    targetAt: v ? `${v.length === 16 ? `${v}:00` : v}+08:00` : null } });
                }} />
              <p className="text-sm text-muted-foreground">
                {content.countdown.targetAt
                  ? `目前目標：${content.countdown.targetAt.replace("T", " ").replace("+08:00", "")}（Asia/Taipei）`
                  : "目前未設定目標日期，官網顯示「日期公布後更新」。"}
              </p>
              {content.countdown.targetAt && (
                <Button type="button" variant="outline" className="min-h-11 w-fit rounded-full"
                  onClick={() => set({ countdown: { ...content.countdown, targetAt: null } })}>
                  清除日期（回到未設定）
                </Button>)}
            </div>
            <BiField label="倒數標題" value={content.countdown.title} rows={1}
              onChange={(v) => set({ countdown: { ...content.countdown, title: v },
                texts: { ...content.texts, countdownTitle: v } })} />
            <BiField label="倒數說明" value={content.countdown.desc}
              onChange={(v) => set({ countdown: { ...content.countdown, desc: v },
                texts: { ...content.texts, countdownDesc: v } })} />
            <BiField label="到期標題（倒數結束後顯示）" value={content.countdown.expiredTitle} rows={1}
              onChange={(v) => set({ countdown: { ...content.countdown, expiredTitle: v } })} />
            <BiField label="到期說明（倒數結束後顯示）" value={content.countdown.expiredDesc}
              onChange={(v) => set({ countdown: { ...content.countdown, expiredDesc: v } })} />
          </CardContent></Card>
        )}

        {tab === "all" || TEXT_FIELDS.some((f) => textFieldNode(f) === tab) && (
        <Card><CardHeader><CardTitle className="text-lg">{tab === "all" ? "全部文字欄位" : `${currentNode.label}・文字`}</CardTitle>
          <CardDescription>只顯示這個區塊的文字；英文預設收合，點「＋ 英文」展開，可手動改或自動翻譯。找不到欄位可用上方搜尋。</CardDescription></CardHeader>
          <CardContent className="grid gap-5">
            {tab === "all" && (
              <Input value={textSearch} placeholder="搜尋欄位（例如：贊助、頁尾、隊員）"
                aria-label="搜尋文字欄位" className="min-h-11"
                onChange={(e) => setTextSearch(e.target.value)} type="search" autoComplete="off" enterKeyHint="search"
                onKeyDown={(e) => { if (e.key === "Escape" && textSearch) setTextSearch(""); if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
            )}
            {[...new Set(TEXT_FIELDS.map((f) => f.group))].map((group) => {
              const fields = TEXT_FIELDS.filter((f) => f.group === group &&
                (tab === "all" || textFieldNode(f) === tab) &&
                (tab !== "all" || !textSearch.trim() || f.label.includes(textSearch.trim()) || group.includes(textSearch.trim())));
              if (!fields.length) return null;
              return (
                <div key={group} className="grid gap-4 rounded-2xl border p-4">
                  <h4 className="font-black">{group}</h4>
                  {fields.map((f) => (
                    <BiField key={f.key} label={f.label} anchor={f.key} value={content.texts[f.key] || bi("")}
                      onChange={(v) => set({ texts: { ...content.texts, [f.key]: v } })} />
                  ))}
                </div>
              );
            })}
          </CardContent></Card>
        )}

        {tab === "footer" && (
        <Card><CardHeader><CardTitle className="text-lg">導覽列</CardTitle>
          <CardDescription>頁首與頁尾共用同一組導覽；標籤雙語、連結可改（#區塊 或 https://），可排序增刪。</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            {(content.nav || []).map((n, i) => (
              <div key={i} className="grid gap-3 rounded-xl border p-3">
                <BiField label={`導覽 ${i + 1} 標籤`} value={n.label} rows={1} onChange={(v) => {
                  const nav = clone(content.nav); nav[i].label = v; set({ nav }); }} />
                <div className="grid gap-2"><Label>連結（#區塊 或 https://）</Label>
                  <Input aria-label={`導覽 ${i + 1} 連結`} value={n.href} onChange={(e) => {
                    const nav = clone(content.nav); nav[i].href = e.target.value; set({ nav }); }} inputMode="url" autoComplete="off" /></div>
                <RowTools label={n.label.zh || `導覽 ${i + 1}`} onUp={() => set({ nav: move(content.nav, i, -1) })}
                  onDown={() => set({ nav: move(content.nav, i, 1) })}
                  onDelete={() => set({ nav: content.nav.filter((_, j) => j !== i) })} />
              </div>))}
            <Button type="button" variant="outline" className="min-h-11 rounded-full"
              onClick={() => set({ nav: [...(content.nav || []), { href: "#about", label: bi("") }] })}>
              <Plus className="mr-1 h-4 w-4" aria-hidden />新增導覽項目</Button>
          </CardContent></Card>
        )}

        {tab === "footer" && (
        <Card><CardHeader><CardTitle className="text-lg">聯絡方式與分享設定</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {(["email", "instagram", "facebook"] as const).map((k) => (
              <div key={k} className="grid gap-2"><Label>{k === "email" ? "聯絡信箱" : k}</Label>
                <Input aria-label={k === "email" ? "聯絡信箱" : k} value={content.contact[k]} onChange={(e) =>
                  set({ contact: { ...content.contact, [k]: e.target.value } })} type={k === "email" ? "email" : "url"} autoComplete="off" /></div>
            ))}
            <div className="grid gap-2"><Label>搜尋標題（SEO）</Label>
              <Input aria-label="搜尋標題（SEO）" value={content.seo.title} onChange={(e) => set({ seo: { ...content.seo, title: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>搜尋描述</Label>
              <Textarea value={content.seo.description} onChange={(e) => set({ seo: { ...content.seo, description: e.target.value } })} aria-label="搜尋描述" /></div>
            <div className="grid gap-2"><Label>分享標題</Label>
              <Input aria-label="分享標題" value={content.seo.ogTitle} onChange={(e) => set({ seo: { ...content.seo, ogTitle: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>分享描述</Label>
              <Textarea value={content.seo.ogDescription} onChange={(e) => set({ seo: { ...content.seo, ogDescription: e.target.value } })} aria-label="分享描述" /></div>
            <PhotoField label="分享圖" value={content.seo.imageData}
              onChange={(v) => set({ seo: { ...content.seo, imageData: v } })} />
            <PhotoField label="Logo" value={content.logoData} onChange={(v) => set({ logoData: v })} />
          </CardContent></Card>
        )}
      </>

      {tab === "style" && (
        <Card><CardHeader><CardTitle className="text-lg">造型與動畫</CardTitle>
          <CardDescription>只能選預設選項與範圍內數值，不會把版面改壞。</CardDescription></CardHeader>
          <CardContent className="grid gap-5">

            <div className="grid gap-3">
              <div>
                <p className="font-black">一鍵造型模板</p>
                <p className="text-sm text-muted-foreground">
                  點「套用」整套換上（主題色、Hero、卡片、圓角、背景、動畫），先進草稿，
                  預覽確認後發布；套用後下方每個項目仍可微調。也可以用 AI 助理說「換成電競風」。
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {STYLE_TEMPLATES.map((tpl) => {
                  const active = content.style.accent === tpl.style.accent
                    && content.style.cardStyle === tpl.style.cardStyle
                    && content.style.radius === tpl.style.radius;
                  return (
                    <div key={tpl.id} className={`grid gap-2 rounded-2xl border p-3 ${active ? "border-primary ring-2 ring-primary/40" : ""}`}>
                      <div aria-hidden className="relative h-20 overflow-hidden rounded-xl"
                        style={{ background: `linear-gradient(135deg, ${tpl.swatches[2]}, ${tpl.swatches[1]})`,
                          borderRadius: Math.min(tpl.style.radius, 24) }}>
                        <div className="absolute left-3 top-3 h-3 w-24 rounded-full"
                          style={{ background: `linear-gradient(90deg, ${tpl.swatches[0]}, ${tpl.swatches[1]})` }} />
                        <div className="absolute bottom-3 left-3 right-3 flex gap-2">
                          {[0, 1, 2].map((i) => (
                            <div key={i} className="h-8 flex-1 border border-white/40 bg-white/20"
                              style={{ borderRadius: Math.min(tpl.style.radius, 16),
                                boxShadow: tpl.style.cardStyle === "glow" ? `0 0 12px ${tpl.swatches[0]}` : undefined }} />
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {tpl.swatches.map((c) => (
                          <span key={c} aria-hidden className="h-4 w-4 rounded-full border" style={{ background: c }} />
                        ))}
                        <p className="font-black">{tpl.name}{active ? "（使用中）" : ""}</p>
                      </div>
                      <p className="text-sm text-muted-foreground">{tpl.desc}</p>
                      <Button type="button" variant={active ? "secondary" : "outline"}
                        className="min-h-11 rounded-full" aria-label={`套用${tpl.name}模板`}
                        onClick={() => {
                          set({ style: { ...tpl.style }, animation: { ...tpl.animation },
                            theme: { accent: tpl.style.accent } });
                          toast.success(`已套用「${tpl.name}」模板到草稿，請按「預覽草稿」檢查後發布`);
                        }}>
                        套用{tpl.name}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-2"><Label>主題色票</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.style.accent}
                onChange={(e) => set({ style: { ...content.style, accent: e.target.value },
                  theme: { accent: e.target.value } })} aria-label="主題色票">
                {[["blue-violet", "藍紫（預設）"], ["deep-blue", "深藍科技"], ["sky", "天空藍"],
                  ["emerald", "翠綠"], ["rose", "玫瑰紅"], ["amber", "琥珀橘"],
                  ["violet-esports", "紫色電競"], ["orange-campus", "暖橙校園"], ["mono", "黑白極簡"],
                  ["red-black", "紅黑競賽"], ["ocean", "海洋藍"], ["sakura", "櫻花粉"]].map(([v, l]) =>
                  <option key={v} value={v}>{l}</option>)}
              </select></div>
            <label className="flex min-h-11 items-center justify-between gap-3">深色科技風 Hero
              <Switch checked={content.style.heroDark}
                onCheckedChange={(v) => set({ style: { ...content.style, heroDark: v } })} /></label>
            {([["titleScale", "標題大小", 0.8, 1.4, 0.05], ["fontScale", "字級", 0.9, 1.15, 0.01],
              ["radius", "卡片圓角(px)", 0, 32, 1], ["spacing", "區塊間距", 0.8, 1.3, 0.05],
              ["bgIntensity", "背景效果強度", 0, 1, 0.05]] as const).map(([k, label, lo, hi, step]) => (
              <div key={k} className="grid gap-2"><Label>{label}：{content.style[k]}</Label>
                <input aria-label={label} type="range" min={lo} max={hi} step={step} value={content.style[k]} aria-valuetext={k === "radius" ? `${content.style[k]} px` : `${content.style[k]}`}
                  className="min-h-11 w-full"
                  onChange={(e) => set({ style: { ...content.style, [k]: Number(e.target.value) } })} /></div>
            ))}
            <div className="grid gap-2"><Label>卡片樣式</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.style.cardStyle}
                onChange={(e) => set({ style: { ...content.style, cardStyle: e.target.value as SiteContent["style"]["cardStyle"] } })} aria-label="卡片樣式">
                {[["border", "邊框"], ["plain", "簡潔"], ["glow", "發光"], ["glass", "玻璃"]].map(([v, l]) =>
                  <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div className="grid gap-2"><Label>動畫效果</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.animation.effect}
                onChange={(e) => set({ animation: { ...content.animation, effect: e.target.value as SiteContent["animation"]["effect"] } })} aria-label="動畫效果">
                {[["fade", "淡入"], ["slide", "滑入"], ["glow", "發光"], ["float", "浮動"], ["none", "無動畫"]].map(([v, l]) =>
                  <option key={v} value={v}>{l}</option>)}
              </select></div>
            {([["speed", "動畫速度", 0.5, 2, 0.1], ["intensity", "動畫強度", 0, 1, 0.05]] as const).map(([k, label, lo, hi, step]) => (
              <div key={k} className="grid gap-2"><Label>{label}：{content.animation[k]}</Label>
                <input aria-label={label} type="range" min={lo} max={hi} step={step} value={content.animation[k]} aria-valuetext={`${content.animation[k]}`}
                  className="min-h-11 w-full"
                  onChange={(e) => set({ animation: { ...content.animation, [k]: Number(e.target.value) } })} /></div>
            ))}
            <div className="grid gap-2"><Label>動畫觸發方式</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.animation.trigger}
                onChange={(e) => set({ animation: { ...content.animation, trigger: e.target.value as "scroll" | "load" } })} aria-label="動畫觸發方式">
                <option value="scroll">捲動到才播</option><option value="load">進站就播</option>
              </select></div>
          </CardContent></Card>
      )}

      {tab === "game" && (
        <Card><CardHeader><CardTitle className="text-lg">🎮 機器人試開遊戲（2026 REBUILT）</CardTitle>
          <CardDescription>官網公開、免登入的全年齡遊戲：組裝機器人、拼方塊程式、三打三比賽。遊戲內容寫在程式裡不需編輯文字；要開關、刪除或加回整個遊戲區，請到「區塊管理與可用資源」操作「機器人試開遊戲」大區塊或 game 細區塊，刪除後可在可用資源區加回。</CardDescription></CardHeader>
          <CardContent><Button type="button" className="min-h-11" onClick={() => goNode("sections")}>前往區塊管理開關遊戲</Button></CardContent></Card>
      )}
      {tab === "sections" && (<div className="grid gap-6">
        <Card><CardHeader><CardTitle className="text-lg">大區塊：開關、排序、刪除</CardTitle>
          <CardDescription>關閉的區塊訪客看不到；刪除後整區移到下方「可用資源區」，內容保留、之後可加回。用上下移調整順序。</CardDescription></CardHeader>
          <CardContent className="grid gap-2">
            {content.sections.map((sec, i) => (
              <div key={sec.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border px-3 py-2">
                <span className="min-w-28 flex-1 font-bold">{SECTION_LABELS[sec.id] || sec.id}</span>
                <Switch checked={sec.visible} aria-label={`${SECTION_LABELS[sec.id]}顯示`}
                  onCheckedChange={(v) => { const sections = clone(content.sections);
                    sections[i].visible = v; set({ sections }); }} />
                <Button type="button" size="sm" variant="outline" className="min-h-11"
                  aria-label={`上移區塊：${SECTION_LABELS[sec.id] || sec.id}`}
                  onClick={() => set({ sections: move(content.sections, i, -1) })}><span aria-hidden>↑</span></Button>
                <Button type="button" size="sm" variant="outline" className="min-h-11"
                  aria-label={`下移區塊：${SECTION_LABELS[sec.id] || sec.id}`}
                  onClick={() => set({ sections: move(content.sections, i, 1) })}><span aria-hidden>↓</span></Button>
                <Button type="button" size="sm" variant="destructive" className="min-h-11"
                  aria-label={`刪除區塊：${SECTION_LABELS[sec.id] || sec.id}`}
                  onClick={() => removeSection(sec.id)}>刪除</Button>
              </div>))}
            {content.sections.length === 0 && <p className="text-sm text-muted-foreground">目前沒有大區塊，可從可用資源區加回。</p>}
          </CardContent></Card>

        <Card><CardHeader><CardTitle className="text-lg">細區塊：逐小區編輯、開關、刪除</CardTitle>
          <CardDescription>大區塊已拆成更細的小單位（例如 Hero 的標題、按鈕、統計各自獨立）。按「編輯」跳到該區欄位；刪除後只隱藏這一小區，內容保留在可用資源區。</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            {[...new Set(BLOCK_CATALOG.map((b) => b.parent))].map((parent) => {
              const defs = BLOCK_CATALOG.filter((b) => b.parent === parent &&
                content.blocks.some((x) => x.id === b.id));
              if (!defs.length) return null;
              return (
                <div key={parent} className="grid gap-2">
                  <h4 className="font-black">{SECTION_LABELS[parent] || parent}</h4>
                  {defs.map((def) => {
                    const cfg = content.blocks.find((x) => x.id === def.id)!;
                    return (
                      <div key={def.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border px-3 py-2">
                        <span className="min-w-40 flex-1 font-medium">{def.label}</span>
                        <Switch checked={cfg.visible} aria-label={`${def.label}顯示`}
                          onCheckedChange={(v) => set({ blocks: content.blocks.map((x) =>
                            x.id === def.id ? { ...x, visible: v } : x) })} />
                        <Button type="button" size="sm" variant="outline" className="min-h-11"
                          aria-label={`編輯：${def.label}`}
                          onClick={() => goNode(def.editorTab)}>編輯</Button>
                        <Button type="button" size="sm" variant="destructive" className="min-h-11"
                          aria-label={`刪除：${def.label}`}
                          onClick={() => removeBlock(def.id)}>刪除</Button>
                      </div>);
                  })}
                </div>);
            })}
          </CardContent></Card>

        <Card><CardHeader><CardTitle className="text-lg">可用資源區（已刪除／未啟用）</CardTitle>
          <CardDescription>刪除的區塊都在這裡，內容保留刪除前版本。「加回原位置」回到原本順序；「加到最後」加在清單最後，再用上下移排序。加回後記得儲存草稿、預覽、發布。</CardDescription></CardHeader>
          <CardContent className="grid gap-2">
            {content.resourceBin.length === 0 &&
              <p className="text-sm text-muted-foreground">目前沒有已刪除的區塊。刪除大區塊、細區塊或自訂區塊後，會出現在這裡。</p>}
            {content.resourceBin.map((item) => (
              <div key={item.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border border-dashed px-3 py-2">
                <span className="min-w-40 flex-1">
                  <b>{item.label}</b>
                  <span className="block text-xs text-muted-foreground">
                    {item.kind === "block" ? "細區塊" : item.kind === "section" ? "大區塊" : "自訂區塊"}
                    ｜刪除於 <DateTime value={item.removedAt} withTime />｜內容保留刪除前版本
                  </span>
                </span>
                <Button type="button" size="sm" variant="outline" className="min-h-11"
                  aria-label={`加回原位置：${item.label}`}
                  onClick={() => restoreItem(item.id, "original")}>加回原位置</Button>
                <Button type="button" size="sm" variant="outline" className="min-h-11"
                  aria-label={`加到最後：${item.label}`}
                  onClick={() => restoreItem(item.id, "end")}>加到最後</Button>
              </div>))}
          </CardContent></Card>

        <ListShell title="自訂區塊" addLabel="新增自訂區塊" onAdd={() => set({
          customSections: [...content.customSections, {
            id: `c${Date.now()}`, type: "text", title: bi("新區塊"), body: bi(""),
            photoData: null, cards: [], faqs: [], buttons: [] }] })}>
          {content.customSections.map((c, i) => (
            <div key={c.id} className="grid gap-3 rounded-xl border p-3">
              <div className="grid gap-2"><Label>版型</Label>
                <select className="min-h-11 rounded-md border bg-background px-3" value={c.type}
                  onChange={(e) => { const cs = clone(content.customSections);
                    cs[i].type = e.target.value as typeof c.type; set({ customSections: cs }); }} aria-label={`自訂區塊 ${i + 1} 版型`}>
                  {[["text", "純文字"], ["image-text", "圖文"], ["cards", "卡片列表"],
                    ["faq", "問答"], ["buttons", "連結按鈕"]].map(([v, l]) =>
                    <option key={v} value={v}>{l}</option>)}
                </select></div>
              <BiField label="標題" value={c.title} rows={1} onChange={(v) => {
                const cs = clone(content.customSections); cs[i].title = v; set({ customSections: cs }); }} />
              <BiField label="內文" value={c.body} onChange={(v) => {
                const cs = clone(content.customSections); cs[i].body = v; set({ customSections: cs }); }} />
              {c.type === "image-text" && <PhotoField label="圖片" value={c.photoData} onChange={(v) => {
                const cs = clone(content.customSections); cs[i].photoData = v; set({ customSections: cs }); }} />}
              {c.type === "cards" && (<>
                {c.cards.map((card, j) => (
                  <div key={j} className="grid gap-2 rounded-lg bg-muted/50 p-3">
                    <BiField label={`卡片 ${j + 1} 標題`} value={card.title} rows={1} onChange={(v) => {
                      const cs = clone(content.customSections); cs[i].cards[j].title = v; set({ customSections: cs }); }} />
                    <BiField label="卡片內文" value={card.desc} onChange={(v) => {
                      const cs = clone(content.customSections); cs[i].cards[j].desc = v; set({ customSections: cs }); }} />
                    <Button type="button" size="sm" variant="destructive" className="min-h-11 w-fit"
                      onClick={() => { const cs = clone(content.customSections);
                        cs[i].cards = cs[i].cards.filter((_, k) => k !== j); set({ customSections: cs }); }}>刪除卡片</Button>
                  </div>))}
                <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => {
                  const cs = clone(content.customSections);
                  cs[i].cards.push({ tag: bi(""), title: bi(""), desc: bi("") }); set({ customSections: cs }); }}><Plus className="mr-1 h-4 w-4" aria-hidden />新增卡片</Button>
              </>)}
              {c.type === "faq" && (<>
                {c.faqs.map((f, j) => (
                  <div key={j} className="grid gap-2 rounded-lg bg-muted/50 p-3">
                    <BiField label={`問題 ${j + 1}`} value={f.q} rows={1} onChange={(v) => {
                      const cs = clone(content.customSections); cs[i].faqs[j].q = v; set({ customSections: cs }); }} />
                    <BiField label="回答" value={f.a} onChange={(v) => {
                      const cs = clone(content.customSections); cs[i].faqs[j].a = v; set({ customSections: cs }); }} />
                  </div>))}
                <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => {
                  const cs = clone(content.customSections);
                  cs[i].faqs.push({ q: bi(""), a: bi("") }); set({ customSections: cs }); }}><Plus className="mr-1 h-4 w-4" aria-hidden />新增問答</Button>
              </>)}
              {c.type === "buttons" && (<>
                {c.buttons.map((b, j) => (
                  <div key={j} className="grid gap-2 rounded-lg bg-muted/50 p-3">
                    <BiField label={`按鈕 ${j + 1}`} value={b.label} rows={1} onChange={(v) => {
                      const cs = clone(content.customSections); cs[i].buttons[j].label = v; set({ customSections: cs }); }} />
                    <Input aria-label={`自訂區塊 ${i + 1} 按鈕 ${j + 1} 連結`} value={b.href} placeholder="https:// 或 #區塊" onChange={(e) => {
                      const cs = clone(content.customSections); cs[i].buttons[j].href = e.target.value;
                      set({ customSections: cs }); }} inputMode="url" autoComplete="off" />
                  </div>))}
                <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => {
                  const cs = clone(content.customSections);
                  cs[i].buttons.push({ label: bi(""), href: "#" }); set({ customSections: cs }); }}><Plus className="mr-1 h-4 w-4" aria-hidden />新增按鈕</Button>
              </>)}
              <RowTools label={c.title.zh || `自訂區塊 ${i + 1}`} onUp={() => set({ customSections: move(content.customSections, i, -1) })}
                onDown={() => set({ customSections: move(content.customSections, i, 1) })}
                onDelete={() => {
                  if (!window.confirm(`刪除自訂區塊「${c.title.zh || `自訂區塊 ${i + 1}`}」？內容會保留在「可用資源區」，之後可加回。`)) return;
                  setContent((cur) => deleteCustomSection(cur, c.id));
                  auditOp("custom_delete", c.id, c.title.zh || "自訂區塊");
                  toast.success("已刪除自訂區塊，可在可用資源區加回（儲存草稿後生效）");
                }} />
            </div>))}
        </ListShell>
      </div>)}

      <>
        {LIST_FIELDS.filter((cfg) => GROUP_NODE[cfg.group] === tab).map((cfg) => {
          const items = content.lists?.[cfg.key] || [];
          const update = (next: ListItem[]) =>
            set({ lists: { ...content.lists, [cfg.key]: next } });
          return (
            <ListShell key={cfg.key} title={`${cfg.group}・${cfg.label}`} addLabel="新增一項"
              onAdd={() => update([...items,
                { tag: bi(""), title: bi(""), desc: bi(""), href: "", points: [] }])}>
              {items.map((item, i) => (
                <div key={i} className="grid gap-3 rounded-xl border p-3">
                  {cfg.tag && <BiField label={cfg.tag} value={item.tag} rows={1} onChange={(v) => {
                    const next = clone(items); next[i].tag = v; update(next); }} />}
                  {cfg.title && <BiField label={cfg.title} value={item.title} rows={1} onChange={(v) => {
                    const next = clone(items); next[i].title = v; update(next); }} />}
                  {cfg.desc && <BiField label={cfg.desc} value={item.desc} onChange={(v) => {
                    const next = clone(items); next[i].desc = v; update(next); }} />}
                  {cfg.href && (
                    <div className="grid gap-2"><Label>連結（#區塊 或 https://）</Label>
                      <Input aria-label={`${cfg.label}第 ${i + 1} 項連結`} value={item.href} onChange={(e) => {
                        const next = clone(items); next[i].href = e.target.value; update(next); }} inputMode="url" autoComplete="off" /></div>
                  )}
                  {cfg.points && (
                    <div className="grid gap-2">
                      <Label>{cfg.points}</Label>
                      <Textarea rows={3} placeholder="中文要點（一行一項）"
                        value={(item.points || []).map((x) => x.zh).join("\n")}
                        onChange={(e) => {
                          const zhLines = e.target.value.split("\n");
                          const next = clone(items);
                          next[i].points = zhLines.map((zh, j) =>
                            ({ zh, en: next[i].points?.[j]?.en || "" }));
                          update(next);
                        }} aria-label={`${cfg.points}（中文）`} />
                      <Textarea rows={3} placeholder="English points (one per line; blank = show Chinese)"
                        value={(item.points || []).map((x) => x.en).join("\n")}
                        onChange={(e) => {
                          const enLines = e.target.value.split("\n");
                          const next = clone(items);
                          next[i].points = (next[i].points || []).map((x, j) =>
                            ({ zh: x.zh, en: enLines[j] || "" }));
                          update(next);
                        }} aria-label={`${cfg.points}（英文）`} lang="en" />
                    </div>
                  )}
                  <RowTools label={item.title.zh || `${cfg.label} ${i + 1}`} onUp={() => update(move(items, i, -1))}
                    onDown={() => update(move(items, i, 1))}
                    onDelete={() => update(items.filter((_, j) => j !== i))} />
                </div>))}
            </ListShell>
          );
        })}

        {tab === "news" && (
        <ListShell title="最新消息" addLabel="新增消息" onAdd={() => set({
          news: [{ id: `n${Date.now()}`, title: bi(""), body: bi(""), photoData: null,
            pinned: false, date: taipeiToday() }, ...content.news] })}>
          {content.news.length === 0 && <p className="text-sm text-muted-foreground">尚無消息，新增後發布即出現在官網「最新消息」。</p>}
          {content.news.map((n, i) => (
            <div key={n.id} className="grid gap-3 rounded-xl border p-3">
              <BiField label="標題" value={n.title} rows={1} onChange={(v) => {
                const news = clone(content.news); news[i].title = v; set({ news }); }} />
              <BiField label="內文" value={n.body} onChange={(v) => {
                const news = clone(content.news); news[i].body = v; set({ news }); }} />
              <div className="grid gap-2"><Label>日期</Label>
                <Input aria-label={`消息 ${i + 1} 日期`} type="date" value={n.date} onChange={(e) => {
                  const news = clone(content.news); news[i].date = e.target.value; set({ news }); }} /></div>
              <label className="flex min-h-11 items-center justify-between">置頂
                <Switch checked={n.pinned} onCheckedChange={(v) => {
                  const news = clone(content.news); news[i].pinned = v; set({ news }); }} /></label>
              <PhotoField label="消息照片" value={n.photoData} onChange={(v) => {
                const news = clone(content.news); news[i].photoData = v; set({ news }); }} />
              <RowTools label={n.title.zh || `消息 ${i + 1}`} onUp={() => set({ news: move(content.news, i, -1) })}
                onDown={() => set({ news: move(content.news, i, 1) })}
                onDelete={() => set({ news: content.news.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "photos" && (
        <ListShell title="照片牆" addLabel="新增照片" onAdd={() => set({
          photos: [...content.photos, { photoData: "", caption: bi("") }] })}>
          {content.photos.map((ph, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <PhotoField label={`照片 ${i + 1}`} value={ph.photoData || null} onChange={(v) => {
                const photos = clone(content.photos); photos[i].photoData = v || ""; set({ photos }); }} />
              <BiField label="說明（同時作為圖片替代文字）" value={ph.caption} rows={1} onChange={(v) => {
                const photos = clone(content.photos); photos[i].caption = v; set({ photos }); }} />
              <RowTools label={ph.caption.zh || `照片 ${i + 1}`} onUp={() => set({ photos: move(content.photos, i, -1) })}
                onDown={() => set({ photos: move(content.photos, i, 1) })}
                onDelete={() => set({ photos: content.photos.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "sponsors" && (
        <ListShell title="贊助夥伴牆" addLabel="新增廠商" onAdd={() => set({
          sponsors: [...content.sponsors, { name: "", logoData: null }] })}>
          {content.sponsors.map((s, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <div className="grid gap-2"><Label>廠商/單位名稱</Label>
                <Input aria-label={`贊助夥伴 ${i + 1} 廠商/單位名稱`} value={s.name} onChange={(e) => {
                  const sponsors = clone(content.sponsors); sponsors[i].name = e.target.value; set({ sponsors }); }} /></div>
              <PhotoField label="Logo（可不放，用文字牆）" value={s.logoData} onChange={(v) => {
                const sponsors = clone(content.sponsors); sponsors[i].logoData = v; set({ sponsors }); }} />
              <RowTools label={s.name || `贊助夥伴 ${i + 1}`} onUp={() => set({ sponsors: move(content.sponsors, i, -1) })}
                onDown={() => set({ sponsors: move(content.sponsors, i, 1) })}
                onDelete={() => set({ sponsors: content.sponsors.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "seasons" && (
        <ListShell title="賽季歷程" addLabel="新增賽季" onAdd={() => set({
          seasons: [...content.seasons, { year: "", title: bi(""), events: [], desc: bi("") }] })}>
          {content.seasons.map((s, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <div className="grid gap-2"><Label>年份</Label>
                <Input aria-label={`賽季 ${i + 1} 年份`} value={s.year} onChange={(e) => {
                  const seasons = clone(content.seasons); seasons[i].year = e.target.value; set({ seasons }); }} /></div>
              <BiField label="賽季標題" value={s.title} rows={1} onChange={(v) => {
                const seasons = clone(content.seasons); seasons[i].title = v; set({ seasons }); }} />
              <div className="grid gap-2"><Label>賽事（每行一項）</Label>
                <Textarea value={s.events.join("\n")} onChange={(e) => {
                  const seasons = clone(content.seasons);
                  seasons[i].events = e.target.value.split("\n").filter(Boolean); set({ seasons }); }} aria-label="賽事（每行一項）" /></div>
              <BiField label="說明/結果" value={s.desc} onChange={(v) => {
                const seasons = clone(content.seasons); seasons[i].desc = v; set({ seasons }); }} />
              <RowTools label={`${s.year} ${s.title.zh}`.trim() || `賽季 ${i + 1}`} onUp={() => set({ seasons: move(content.seasons, i, -1) })}
                onDown={() => set({ seasons: move(content.seasons, i, 1) })}
                onDelete={() => set({ seasons: content.seasons.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "about" && (
        <ListShell title="歷史沿革" addLabel="新增沿革" onAdd={() => set({
          history: [...content.history, { year: "", text: bi("") }] })}>
          {content.history.map((h, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <Input aria-label={`沿革 ${i + 1} 年份`} value={h.year} placeholder="年份" onChange={(e) => {
                const history = clone(content.history); history[i].year = e.target.value; set({ history }); }} />
              <BiField label="內容" value={h.text} onChange={(v) => {
                const history = clone(content.history); history[i].text = v; set({ history }); }} />
              <RowTools label={h.year ? `${h.year} 沿革` : `沿革 ${i + 1}`} onUp={() => set({ history: move(content.history, i, -1) })}
                onDown={() => set({ history: move(content.history, i, 1) })}
                onDelete={() => set({ history: content.history.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "teams" && (
        <ListShell title="組別介紹" addLabel="新增組別" onAdd={() => set({
          groups: [...content.groups, { title: bi(""), desc: bi(""), work: bi(""), skills: [], fit: bi("") }] })}>
          {content.groups.map((g, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <BiField label="組名" value={g.title} rows={1} onChange={(v) => {
                const groups = clone(content.groups); groups[i].title = v; set({ groups }); }} />
              <BiField label="介紹" value={g.desc} onChange={(v) => {
                const groups = clone(content.groups); groups[i].desc = v; set({ groups }); }} />
              <BiField label="工作內容" value={g.work} onChange={(v) => {
                const groups = clone(content.groups); groups[i].work = v; set({ groups }); }} />
              <div className="grid gap-2"><Label>技能標籤（逗號分隔，中英依順序配對；英文留空顯示中文）</Label>
                <Input aria-label={`組別 ${i + 1} 技能標籤中文（逗號分隔）`} placeholder="中文：Java、電路配置"
                  value={g.skills.map((x) => x.zh).join("、")} onChange={(e) => {
                    const groups = clone(content.groups);
                    const prev = groups[i].skills;
                    groups[i].skills = e.target.value.split(/[、,]/).map((x) => x.trim()).filter(Boolean)
                      .map((zh, j) => ({ zh, en: prev[j]?.en || "" }));
                    set({ groups }); }} />
                <Input aria-label={`組別 ${i + 1} 技能標籤英文（逗號分隔）`} placeholder="English: Java, Wiring"
                  value={g.skills.map((x) => x.en).join(", ")} onChange={(e) => {
                    const groups = clone(content.groups);
                    const prev = groups[i].skills;
                    const ens = e.target.value.split(/[,、]/).map((x) => x.trim());
                    groups[i].skills = prev.map((x, j) => ({ zh: x.zh, en: ens[j] || "" }));
                    set({ groups }); }} /></div>
              <BiField label="適合誰" value={g.fit} onChange={(v) => {
                const groups = clone(content.groups); groups[i].fit = v; set({ groups }); }} />
              <RowTools label={g.title.zh || `組別 ${i + 1}`} onUp={() => set({ groups: move(content.groups, i, -1) })}
                onDown={() => set({ groups: move(content.groups, i, 1) })}
                onDelete={() => set({ groups: content.groups.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "outreach" && (
        <ListShell title="推廣活動" addLabel="新增推廣" onAdd={() => set({
          outreach: [...content.outreach, { tag: bi(""), title: bi(""), desc: bi("") }] })}>
          {content.outreach.map((o, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <BiField label="標籤" value={o.tag} rows={1} onChange={(v) => {
                const outreach = clone(content.outreach); outreach[i].tag = v; set({ outreach }); }} />
              <BiField label="標題" value={o.title} rows={1} onChange={(v) => {
                const outreach = clone(content.outreach); outreach[i].title = v; set({ outreach }); }} />
              <BiField label="說明" value={o.desc} onChange={(v) => {
                const outreach = clone(content.outreach); outreach[i].desc = v; set({ outreach }); }} />
              <RowTools label={o.title.zh || `推廣活動 ${i + 1}`} onUp={() => set({ outreach: move(content.outreach, i, -1) })}
                onDown={() => set({ outreach: move(content.outreach, i, 1) })}
                onDelete={() => set({ outreach: content.outreach.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "faq" && (
        <ListShell title="常見問題 FAQ" addLabel="新增問答" onAdd={() => set({
          faqs: [...content.faqs, { q: bi(""), a: bi("") }] })}>
          {content.faqs.map((f, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <BiField label="問題" value={f.q} rows={1} onChange={(v) => {
                const faqs = clone(content.faqs); faqs[i].q = v; set({ faqs }); }} />
              <BiField label="回答" value={f.a} onChange={(v) => {
                const faqs = clone(content.faqs); faqs[i].a = v; set({ faqs }); }} />
              <RowTools label={f.q.zh || `常見問題 ${i + 1}`} onUp={() => set({ faqs: move(content.faqs, i, -1) })}
                onDown={() => set({ faqs: move(content.faqs, i, 1) })}
                onDelete={() => set({ faqs: content.faqs.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}

        {tab === "media" && (
        <ListShell title="媒體連結" addLabel="新增連結" onAdd={() => set({
          mediaLinks: [...content.mediaLinks, { title: "", url: "https://", desc: bi("") }] })}>
          {content.mediaLinks.map((m, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <Input aria-label={`媒體連結 ${i + 1} 名稱`} value={m.title} placeholder="名稱" onChange={(e) => {
                const mediaLinks = clone(content.mediaLinks); mediaLinks[i].title = e.target.value; set({ mediaLinks }); }} />
              <Input aria-label={`媒體連結 ${i + 1} 網址`} value={m.url} placeholder="https://" onChange={(e) => {
                const mediaLinks = clone(content.mediaLinks); mediaLinks[i].url = e.target.value; set({ mediaLinks }); }} inputMode="url" autoComplete="off" />
              <BiField label="說明" value={m.desc} rows={1} onChange={(v) => {
                const mediaLinks = clone(content.mediaLinks); mediaLinks[i].desc = v; set({ mediaLinks }); }} />
              <RowTools label={m.title || `媒體連結 ${i + 1}`} onUp={() => set({ mediaLinks: move(content.mediaLinks, i, -1) })}
                onDown={() => set({ mediaLinks: move(content.mediaLinks, i, 1) })}
                onDelete={() => set({ mediaLinks: content.mediaLinks.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
        )}
      </>

      {tab === "ai" && (
        <Card className="min-w-0 overflow-hidden"><CardHeader><CardTitle className="text-lg">AI 介面助理</CardTitle>
          <CardDescription>
            用中文下指令，AI 只會產生「草稿」並列出變更摘要；你確認後按發布才上官網。
            AI 只能改內容、造型、動畫，碰不到帳號、權限、加入金鑰、個資與部署。
          </CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            {!aiConfigured && (
              <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                你尚未設定自己的 AI 金鑰，AI 助理、文件辨識與自動翻譯停用中（人工內容管理不受影響）。
                請在下方「我的 AI 設定」選擇供應商並填入你自己的金鑰——每位幹部自備，管理員不提供共用金鑰，
                你的金鑰只有你能使用，別人（包含管理員）看不到也用不了。
              </p>)}
            <Textarea rows={3} value={aiInstruction}
              placeholder="例：首頁改深藍科技風、標題大一點、卡片加發光、動畫慢一點"
              onChange={(e) => setAiInstruction(e.target.value)} aria-label="AI 修改指令" />
            <div className="flex flex-wrap gap-2">
              {["首頁改深藍科技風、標題大一點、卡片加發光、動畫慢一點",
                "新增一則南科模擬賽消息，中英版",
                "把招募說明改成歡迎跨校高中生私訊詢問"].map((ex) => (
                <Button key={ex} type="button" variant="outline" className="h-auto min-h-11 whitespace-normal rounded-full text-left"
                  onClick={() => setAiInstruction(ex)}>{ex}</Button>))}
            </div>
            <Button type="button" className="min-h-12 rounded-full" disabled={busy || !aiConfigured}
              onClick={() => run(async () => {
                const d = await apiPost<{ summary: string[]; draft: SiteContent }>(
                  "/api/admin/site-content/ai", { instruction: aiInstruction });
                setAiSummary(d.summary); setContent(clone(d.draft));
                toast.success("AI 草稿已產生，請檢查變更摘要後再發布"); await load();
                setContent(clone(d.draft));
              })}>請 AI 產生草稿</Button>
            {aiSummary.length > 0 && (
              <div className="rounded-xl border p-4">
                <p className="font-black">變更摘要（尚未發布）</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {aiSummary.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
                <p className="mt-2 text-sm text-muted-foreground">
                  草稿已載入編輯區，可在左邊切換區塊檢查、右邊即時預覽；確認無誤按下方「發布到官網」，不要就按「版本與備份」回復或重新載入。</p>
              </div>)}
            <div className="grid gap-3 rounded-xl border p-4">
              <p className="font-black">我的 AI 設定（各幹部自備金鑰）</p>
              <p className="text-sm text-muted-foreground">
                供應商可選 Gemini、OpenAI、Claude、DeepSeek、OpenRouter、Groq（gsk_）、Grok/xAI（xai-，與 Groq 不同公司）或 OpenAI 相容自訂端點；各家金鑰格式都可直接貼上（sk-、AIza、gsk_、xai-、sk-or-、sk-ant-），貼上已知格式會自動切換到對應供應商。
                金鑰加密保存、永不回傳顯示，只能本人新增/更換/刪除；用量走你自己的額度。
                Gemini 可在 Google AI Studio 免費申請；其他供應商到各自官網申請。
                DeepSeek 不支援圖片/PDF 辨識（Word/Excel 文字辨識可用）；PDF 辨識請用 Gemini 或 Claude。
                {aiUsage && ` 你今天已使用 AI ${aiUsage.today} 次（每日上限 ${aiUsage.limit} 次）。`}
              </p>
              <div className="grid gap-2"><Label>供應商</Label>
                <select className="min-h-11 rounded-md border bg-background px-3" value={aiProvider}
                  aria-label="AI 供應商"
                  onChange={(e) => {
                    setAiProvider(e.target.value);
                    const meta = aiProviders.find((x) => x.key === e.target.value);
                    if (meta?.defaultModel) setAiModel(meta.defaultModel);
                  }}>
                  {(aiProviders.length ? aiProviders : [
                    { key: "gemini", label: "Gemini", defaultModel: "gemini-2.5-flash", image: true, pdf: true },
                    { key: "openai", label: "OpenAI", defaultModel: "gpt-4o-mini", image: true, pdf: false },
                    { key: "claude", label: "Claude", defaultModel: "claude-sonnet-4-5", image: true, pdf: true },
                    { key: "deepseek", label: "DeepSeek", defaultModel: "deepseek-chat", image: false, pdf: false },
                    { key: "openrouter", label: "OpenRouter", defaultModel: "openai/gpt-4o-mini", image: true, pdf: false },
                    { key: "groq", label: "Groq（gsk_）", defaultModel: "openai/gpt-oss-120b", image: false, pdf: false },
                    { key: "xai", label: "Grok（xAI，xai-）", defaultModel: "grok-4", image: false, pdf: false },
                    { key: "custom", label: "OpenAI 相容自訂端點", defaultModel: "", image: true, pdf: false },
                  ]).map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label}{x.pdf ? "（支援 PDF/圖片）" : x.image ? "（支援圖片）" : "（不支援圖片/PDF）"}
                    </option>
                  ))}
                </select></div>
              <div className="grid gap-2"><Label>模型（可選預設或自行填寫）</Label>
                <Input aria-label="模型（可選預設或自行填寫）" value={aiModel} placeholder="模型名稱" onChange={(e) => setAiModel(e.target.value)} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></div>
              {aiProvider === "custom" && (
                <div className="grid gap-2"><Label>自訂端點網址（https 公開網址，例 https://api.example.com/v1）</Label>
                  <Input aria-label="自訂端點網址" value={aiBaseUrl} placeholder="https://…" onChange={(e) => setAiBaseUrl(e.target.value)} type="url" autoComplete="off" /></div>
              )}
              <div className="grid gap-2"><Label>我的 API 金鑰（加密保存、永不回傳顯示）</Label>
                <div className="flex gap-2">
                  <Input aria-label="我的 API 金鑰" type={showAiKey ? "text" : "password"} value={aiKey}
                    placeholder={aiConfigured ? "已設定（留空保留原金鑰，輸入新金鑰可更換）"
                      : `貼上你自己的金鑰（${AI_KEY_FORMAT_HINT[aiProvider as AiProviderId] ?? "任意格式皆可"}）`}
                    onChange={(e) => {
                      const v = e.target.value;
                      setAiKey(v);
                      const detected = detectAiProvider(v);
                      if (detected && detected !== aiProvider) {
                        setAiProvider(detected);
                        const meta = aiProviders.find((x) => x.key === detected);
                        if (meta?.defaultModel) setAiModel(meta.defaultModel);
                        toast.success(`偵測到 ${meta?.label ?? detected} 金鑰，已自動切換供應商`);
                      }
                    }}
                    autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                  <Button type="button" variant="outline" className="min-h-11 shrink-0" aria-pressed={showAiKey}
                    onClick={() => setShowAiKey((v) => !v)}>{showAiKey ? "隱藏" : "顯示"}</Button>
                </div></div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="min-h-11 rounded-full" disabled={busy}
                  onClick={() => run(async () => {
                    await apiPost("/api/admin/site-content/ai-settings",
                      { provider: aiProvider, model: aiModel, baseUrl: aiBaseUrl, apiKey: normalizeAiKey(aiKey) });
                    setAiKey(""); toast.success("你的 AI 設定已儲存"); await load(); })}>儲存我的 AI 設定</Button>
                <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={busy}
                  onClick={() => run(async () => {
                    const d = await apiPost<{ message: string }>("/api/admin/site-content/ai-settings",
                      { action: "test", provider: aiProvider, model: aiModel, baseUrl: aiBaseUrl, apiKey: normalizeAiKey(aiKey) });
                    toast.success(d.message || "連線成功"); })}>測試連線</Button>
                {aiConfigured && <Button type="button" variant="destructive" className="min-h-11 rounded-full"
                  disabled={busy} onClick={() => run(async () => {
                    if (!window.confirm("刪除你的 AI 金鑰？刪除後你的 AI 功能停用，人工管理不受影響。")) return;
                    await apiPost("/api/admin/site-content/ai-settings", { action: "delete" });
                    setAiKey(""); toast.success("你的 AI 金鑰已刪除，AI 功能停用"); await load(); })}>刪除我的金鑰</Button>}
              </div>
            </div>
          </CardContent></Card>
      )}

      {tab === "doc" && (
        <Card><CardHeader><CardTitle className="text-lg">文件辨識（僅幹部）</CardTitle>
          <CardDescription>
            上傳 PDF、Word、PowerPoint、Excel 或圖片，AI 擷取可公開內容並逐項列出；
            你勾選確認後才產生草稿，再按發布。AI 無發布權。
          </CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              ⚠ 文件將送到你設定的 AI 供應商辨識。請勿上傳含個人資料（電話、身分證、名單）或內部機密的文件。
              辨識結果若疑似含個資會自動排除並警示。檔案上限 8MB，預設辨識後不保存。
            </p>
            {!aiConfigured && <p className="text-sm font-bold text-destructive">
              你尚未設定自己的 AI 金鑰，文件辨識停用。請先到「AI 助理與我的金鑰」區塊「我的 AI 設定」填入你自己的金鑰。</p>}
            <label className="flex min-h-11 items-center justify-between gap-3">
              辨識後保留檔案（不勾選＝不保存）
              <Switch checked={keepFile} onCheckedChange={setKeepFile} /></label>
            <label className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-full bg-primary px-6 font-bold text-primary-foreground">
              {busy ? "辨識中…" : "選擇文件上傳辨識"}
              <input type="file" className="hidden" disabled={busy || !aiConfigured}
                accept=".pdf,.docx,.pptx,.xlsx,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  void run(async () => {
                    if (f.size > 8 * 1024 * 1024) throw new Error("檔案超過 8MB，請壓縮或拆分後再傳。");
                    const office = /\.(docx|pptx|xlsx)$/i.test(f.name);
                    const payload: Record<string, unknown> = {
                      fileName: f.name, mime: f.type, size: f.size, keepFile };
                    if (office) payload.text = await extractOfficeText(f);
                    else payload.dataBase64 = await fileToBase64(f);
                    const d = await apiPost<{ ops: DocOp[]; excluded: { path: string; reason: string }[]; notes: string[] }>(
                      "/api/admin/site-content/doc-recognize", payload);
                    setDocOps(d.ops); setDocChecked(d.ops.map((o) => o.confidence !== "low"));
                    setDocExcluded(d.excluded || []); setDocNotes(d.notes || []);
                    toast.success(`辨識完成：${d.ops.length} 項可帶入，請逐項勾選確認`);
                  });
                  e.target.value = "";
                }} />
            </label>
            {docExcluded.length > 0 && (
              <div className="rounded-xl border border-destructive/40 p-4 text-sm">
                <p className="font-black text-destructive">已自動排除（不會帶入草稿）</p>
                <ul className="mt-1 list-disc pl-5">
                  {docExcluded.map((x, i) => <li key={i}>{docPathLabel(x.path)}：{x.reason}</li>)}
                </ul></div>)}
            {docNotes.length > 0 && (
              <div className="rounded-xl border p-4 text-sm">
                <p className="font-black">待確認事項（AI 不確定處）</p>
                <ul className="mt-1 list-disc pl-5">{docNotes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>)}
            {docOps.map((op, i) => (
              <label key={i} className="flex min-h-11 items-start gap-3 rounded-xl border p-4">
                <input type="checkbox" className="mt-1 h-5 w-5" checked={!!docChecked[i]}
                  onChange={(e) => { const c = [...docChecked]; c[i] = e.target.checked; setDocChecked(c); }} />
                <span className="text-sm">
                  <span className="font-black">{op.summary}</span>
                  <span className="block text-muted-foreground">
                    來源：{op.source}｜信心：{op.confidence === "low" ? "低（請核對數字/日期）" : "高"}｜將更新：{docPathLabel(op.path)}
                  </span>
                  <span className="mt-1 block break-words text-sm">
                    內容：{readableValue(op.value)}</span>
                </span>
              </label>))}
            {docOps.length > 0 && (
              <Button type="button" className="min-h-12 rounded-full" disabled={busy}
                onClick={() => run(async () => {
                  const ops = docOps.filter((_, i) => docChecked[i]);
                  if (!ops.length) throw new Error("請至少勾選一項。");
                  const d = await apiPost<{ draft: SiteContent }>("/api/admin/site-content/doc-apply", { ops });
                  setContent(clone(d.draft)); setDocOps([]);
                  toast.success("已產生草稿，檢查後按「發布到官網」"); await load();
                  setContent(clone(d.draft));
                })}>把勾選項目產生草稿</Button>)}
            <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => run(async () => {
              const d = await apiGet<{ files: typeof docFiles }>("/api/admin/site-content/doc-files");
              setDocFiles(d.files); })}>查看已保留檔案</Button>
            {docFiles.map((f) => (
              <div key={f.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                <span className="flex-1">{f.file_name}（<DateTime value={f.created_at}>{f.created_at.slice(0, 10)}</DateTime>）</span>
                <Button type="button" size="sm" variant="destructive" className="min-h-11" aria-label={`刪除檔案：${f.file_name}`}
                  onClick={() => run(async () => {
                    await apiDelete(`/api/admin/site-content/doc-files/${f.id}`);
                    setDocFiles(docFiles.filter((x) => x.id !== f.id));
                    toast.success("檔案已刪除"); })}>刪除</Button>
              </div>))}
          </CardContent></Card>
      )}

      {tab === "versions" && (
        <Card><CardHeader><CardTitle className="text-lg">版本紀錄與備份</CardTitle>
          <CardDescription>每次發布/草稿都留版本，幹部可直接回復（出事不用等管理員）；匯出/匯入備份僅管理員。</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            {versions.length === 0 && <p className="text-sm text-muted-foreground">尚無版本紀錄。</p>}
            {versions.map((v) => (
              <div key={v.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                <span className="flex-1">
                  <b>{v.status === "published" ? "已發布" : v.status === "draft" ? "草稿" : "歷史版本"}</b>
                  {" "}{v.note}｜<DateTime value={v.created_at} withTime />
                  {v.created_by_name && <span className="block text-muted-foreground">修改者：{v.created_by_name}</span>}
                  {v.summary && <span className="block text-muted-foreground">{v.summary}</span>}
                </span>
                {v.status !== "published" && (
                  <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={busy}
                    onClick={() => run(async () => {
                      if (!window.confirm("確定回復到這個版本並立即發布？")) return;
                      await apiPost("/api/admin/site-content/restore", { versionId: v.id });
                      toast.success("已回復並發布"); await load(); })}>回復此版</Button>)}
              </div>))}
            {isAdmin && (<div className="flex flex-wrap gap-2 pt-2">
              <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={busy}
                onClick={() => run(async () => {
                  const d = await apiGet<{ content: SiteContent }>("/api/admin/site-content/export");
                  const blob = new Blob([JSON.stringify(d.content, null, 2)], { type: "application/json" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob); a.download = "frc7526-site-content.json"; a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast.success("備份已下載，請交給下一屆幹部保管"); })}>匯出內容備份</Button>
              <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={busy}
                onClick={() => importRef.current?.click()}>匯入內容備份</Button>
              <input ref={importRef} type="file" accept="application/json" className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  void run(async () => {
                    const parsed = parseJsonInput<SiteContent>(await f.text(),
                      `官網內容備份檔「${f.name}」`,
                      "請確認選的是「匯出內容備份」下載的 .json 檔，內容沒有被改過或截斷；修正後重新匯入。");
                    if (!window.confirm("匯入後會先產生草稿（不直接發布），確定？")) return;
                    await apiPost("/api/admin/site-content/import", { content: parsed });
                    toast.success("已匯入為草稿，請預覽檢查後發布"); await load();
                  });
                  e.target.value = "";
                }} />
            </div>)}
          </CardContent></Card>
      )}

      {tab === "guide" && (
        <Card><CardHeader><CardTitle className="text-lg">維護說明（給後代幹部）</CardTitle></CardHeader>
          <CardContent className="grid gap-3 text-sm leading-relaxed">
            <p><b>更新官網：</b>登入 → 左側「官網內容管理」→ 左邊選官網區塊（手機用上方下拉）→ 只改一區，右邊即時預覽 →「儲存草稿」→ 確認變更清單 →「發布到官網」。發布前訪客看不到草稿；改到一半重新整理有自動暫存可救回。</p>
            <p><b>常用操作：</b>上方工具列有「改招募狀態」「新增消息」「換照片」「套造型模板」「設倒數」捷徑；找不到欄位用上方搜尋（例如搜「頁尾」）。英文欄位預設收合、點「＋ 英文」展開，留空自動顯示中文。</p>
            <p><b>取消、刪除與加回：</b>編輯到一半不想改了，按下方「取消編輯」捨棄未儲存修改（會先確認，已發布內容不受影響）。「區塊管理與可用資源」可逐小區（細區塊）開關、編輯、刪除，大區塊與自訂區塊也可刪除；刪除後官網不顯示，內容保留在「可用資源區」，可「加回原位置」或「加到最後」再排序。刪除/加回一樣先存草稿、預覽、發布才生效。</p>
            <p><b>改錯了怎麼辦：</b>發布前先看「變更清單」，可逐項還原；已發布改錯到「版本與備份」找上一版（有修改者與變更摘要），幹部即可按「回復此版」一鍵還原。</p>
            <p><b>AI 助理：</b>在「AI 助理」用中文下指令，例如「首頁改深藍科技風、標題大一點、卡片加發光、動畫慢一點」「新增南科模擬賽消息中英版」。AI 只產生草稿，你看完變更摘要、確認後才發布。AI 只能改內容/造型/動畫，碰不到帳號與金鑰。AI 金鑰各幹部自備：到「AI 助理與我的金鑰」區塊「我的 AI 設定」選供應商（Gemini/OpenAI/Claude/DeepSeek/OpenRouter/Groq/Grok(xAI)/自訂端點）填自己的金鑰，可先按測試連線；沒設定自己的金鑰時 AI 功能停用，人工管理不受影響。管理員不提供共用金鑰，你的金鑰別人看不到也用不了。</p>
            <p><b>文件辨識：</b>「文件辨識」上傳贊助企劃、賽季資料等 PDF/Word/簡報/Excel/圖片，AI 擷取後逐項勾選才成草稿。文件會送 AI 服務辨識，勿傳個資與內部機密；數字日期請對照來源頁碼核對。</p>
            <p><b>英文自動翻譯：</b>上方工具列「一鍵翻譯未填英文」只補空白、不覆蓋手動英文；每個欄位展開英文後也有「自動翻譯英文」。譯文先顯示對照，勾選確認後套用到草稿，再發布。英文也可隨時手動修改。</p>
            <p><b>全部文字可編輯：</b>官網每一處文字都在對應區塊裡（導覽與頁尾在「頁首、頁尾與聯絡」），冷門欄位用上方搜尋或「全部文字欄位」。唯一例外：目前在隊成員數自動計算，以及登入/錯誤訊息等系統文字。</p>
            <p><b>交接：</b>畢業前請管理員在「版本與備份」匯出備份交給下一屆，並在帳號管理把新幹部設為管理員/幹部、更新加入金鑰。新幹部請自己申請並設定自己的 AI 金鑰，不要交接個人金鑰。內容備份檔不要公開分享。</p>
            <p><b>隱私原則：</b>官網不放學生電話、學號、名單；隊員公開頁由本人開啟才顯示。</p>
            <p><b>目前在隊成員：</b>首頁統計的人數自動計算、不可手填。在隊狀態由幹部在「公開個人資料管理」切換（畢業/離隊設為不在隊），新加入隊員預設在隊，官網人數即時更新。</p>
            <p><b>造型模板：</b>「造型模板與動畫」有 12 套一鍵模板（深藍科技、紫色電競、櫻花粉等），點套用先進草稿，預覽後發布，套用後仍可微調；也可以用 AI 助理說「換成電競風」。</p>
            <p><b>倒數設定：</b>「2027 展望與倒數」可設定目標日期與時間（Asia/Taipei，精確到秒）、標題說明、顯示開關與到期文字；未定日期就清除日期，官網會顯示「日期公布後更新」，不要編造賽事日期。也可以用 AI 助理下指令改倒數，一樣先成草稿、確認後發布。</p>
            <p><b>隊員屆次：</b>屆次以入學年份為主（例如 2024 入學顯示「2024 屆」），隊員在帳號頁自行設定，幹部可在「公開個人資料管理」代改或修正；官網隊員目錄依屆次由新到舊分組，未填者歸「未填屆次」，指導老師不顯示屆次。</p>
          </CardContent></Card>
      )}

        </div>

        {/* 即時預覽 */}
        <aside aria-label="官網即時預覽"
          className={`min-w-0 lg:col-span-2 xl:col-span-1 ${mobileView === "edit" ? "hidden lg:block" : ""}`}>
          <div className="sticky top-36 grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="flex-1 font-black">即時預覽（草稿，未發布）</p>
              <Button type="button" size="sm" variant={previewWidth === "desktop" ? "default" : "outline"}
                className="rounded-full" onClick={() => setPreviewWidth("desktop")}>電腦版</Button>
              <Button type="button" size="sm" variant={previewWidth === "mobile" ? "default" : "outline"}
                className="rounded-full" onClick={() => setPreviewWidth("mobile")}>手機版</Button>
              <Button type="button" size="sm" variant="outline" className="rounded-full"
                onClick={() => setPreviewLang((v) => v === "zh" ? "en" : "zh")}>
                {previewLang === "zh" ? "看英文版" : "看中文版"}
              </Button>
              <Button type="button" size="sm" variant="outline" className="rounded-full"
                onClick={openFullPreview}>全螢幕</Button>
            </div>
            <div ref={previewScrollRef}
              className="h-[70vh] scroll-pt-20 overflow-auto rounded-2xl border bg-background shadow-sm xl:h-[calc(100vh-220px)]">
              <div style={previewWidth === "desktop"
                ? { width: 1100, zoom: 0.4 } as React.CSSProperties
                : { width: 390, maxWidth: "100%", margin: "0 auto" }}>
                <Suspense fallback={<p role="status" aria-busy="true" className="p-6 text-sm">預覽載入中…</p>}>
                  <OfficialSitePreview previewContent={content} previewLang={previewLang} />
                </Suspense>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              編輯內容、造型、模板、倒數會即時反映在這裡；訪客看到的仍是已發布版。
            </p>
          </div>
        </aside>
      </div>

      <div data-cms-bottom-bar className="print:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 backdrop-blur" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))", paddingLeft: "max(0.75rem, env(safe-area-inset-left))", paddingRight: "max(0.75rem, env(safe-area-inset-right))" }}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
          <span className="hidden text-sm font-bold sm:block">{statusText}</span>
          <Button type="button" variant="outline" className="min-h-12 flex-1 rounded-full"
            disabled={busy || !dirty} onClick={cancelEdit}>
            取消編輯（捨棄未儲存修改）
          </Button>
          <Button type="button" variant="outline" className="min-h-12 flex-1 rounded-full"
            disabled={busy || !dirty} onClick={saveDraft}>
            {dirty ? "儲存草稿（有未儲存修改）" : "草稿已儲存"}
          </Button>
          <Button type="button" variant="outline" className="min-h-12 flex-1 rounded-full"
            onClick={openFullPreview}>全螢幕預覽</Button>
          <Button type="button" className="min-h-12 flex-1 rounded-full"
            disabled={busy || changes.length === 0} onClick={publish}>
            {changes.length ? `發布到官網（${changes.length} 項變更）` : "無變更可發布"}
          </Button>
        </div>
      </div>
      {fullPreview && (
        <div ref={fullPreviewRef} role="dialog" aria-modal="true" aria-label="官網全螢幕預覽"
          className="fixed inset-0 z-[100] flex flex-col bg-background">
          <div className="flex flex-wrap items-center gap-2 border-b bg-background/95 px-3 py-2 backdrop-blur" style={{ paddingTop: "calc(0.5rem + env(safe-area-inset-top))", paddingLeft: "max(0.75rem, env(safe-area-inset-left))", paddingRight: "max(0.75rem, env(safe-area-inset-right))" }}>
            <p className="flex-1 text-sm font-black sm:text-base">
              全螢幕預覽（草稿，未發布{dirty ? "，含未儲存修改" : ""}）
            </p>
            <Button type="button" size="sm" variant={previewWidth === "desktop" ? "default" : "outline"}
              className="min-h-11 rounded-full" onClick={() => setPreviewWidth("desktop")}>電腦版</Button>
            <Button type="button" size="sm" variant={previewWidth === "mobile" ? "default" : "outline"}
              className="min-h-11 rounded-full" onClick={() => setPreviewWidth("mobile")}>手機版</Button>
            <Button type="button" size="sm" variant="outline" className="min-h-11 rounded-full"
              onClick={() => setPreviewLang((v) => v === "zh" ? "en" : "zh")}>
              {previewLang === "zh" ? "看英文版" : "看中文版"}
            </Button>
            <Button type="button" size="sm" className="min-h-11 rounded-full" data-full-preview-close
              onClick={closeFullPreview}>✕ 關閉預覽</Button>
          </div>
          <div data-full-preview-scroll className="min-h-0 flex-1 scroll-pt-20 overflow-y-auto overflow-x-hidden">
            <div style={previewWidth === "mobile"
              ? { width: 390, maxWidth: "100%", margin: "0 auto" }
              : { width: "100%" }}>
              <Suspense fallback={<p role="status" aria-busy="true" className="p-6 text-sm">預覽載入中…</p>}>
                <OfficialSitePreview previewContent={content} previewLang={previewLang} />
              </Suspense>
            </div>
          </div>
        </div>
      )}
    </div>
    </TranslateCtx.Provider>
  );
}
