// 官網內容管理（幹部可編輯發布、管理員回復/備份）：內容/造型/動畫/區塊/
// 自訂區塊/AI 介面助理/文件辨識/版本/維護說明。介面全中文、不用寫程式。
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { processPhotoFile } from "@/lib/public-profile-api";
import {
  DEFAULT_SITE_CONTENT, SECTION_LABELS, TEXT_FIELDS, bi,
  type Bi, type SiteContent,
} from "@/lib/site-content";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

interface VersionMeta { id: string; status: string; note: string; created_at: string; published_at: string | null }
interface DocOp { path: string; value: unknown; summary: string; source: string; confidence: string }

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "操作失敗，請檢查網路後再試。");

function BiField({ label, value, onChange, rows = 2 }: {
  label: string; value: Bi; onChange: (v: Bi) => void; rows?: number;
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <Textarea rows={rows} value={value?.zh || ""} placeholder="中文（必填）"
        onChange={(e) => onChange({ zh: e.target.value, en: value?.en || "" })} />
      <Textarea rows={rows} value={value?.en || ""} placeholder="English（未填自動顯示中文）"
        onChange={(e) => onChange({ zh: value?.zh || "", en: e.target.value })} />
    </div>
  );
}
function PhotoField({ label, value, onChange }: {
  label: string; value: string | null; onChange: (v: string | null) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}（jpg/png/webp，會自動縮圖）</Label>
      {value && <img src={value} alt={label} className="h-28 w-auto rounded-xl border object-cover" />}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-bold">
          上傳圖片
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { onChange(await processPhotoFile(f)); } catch (err) { toast.error(errMsg(err)); }
            }} />
        </label>
        {value && <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => onChange(null)}>移除</Button>}
      </div>
    </div>
  );
}
function ListShell({ title, children, onAdd, addLabel }: {
  title: string; children: React.ReactNode; onAdd: () => void; addLabel: string;
}) {
  return (
    <Card><CardHeader><CardTitle className="text-lg">{title}</CardTitle></CardHeader>
      <CardContent className="grid gap-4">{children}
        <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={onAdd}>＋ {addLabel}</Button>
      </CardContent></Card>
  );
}
const move = <T,>(arr: T[], i: number, d: number): T[] => {
  const n = [...arr]; const j = i + d;
  if (j < 0 || j >= n.length) return arr;
  [n[i], n[j]] = [n[j], n[i]]; return n;
};
function RowTools({ onUp, onDown, onDelete }: { onUp: () => void; onDown: () => void; onDelete: () => void }) {
  return (
    <div className="flex gap-2">
      <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={onUp}>↑ 上移</Button>
      <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={onDown}>↓ 下移</Button>
      <Button type="button" size="sm" variant="destructive" className="min-h-10" onClick={onDelete}>刪除</Button>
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

export default function SiteContentAdmin() {
  const [content, setContent] = useState<SiteContent>(clone(DEFAULT_SITE_CONTENT));
  const [versions, setVersions] = useState<VersionMeta[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState("content");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiSummary, setAiSummary] = useState<string[]>([]);
  const [aiKey, setAiKey] = useState("");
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
      setContent(clone(d.draft || d.published || DEFAULT_SITE_CONTENT));
      setVersions(d.versions || []); setAiConfigured(!!d.aiConfigured); setIsAdmin(!!d.isAdmin);
      setError(null);
    } catch (e) { setError(errMsg(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const saveDraft = () => run(async () => {
    await apiPost("/api/admin/site-content/draft", { content });
    toast.success("草稿已儲存（尚未發布，官網不受影響）"); await load();
  });
  // 預覽草稿：先存草稿，再開官網草稿預覽（訪客看不到未發布內容）。
  const previewDraft = () => run(async () => {
    const win = window.open("", "_blank");
    await apiPost("/api/admin/site-content/draft", { content });
    toast.success("草稿已儲存，正在開啟草稿預覽");
    if (win) win.location.href = "/?preview=draft";
    else window.location.href = "/?preview=draft";
    await load();
  });
  const publish = () => run(async () => {
    if (!window.confirm("確定發布目前內容到官網？發布後訪客立刻看得到。")) return;
    await apiPost("/api/admin/site-content/publish", { content });
    toast.success("已發布到官網"); await load();
  });
  const set = (patch: Partial<SiteContent>) => setContent((c) => ({ ...c, ...patch }));

  if (error) return <p className="p-6 font-medium text-destructive">{error}（此頁限幹部/管理員）</p>;
  const tabs = [["content", "內容"], ["style", "造型與動畫"], ["sections", "區塊與自訂"],
    ["lists", "消息/贊助/FAQ"], ["ai", "AI 助理"], ["doc", "文件辨識"],
    ["versions", "版本與備份"], ["guide", "維護說明"]] as const;

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6 p-4 pb-28 sm:p-6">
      <div>
        <h1 className="text-2xl font-black">官網內容管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          改完先按「儲存草稿」→「預覽草稿」確認（訪客看不到草稿）→「發布到官網」才會上官網。改錯可在「版本與備份」一鍵回復。
        </p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="內容管理分頁">
        {tabs.map(([id, label]) => (
          <Button key={id} type="button" variant={tab === id ? "default" : "outline"}
            className="min-h-11 rounded-full" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </nav>

      {tab === "content" && (<div className="grid gap-6">
        <Card><CardHeader><CardTitle className="text-lg">主視覺 Hero</CardTitle>
          <CardDescription>首頁最上方的大標題區。</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <BiField label="小徽章文字" value={content.hero.badge} rows={1}
              onChange={(v) => set({ hero: { ...content.hero, badge: v } })} />
            <div className="grid gap-2"><Label>主標題第一行</Label>
              <Input value={content.hero.title1} onChange={(e) => set({ hero: { ...content.hero, title1: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>主標題第二行</Label>
              <Input value={content.hero.title2} onChange={(e) => set({ hero: { ...content.hero, title2: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>口號</Label>
              <Input value={content.hero.slogan} onChange={(e) => set({ hero: { ...content.hero, slogan: e.target.value } })} /></div>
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
                <Input value={b.href} onChange={(e) => {
                  const buttons = clone(content.hero.buttons); buttons[i].href = e.target.value;
                  set({ hero: { ...content.hero, buttons } }); }} />
              </div>))}
          </CardContent></Card>

        <Card><CardHeader><CardTitle className="text-lg">統計數字</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {content.stats.map((s, i) => (
              <div key={i} className="grid gap-2 rounded-xl border p-3">
                <Label>數字</Label>
                <Input type="number" value={s.value} onChange={(e) => {
                  const stats = clone(content.stats); stats[i].value = Number(e.target.value) || 0; set({ stats }); }} />
                <BiField label="單位" value={s.suffix} rows={1} onChange={(v) => {
                  const stats = clone(content.stats); stats[i].suffix = v; set({ stats }); }} />
                <BiField label="說明" value={s.label} rows={1} onChange={(v) => {
                  const stats = clone(content.stats); stats[i].label = v; set({ stats }); }} />
                <RowTools onUp={() => set({ stats: move(content.stats, i, -1) })}
                  onDown={() => set({ stats: move(content.stats, i, 1) })}
                  onDelete={() => set({ stats: content.stats.filter((_, j) => j !== i) })} />
              </div>))}
            <Button type="button" variant="outline" className="min-h-11 rounded-full"
              onClick={() => set({ stats: [...content.stats, { value: 0, suffix: bi(""), label: bi("") }] })}>＋ 新增統計</Button>
          </CardContent></Card>

        <Card><CardHeader><CardTitle className="text-lg">各區塊文字</CardTitle>
          <CardDescription>關於、組別、賽季、贊助、招募、頁尾等標題與說明。</CardDescription></CardHeader>
          <CardContent className="grid gap-5">
            {TEXT_FIELDS.map((f) => (
              <BiField key={f.key} label={f.label} value={content.texts[f.key] || bi("")}
                onChange={(v) => set({ texts: { ...content.texts, [f.key]: v } })} />
            ))}
          </CardContent></Card>

        <Card><CardHeader><CardTitle className="text-lg">聯絡方式與分享設定</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {(["email", "instagram", "facebook"] as const).map((k) => (
              <div key={k} className="grid gap-2"><Label>{k === "email" ? "聯絡信箱" : k}</Label>
                <Input value={content.contact[k]} onChange={(e) =>
                  set({ contact: { ...content.contact, [k]: e.target.value } })} /></div>
            ))}
            <div className="grid gap-2"><Label>搜尋標題（SEO）</Label>
              <Input value={content.seo.title} onChange={(e) => set({ seo: { ...content.seo, title: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>搜尋描述</Label>
              <Textarea value={content.seo.description} onChange={(e) => set({ seo: { ...content.seo, description: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>分享標題</Label>
              <Input value={content.seo.ogTitle} onChange={(e) => set({ seo: { ...content.seo, ogTitle: e.target.value } })} /></div>
            <div className="grid gap-2"><Label>分享描述</Label>
              <Textarea value={content.seo.ogDescription} onChange={(e) => set({ seo: { ...content.seo, ogDescription: e.target.value } })} /></div>
            <PhotoField label="分享圖" value={content.seo.imageData}
              onChange={(v) => set({ seo: { ...content.seo, imageData: v } })} />
            <PhotoField label="Logo" value={content.logoData} onChange={(v) => set({ logoData: v })} />
          </CardContent></Card>
      </div>)}

      {tab === "style" && (
        <Card><CardHeader><CardTitle className="text-lg">造型與動畫</CardTitle>
          <CardDescription>只能選預設選項與範圍內數值，不會把版面改壞。</CardDescription></CardHeader>
          <CardContent className="grid gap-5">
            <div className="grid gap-2"><Label>主題色票</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.style.accent}
                onChange={(e) => set({ style: { ...content.style, accent: e.target.value },
                  theme: { accent: e.target.value } })}>
                {[["blue-violet", "藍紫（預設）"], ["deep-blue", "深藍科技"], ["sky", "天空藍"],
                  ["emerald", "翠綠"], ["rose", "玫瑰紅"], ["amber", "琥珀橘"]].map(([v, l]) =>
                  <option key={v} value={v}>{l}</option>)}
              </select></div>
            <label className="flex min-h-11 items-center justify-between gap-3">深色科技風 Hero
              <Switch checked={content.style.heroDark}
                onCheckedChange={(v) => set({ style: { ...content.style, heroDark: v } })} /></label>
            {([["titleScale", "標題大小", 0.8, 1.4, 0.05], ["fontScale", "字級", 0.9, 1.15, 0.01],
              ["radius", "卡片圓角(px)", 0, 32, 1], ["spacing", "區塊間距", 0.8, 1.3, 0.05],
              ["bgIntensity", "背景效果強度", 0, 1, 0.05]] as const).map(([k, label, lo, hi, step]) => (
              <div key={k} className="grid gap-2"><Label>{label}：{content.style[k]}</Label>
                <input type="range" min={lo} max={hi} step={step} value={content.style[k]}
                  className="min-h-11 w-full"
                  onChange={(e) => set({ style: { ...content.style, [k]: Number(e.target.value) } })} /></div>
            ))}
            <div className="grid gap-2"><Label>卡片樣式</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.style.cardStyle}
                onChange={(e) => set({ style: { ...content.style, cardStyle: e.target.value as SiteContent["style"]["cardStyle"] } })}>
                {[["border", "邊框"], ["plain", "簡潔"], ["glow", "發光"], ["glass", "玻璃"]].map(([v, l]) =>
                  <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div className="grid gap-2"><Label>動畫效果</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.animation.effect}
                onChange={(e) => set({ animation: { ...content.animation, effect: e.target.value as SiteContent["animation"]["effect"] } })}>
                {[["fade", "淡入"], ["slide", "滑入"], ["glow", "發光"], ["float", "浮動"], ["none", "無動畫"]].map(([v, l]) =>
                  <option key={v} value={v}>{l}</option>)}
              </select></div>
            {([["speed", "動畫速度", 0.5, 2, 0.1], ["intensity", "動畫強度", 0, 1, 0.05]] as const).map(([k, label, lo, hi, step]) => (
              <div key={k} className="grid gap-2"><Label>{label}：{content.animation[k]}</Label>
                <input type="range" min={lo} max={hi} step={step} value={content.animation[k]}
                  className="min-h-11 w-full"
                  onChange={(e) => set({ animation: { ...content.animation, [k]: Number(e.target.value) } })} /></div>
            ))}
            <div className="grid gap-2"><Label>動畫觸發方式</Label>
              <select className="min-h-11 rounded-md border bg-background px-3" value={content.animation.trigger}
                onChange={(e) => set({ animation: { ...content.animation, trigger: e.target.value as "scroll" | "load" } })}>
                <option value="scroll">捲動到才播</option><option value="load">進站就播</option>
              </select></div>
          </CardContent></Card>
      )}

      {tab === "sections" && (<div className="grid gap-6">
        <Card><CardHeader><CardTitle className="text-lg">區塊開關與排序</CardTitle>
          <CardDescription>關閉的區塊訪客看不到；用上下移調整順序。</CardDescription></CardHeader>
          <CardContent className="grid gap-2">
            {content.sections.map((s, i) => (
              <div key={s.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border px-3 py-2">
                <span className="min-w-28 flex-1 font-bold">{SECTION_LABELS[s.id] || s.id}</span>
                <Switch checked={s.visible} aria-label={`${SECTION_LABELS[s.id]}顯示`}
                  onCheckedChange={(v) => { const sections = clone(content.sections);
                    sections[i].visible = v; set({ sections }); }} />
                <Button type="button" size="sm" variant="outline" className="min-h-10"
                  onClick={() => set({ sections: move(content.sections, i, -1) })}>↑</Button>
                <Button type="button" size="sm" variant="outline" className="min-h-10"
                  onClick={() => set({ sections: move(content.sections, i, 1) })}>↓</Button>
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
                    cs[i].type = e.target.value as typeof c.type; set({ customSections: cs }); }}>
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
                    <Button type="button" size="sm" variant="destructive" className="min-h-10 w-fit"
                      onClick={() => { const cs = clone(content.customSections);
                        cs[i].cards = cs[i].cards.filter((_, k) => k !== j); set({ customSections: cs }); }}>刪除卡片</Button>
                  </div>))}
                <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => {
                  const cs = clone(content.customSections);
                  cs[i].cards.push({ tag: bi(""), title: bi(""), desc: bi("") }); set({ customSections: cs }); }}>＋ 新增卡片</Button>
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
                  cs[i].faqs.push({ q: bi(""), a: bi("") }); set({ customSections: cs }); }}>＋ 新增問答</Button>
              </>)}
              {c.type === "buttons" && (<>
                {c.buttons.map((b, j) => (
                  <div key={j} className="grid gap-2 rounded-lg bg-muted/50 p-3">
                    <BiField label={`按鈕 ${j + 1}`} value={b.label} rows={1} onChange={(v) => {
                      const cs = clone(content.customSections); cs[i].buttons[j].label = v; set({ customSections: cs }); }} />
                    <Input value={b.href} placeholder="https:// 或 #區塊" onChange={(e) => {
                      const cs = clone(content.customSections); cs[i].buttons[j].href = e.target.value;
                      set({ customSections: cs }); }} />
                  </div>))}
                <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => {
                  const cs = clone(content.customSections);
                  cs[i].buttons.push({ label: bi(""), href: "#" }); set({ customSections: cs }); }}>＋ 新增按鈕</Button>
              </>)}
              <RowTools onUp={() => set({ customSections: move(content.customSections, i, -1) })}
                onDown={() => set({ customSections: move(content.customSections, i, 1) })}
                onDelete={() => set({ customSections: content.customSections.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
      </div>)}

      {tab === "lists" && (<div className="grid gap-6">
        <ListShell title="最新消息" addLabel="新增消息" onAdd={() => set({
          news: [{ id: `n${Date.now()}`, title: bi(""), body: bi(""), photoData: null,
            pinned: false, date: new Date().toISOString().slice(0, 10) }, ...content.news] })}>
          {content.news.length === 0 && <p className="text-sm text-muted-foreground">尚無消息，新增後發布即出現在官網「最新消息」。</p>}
          {content.news.map((n, i) => (
            <div key={n.id} className="grid gap-3 rounded-xl border p-3">
              <BiField label="標題" value={n.title} rows={1} onChange={(v) => {
                const news = clone(content.news); news[i].title = v; set({ news }); }} />
              <BiField label="內文" value={n.body} onChange={(v) => {
                const news = clone(content.news); news[i].body = v; set({ news }); }} />
              <div className="grid gap-2"><Label>日期</Label>
                <Input type="date" value={n.date} onChange={(e) => {
                  const news = clone(content.news); news[i].date = e.target.value; set({ news }); }} /></div>
              <label className="flex min-h-11 items-center justify-between">置頂
                <Switch checked={n.pinned} onCheckedChange={(v) => {
                  const news = clone(content.news); news[i].pinned = v; set({ news }); }} /></label>
              <PhotoField label="消息照片" value={n.photoData} onChange={(v) => {
                const news = clone(content.news); news[i].photoData = v; set({ news }); }} />
              <RowTools onUp={() => set({ news: move(content.news, i, -1) })}
                onDown={() => set({ news: move(content.news, i, 1) })}
                onDelete={() => set({ news: content.news.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

        <ListShell title="照片牆" addLabel="新增照片" onAdd={() => set({
          photos: [...content.photos, { photoData: "", caption: bi("") }] })}>
          {content.photos.map((ph, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <PhotoField label={`照片 ${i + 1}`} value={ph.photoData || null} onChange={(v) => {
                const photos = clone(content.photos); photos[i].photoData = v || ""; set({ photos }); }} />
              <BiField label="說明（同時作為圖片替代文字）" value={ph.caption} rows={1} onChange={(v) => {
                const photos = clone(content.photos); photos[i].caption = v; set({ photos }); }} />
              <RowTools onUp={() => set({ photos: move(content.photos, i, -1) })}
                onDown={() => set({ photos: move(content.photos, i, 1) })}
                onDelete={() => set({ photos: content.photos.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

        <ListShell title="贊助夥伴牆" addLabel="新增廠商" onAdd={() => set({
          sponsors: [...content.sponsors, { name: "", logoData: null }] })}>
          {content.sponsors.map((s, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <div className="grid gap-2"><Label>廠商/單位名稱</Label>
                <Input value={s.name} onChange={(e) => {
                  const sponsors = clone(content.sponsors); sponsors[i].name = e.target.value; set({ sponsors }); }} /></div>
              <PhotoField label="Logo（可不放，用文字牆）" value={s.logoData} onChange={(v) => {
                const sponsors = clone(content.sponsors); sponsors[i].logoData = v; set({ sponsors }); }} />
              <RowTools onUp={() => set({ sponsors: move(content.sponsors, i, -1) })}
                onDown={() => set({ sponsors: move(content.sponsors, i, 1) })}
                onDelete={() => set({ sponsors: content.sponsors.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

        <ListShell title="賽季歷程" addLabel="新增賽季" onAdd={() => set({
          seasons: [...content.seasons, { year: "", title: bi(""), events: [], desc: bi("") }] })}>
          {content.seasons.map((s, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <div className="grid gap-2"><Label>年份</Label>
                <Input value={s.year} onChange={(e) => {
                  const seasons = clone(content.seasons); seasons[i].year = e.target.value; set({ seasons }); }} /></div>
              <BiField label="賽季標題" value={s.title} rows={1} onChange={(v) => {
                const seasons = clone(content.seasons); seasons[i].title = v; set({ seasons }); }} />
              <div className="grid gap-2"><Label>賽事（每行一項）</Label>
                <Textarea value={s.events.join("\n")} onChange={(e) => {
                  const seasons = clone(content.seasons);
                  seasons[i].events = e.target.value.split("\n").filter(Boolean); set({ seasons }); }} /></div>
              <BiField label="說明/結果" value={s.desc} onChange={(v) => {
                const seasons = clone(content.seasons); seasons[i].desc = v; set({ seasons }); }} />
              <RowTools onUp={() => set({ seasons: move(content.seasons, i, -1) })}
                onDown={() => set({ seasons: move(content.seasons, i, 1) })}
                onDelete={() => set({ seasons: content.seasons.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

        <ListShell title="歷史沿革" addLabel="新增沿革" onAdd={() => set({
          history: [...content.history, { year: "", text: bi("") }] })}>
          {content.history.map((h, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <Input value={h.year} placeholder="年份" onChange={(e) => {
                const history = clone(content.history); history[i].year = e.target.value; set({ history }); }} />
              <BiField label="內容" value={h.text} onChange={(v) => {
                const history = clone(content.history); history[i].text = v; set({ history }); }} />
              <RowTools onUp={() => set({ history: move(content.history, i, -1) })}
                onDown={() => set({ history: move(content.history, i, 1) })}
                onDelete={() => set({ history: content.history.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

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
              <div className="grid gap-2"><Label>技能標籤（逗號分隔）</Label>
                <Input value={g.skills.join("、")} onChange={(e) => {
                  const groups = clone(content.groups);
                  groups[i].skills = e.target.value.split(/[、,]/).map((x) => x.trim()).filter(Boolean);
                  set({ groups }); }} /></div>
              <BiField label="適合誰" value={g.fit} onChange={(v) => {
                const groups = clone(content.groups); groups[i].fit = v; set({ groups }); }} />
              <RowTools onUp={() => set({ groups: move(content.groups, i, -1) })}
                onDown={() => set({ groups: move(content.groups, i, 1) })}
                onDelete={() => set({ groups: content.groups.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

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
              <RowTools onUp={() => set({ outreach: move(content.outreach, i, -1) })}
                onDown={() => set({ outreach: move(content.outreach, i, 1) })}
                onDelete={() => set({ outreach: content.outreach.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

        <ListShell title="常見問題 FAQ" addLabel="新增問答" onAdd={() => set({
          faqs: [...content.faqs, { q: bi(""), a: bi("") }] })}>
          {content.faqs.map((f, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <BiField label="問題" value={f.q} rows={1} onChange={(v) => {
                const faqs = clone(content.faqs); faqs[i].q = v; set({ faqs }); }} />
              <BiField label="回答" value={f.a} onChange={(v) => {
                const faqs = clone(content.faqs); faqs[i].a = v; set({ faqs }); }} />
              <RowTools onUp={() => set({ faqs: move(content.faqs, i, -1) })}
                onDown={() => set({ faqs: move(content.faqs, i, 1) })}
                onDelete={() => set({ faqs: content.faqs.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>

        <ListShell title="媒體連結" addLabel="新增連結" onAdd={() => set({
          mediaLinks: [...content.mediaLinks, { title: "", url: "https://", desc: bi("") }] })}>
          {content.mediaLinks.map((m, i) => (
            <div key={i} className="grid gap-3 rounded-xl border p-3">
              <Input value={m.title} placeholder="名稱" onChange={(e) => {
                const mediaLinks = clone(content.mediaLinks); mediaLinks[i].title = e.target.value; set({ mediaLinks }); }} />
              <Input value={m.url} placeholder="https://" onChange={(e) => {
                const mediaLinks = clone(content.mediaLinks); mediaLinks[i].url = e.target.value; set({ mediaLinks }); }} />
              <BiField label="說明" value={m.desc} rows={1} onChange={(v) => {
                const mediaLinks = clone(content.mediaLinks); mediaLinks[i].desc = v; set({ mediaLinks }); }} />
              <RowTools onUp={() => set({ mediaLinks: move(content.mediaLinks, i, -1) })}
                onDown={() => set({ mediaLinks: move(content.mediaLinks, i, 1) })}
                onDelete={() => set({ mediaLinks: content.mediaLinks.filter((_, j) => j !== i) })} />
            </div>))}
        </ListShell>
      </div>)}

      {tab === "ai" && (
        <Card><CardHeader><CardTitle className="text-lg">AI 介面助理</CardTitle>
          <CardDescription>
            用中文下指令，AI 只會產生「草稿」並列出變更摘要；你確認後按發布才上官網。
            AI 只能改內容、造型、動畫，碰不到帳號、權限、加入金鑰、個資與部署。
          </CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            {!aiConfigured && (
              <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                尚未設定 AI 金鑰，助理暫停使用（人工內容管理不受影響）。
                {isAdmin ? "請在下方貼上 Gemini API 金鑰完成設定（金鑰加密保存、不會顯示在畫面上）。"
                  : "請管理員在「AI 助理」頁設定 Gemini 金鑰。"}
              </p>)}
            <Textarea rows={3} value={aiInstruction}
              placeholder="例：首頁改深藍科技風、標題大一點、卡片加發光、動畫慢一點"
              onChange={(e) => setAiInstruction(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {["首頁改深藍科技風、標題大一點、卡片加發光、動畫慢一點",
                "新增一則南科模擬賽消息，中英版",
                "把招募說明改成歡迎跨校高中生私訊詢問"].map((ex) => (
                <Button key={ex} type="button" variant="outline" className="min-h-11 rounded-full"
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
                  草稿已載入編輯區，可切到其他分頁檢查；確認無誤按下方「發布到官網」，不要就按「版本與備份」回復或重新載入。</p>
              </div>)}
            {isAdmin && (
              <div className="grid gap-2 rounded-xl border p-4">
                <Label>Gemini API 金鑰（僅管理員；加密保存、永不回傳顯示）</Label>
                <Input type="password" value={aiKey} placeholder={aiConfigured ? "已設定（輸入新金鑰可更換）" : "貼上金鑰"}
                  onChange={(e) => setAiKey(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" className="min-h-11 rounded-full" disabled={busy || !aiKey}
                    onClick={() => run(async () => {
                      await apiPost("/api/admin/site-content/ai-key", { apiKey: aiKey });
                      setAiKey(""); toast.success("AI 金鑰已設定"); await load(); })}>儲存金鑰</Button>
                  {aiConfigured && <Button type="button" variant="destructive" className="min-h-11 rounded-full"
                    disabled={busy} onClick={() => run(async () => {
                      await apiPost("/api/admin/site-content/ai-key", { action: "clear" });
                      toast.success("AI 金鑰已清除，助理停用"); await load(); })}>清除金鑰</Button>}
                </div>
              </div>)}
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
              ⚠ 文件將送到 AI 服務（Gemini）辨識。請勿上傳含個人資料（電話、身分證、名單）或內部機密的文件。
              辨識結果若疑似含個資會自動排除並警示。檔案上限 8MB，預設辨識後不保存。
            </p>
            {!aiConfigured && <p className="text-sm font-bold text-destructive">
              尚未設定 AI 金鑰，文件辨識停用。請管理員先到「AI 助理」分頁設定金鑰。</p>}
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
                  {docExcluded.map((x, i) => <li key={i}>{x.path}：{x.reason}</li>)}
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
                    來源：{op.source}｜信心：{op.confidence === "low" ? "低（請核對數字/日期）" : "高"}｜欄位：{op.path}
                  </span>
                  <span className="mt-1 block break-all text-xs text-muted-foreground">
                    {JSON.stringify(op.value).slice(0, 300)}</span>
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
                <span className="flex-1">{f.file_name}（{f.created_at.slice(0, 10)}）</span>
                <Button type="button" size="sm" variant="destructive" className="min-h-10"
                  onClick={() => run(async () => {
                    await apiDelete(`/api/admin/site-content/doc-files/${f.id}`);
                    setDocFiles(docFiles.filter((x) => x.id !== f.id));
                    toast.success("檔案已刪除"); })}>刪除</Button>
              </div>))}
          </CardContent></Card>
      )}

      {tab === "versions" && (
        <Card><CardHeader><CardTitle className="text-lg">版本紀錄與備份</CardTitle>
          <CardDescription>每次發布/草稿都留版本；回復與匯出/匯入僅管理員。</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            {versions.length === 0 && <p className="text-sm text-muted-foreground">尚無版本紀錄。</p>}
            {versions.map((v) => (
              <div key={v.id} className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl border px-3 py-2 text-sm">
                <span className="flex-1">
                  <b>{v.status === "published" ? "已發布" : v.status === "draft" ? "草稿" : "歷史版本"}</b>
                  {" "}{v.note}｜{new Date(v.created_at).toLocaleString("zh-TW")}
                </span>
                {isAdmin && v.status !== "published" && (
                  <Button type="button" size="sm" variant="outline" className="min-h-10" disabled={busy}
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
                  URL.revokeObjectURL(a.href); toast.success("備份已下載，請交給下一屆幹部保管"); })}>匯出內容備份</Button>
              <Button type="button" variant="outline" className="min-h-11 rounded-full" disabled={busy}
                onClick={() => importRef.current?.click()}>匯入內容備份</Button>
              <input ref={importRef} type="file" accept="application/json" className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  void run(async () => {
                    const parsed = JSON.parse(await f.text()) as SiteContent;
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
            <p><b>更新官網三步驟：</b>登入 → 左側「官網內容管理」→ 改內容 →「儲存草稿」→「預覽草稿」檢查 →「發布到官網」。發布前訪客看不到草稿。</p>
            <p><b>常用操作：</b>改招募狀態在「內容」分頁的「招募狀態與說明」；加消息在「消息/贊助/FAQ」→ 最新消息；換照片在照片牆或消息照片上傳。英文欄位可留空，自動顯示中文。</p>
            <p><b>改錯了怎麼辦：</b>「版本與備份」找到上一版，按「回復此版」（管理員）即可一鍵還原。</p>
            <p><b>AI 助理：</b>在「AI 助理」用中文下指令，例如「首頁改深藍科技風、標題大一點、卡片加發光、動畫慢一點」「新增南科模擬賽消息中英版」。AI 只產生草稿，你看完變更摘要、確認後才發布。AI 只能改內容/造型/動畫，碰不到帳號與金鑰。沒金鑰時請管理員在該頁設定 Gemini 金鑰。</p>
            <p><b>文件辨識：</b>「文件辨識」上傳贊助企劃、賽季資料等 PDF/Word/簡報/Excel/圖片，AI 擷取後逐項勾選才成草稿。文件會送 AI 服務辨識，勿傳個資與內部機密；數字日期請對照來源頁碼核對。</p>
            <p><b>交接：</b>畢業前請管理員在「版本與備份」匯出備份交給下一屆，並在帳號管理把新幹部設為管理員/幹部、更新加入金鑰。內容備份檔不要公開分享。</p>
            <p><b>隱私原則：</b>官網不放學生電話、學號、名單；隊員公開頁由本人開啟才顯示。</p>
            <p><b>隊員屆次：</b>屆次以入學年份為主（例如 2024 入學顯示「2024 屆」），隊員在帳號頁自行設定，幹部可在「公開個人資料管理」代改或修正；官網隊員目錄依屆次由新到舊分組，未填者歸「未填屆次」，指導老師不顯示屆次。</p>
          </CardContent></Card>
      )}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-12 flex-1 rounded-full"
            disabled={busy} onClick={saveDraft}>儲存草稿</Button>
          <Button type="button" variant="outline" className="min-h-12 flex-1 rounded-full"
            disabled={busy} onClick={previewDraft}>預覽草稿</Button>
          <Button type="button" className="min-h-12 flex-1 rounded-full"
            disabled={busy} onClick={publish}>發布到官網</Button>
        </div>
      </div>
    </div>
  );
}
