import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Lightbulb,
  MessageSquare,
  MessagesSquare,
  Plus,
  RefreshCcw,
  Send,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { useUserRole } from "@/hooks/use-user-role";
import { EmptyState, LoadError, PageHeader, SearchField, ShowMore, matchesQuery } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiDelete, apiGet, apiPost, apiPut, asArray } from "@/lib/api";
import { IDEA_STATUS_BADGE_CLASSES, IDEA_STATUS_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { DateTime } from "@/components/date-time";
import type {
  DiscussionComment,
  DiscussionThread,
  Idea,
  IdeaComment,
  IdeaStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_FILTERS: { value: IdeaStatus | "all"; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "open", label: "待討論" },
  { value: "discussing", label: "討論中" },
  { value: "adopted", label: "已採用" },
  { value: "in_progress", label: "進行中" },
  { value: "done", label: "已完成" },
];

const STATUS_OPTIONS: IdeaStatus[] = ["open", "discussing", "adopted", "in_progress", "done"];

type TabKey = "ideas" | "threads";

export default function Brainstorming() {
  const { profile } = useProfile();
  const { canModerate, isAdmin } = useUserRole();

  const [tab, setTab] = useState<TabKey>("ideas");

  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<IdeaStatus | "all">("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState("");
  const [saving, setSaving] = useState(false);

  const [viewing, setViewing] = useState<Idea | null>(null);
  const [comments, setComments] = useState<IdeaComment[]>([]);
  const [commentText, setCommentText] = useState("");

  const [threads, setThreads] = useState<DiscussionThread[]>([]);
  const [threadCommentCounts, setThreadCommentCounts] = useState<Record<string, number>>({});
  const [threadOpen, setThreadOpen] = useState(false);
  const [threadTitle, setThreadTitle] = useState("");
  const [threadContent, setThreadContent] = useState("");
  const [threadSaving, setThreadSaving] = useState(false);

  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"votes" | "new" | "comments">("votes");
  const [visibleIdeas, setVisibleIdeas] = useState(24);
  const [visibleThreads, setVisibleThreads] = useState(20);
  const [voteBusyId, setVoteBusyId] = useState<string | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [commentBusy, setCommentBusy] = useState(false);
  const [deleting, setDeleting] = useState<{ label: string; path: string; after?: () => void } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [viewingThread, setViewingThread] = useState<DiscussionThread | null>(null);
  const [threadComments, setThreadComments] = useState<DiscussionComment[]>([]);
  const [threadCommentText, setThreadCommentText] = useState("");

  // Worker 回傳形狀：GET /api/ideas 每案附 votedByMe／commentsCount；
  // GET /api/discussions 每串附 commentsCount。由此衍生投票與留言數。
  const load = useCallback(async (silent = false) => {
    if (!profile) return;
    try {
      const [ideasRes, threadsRes] = await Promise.all([
        apiGet("/api/ideas"),
        apiGet("/api/discussions"),
      ]);
      const ideas = asArray<Idea>(ideasRes, "ideas");
      setIdeas(ideas);
      setMyVotes(new Set(ideas.filter((i) => i.votedByMe).map((i) => i.id)));
      setCommentCounts(
        Object.fromEntries(ideas.map((i) => [i.id, i.commentsCount ?? 0])),
      );
      const threads = asArray<DiscussionThread>(threadsRes, "discussions");
      setThreads(threads);
      setThreadCommentCounts(
        Object.fromEntries(threads.map((t) => [t.id, t.commentsCount ?? 0])),
      );
      setLoadError("");
    } catch (e) {
      if (!silent) setLoadError(e instanceof Error ? e.message : "讀取提案失敗");
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);

  // Realtime 改輪詢：每 10 秒重抓一次（見 MERGE_PLAN §4）
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(true);
    }, 10_000);
    // 回到前景立刻重抓，不等下一個 10 秒輪詢。
    const onVisible = () => { if (!document.hidden) void load(true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    if (viewing) {
      void apiGet(`/api/ideas/${encodeURIComponent(viewing.id)}/comments`)
        .then((res) => setComments(asArray<IdeaComment>(res, "comments")))
        .catch(() => setComments([]));
    }
  }, [viewing]);

  useEffect(() => {
    if (viewingThread) {
      void apiGet(`/api/discussions/${encodeURIComponent(viewingThread.id)}/comments`)
        .then((res) => setThreadComments(asArray<DiscussionComment>(res, "comments")))
        .catch(() => setThreadComments([]));
    }
  }, [viewingThread]);

  const filtered = useMemo(() => ideas
    .filter((i) => filter === "all" || i.status === filter)
    .filter((i) => matchesQuery(query, [i.title, ...(i.tags ?? [])]))
    .slice()
    .sort((a, b) => sort === "votes"
      ? b.upvotes_count - a.upvotes_count || (b.created_at ?? "").localeCompare(a.created_at ?? "")
      : sort === "comments"
        ? (commentCounts[b.id] ?? 0) - (commentCounts[a.id] ?? 0)
        : (b.created_at ?? "").localeCompare(a.created_at ?? "")),
  [ideas, filter, query, sort, commentCounts]);
  const filteredThreads = useMemo(
    () => threads.filter((t) => matchesQuery(query, [t.title, t.content])),
    [threads, query],
  );

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!profile || saving) return;
    setSaving(true);
    try {
      await apiPost("/api/ideas", {
        title: title.trim(),
        tags: tags
          ? tags.split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
          : [],
        author_id: profile.id,
      });
    } catch (e) {
      setSaving(false);
      toast.error(e instanceof Error ? e.message : "提出提案失敗，請稍後再試");
      return;
    }
    setSaving(false);
    toast.success("提案已提出");
    setCreateOpen(false);
    setTitle("");
    setTags("");
    void load();
  }

  async function toggleVote(idea: Idea) {
    if (!profile || voteBusyId) return;
    setVoteBusyId(idea.id);
    try {
      // Worker 端 toggle 投票（已投則取消）
      await apiPost(`/api/ideas/${encodeURIComponent(idea.id)}/vote`, {
        profileId: profile.id,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "投票失敗，請稍後再試");
      return;
    } finally {
      setVoteBusyId(null);
    }
    void load();
  }

  async function changeStatus(idea: Idea, status: IdeaStatus) {
    if (statusBusyId) return;
    setStatusBusyId(idea.id);
    try {
      await apiPost(`/api/ideas/${encodeURIComponent(idea.id)}/status`, { status });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "更新狀態失敗，請稍後再試");
      return;
    } finally {
      setStatusBusyId(null);
    }
    toast.success("提案狀態已更新");
    void load();
  }

  async function addComment() {
    if (!profile || !viewing || !commentText.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      await apiPost(`/api/ideas/${encodeURIComponent(viewing.id)}/comments`, {
        profileId: profile.id,
        content: commentText.trim(),
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "留言失敗，請稍後再試");
      return;
    } finally {
      setCommentBusy(false);
    }
    setCommentText("");
    try {
      const res = await apiGet(`/api/ideas/${encodeURIComponent(viewing.id)}/comments`);
      setComments(asArray<IdeaComment>(res, "comments"));
    } catch {
      // ignore
    }
    void load();
  }

  async function handleCreateThread(e: FormEvent) {
    e.preventDefault();
    if (!profile || threadSaving) return;
    setThreadSaving(true);
    try {
      await apiPost("/api/discussions", {
        title: threadTitle.trim(),
        content: threadContent.trim() || null,
        authorName: profile?.name ?? profile.email ?? "管理員",
      });
    } catch (e) {
      setThreadSaving(false);
      toast.error(e instanceof Error ? e.message : "建立討論串失敗，請稍後再試");
      return;
    }
    setThreadSaving(false);
    toast.success("討論串已建立");
    setThreadOpen(false);
    setThreadTitle("");
    setThreadContent("");
    void load();
  }

  async function addThreadComment() {
    if (!profile || !viewingThread || !threadCommentText.trim() || commentBusy) return;
    setCommentBusy(true);
    try {
      await apiPost(`/api/discussions/${encodeURIComponent(viewingThread.id)}/comments`, {
        profileId: profile.id,
        author_name: profile?.name ?? profile.email ?? "成員",
        content: threadCommentText.trim(),
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "留言失敗，請稍後再試");
      return;
    } finally {
      setCommentBusy(false);
    }
    setThreadCommentText("");
    try {
      const res = await apiGet(`/api/discussions/${encodeURIComponent(viewingThread.id)}/comments`);
      setThreadComments(asArray<DiscussionComment>(res, "comments"));
    } catch {
      // ignore
    }
    void load();
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiDelete(deleting.path);
    } catch (e) {
      setDeleteBusy(false);
      toast.error(e instanceof Error ? e.message : "刪除失敗，請稍後再試");
      return;
    }
    setDeleteBusy(false);
    toast.success("已刪除");
    deleting.after?.();
    setDeleting(null);
    void load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="集思廣益牆"
        description="提出點子、投票支持，並參與討論串"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => void load()}>
              <RefreshCcw className="mr-2 h-4 w-4" />
              重新整理
            </Button>
            {tab === "ideas" ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                提出點子
              </Button>
            ) : isAdmin ? (
              <Button onClick={() => setThreadOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                建立討論串
              </Button>
            ) : undefined}
          </div>
        }
      />

      {loadError && !loading && <LoadError message={loadError} onRetry={() => void load()} />}
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <TabsList className="rounded-xl">
          <TabsTrigger value="ideas" className="rounded-lg">
            <Lightbulb className="mr-2 h-4 w-4" />
            提案
          </TabsTrigger>
          <TabsTrigger value="threads" className="rounded-lg">
            <MessagesSquare className="mr-2 h-4 w-4" />
            討論串
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ideas" className="mt-4 space-y-6">
          {/* 狀態篩選＋搜尋＋排序 */}
          <div className="flex flex-wrap items-center gap-2">
            <SearchField id="idea-search" label="搜尋提案" placeholder="搜尋標題或標籤"
              value={query} onChange={(v) => { setQuery(v); setVisibleIdeas(24); setVisibleThreads(20); }} />
            <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="提案狀態篩選" onKeyDown={radioGroupKeyDown}>
            {STATUS_FILTERS.map((f, fIdx) => (
              <Button
                key={f.value}
                variant={filter === f.value ? "default" : "outline"}
                size="sm"
                className="min-h-11 rounded-full"
                role="radio" aria-checked={filter === f.value}
                tabIndex={radioTabIndex(fIdx, STATUS_FILTERS.findIndex((x) => x.value === filter) >= 0 ? STATUS_FILTERS.findIndex((x) => x.value === filter) : null)}
                onClick={() => { setFilter(f.value); setVisibleIdeas(24); }}
              >
                {f.label}
              </Button>
            ))}
            </div>
            <label htmlFor="idea-sort" className="sr-only">提案排序</label>
            <select id="idea-sort" value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="min-h-11 rounded-xl border bg-background px-3 py-2 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="votes">票數最高</option>
              <option value="new">最新提出</option>
              <option value="comments">留言最多</option>
            </select>
          </div>

          {loading ? (
            <div role="status" aria-busy="true" aria-label="提案清單載入中" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-44 w-full rounded-2xl" />
              ))}
            </div>
          ) : loadError ? null : filtered.length === 0 ? (
            <EmptyState
              title={query || filter !== "all" ? "沒有符合條件的提案" : "尚無提案"}
              hint={query || filter !== "all" ? "清除搜尋或切回「全部」狀態看其他提案。" : "按右上角「提出點子」成為第一個提出想法的人，大家可以投票與留言。"}
              action={query || filter !== "all" ? (
                <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
                  onClick={() => { setQuery(""); setFilter("all"); }}>清除篩選</Button>
              ) : undefined}
            />
          ) : (
            <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.slice(0, visibleIdeas).map((idea) => {
                const voted = myVotes.has(idea.id);
                return (
                  <Card key={idea.id} className="flex flex-col rounded-2xl">
                    <CardContent className="flex flex-1 flex-col p-5">
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <Badge className={IDEA_STATUS_BADGE_CLASSES[idea.status]}>
                          {IDEA_STATUS_LABELS[idea.status]}
                        </Badge>
                        {idea.tags?.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-1">
                            {idea.tags.map((tag) => (
                              <Badge key={tag} variant="outline">
                                #{tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <h2 className="flex-1 font-bold leading-snug">{idea.title}</h2>
                      <p className="mt-2 text-xs text-muted-foreground">
                        <DateTime value={idea.created_at} />
                      </p>

                      <div className="mt-4 flex items-center gap-2">
                        <Button
                          variant={voted ? "default" : "outline"}
                          size="sm"
                          className="min-h-11 flex-1 rounded-xl"
                          disabled={voteBusyId === idea.id}
                          aria-pressed={voted}
                          aria-label={`${voted ? "取消投票" : "投票支持"}：${idea.title}，目前 ${idea.upvotes_count} 票`}
                          onClick={() => void toggleVote(idea)}
                        >
                          <ThumbsUp className={cn("mr-2 h-4 w-4", voted && "fill-current")} />
                          {idea.upvotes_count}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-11 flex-1 rounded-xl"
                          aria-label={`查看留言：${idea.title}，共 ${commentCounts[idea.id] ?? 0} 則`}
                          onClick={() => {
                            setViewing(idea);
                            setCommentText("");
                          }}
                        >
                          <MessageSquare className="mr-2 h-4 w-4" />
                          {commentCounts[idea.id] ?? 0}
                        </Button>
                      </div>

                      {(isAdmin || idea.author_id === profile?.id) && (
                        <Button variant="ghost" size="sm"
                          className="mt-2 min-h-11 rounded-xl text-muted-foreground hover:text-destructive"
                          aria-label={`刪除提案：${idea.title}`}
                          onClick={() => setDeleting({ label: `提案「${idea.title}」`, path: `/api/ideas/${encodeURIComponent(idea.id)}` })}>
                          <Trash2 className="mr-1.5 h-4 w-4" />刪除提案
                        </Button>
                      )}
                      {canModerate && (
                        <div className="mt-3">
                          <Select
                            value={idea.status}
                            disabled={statusBusyId !== null}
                            onValueChange={(v) => void changeStatus(idea, v as IdeaStatus)}
                          >
                            <SelectTrigger className="min-h-11 rounded-lg text-xs" aria-busy={statusBusyId === idea.id} aria-label={`${IDEA_STATUS_LABELS[idea.status]}，變更提案狀態：${idea.title}${statusBusyId === idea.id ? "（更新中…）" : ""}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {STATUS_OPTIONS.map((s) => (
                                <SelectItem key={s} value={s}>
                                  {IDEA_STATUS_LABELS[s]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            <ShowMore shown={visibleIdeas} total={filtered.length} unit="個提案"
              onMore={() => setVisibleIdeas((v) => v + 24)} />
            </>
          )}
        </TabsContent>

        <TabsContent value="threads" className="mt-4 space-y-6">
          {loading ? (
            <div role="status" aria-busy="true" aria-label="討論串清單載入中" className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-2xl" />
              ))}
            </div>
          ) : loadError ? null : filteredThreads.length === 0 ? (
            <EmptyState
              title={query ? "沒有符合搜尋的討論串" : "尚無討論串"}
              hint={query ? "清除上方搜尋看全部討論串。" : isAdmin ? "按右上角「建立討論串」開啟第一個討論主題。" : "管理員建立討論串後會顯示在這裡，你可以在串內留言。"}
              action={query ? (
                <Button variant="outline" className="mt-2 min-h-11 rounded-xl" onClick={() => setQuery("")}>清除搜尋</Button>
              ) : undefined}
            />
          ) : (
            <div className="space-y-3">
              {filteredThreads.slice(0, visibleThreads).map((thread) => (
                <Card key={thread.id} className="rounded-2xl">
                  <CardContent className="p-5">
                    <button
                      type="button"
                      className="min-h-11 w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={`開啟討論串：${thread.title}`}
                      onClick={() => {
                        setViewingThread(thread);
                        setThreadCommentText("");
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold leading-snug">{thread.title}</h2>
                        <Badge variant="secondary" className="shrink-0">
                          管理員
                        </Badge>
                      </div>
                      {thread.content && (
                        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                          {thread.content}
                        </p>
                      )}
                    </button>
                    <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                      <span><DateTime value={thread.created_at} /></span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3.5 w-3.5" />
                        {threadCommentCounts[thread.id] ?? 0} 則留言
                      </span>
                      {isAdmin && (
                        <Button variant="ghost" size="sm"
                          className="min-h-11 rounded-xl text-muted-foreground hover:text-destructive"
                          aria-label={`刪除討論串：${thread.title}`}
                          onClick={() => setDeleting({ label: `討論串「${thread.title}」與其全部留言`, path: `/api/discussions/${encodeURIComponent(thread.id)}` })}>
                          <Trash2 className="mr-1.5 h-4 w-4" />刪除討論串
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              <ShowMore shown={visibleThreads} total={filteredThreads.length} unit="個討論串"
                onMore={() => setVisibleThreads((v) => v + 20)} />
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* 提出點子 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>提出點子</DialogTitle>
            <DialogDescription>分享你的想法，讓大家一起投票與討論</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="idea-title">點子標題</Label>
              <Input
                id="idea-title"
                required
                placeholder="例如：舉辦校際機器人交流賽"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="idea-tags">標籤（選填，以頓號分隔）</Label>
              <Input
                id="idea-tags"
                placeholder="例如：活動、競賽"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" aria-busy={saving} disabled={saving}>
                {saving ? "提出中…" : "提出點子"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 建立討論串 */}
      <Dialog open={threadOpen} onOpenChange={setThreadOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>建立討論串</DialogTitle>
            <DialogDescription>開啟一個主題，讓社員們留言討論</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateThread} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="thread-title">主題</Label>
              <Input
                id="thread-title"
                required
                placeholder="例如：社團展覽籌備討論"
                value={threadTitle}
                onChange={(e) => setThreadTitle(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="thread-content">說明（選填）</Label>
              <Textarea
                id="thread-content"
                placeholder="補充這個討論串的背景或討論方向…"
                value={threadContent}
                onChange={(e) => setThreadContent(e.target.value)}
                className="min-h-24 rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setThreadOpen(false)}>
                取消
              </Button>
              <Button type="submit" aria-busy={threadSaving} disabled={threadSaving || !threadTitle.trim()}>
                {threadSaving ? "建立中…" : "建立討論串"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 點子詳情與留言 */}
      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2">
              {viewing && (
                <Badge className={IDEA_STATUS_BADGE_CLASSES[viewing.status]}>
                  {IDEA_STATUS_LABELS[viewing.status]}
                </Badge>
              )}
            </div>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>{viewing ? <DateTime value={viewing.created_at} /> : ""}</DialogDescription>
          </DialogHeader>

          <div className="max-h-64 space-y-3 overflow-y-auto">
            {comments.length === 0 ? (
              <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
                尚無留言，來搶頭香吧！
              </p>
            ) : (
              comments.map((c, cIdx) => (
                <div key={c.id} className="rounded-xl bg-muted p-3">
                  <p className="text-sm leading-relaxed">{c.content}</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground"><DateTime value={c.created_at} withTime /></p>
                    {(isAdmin || c.profile_id === profile?.id) && viewing && (
                      <Button variant="ghost" size="sm"
                        className="min-h-11 rounded-lg text-muted-foreground hover:text-destructive"
                        aria-label={`刪除留言 ${cIdx + 1}（${formatDate(c.created_at, true)}）：${c.content.slice(0, 30)}`}
                        onClick={() => setDeleting({
                          label: "這則留言",
                          path: `/api/ideas/${encodeURIComponent(viewing.id)}/comments/${encodeURIComponent(c.id)}`,
                          after: () => setComments((prev) => prev.filter((x) => x.id !== c.id)),
                        })}>
                        <Trash2 className="mr-1 h-3.5 w-3.5" />刪除
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-end gap-2">
            <Textarea
              aria-label="留言內容"
              placeholder="寫下你的想法…"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="min-h-16 flex-1 rounded-xl"
            />
            <Button size="icon" className="h-11 w-11 shrink-0" aria-label="送出留言"
              onClick={() => void addComment()} disabled={commentBusy || !commentText.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 討論串詳情與留言 */}
      <Dialog open={!!viewingThread} onOpenChange={(open) => !open && setViewingThread(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">管理員</Badge>
            </div>
            <DialogTitle>{viewingThread?.title}</DialogTitle>
            <DialogDescription>
              {viewingThread ? <DateTime value={viewingThread.created_at} /> : ""}
            </DialogDescription>
          </DialogHeader>

          {viewingThread?.content && (
            <div className="rounded-xl bg-muted p-4">
              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                {viewingThread.content}
              </p>
            </div>
          )}

          <div className="max-h-56 space-y-3 overflow-y-auto">
            {threadComments.length === 0 ? (
              <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">
                尚無留言，來搶頭香吧！
              </p>
            ) : (
              threadComments.map((c, cIdx) => (
                <div key={c.id} className="rounded-xl bg-muted p-3">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">{c.author_name ?? "成員"}</p>
                    <p className="text-xs text-muted-foreground">
                      <DateTime value={c.created_at} withTime />
                    </p>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed">{c.content}</p>
                  {(isAdmin || c.profile_id === profile?.id) && viewingThread && (
                    <div className="mt-1 flex justify-end">
                      <Button variant="ghost" size="sm"
                        className="min-h-11 rounded-lg text-muted-foreground hover:text-destructive"
                        aria-label={`刪除留言 ${cIdx + 1}（${c.author_name ?? "成員"}，${formatDate(c.created_at, true)}）：${c.content.slice(0, 30)}`}
                        onClick={() => setDeleting({
                          label: "這則留言",
                          path: `/api/discussions/${encodeURIComponent(viewingThread.id)}/comments/${encodeURIComponent(c.id)}`,
                          after: () => setThreadComments((prev) => prev.filter((x) => x.id !== c.id)),
                        })}>
                        <Trash2 className="mr-1 h-3.5 w-3.5" />刪除
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="flex items-end gap-2">
            <Textarea
              aria-label="回覆內容"
              placeholder="回覆這個討論串…"
              value={threadCommentText}
              onChange={(e) => setThreadCommentText(e.target.value)}
              className="min-h-16 flex-1 rounded-xl"
            />
            <Button
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label="送出回覆"
              onClick={() => void addThreadComment()}
              disabled={commentBusy || !threadCommentText.trim()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 刪除確認 */}
      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>確認刪除？</DialogTitle>
            <DialogDescription>{deleting?.label}將被永久刪除，無法復原。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>取消</Button>
            <Button variant="destructive" disabled={deleteBusy} onClick={() => void handleDelete()}>
              {deleteBusy ? "刪除中…" : "刪除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
