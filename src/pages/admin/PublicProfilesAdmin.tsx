// 公開個人資料管理（幹部/管理員）：指導老師資料維護 + 隊員公開頁下架。
import { useCallback, useEffect, useState } from "react";
import { ContactRound, Plus, ShieldOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PublicProfileEditor from "@/components/PublicProfileEditor";
import {
  deleteMentor, fetchMentorAdmin, saveMentor, setMemberActiveStatus, setMemberEnrollmentYear, takedownMemberPage,
  type MemberPageAdmin, type MentorProfile,
} from "@/lib/public-profile-api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/page-header";
import { enrollmentYearError } from "@/lib/form-errors";

const blankMentor = (): MentorProfile => ({
  id: "", name: "", isPublic: false, bio: "", groups: [], officerTitle: "指導老師",
  socials: [], photoData: null, sortOrder: 0,
});

export default function PublicProfilesAdmin() {
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [memberPages, setMemberPages] = useState<MemberPageAdmin[]>([]);
  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  // 刪除指導老師/儲存屆次/下架進行中守衛：連點不重送、失敗有錯誤提示。
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [yearDrafts, setYearDrafts] = useState<Record<string, string>>({});
  const [yearErrors, setYearErrors] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<MentorProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const d = await fetchMentorAdmin();
      setMentors(d.mentors);
      setMemberPages(d.memberPages);
      setActiveCount(d.activeMemberCount ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "載入失敗（限幹部/管理員）");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (loading) return <p role="status" aria-busy="true" className="p-6 text-muted-foreground">載入中…</p>;
  if (error) return <div className="mx-auto w-full max-w-4xl p-4 sm:p-6"><LoadError message={error} onRetry={() => { setLoading(true); void load(); }} /></div>;

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><ContactRound className="h-6 w-6" />公開個人資料管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          指導老師資料由幹部維護（老師不需帳號）；隊員公開頁由本人 opt-in，幹部可下架不當內容。
        </p>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle as="h2">指導老師</CardTitle>
          <CardDescription>開啟公開後出現在官網指導老師區。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {mentors.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-4">
              {m.photoData && <img src={m.photoData} alt="" loading="lazy" decoding="async" className="h-12 w-12 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="font-bold">{m.name}</p>
                <p className="text-sm text-muted-foreground">{m.officerTitle}・{m.isPublic ? "已公開" : "未公開"}</p>
              </div>
              <Button variant="outline" size="sm" aria-label={`編輯指導老師：${m.name}`} onClick={() => setEditing(m)}>編輯</Button>
              <Button variant="ghost" size="sm" aria-label={`刪除指導老師：${m.name}`}
                disabled={busyKey !== null} aria-busy={busyKey === `mentor:${m.id}`}
                onClick={async () => {
                  if (busyKey) return;
                  if (!window.confirm(`刪除指導老師「${m.name}」？`)) return;
                  setBusyKey(`mentor:${m.id}`);
                  try {
                    await deleteMentor(m.id);
                    toast.success("已刪除");
                    void load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "刪除失敗，請稍後再試");
                  } finally {
                    setBusyKey(null);
                  }
                }}><Trash2 className="mr-1 h-4 w-4" />{busyKey === `mentor:${m.id}` ? "刪除中…" : "刪除"}</Button>
            </div>
          ))}
          {mentors.length === 0 && <EmptyState title="尚未建立指導老師資料" hint="按下方「新增指導老師」建立，開啟公開後會出現在官網指導老師區。" />}
          <Button variant="outline" className="w-fit" onClick={() => setEditing(blankMentor())}>
            <Plus className="mr-1 h-4 w-4" />新增指導老師
          </Button>
          {editing && (
            <div className="rounded-2xl border bg-muted/30 p-4">
              <PublicProfileEditor
                key={editing.id || "new"}
                initial={{ ...editing, displayName: editing.name, enrollmentYear: null }}
                showEnrollmentYear={false}
                nameLabel="指導老師姓名"
                onSave={async (p) => {
                  await saveMentor({
                    id: editing.id || undefined, name: p.displayName, isPublic: p.isPublic,
                    bio: p.bio, groups: p.groups, officerTitle: p.officerTitle,
                    socials: p.socials, photoData: p.photoData, sortOrder: editing.sortOrder,
                  });
                  setEditing(null);
                  void load();
                }}
              />
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setEditing(null)}>取消編輯</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle as="h2">隊員公開頁、屆次與在隊狀態</CardTitle>
          <CardDescription>
            目前在隊成員 {activeCount === null ? "—" : activeCount} 人（官網首頁統計自動計算、不可手填）。
            在隊狀態由幹部設定：畢業或離隊請切換為「不在隊」，官網人數即時更新；新加入隊員預設在隊。
            屆次以入學年份為主（例如 2024 入學顯示「2024 屆」），隊員可在帳號頁自行設定，幹部可在此代改或修正（留空清除）。
            下架只關閉公開，不刪除本人設定。
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {memberPages.map((m) => (
            <div key={m.profileId} className="flex flex-wrap items-center gap-3 rounded-2xl border p-4">
              <div className="min-w-32 flex-1">
                <p className="font-bold">{m.name}</p>
                <p className="text-sm text-muted-foreground">
                  {m.isActiveMember ? "在隊" : "不在隊"}・{m.enrollmentYear ? `${m.enrollmentYear} 屆` : "未填屆次"}・{m.isPublic ? "已公開" : "未公開"}
                  {!m.hasProfile && "・尚未設定公開資料"}
                </p>
              </div>
              <Button type="button" variant={m.isActiveMember ? "default" : "outline"} size="sm"
                className="min-h-11 rounded-full px-4"
                aria-pressed={m.isActiveMember}
                aria-label={`${m.isActiveMember ? "在隊中" : "不在隊"}：${m.name} 在隊狀態，點按切換`}
                disabled={togglingId === m.profileId}
                onClick={async () => {
                  const next = !m.isActiveMember;
                  setTogglingId(m.profileId);
                  // 樂觀更新：先切換畫面與人數，失敗再回復
                  setMemberPages((rows) => rows.map((r) => r.profileId === m.profileId ? { ...r, isActiveMember: next } : r));
                  setActiveCount((c) => c === null ? c : c + (next ? 1 : -1));
                  try {
                    const count = await setMemberActiveStatus(m.profileId, next);
                    if (count !== null) setActiveCount(count);
                    toast.success(`已將「${m.name}」設為${next ? "在隊" : "不在隊"}，官網人數已更新`);
                  } catch (err) {
                    setMemberPages((rows) => rows.map((r) => r.profileId === m.profileId ? { ...r, isActiveMember: m.isActiveMember } : r));
                    setActiveCount((c) => c === null ? c : c + (next ? -1 : 1));
                    toast.error(err instanceof Error ? err.message : "切換失敗，請稍後再試");
                  } finally {
                    setTogglingId(null);
                  }
                }}>
                {m.isActiveMember ? "在隊中" : "不在隊"}
              </Button>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                <Input type="number" inputMode="numeric" min={2015} max={2035} step={1}
                  id={`enrollment-year-${m.profileId}`}
                  aria-label={`${m.name} 入學年份`} placeholder="入學年份"
                  aria-invalid={yearErrors[m.profileId] ? true : undefined}
                  aria-describedby={yearErrors[m.profileId] ? `enrollment-year-error-${m.profileId}` : undefined}
                  className="w-28"
                  value={yearDrafts[m.profileId] ?? (m.enrollmentYear ? String(m.enrollmentYear) : "")}
                  onChange={(e) => {
                    setYearDrafts((d) => ({ ...d, [m.profileId]: e.target.value }));
                    setYearErrors((d) => { const next = { ...d }; delete next[m.profileId]; return next; });
                  }} />
                <Button variant="outline" size="sm" aria-label={`儲存屆次：${m.name}`}
                  disabled={busyKey !== null} aria-busy={busyKey === `year:${m.profileId}`}
                  onClick={async () => {
                    if (busyKey) return;
                    const raw = (yearDrafts[m.profileId] ?? (m.enrollmentYear ? String(m.enrollmentYear) : "")).trim();
                    const invalid = enrollmentYearError(raw);
                    if (invalid) {
                      setYearErrors((d) => ({ ...d, [m.profileId]: invalid }));
                      return;
                    }
                    const year = raw === "" ? null : Number(raw);
                    setBusyKey(`year:${m.profileId}`);
                    try {
                      await setMemberEnrollmentYear(m.profileId, year);
                      toast.success(year ? `已將「${m.name}」設為 ${year} 屆` : `已清除「${m.name}」的屆次`);
                      setYearDrafts((d) => { const next = { ...d }; delete next[m.profileId]; return next; });
                      setYearErrors((d) => { const next = { ...d }; delete next[m.profileId]; return next; });
                      void load();
                    } catch (err) {
                      setYearErrors((d) => ({ ...d, [m.profileId]: err instanceof Error ? err.message : "儲存失敗，請稍後再試" }));
                    } finally {
                      setBusyKey(null);
                    }
                  }}>{busyKey === `year:${m.profileId}` ? "儲存中…" : "儲存屆次"}</Button>
                </div>
                {yearErrors[m.profileId] && (
                  <p id={`enrollment-year-error-${m.profileId}`} role="alert"
                    className="max-w-64 text-sm text-red-600 dark:text-red-400">{yearErrors[m.profileId]}</p>
                )}
              </div>
              {m.isPublic && (
                <Button variant="outline" size="sm" aria-label={`下架公開個人資料：${m.name}`}
                  disabled={busyKey !== null} aria-busy={busyKey === `takedown:${m.profileId}`}
                  onClick={async () => {
                    if (busyKey) return;
                    if (!window.confirm(`下架「${m.name}」的公開個人資料頁？`)) return;
                    setBusyKey(`takedown:${m.profileId}`);
                    try {
                      await takedownMemberPage(m.profileId);
                      toast.success("已下架");
                      void load();
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "下架失敗，請稍後再試");
                    } finally {
                      setBusyKey(null);
                    }
                  }}><ShieldOff className="mr-1 h-4 w-4" />{busyKey === `takedown:${m.profileId}` ? "下架中…" : "下架"}</Button>
              )}
            </div>
          ))}
          {memberPages.length === 0 && <EmptyState title="尚無隊員帳號" hint="隊員註冊並建立公開個人資料後，會出現在這裡供幹部管理在隊狀態與下架。" />}
        </CardContent>
      </Card>
    </div>
  );
}
