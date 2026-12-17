import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CalendarDays,
  CheckSquare,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { useUserRole } from "@/hooks/use-user-role";
import { EmptyState, LoadError, LoadingState, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiDelete, apiGet, apiPost, apiPut, asArray } from "@/lib/api";
import { DateTime } from "@/components/date-time";
import type { ActionItem, Meeting } from "@/lib/types";

// 會議紀錄範本（2026-12-14）：一鍵帶入段落骨架，幹部再填內容；
// 已有內容時附加在後面，不覆蓋既有紀錄。
const MEETING_TEMPLATES: Array<{ id: string; label: string; category: string; content: string }> = [
  {
    id: "weekly", label: "例會範本", category: "例會",
    content: "## 本週進度\n- 程式組：\n- 機構/繪圖組：\n- 加工組：\n- 公關/行政：\n\n## 討論與決議\n- \n\n## 下週目標\n- ",
  },
  {
    id: "design", label: "設計檢討範本", category: "設計檢討",
    content: "## 設計目標\n- \n\n## 方案比較\n- 方案 A：\n- 方案 B：\n\n## 決議\n- 採用：\n- 理由：\n\n## 風險與待驗證\n- ",
  },
  {
    id: "postmortem", label: "賽後檢討範本", category: "賽後檢討",
    content: "## 比賽結果摘要\n- \n\n## 做得好的\n- \n\n## 問題與根因\n- \n\n## 改進措施（負責人/期限見待辦）\n- ",
  },
];

const EMPTY_FORM = {
  title: "",
  meeting_date: "",
  category: "",
  attendees: "",
  content_markdown: "",
};

