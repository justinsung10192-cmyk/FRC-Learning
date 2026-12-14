// 站內公告（2026-12-14）：幹部/管理員發佈、置頂、下架；學員可讀。
// 與 Discord/推播關係：站內公告是正式紀錄；發佈時勾選才同步 Discord
// 公告頻道與 Web Push，不勾選只進站內訊息匣。Discord 頻道新訊息會
// 推播並進訊息匣，但不會自動變成站內公告。
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Megaphone, Pin, PinOff, Plus, Archive, ArchiveRestore, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import {
  createAnnouncement, deleteAnnouncement, fetchAnnouncements,
  updateAnnouncement, type Announcement,
} from "@/lib/team-ops-api";

export default function Announcements() {
  const { canModerate, isAdmin } = useProfile();
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [syncDiscord, setSyncDiscord] = useState(false);
  const [syncPush, setSyncPush] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Announcement | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await fetchAnnouncements(canModerate && showArchived);
      setItems(d.announcements);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "讀取公告失敗");
    } finally {
      setLoading(false);
    }
  }, [canModerate, showArchived]);

  useEffect(() => { void load(); }, [load]);

  function openCreate() {
    setEditing(null);
    setTitle(""); setBody(""); setPinned(false);
    setSyncDiscord(false); setSyncPush(false);
    setDialogOpen(true);
  }

  function openEdit(item: Announcement) {
    setEditing(item);
    setTitle(item.title); setBody(item.body); setPinned(item.pinned);
    setDialogOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await updateAnnouncement(editing.id, { title: title.trim(), body, pinned });
        toast.success("公告已更新");
      } else {
        const res = await createAnnouncement({
          title: title.trim(), body, pinned, syncDiscord, syncPush,
        });
        toast.success(
          `公告已發佈，已送入 ${res.inboxCount} 位成員的訊息匣` +
          (syncDiscord ? (res.discord ? "，並同步 Discord" : "，Discord 同步失敗") : "") +
          (syncPush ? `，推播送出 ${res.push.sent}/${res.push.total}` : ""),
        );
      }
      setDialogOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "儲存公告失敗");
    } finally {
      setSaving(false);
    }
  }

  async function togglePin(item: Announcement) {
    try {
      await updateAnnouncement(item.id, { pinned: !item.pinned });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失敗");
    }
  }

  async function toggleArchive(item: Announcement) {
    try {
      await updateAnnouncement(item.id, {
        status: item.status === "published" ? "archived" : "published",
      });
      toast.success(item.status === "published" ? "公告已下架" : "公告已重新上架");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失敗");
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      await deleteAnnouncement(deleting.id);
      toast.success("公告已永久刪除");
      setDeleting(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "刪除失敗");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="站內公告"
        description="隊內正式公告（登入後才看得到）。發佈時可選擇同步到 Discord 公告頻道與手機推播；不勾選只會進成員的站內訊息匣。"
        actions={canModerate ? (
          <Button onClick={openCreate} className="rounded-xl">
            <Plus className="mr-2 h-4 w-4" /> 發佈公告
          </Button>
        ) : undefined}
      />
      {canModerate && (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox
            checked={showArchived}
            onCheckedChange={(v) => setShowArchived(v === true)}
          />
          顯示已下架公告（幹部/管理員）
        </label>
      )}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : items.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="flex flex-col items-center gap-2 p-10 text-center text-muted-foreground">
            <Megaphone className="h-8 w-8" />
            <p>目前沒有公告。</p>
            {canModerate && <p className="text-sm">按「發佈公告」發布第一則隊內公告。</p>}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className={`rounded-2xl ${item.status === "archived" ? "opacity-60" : ""}`}>
              <CardContent className="space-y-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  {item.pinned && (
                    <Badge className="gap-1"><Pin className="h-3 w-3" /> 置頂</Badge>
                  )}
                  {item.status === "archived" && <Badge variant="secondary">已下架</Badge>}
                  <h2 className="text-lg font-bold">{item.title}</h2>
                </div>
                {item.body && (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.body}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {item.authorName || "幹部"} · {formatDate(item.createdAt, true)}
                  {item.updatedAt !== item.createdAt && ` · 更新於 ${formatDate(item.updatedAt, true)}`}
                </p>
                {canModerate && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => openEdit(item)}>
                      <Pencil className="mr-1 h-3.5 w-3.5" /> 編輯
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => void togglePin(item)}>
                      {item.pinned
                        ? <><PinOff className="mr-1 h-3.5 w-3.5" /> 取消置頂</>
                        : <><Pin className="mr-1 h-3.5 w-3.5" /> 置頂</>}
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => void toggleArchive(item)}>
                      {item.status === "published"
                        ? <><Archive className="mr-1 h-3.5 w-3.5" /> 下架</>
                        : <><ArchiveRestore className="mr-1 h-3.5 w-3.5" /> 重新上架</>}
                    </Button>
                    {isAdmin && (
                      <Button size="sm" variant="outline" className="rounded-lg text-destructive"
                        onClick={() => setDeleting(item)}>
                        <Trash2 className="mr-1 h-3.5 w-3.5" /> 永久刪除
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "編輯公告" : "發佈公告"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "修改標題、內文或置頂狀態；下架請用公告卡片上的按鈕。"
                : "發佈後全體成員的訊息匣都會收到；同步選項決定是否另外發到 Discord 與手機推播。"}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ann-title">標題</Label>
              <Input id="ann-title" required maxLength={200} value={title}
                onChange={(e) => setTitle(e.target.value)} className="rounded-xl"
                placeholder="例如：本週六集會改到下午一點" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ann-body">內文</Label>
              <Textarea id="ann-body" rows={6} maxLength={10000} value={body}
                onChange={(e) => setBody(e.target.value)} className="rounded-xl"
                placeholder="公告內容…" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={pinned} onCheckedChange={(v) => setPinned(v === true)} />
              置頂顯示
            </label>
            {!editing && (
              <div className="space-y-2 rounded-xl bg-muted p-3 text-sm">
                <label className="flex items-center gap-2">
                  <Checkbox checked={syncDiscord} onCheckedChange={(v) => setSyncDiscord(v === true)} />
                  同步到 Discord 公告頻道
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox checked={syncPush} onCheckedChange={(v) => setSyncPush(v === true)} />
                  同時發手機推播（Web Push）給已訂閱成員
                </label>
                <p className="text-xs text-muted-foreground">
                  不勾選時只進站內訊息匣，不會打擾 Discord 與手機。
                </p>
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
              <Button type="submit" disabled={saving || !title.trim()}>
                {saving ? "儲存中…" : editing ? "儲存" : "發佈"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>永久刪除公告？</DialogTitle>
            <DialogDescription>
              「{deleting?.title}」將被永久刪除，無法復原。若只是不想讓學員看到，用「下架」即可。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>取消</Button>
            <Button variant="destructive" onClick={() => void handleDelete()}>永久刪除</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
