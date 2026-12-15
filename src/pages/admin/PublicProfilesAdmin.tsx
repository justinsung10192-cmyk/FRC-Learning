// 公開個人資料管理（幹部/管理員）：指導老師資料維護 + 隊員公開頁下架。
import { useCallback, useEffect, useState } from "react";
import { Globe, Plus, ShieldOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import PublicProfileEditor from "@/components/PublicProfileEditor";
import {
  deleteMentor, fetchMentorAdmin, saveMentor, setMemberEnrollmentYear, takedownMemberPage,
  type MemberPageAdmin, type MentorProfile,
} from "@/lib/public-profile-api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const blankMentor = (): MentorProfile => ({
  id: "", name: "", isPublic: false, bio: "", groups: [], officerTitle: "指導老師",
  socials: [], photoData: null, sortOrder: 0,
});

export default function PublicProfilesAdmin() {
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [memberPages, setMemberPages] = useState<MemberPageAdmin[]>([]);
  const [yearDrafts, setYearDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<MentorProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const d = await fetchMentorAdmin();
      setMentors(d.mentors);
      setMemberPages(d.memberPages);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "載入失敗（限幹部/管理員）");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (loading) return <p className="p-6 text-muted-foreground">載入中…</p>;
  if (error) return <p className="p-6 font-medium text-destructive">{error}</p>;

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><Globe className="h-6 w-6" />公開個人資料管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          指導老師資料由幹部維護（老師不需帳號）；隊員公開頁由本人 opt-in，幹部可下架不當內容。
        </p>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>指導老師</CardTitle>
          <CardDescription>開啟公開後出現在官網指導老師區。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {mentors.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl border p-4">
              {m.photoData && <img src={m.photoData} alt="" className="h-12 w-12 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="font-bold">{m.name}</p>
                <p className="text-sm text-muted-foreground">{m.officerTitle}・{m.isPublic ? "已公開" : "未公開"}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setEditing(m)}>編輯</Button>
              <Button variant="ghost" size="sm" onClick={async () => {
                if (!window.confirm(`刪除指導老師「${m.name}」？`)) return;
                await deleteMentor(m.id); toast.success("已刪除"); void load();
              }}><Trash2 className="mr-1 h-4 w-4" />刪除</Button>
            </div>
          ))}
          {mentors.length === 0 && <p className="text-sm text-muted-foreground">尚未建立指導老師資料。</p>}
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
          <CardTitle>隊員公開頁與屆次</CardTitle>
          <CardDescription>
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
                  {m.enrollmentYear ? `${m.enrollmentYear} 屆` : "未填屆次"}・{m.isPublic ? "已公開" : "未公開"}
                  {!m.hasProfile && "・尚未設定公開資料"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Input type="number" inputMode="numeric" min={2015} max={2035} step={1}
                  aria-label={`${m.name} 入學年份`} placeholder="入學年份"
                  className="w-28"
                  value={yearDrafts[m.profileId] ?? (m.enrollmentYear ? String(m.enrollmentYear) : "")}
                  onChange={(e) => setYearDrafts((d) => ({ ...d, [m.profileId]: e.target.value }))} />
                <Button variant="outline" size="sm" onClick={async () => {
                  const raw = (yearDrafts[m.profileId] ?? (m.enrollmentYear ? String(m.enrollmentYear) : "")).trim();
                  const year = raw === "" ? null : Number(raw);
                  if (year !== null && (!Number.isInteger(year) || year < 2015 || year > 2035)) {
                    toast.error("入學年份請填 2015–2035 的整數年份，或留空清除");
                    return;
                  }
                  try {
                    await setMemberEnrollmentYear(m.profileId, year);
                    toast.success(year ? `已將「${m.name}」設為 ${year} 屆` : `已清除「${m.name}」的屆次`);
                    setYearDrafts((d) => { const next = { ...d }; delete next[m.profileId]; return next; });
                    void load();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "儲存失敗，請稍後再試");
                  }
                }}>儲存屆次</Button>
              </div>
              {m.isPublic && (
                <Button variant="outline" size="sm" onClick={async () => {
                  if (!window.confirm(`下架「${m.name}」的公開個人資料頁？`)) return;
                  await takedownMemberPage(m.profileId);
                  toast.success("已下架");
                  void load();
                }}><ShieldOff className="mr-1 h-4 w-4" />下架</Button>
              )}
            </div>
          ))}
          {memberPages.length === 0 && <p className="text-sm text-muted-foreground">尚無隊員帳號。</p>}
        </CardContent>
      </Card>
    </div>
  );
}
