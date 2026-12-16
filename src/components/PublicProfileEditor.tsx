// 公開個人資料編輯表單（隊員本人 / 幹部編輯指導老師共用）。
// 預設不公開，開啟後才出現在官網；可隨時關閉。
import { useId, useState, type FormEvent } from "react";
import { Globe, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  PUBLIC_GROUPS, SOCIAL_PLATFORMS, processPhotoFile,
  type MyPublicProfile,
} from "@/lib/public-profile-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { fieldErrorProps, publicProfileErrorFieldSuffix } from "@/lib/form-errors";

export default function PublicProfileEditor({
  initial, nameLabel, onSave, showEnrollmentYear = true,
}: {
  initial: MyPublicProfile;
  nameLabel: string;
  onSave: (p: MyPublicProfile) => Promise<void>;
  /** 入學年份（屆次）只適用隊員；指導老師表單傳 false 隱藏。 */
  showEnrollmentYear?: boolean;
}) {
  const [form, setForm] = useState<MyPublicProfile>(initial);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (patch: Partial<MyPublicProfile>) => setForm((f) => ({ ...f, ...patch }));
  const errorSuffix = publicProfileErrorFieldSuffix(error);
  const errorFieldId = errorSuffix ? `${uid}-${errorSuffix}` : null;
  // 入學年份欄同時關聯格式提示與（出錯時的）錯誤訊息，避免 describedby 互相覆蓋。
  const enrollmentErrorProps = fieldErrorProps(error, `${uid}-error`, `${uid}-enrollment-year`, errorFieldId);
  const toggleGroup = (key: string) =>
    set({ groups: form.groups.includes(key) ? form.groups.filter((g) => g !== key) : [...form.groups, key] });

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    try {
      set({ photoData: await processPhotoFile(file) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "照片處理失敗，請換一張照片再試");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (showEnrollmentYear && form.enrollmentYear !== null &&
        (!Number.isInteger(form.enrollmentYear) || form.enrollmentYear < 2015 || form.enrollmentYear > 2035)) {
      setError("入學年份請填 2015–2035 的整數年份，或留空。");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave({ ...form, socials: form.socials.filter((s) => s.url.trim()) });
      toast.success(form.isPublic ? "公開個人資料已更新並公開" : "公開個人資料已儲存（未公開）");
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存失敗，請稍後再試");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-muted/40 p-4">
        <div>
          <p className="flex items-center gap-2 font-bold"><Globe className="h-4 w-4" />在官網公開</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            預設不公開；開啟後以下資料會出現在官網隊員區，可隨時關閉。Email 與學號永遠不會公開。
          </p>
        </div>
        <Switch checked={form.isPublic} onCheckedChange={(v) => set({ isPublic: v })} aria-label="在官網公開" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${uid}-display-name`}>{nameLabel}</Label>
          <Input id={`${uid}-display-name`} autoComplete="name" value={form.displayName} maxLength={60} onChange={(e) => set({ displayName: e.target.value })}
            placeholder="官網上顯示的名稱" />
        </div>
        {showEnrollmentYear && (
          <div className="grid gap-1.5">
            <Label htmlFor={`${uid}-enrollment-year`}>入學年份（屆次，選填）</Label>
            <Input id={`${uid}-enrollment-year`} type="number" inputMode="numeric" autoComplete="off" min={2015} max={2035} step={1}
              aria-invalid={enrollmentErrorProps["aria-invalid"]}
              aria-describedby={enrollmentErrorProps["aria-describedby"]
                ? `${enrollmentErrorProps["aria-describedby"]} ${uid}-enrollment-year-hint`
                : `${uid}-enrollment-year-hint`}
              value={form.enrollmentYear ?? ""}
              onChange={(e) => set({ enrollmentYear: e.target.value === "" ? null : Number(e.target.value) })}
              placeholder="例如：2024" />
            <p id={`${uid}-enrollment-year-hint`} className="text-xs text-muted-foreground">
              屆次以入學年份顯示（例如 2024 入學顯示「2024 屆」）；留空不顯示屆次，官網依屆次由新到舊分組。
            </p>
          </div>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor={`${uid}-officer-title`}>幹部職稱（選填）</Label>
          <Input id={`${uid}-officer-title`} autoComplete="organization-title" value={form.officerTitle} maxLength={60} onChange={(e) => set({ officerTitle: e.target.value })}
            placeholder="例如：隊長、公關組長" />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label>分組（可多選）</Label>
        <div className="flex flex-wrap gap-2" role="group" aria-label="分組（可多選）">
          {PUBLIC_GROUPS.map((g) => (
            <button key={g.key} type="button" onClick={() => toggleGroup(g.key)} aria-pressed={form.groups.includes(g.key)}
              className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${form.groups.includes(g.key)
                ? "bg-blue-700 text-white" : "border bg-card text-muted-foreground hover:text-foreground"}`}>
              {g.zh}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${uid}-bio`}>自我介紹（最多 500 字）</Label>
        <textarea id={`${uid}-bio`} value={form.bio} maxLength={500} rows={4} onChange={(e) => set({ bio: e.target.value })}
          className="w-full rounded-xl border bg-background px-3 py-2 text-base md:text-sm" placeholder="介紹一下自己在隊伍裡做什麼" />
      </div>

      <div className="grid gap-2">
        <Label>社群媒體帳號（https 連結，最多 6 個）</Label>
        <div className="grid gap-2" role="group" aria-label="社群媒體帳號">
        {form.socials.map((s, i) => (
          <div key={i} className="flex gap-2">
            <select value={s.platform} aria-label={`第 ${i + 1} 個社群平台`}
              onChange={(e) => set({ socials: form.socials.map((x, j) => j === i ? { ...x, platform: e.target.value } : x) })}
              className="min-h-11 rounded-xl border bg-background px-2 py-2 text-base md:text-sm">
              {SOCIAL_PLATFORMS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
            <Input type="url" autoComplete="off" value={s.url} placeholder="https://…" className="flex-1" aria-label={`第 ${i + 1} 個社群連結網址`}
              onChange={(e) => set({ socials: form.socials.map((x, j) => j === i ? { ...x, url: e.target.value } : x) })} />
            <Button type="button" variant="ghost" size="icon" aria-label={`移除第 ${i + 1} 個社群連結${s.url ? `：${s.url}` : ""}`}
              onClick={() => set({ socials: form.socials.filter((_, j) => j !== i) })}>
              <Trash2 aria-hidden className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {form.socials.length < 6 && (
          <Button type="button" variant="outline" size="sm" className="w-fit"
            onClick={() => set({ socials: [...form.socials, { platform: "instagram", url: "" }] })}>
            <Plus className="mr-1 h-4 w-4" />新增社群連結
          </Button>
        )}
        </div>
      </div>

      <div className="flex items-center gap-4">
        {form.photoData
          ? <img src={form.photoData} alt="公開照片預覽" loading="eager" decoding="async" className="h-20 w-20 rounded-2xl object-cover" />
          : <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-muted text-xs text-muted-foreground">無照片</div>}
        <div className="grid gap-2">
          <Label htmlFor={`${uid}-public-photo`}>公開照片（JPG/PNG/WebP，會自動縮圖）</Label>
          <input id={`${uid}-public-photo`} type="file" accept="image/jpeg,image/png,image/webp"
            {...fieldErrorProps(error, `${uid}-error`, `${uid}-public-photo`, errorFieldId)}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; handlePhoto(f); }} className="text-sm" />
          {form.photoData && (
            <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => set({ photoData: null })}>
              移除照片
            </Button>
          )}
        </div>
      </div>

      {error && <p id={`${uid}-error`} role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" aria-busy={busy} disabled={busy} className="w-fit">{busy ? "儲存中…" : "儲存公開資料"}</Button>
    </form>
  );
}