export default function Meetings() {
  const { profile } = useProfile();
  const { canModerate } = useUserRole();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewing, setViewing] = useState<Meeting | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<Meeting | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Meeting | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [when, setWhen] = useState<"all" | "upcoming" | "past">("all");
  const [visible, setVisible] = useState(20);
  const [todoBusy, setTodoBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const data = await apiGet("/api/meetings");
      setMeetings(asArray<Meeting>(data, "meetings"));
      setLoadError("");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "讀取會議失敗");
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setActionItems([{ id: crypto.randomUUID(), text: "", done: false, assignee: "" }]);
    setCreateOpen(true);
  }

  function openEdit(meeting: Meeting) {
    setEditing(meeting);
    setForm({
      title: meeting.title,
      // datetime-local 顯示台北牆鐘時間（舊版直接切 UTC 字串，
      // 編輯一次就位移 +8 小時）。後端日期若損壞，留空讓幹部重填，
      // 不可讓 toISOString() 拋 RangeError 使編輯對話框打不開。
      meeting_date: (() => {
        if (!meeting.meeting_date) return "";
        const ms = new Date(meeting.meeting_date).getTime();
        return Number.isNaN(ms)
          ? ""
          : new Date(ms + 8 * 3600 * 1000).toISOString().slice(0, 16);
      })(),
      category: meeting.category ?? "",
      attendees: (meeting.attendees ?? []).join("、"),
      content_markdown: meeting.content_markdown ?? "",
    });
    setActionItems(
      (meeting.action_items ?? []).length > 0
        ? (meeting.action_items as ActionItem[]).map((a) => ({ ...a }))
        : [{ id: crypto.randomUUID(), text: "", done: false, assignee: "" }],
    );
    setCreateOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!profile || saving) return;
    setSaving(true);

    const attendees = form.attendees
      ? form.attendees.split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
      : [];
    const items = actionItems
      .filter((a) => a.text.trim())
      .map((a) => ({
        id: a.id,
        text: a.text.trim(),
        done: a.done,
        assignee: a.assignee.trim() || undefined,
      }));

    const payload = {
      title: form.title.trim(),
      meetingDate: form.meeting_date
        ? new Date(form.meeting_date.length === 16 ? `${form.meeting_date}:00+08:00` : `${form.meeting_date}+08:00`).toISOString()
        : null,
      category: form.category.trim() || null,
      attendees,
      contentMarkdown: form.content_markdown.trim() || null,
      actionItems: items,
    };

    try {
      if (editing) {
        await apiPut(`/api/meetings/${encodeURIComponent(editing.id)}`, payload);
      } else {
        await apiPost("/api/meetings", payload);
      }
    } catch (err) {
      setSaving(false);
      toast.error(err instanceof Error ? err.message : "儲存失敗，請稍後再試");
      return;
    }
    setSaving(false);
    toast.success(editing ? "會議已更新" : "會議已建立");
    setCreateOpen(false);
    void load();
  }

  async function toggleActionItem(meeting: Meeting, id: string, done: boolean) {
    if (todoBusy) return;
    setTodoBusy(id);
    const items = (meeting.action_items as ActionItem[]).map((a) =>
      a.id === id ? { ...a, done } : a,
    );
    try {
      await apiPut(`/api/meetings/${encodeURIComponent(meeting.id)}`, {
        actionItems: items,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新待辦失敗，請稍後再試");
      return;
    } finally {
      setTodoBusy(null);
    }
    setViewing({ ...meeting, action_items: items });
    void load();
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiDelete(`/api/meetings/${encodeURIComponent(deleting.id)}`);
    } catch (err) {
      setDeleteBusy(false);
      toast.error(err instanceof Error ? err.message : "刪除失敗，請稍後再試");
      return;
    }
    setDeleteBusy(false);
    toast.success("會議已刪除");
    setDeleting(null);
    setViewing(null);
    void load();
  }

  const doneCount = (m: Meeting) => (m.action_items as ActionItem[]).filter((a) => a.done).length;

  const filtered = useMemo(() => {
    const now = Date.now();
    return meetings
      .filter((m) => {
        if (when === "all") return true;
        const t = m.meeting_date ? new Date(m.meeting_date).getTime() : NaN;
        if (Number.isNaN(t)) return when === "past";
        return when === "upcoming" ? t >= now : t < now;
      })
      .filter((m) => matchesQuery(query, [m.title, m.category, m.content_markdown, ...(m.attendees ?? [])]))
      .slice()
      .sort((a, b) => (b.meeting_date ?? "").localeCompare(a.meeting_date ?? ""));
  }, [meetings, query, when]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="會議紀錄"
        description="查看集會內容與待辦事項"
        actions={
          canModerate ? (
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              新增會議
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchField id="meeting-search" label="搜尋會議" placeholder="搜尋標題、分類、內容或與會者"
          value={query} onChange={(v) => { setQuery(v); setVisible(20); }} />
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="會議時間篩選" onKeyDown={radioGroupKeyDown}>
        {([["all", "全部"], ["upcoming", "即將舉行"], ["past", "已結束"]] as const).map(([id, label], idIdx, arr) => (
          <Button key={id} size="sm" variant={when === id ? "default" : "outline"}
            className="min-h-11 rounded-lg" role="radio" aria-checked={when === id}
            tabIndex={radioTabIndex(idIdx, arr.findIndex(([x]) => x === when))}
            onClick={() => { setWhen(id); setVisible(20); }}>
            {label}
          </Button>
        ))}
        </div>
      </div>
      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}
      {loading ? (
        <LoadingState label="會議載入中…">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </LoadingState>
      ) : loadError ? null : filtered.length === 0 ? (
        <EmptyState
          title={query || when !== "all" ? "沒有符合條件的會議" : "尚無會議紀錄"}
          hint={query || when !== "all" ? "清除搜尋或切回「全部」看其他會議。" : canModerate ? "按右上角「新增會議」建立第一筆紀錄，可套用例會／設計檢討範本。" : "幹部建立會議紀錄後會顯示在這裡。"}
          action={query || when !== "all" ? (
            <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
              onClick={() => { setQuery(""); setWhen("all"); }}>清除篩選</Button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {filtered.slice(0, visible).map((meeting) => (
            <Card key={meeting.id} className="rounded-2xl">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <CalendarDays className="h-6 w-6" />
                </div>
                <button
                  type="button"
                  className="min-h-11 min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`查看會議詳情：${meeting.title}`}
                  onClick={() => setViewing(meeting)}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold">{meeting.title}</h2>
                    {meeting.category && <Badge variant="outline">{meeting.category}</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <DateTime value={meeting.meeting_date} withTime /> ·{" "}
                    {(meeting.attendees ?? []).length} 位與會者 ·{" "}
                    {(meeting.action_items ?? []).length} 項待辦
                  </p>
                </button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 rounded-xl"
                    aria-label={`查看詳情：${meeting.title}`}
                    onClick={() => setViewing(meeting)}
                  >
                    查看詳情
                  </Button>
                  {canModerate && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-xl text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleting(meeting)}
                      aria-label={`刪除會議：${meeting.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
          <ShowMore shown={visible} total={filtered.length} unit="場會議"
            onMore={() => setVisible((v) => v + 20)} />
        </div>
      )}

      {/* 會議詳情 */}
      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              {viewing?.category && <Badge variant="outline">{viewing.category}</Badge>}
              {viewing && (
                <Badge variant="secondary">
                  <CheckSquare className="mr-1 h-3 w-3" />
                  {doneCount(viewing)}/{(viewing.action_items as ActionItem[]).length} 完成
                </Badge>
              )}
            </div>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>
              {viewing ? <DateTime value={viewing.meeting_date} withTime /> : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[65vh] space-y-5 overflow-y-auto">
            {viewing && (viewing.attendees ?? []).length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold">與會者</p>
                <div className="flex flex-wrap gap-2">
                  {(viewing.attendees ?? []).map((name) => (
                    <Badge key={name} variant="secondary">
                      {name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {viewing?.content_markdown && (
              <div>
                <p className="mb-2 text-sm font-semibold">會議內容</p>
                <p className="whitespace-pre-wrap rounded-xl bg-muted p-4 text-sm leading-relaxed">
                  {viewing.content_markdown}
                </p>
              </div>
            )}

            {(viewing?.action_items ?? []).length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold">待辦事項</p>
                <div className="space-y-2">
                  {(viewing.action_items as ActionItem[]).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border p-3"
                    >
                      <Checkbox
                        checked={item.done}
                        disabled={!canModerate || todoBusy === item.id}
                        aria-label={`待辦：${item.text}`}
                        onCheckedChange={(v) =>
                          void toggleActionItem(viewing, item.id, v === true)
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm ${
                            item.done ? "text-muted-foreground line-through" : ""
                          }`}
                        >
                          {item.text}
                        </p>
                        {item.assignee && (
                          <p className="text-xs text-muted-foreground">負責人：{item.assignee}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {canModerate && viewing && (
            <DialogFooter>
              <Button variant="outline" onClick={() => openEdit(viewing)}>
                編輯會議
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* 新增 / 編輯會議 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "編輯會議" : "新增會議"}</DialogTitle>
            <DialogDescription>填寫會議資訊、內容與待辦事項</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="meeting-title">會議名稱</Label>
              <Input
                id="meeting-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="meeting-date">會議時間</Label>
                <Input
                  id="meeting-date"
                  type="datetime-local"
                  value={form.meeting_date}
                  onChange={(e) => setForm({ ...form, meeting_date: e.target.value })}
                  className="rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="meeting-cat">分類</Label>
                <Input
                  id="meeting-cat"
                  placeholder="例如：例會"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="meeting-attendees">與會者（以頓號分隔姓名）</Label>
              <Input
                id="meeting-attendees"
                placeholder="例如：小明、小華"
                value={form.attendees}
                onChange={(e) => setForm({ ...form, attendees: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="meeting-content">會議內容</Label>
                {MEETING_TEMPLATES.map((t) => (
                  <Button
                    key={t.id} type="button" variant="outline" size="sm" className="rounded-lg"
                    onClick={() => setForm((prev) => ({
                      ...prev,
                      category: prev.category || t.category,
                      content_markdown: prev.content_markdown.trim()
                        ? `${prev.content_markdown.trimEnd()}\n\n${t.content}`
                        : t.content,
                    }))}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
              <Textarea
                id="meeting-content"
                rows={5}
                spellCheck={false}
                placeholder="記錄會議重點與決議…"
                value={form.content_markdown}
                onChange={(e) => setForm({ ...form, content_markdown: e.target.value })}
                className="rounded-xl"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>待辦事項</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-lg"
                  onClick={() =>
                    setActionItems((prev) => [
                      ...prev,
                      { id: crypto.randomUUID(), text: "", done: false, assignee: "" },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  新增待辦
                </Button>
              </div>
              <div className="space-y-2" role="group" aria-label="待辦事項">
                {actionItems.map((item, itemIndex) => (
                  <div key={item.id} className="flex gap-2">
                    <Input
                      aria-label={`第 ${itemIndex + 1} 項待辦內容`}
                      placeholder="待辦內容"
                      value={item.text}
                      onChange={(e) =>
                        setActionItems((prev) =>
                          prev.map((a) => (a.id === item.id ? { ...a, text: e.target.value } : a)),
                        )
                      }
                      className="flex-1 rounded-xl"
                    />
                    <Input
                      aria-label={`第 ${itemIndex + 1} 項待辦負責人`}
                      placeholder="負責人"
                      value={item.assignee ?? ""}
                      onChange={(e) =>
                        setActionItems((prev) =>
                          prev.map((a) =>
                            a.id === item.id ? { ...a, assignee: e.target.value } : a,
                          ),
                        )
                      }
                      className="w-28 rounded-xl"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        setActionItems((prev) => prev.filter((a) => a.id !== item.id))
                      }
                      aria-label={`移除待辦：${item.text.trim() || `第 ${itemIndex + 1} 項`}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" aria-busy={saving} disabled={saving}>
                {saving ? "儲存中…" : editing ? "儲存變更" : "建立會議"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 刪除確認 */}
      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>刪除會議？</DialogTitle>
            <DialogDescription>
              「{deleting?.title}」刪除後將無法復原。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={deleteBusy}
              onClick={() => void handleDelete()}
            >
              {deleteBusy ? "刪除中…" : "刪除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
