import { radioGroupKeyDown } from "@/lib/quiz-keyboard";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  Brush,
  Check,
  Loader2,
  Plus,
  RefreshCcw,
  StickyNote as StickyNoteIcon,
  Trash2,
  Users,
  X,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiDelete, apiGet, apiPost, apiPut, asArray } from "@/lib/api";
import { STICKY_COLORS } from "@/lib/constants";
import {
  SCENE_DATA_MAX_CHARS,
  emptyDrawing,
  normalizeDrawing,
  type DrawingData,
  type Stroke,
} from "@/lib/drawing";
import { DateTime } from "@/components/date-time";
import {
  NOTE_MOVE_HINT,
  arrowKeyDelta,
  movedNotePosition,
  placedNotePosition,
} from "@/lib/note-move";
import type { StickyNote, Whiteboard } from "@/lib/types";
import { WhiteboardCanvas } from "@/components/whiteboard-canvas";

const EMPTY_FORM = { title: "", board_type: "personal" as "personal" | "shared", event_tag: "" };

type SaveState = "idle" | "saving" | "saved" | "error";

export default function Whiteboards() {
  const { profile } = useProfile();
  const { canModerate, isAdmin } = useUserRole();
  const [boards, setBoards] = useState<Whiteboard[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeBoard, setActiveBoard] = useState<Whiteboard | null>(null);
  const [notes, setNotes] = useState<StickyNote[]>([]);
  const [drawing, setDrawing] = useState<DrawingData>(emptyDrawing);
  const [mode, setMode] = useState<"notes" | "canvas">("notes");
  // 拖曳替代（WCAG 2.5.7）：拿起的便條 id 與給螢幕閱讀器的操作公告。
  const [pickedNoteId, setPickedNoteId] = useState<string | null>(null);
  const [moveAnnouncement, setMoveAnnouncement] = useState("");
  const suppressHandleClickRef = useRef(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);

  const [deleting, setDeleting] = useState<Whiteboard | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "personal" | "shared">("all");
  const [visible, setVisible] = useState(24);

  const activeIdRef = useRef<string | null>(null);
  const notesRef = useRef<StickyNote[]>([]);
  const drawingRef = useRef<DrawingData>(emptyDrawing());
  const dirtyRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef(0);
  const drawingActiveRef = useRef(false);
  const draggingRef = useRef(false);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  const loadBoards = useCallback(async (silent = false) => {
    if (!profile) return;
    try {
      const data = await apiGet("/api/whiteboards");
      setBoards(asArray<Whiteboard>(data, "whiteboards"));
      setLoadError("");
    } catch (err) {
      // 輪詢失敗靜默（離線時不要每 10 秒跳一次錯誤 toast）。
      if (!silent) setLoadError(err instanceof Error ? err.message : "讀取白板失敗");
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadBoards();
  }, [loadBoards]);

  // Realtime 改輪詢：每 10 秒重抓一次（見 MERGE_PLAN §4）
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadBoards(true);
    }, 10_000);
    // 回到前景立刻重抓，不等下一個 10 秒輪詢。
    const onVisible = () => { if (!document.hidden) void loadBoards(true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadBoards]);

  // ---- 儲存：便條與畫布共用同一份 scene_data，debounce 自動存檔 ----
  const doSave = useCallback(async () => {
    const boardId = activeIdRef.current;
    if (!boardId) return;
    const sceneData = { notes: notesRef.current, drawing: drawingRef.current };
    if (JSON.stringify(sceneData).length > SCENE_DATA_MAX_CHARS) {
      setSaveState("error");
      toast.error("白板內容過大（上限約 1.5MB），請清除部分筆觸或便條後再試。");
      return;
    }
    const seq = ++saveSeqRef.current;
    setSaveState("saving");
    try {
      await apiPut(`/api/whiteboards/${encodeURIComponent(boardId)}`, { sceneData });
      if (saveSeqRef.current === seq) {
        dirtyRef.current = false;
        setSaveState("saved");
      }
    } catch (err) {
      if (saveSeqRef.current === seq) {
        setSaveState("error");
        toast.error(err instanceof Error ? err.message : "儲存白板失敗，請稍後再試");
      }
    }
  }, []);

  const scheduleSave = useCallback(
    (immediate = false) => {
      dirtyRef.current = true;
      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        void doSave();
      } else {
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = null;
          void doSave();
        }, 700);
      }
    },
    [doSave],
  );

  const flushSave = useCallback(() => {
    if (saveTimerRef.current != null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (dirtyRef.current) void doSave();
  }, [doSave]);

  // 離開頁面時把待存的變更送出
  useEffect(() => flushSave, [flushSave]);

  // 輪詢回來時，若正在看的白板有更新且本機無未存變更，同步便條與畫布
  useEffect(() => {
    if (!activeIdRef.current || draggingRef.current || drawingActiveRef.current) return;
    if (dirtyRef.current || saveTimerRef.current != null) return;
    const next = boards.find((b) => b.id === activeIdRef.current);
    if (!next) return;
    const nextNotes = next.scene_data?.notes ?? [];
    if (JSON.stringify(nextNotes) !== JSON.stringify(notesRef.current)) {
      notesRef.current = nextNotes;
      setNotes(nextNotes);
    }
    const nextDrawing = normalizeDrawing(next.scene_data?.drawing);
    if (JSON.stringify(nextDrawing.strokes) !== JSON.stringify(drawingRef.current.strokes)) {
      drawingRef.current = nextDrawing;
      setDrawing(nextDrawing);
    }
  }, [boards]);

  // 共享白板全隊（含一般學員）可編輯；個人白板僅擁有者。
  const canEdit = activeBoard
    ? activeBoard.board_type === "personal"
      ? activeBoard.owner_id === profile?.id
      : true
    : false;

  function openBoard(board: Whiteboard) {
    flushSave();
    const nextNotes = board.scene_data?.notes ?? [];
    const nextDrawing = normalizeDrawing(board.scene_data?.drawing);
    setActiveBoard(board);
    activeIdRef.current = board.id;
    notesRef.current = nextNotes;
    setNotes(nextNotes);
    drawingRef.current = nextDrawing;
    setDrawing(nextDrawing);
    dirtyRef.current = false;
    setSaveState("idle");
    setPickedNoteId(null);
    setMoveAnnouncement("");
    setMode(nextNotes.length === 0 && nextDrawing.strokes.length > 0 ? "canvas" : "notes");
  }

  function closeBoard() {
    flushSave();
    setActiveBoard(null);
    activeIdRef.current = null;
    notesRef.current = [];
    setNotes([]);
    drawingRef.current = emptyDrawing();
    setDrawing(emptyDrawing());
    setSaveState("idle");
    setPickedNoteId(null);
    setMoveAnnouncement("");
  }

  function persistNotes(next: StickyNote[], immediate = false) {
    notesRef.current = next;
    setNotes(next);
    if (activeBoard) scheduleSave(immediate);
  }

  function handleDrawingChange(nextStrokes: Stroke[]) {
    const next = { ...drawingRef.current, strokes: nextStrokes };
    drawingRef.current = next;
    setDrawing(next);
    scheduleSave(false);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!profile || busy) return;
    setBusy(true);
    try {
      await apiPost("/api/whiteboards", {
        title: form.title.trim(),
        boardType: form.board_type,
        eventTag: form.event_tag.trim() || null,
        sceneData: { notes: [], drawing: emptyDrawing() },
        isPublicView: form.board_type === "shared",
      });
    } catch (err) {
      setBusy(false);
      toast.error(err instanceof Error ? err.message : "建立白板失敗，請稍後再試");
      return;
    }
    setBusy(false);
    toast.success("白板已建立");
    setCreateOpen(false);
    setForm(EMPTY_FORM);
    void loadBoards();
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiDelete(`/api/whiteboards/${encodeURIComponent(deleting.id)}`);
    } catch (err) {
      setDeleteBusy(false);
      toast.error(err instanceof Error ? err.message : "刪除白板失敗，請稍後再試");
      return;
    }
    setDeleteBusy(false);
    toast.success("白板已刪除");
    setDeleting(null);
    if (activeBoard?.id === deleting.id) closeBoard();
    void loadBoards();
  }

  function addNote() {
    if (!activeBoard || !canEdit) return;
    const i = notesRef.current.length;
    const note: StickyNote = {
      id: crypto.randomUUID(),
      x: 40 + (i % 5) * 28,
      y: 40 + (i % 5) * 28,
      w: 220,
      h: 160,
      text: "",
      color: STICKY_COLORS[i % STICKY_COLORS.length],
    };
    persistNotes([...notesRef.current, note], true);
  }

  function deleteNote(id: string) {
    if (pickedNoteId === id) setPickedNoteId(null);
    persistNotes(notesRef.current.filter((n) => n.id !== id), true);
  }

  // ---- 拖曳替代：方向鍵移動 / 拿起後點選新位置（WCAG 2.5.7、2.1.1）----
  function togglePickNote(note: StickyNote, noteIdx: number) {
    if (!canEdit) return;
    if (pickedNoteId === note.id) {
      setPickedNoteId(null);
      setMoveAnnouncement(`便條 ${noteIdx + 1} 已放下。`);
    } else {
      setPickedNoteId(note.id);
      setMoveAnnouncement(
        `已拿起便條 ${noteIdx + 1}，點選白板上的新位置放下，或用方向鍵移動，按 Esc 取消。`,
      );
    }
  }

  function handleNoteHandleKeyDown(
    e: ReactKeyboardEvent<HTMLSpanElement>,
    note: StickyNote,
    noteIdx: number,
  ) {
    if (!canEdit) return;
    const delta = arrowKeyDelta(e.key, e.shiftKey);
    if (delta) {
      e.preventDefault();
      persistNotes(
        notesRef.current.map((n) =>
          n.id === note.id ? { ...n, ...movedNotePosition(n, delta.dx, delta.dy) } : n,
        ),
      );
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      togglePickNote(note, noteIdx);
    } else if (e.key === "Escape" && pickedNoteId === note.id) {
      e.preventDefault();
      setPickedNoteId(null);
      setMoveAnnouncement(`已取消拿起便條 ${noteIdx + 1}。`);
    }
  }

  function placePickedNote(e: ReactPointerEvent<HTMLDivElement>) {
    if (!canEdit || !pickedNoteId) return;
    // 點在把手/刪除鈕/便條內容上不放置（把手點擊負責拿起/放下）。
    if ((e.target as HTMLElement).closest("[data-note-handle], button, textarea")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const idx = notesRef.current.findIndex((n) => n.id === pickedNoteId);
    persistNotes(
      notesRef.current.map((n) =>
        n.id === pickedNoteId ? { ...n, ...placedNotePosition(n, clickX, clickY) } : n,
      ),
      true,
    );
    setPickedNoteId(null);
    setMoveAnnouncement(idx >= 0 ? `便條 ${idx + 1} 已移到新位置。` : "便條已移到新位置。");
  }

  function updateNoteText(id: string, text: string) {
    persistNotes(notesRef.current.map((n) => (n.id === id ? { ...n, text } : n)));
  }

  function startDrag(e: ReactPointerEvent<HTMLDivElement>, note: StickyNote) {
    if (!canEdit) return;
    e.preventDefault();
    draggingRef.current = true;
    dragRef.current = {
      id: note.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: note.x,
      origY: note.y,
    };

    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = ev.clientX - d.startX;
      const dy = ev.clientY - d.startY;
      // 真的拖動過：放開後的 click 不要誤觸發拿起/放下。
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) suppressHandleClickRef.current = true;
      const next = notesRef.current.map((n) =>
        n.id === d.id
          ? { ...n, x: Math.max(0, d.origX + dx), y: Math.max(0, d.origY + dy) }
          : n,
      );
      notesRef.current = next;
      setNotes(next);
    };

    const up = () => {
      draggingRef.current = false;
      dragRef.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (suppressHandleClickRef.current) {
        window.setTimeout(() => {
          suppressHandleClickRef.current = false;
        }, 50);
      }
      persistNotes(notesRef.current, true);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const canDelete = (board: Whiteboard) => board.owner_id === profile?.id || isAdmin;

  const filteredBoards = useMemo(() => boards
    .filter((b) => typeFilter === "all" || b.board_type === typeFilter)
    .filter((b) => matchesQuery(query, [b.title, b.event_tag]))
    .slice()
    .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? "")),
  [boards, typeFilter, query]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="白板"
        description="以便條與畫布進行協作與發想"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => void loadBoards()}>
              <RefreshCcw className="mr-2 h-4 w-4" />
              重新整理
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              新增白板
            </Button>
          </div>
        }
      />

      {activeBoard ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" className="min-h-11 rounded-xl" onClick={closeBoard}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                返回列表
              </Button>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold">{activeBoard.title}</h2>
                  <Badge variant={activeBoard.board_type === "shared" ? "default" : "outline"}>
                    {activeBoard.board_type === "shared" ? "共享白板" : "個人白板"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {activeBoard.event_tag ? `${activeBoard.event_tag} · ` : ""}
                  <DateTime value={activeBoard.updated_at} withTime /> 更新
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span role="status" className="sr-only">
                {saveState === "saving" ? "白板儲存中" : saveState === "saved" ? "白板已儲存" : saveState === "error" ? "白板儲存失敗，可按重試" : ""}
              </span>
              {saveState === "saving" && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  儲存中…
                </span>
              )}
              {saveState === "saved" && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Check className="h-3.5 w-3.5" />
                  已儲存
                </span>
              )}
              {saveState === "error" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11 rounded-xl text-destructive hover:text-destructive"
                  onClick={() => void doSave()}
                >
                  <AlertCircle className="mr-1.5 h-3.5 w-3.5" />
                  儲存失敗，重試
                </Button>
              )}
              <div
                className="flex rounded-xl border bg-card p-0.5"
                role="radiogroup"
                aria-label="白板模式"
                onKeyDown={radioGroupKeyDown}
              >
                <Button
                  size="sm"
                  variant={mode === "notes" ? "default" : "ghost"}
                  role="radio" aria-checked={mode === "notes"} tabIndex={mode === "notes" ? 0 : -1}
                  className="min-h-11 rounded-lg"
                  onClick={() => { setMode("notes"); setPickedNoteId(null); }}
                >
                  <StickyNoteIcon className="mr-1.5 h-4 w-4" />
                  便條
                </Button>
                <Button
                  size="sm"
                  variant={mode === "canvas" ? "default" : "ghost"}
                  role="radio" aria-checked={mode === "canvas"} tabIndex={mode === "canvas" ? 0 : -1}
                  className="min-h-11 rounded-lg"
                  onClick={() => { setMode("canvas"); setPickedNoteId(null); }}
                >
                  <Brush className="mr-1.5 h-4 w-4" />
                  畫布
                </Button>
              </div>
              {canEdit && mode === "notes" && (
                <Button onClick={addNote}>
                  <Plus className="mr-2 h-4 w-4" />
                  新增便條
                </Button>
              )}
            </div>
          </div>

          {mode === "canvas" ? (
            <WhiteboardCanvas
              key={activeBoard.id}
              strokes={drawing.strokes}
              onChange={handleDrawingChange}
              canEdit={canEdit}
              boardTitle={activeBoard.title}
              onDrawingActiveChange={(active) => {
                drawingActiveRef.current = active;
              }}
            />
          ) : (
          <div
            className="relative h-[70vh] overflow-hidden rounded-2xl border bg-muted/40"
            onPointerDown={placePickedNote}
          >
            <p role="status" aria-live="polite" className="sr-only">
              {moveAnnouncement}
            </p>
            {notes.map((note, noteIdx) => (
              <div
                key={note.id}
                className={`note-pastel absolute flex flex-col overflow-hidden rounded-xl shadow-md ${
                  pickedNoteId === note.id ? "ring-2 ring-ring" : ""
                }`}
                style={{
                  left: note.x,
                  top: note.y,
                  width: note.w,
                  height: note.h,
                  backgroundColor: note.color,
                }}
              >
                <div
                  className={`flex shrink-0 items-center justify-between px-2 py-1 ${
                    canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-default"
                  }`}
                  onPointerDown={(e) => startDrag(e, note)}
                >
                  {canEdit ? (
                    <span
                      data-note-handle
                      role="button"
                      tabIndex={0}
                      aria-pressed={pickedNoteId === note.id}
                      aria-label={`移動便條 ${noteIdx + 1}${note.text ? `：${note.text.slice(0, 30)}` : ""}。${NOTE_MOVE_HINT}`}
                      title={NOTE_MOVE_HINT}
                      className="flex-1 rounded text-left text-[11px] font-medium text-slate-500 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      onKeyDown={(e) => handleNoteHandleKeyDown(e, note, noteIdx)}
                      onClick={() => {
                        if (suppressHandleClickRef.current) return;
                        togglePickNote(note, noteIdx);
                      }}
                    >
                      {pickedNoteId === note.id ? "已拿起，點選新位置放下" : "拖曳移動"}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-500" />
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNote(note.id);
                      }}
                      className="text-slate-400 hover:text-slate-700"
                      aria-label={`刪除便條 ${noteIdx + 1}${note.text ? `：${note.text.slice(0, 30)}` : ""}`}
                    >
                      <X aria-hidden className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <textarea
                  value={note.text}
                  placeholder="輸入內容…"
                  disabled={!canEdit}
                  onChange={(e) => updateNoteText(note.id, e.target.value)}
                  className="flex-1 w-full resize-none rounded bg-transparent px-2 pb-2 text-base md:text-sm leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" aria-label={`便條 ${noteIdx + 1} 內容`} />
              </div>
            ))}
            {notes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center">
                <p className="text-sm text-muted-foreground">
                  {canEdit
                    ? "點擊「新增便條」開始協作，或切換到畫布模式繪圖"
                    : "這張白板目前是空的"}
                </p>
              </div>
            )}
          </div>
          )}
        </div>
      ) : (
        <>
        <div className="flex flex-wrap items-center gap-2">
          <SearchField id="board-search" label="搜尋白板" placeholder="搜尋白板名稱或活動標籤"
            value={query} onChange={(v) => { setQuery(v); setVisible(24); }} />
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="白板類型篩選" onKeyDown={radioGroupKeyDown}>
          {([["all", "全部"], ["personal", "個人白板"], ["shared", "共享白板"]] as const).map(([id, label]) => (
            <Button key={id} size="sm" variant={typeFilter === id ? "default" : "outline"}
              className="min-h-11 rounded-lg" role="radio" aria-checked={typeFilter === id}
              tabIndex={typeFilter === id ? 0 : -1}
              onClick={() => { setTypeFilter(id); setVisible(24); }}>
              {label}
            </Button>
          ))}
          </div>
        </div>
        {loadError && !loading && <LoadError message={loadError} onRetry={() => void loadBoards()} />}
        {loading ? (
        <div role="status" aria-busy="true" aria-label="白板清單載入中" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-2xl" />
          ))}
        </div>
        ) : loadError ? null : filteredBoards.length === 0 ? (
        <EmptyState
          title={query || typeFilter !== "all" ? "沒有符合條件的白板" : "尚無白板"}
          hint={query || typeFilter !== "all" ? "清除搜尋或切回「全部」看其他白板。" : "按右上角「新增白板」建立個人白板；共享白板由幹部建立、全隊可編輯。"}
          action={query || typeFilter !== "all" ? (
            <Button variant="outline" className="mt-2 min-h-11 rounded-xl"
              onClick={() => { setQuery(""); setTypeFilter("all"); }}>清除篩選</Button>
          ) : undefined}
        />
        ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBoards.slice(0, visible).map((board) => (
            <Card
              key={board.id}
              className="cursor-pointer rounded-2xl transition-all hover:-translate-y-0.5 hover:shadow-md"
              onClick={() => { if (!board.scene_redacted) openBoard(board); }}
            >
              <CardContent className="p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={board.board_type === "shared" ? "default" : "outline"}>
                      {board.board_type === "shared" ? (
                        <Users className="mr-1 h-3 w-3" />
                      ) : (
                        <StickyNoteIcon className="mr-1 h-3 w-3" />
                      )}
                      {board.board_type === "shared" ? "共享白板" : "個人白板"}
                    </Badge>
                    {board.event_tag && <Badge variant="secondary">{board.event_tag}</Badge>}
                  </div>
                  {canDelete(board) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 rounded-lg text-muted-foreground hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleting(board);
                      }}
                      aria-label={`刪除白板：${board.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <h2 className="font-bold">
                  <button type="button"
                    className="min-h-11 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`開啟白板：${board.title}`}
                    onClick={(e) => { e.stopPropagation(); if (!board.scene_redacted) openBoard(board); }}>
                    {board.title}
                  </button>
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {board.scene_redacted
                    ? <>他人個人白板（內容不顯示，管理員可刪除）· <DateTime value={board.updated_at} withTime /> 更新</>
                    : <>{(board.scene_data?.notes ?? []).length} 張便條 · {(board.scene_data?.drawing?.strokes ?? []).length} 筆畫作 · <DateTime value={board.updated_at} withTime /> 更新</>}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
        <ShowMore shown={visible} total={filteredBoards.length} unit="張白板"
          onMore={() => setVisible((v) => v + 24)} />
        </>
        )}
        </>
      )}

      {/* 新增白板 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>新增白板</DialogTitle>
            <DialogDescription>建立個人或共享協作白板</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="board-title">白板名稱</Label>
              <Input
                id="board-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label>白板類型</Label>
              <Select
                value={form.board_type}
                onValueChange={(v) =>
                  setForm({ ...form, board_type: v as "personal" | "shared" })
                }
              >
                <SelectTrigger className="rounded-xl" aria-label="白板類型">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="personal">個人白板</SelectItem>
                  {canModerate && <SelectItem value="shared">共享白板</SelectItem>}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="board-tag">活動標籤（選填）</Label>
              <Input
                id="board-tag"
                placeholder="例如：期初大會"
                value={form.event_tag}
                onChange={(e) => setForm({ ...form, event_tag: e.target.value })}
                className="rounded-xl"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" aria-busy={busy} disabled={busy}>
                {busy ? "建立中…" : "建立白板"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 刪除確認 */}
      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>刪除白板？</DialogTitle>
            <DialogDescription>
              「{deleting?.title}」刪除後將無法復原。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button variant="destructive" disabled={deleteBusy} onClick={() => void handleDelete()}>
              {deleteBusy ? "刪除中…" : "刪除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
