import { radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Brush,
  Circle,
  Download,
  Eraser,
  Highlighter,
  Minus,
  Pen,
  Redo2,
  Square,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  appendPoint,
  constrainShapePoint,
  createStroke,
  drawBoardBackground,
  historyInit,
  historyPush,
  historyRedo,
  historyUndo,
  isMeaningfulStroke,
  isShapeTool,
  renderStroke,
  renderStrokes,
  strokeSizeFor,
  type DrawTool,
  type Point,
  type Stroke,
  type StrokeHistory,
} from "@/lib/drawing";

const TOOLS: { id: DrawTool; label: string; Icon: typeof Pen }[] = [
  { id: "pen", label: "一般筆", Icon: Pen },
  { id: "marker", label: "麥克筆", Icon: Brush },
  { id: "highlighter", label: "螢光筆", Icon: Highlighter },
  { id: "eraser", label: "橡皮擦", Icon: Eraser },
  { id: "line", label: "直線", Icon: Minus },
  { id: "rect", label: "矩形", Icon: Square },
  { id: "ellipse", label: "圓形", Icon: Circle },
];

// 色票名稱供螢幕閱讀器與 title 使用：只報 hex 色碼（如 #ef4444）無法辨識顏色。
const PRESET_COLORS = [
  { value: "#1f2937", name: "深灰色" },
  { value: "#6b7280", name: "灰色" },
  { value: "#ef4444", name: "紅色" },
  { value: "#f97316", name: "橙色" },
  { value: "#eab308", name: "黃色" },
  { value: "#22c55e", name: "綠色" },
  { value: "#3b82f6", name: "藍色" },
  { value: "#8b5cf6", name: "紫色" },
  { value: "#ec4899", name: "粉紅色" },
  { value: "#92400e", name: "棕色" },
];

interface WhiteboardCanvasProps {
  strokes: Stroke[];
  onChange: (strokes: Stroke[]) => void;
  canEdit: boolean;
  boardTitle: string;
  onDrawingActiveChange?: (active: boolean) => void;
}

export function WhiteboardCanvas({
  strokes,
  onChange,
  canEdit,
  boardTitle,
  onDrawingActiveChange,
}: WhiteboardCanvasProps) {
  const [tool, setTool] = useState<DrawTool>("pen");
  const [color, setColor] = useState(PRESET_COLORS[0].value);
  const [baseSize, setBaseSize] = useState(4);
  const [history, setHistory] = useState<StrokeHistory>(historyInit);
  const [clearOpen, setClearOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ cssW: 0, cssH: 0, dpr: 1 });
  const strokesRef = useRef(strokes);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const lastEmittedRef = useRef<Stroke[] | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  const emit = useCallback(
    (next: Stroke[]) => {
      lastEmittedRef.current = next;
      onChange(next);
    },
    [onChange],
  );

  // ---- 渲染：已提交筆觸畫在離屏畫布，合成時再疊上進行中的筆觸 ----
  const renderOffscreen = useCallback(() => {
    const { cssW, dpr } = sizeRef.current;
    if (cssW === 0) return;
    if (!offscreenRef.current) {
      offscreenRef.current = document.createElement("canvas");
    }
    const off = offscreenRef.current;
    const ss = Math.min((cssW / BOARD_WIDTH) * dpr, 2.5);
    const w = Math.max(1, Math.round(BOARD_WIDTH * ss));
    const h = Math.max(1, Math.round(BOARD_HEIGHT * ss));
    if (off.width !== w || off.height !== h) {
      off.width = w;
      off.height = h;
    }
    const ctx = off.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ss, 0, 0, ss, 0, 0);
    ctx.clearRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    renderStrokes(ctx, strokesRef.current);
  }, []);

  const composite = useCallback(() => {
    const canvas = canvasRef.current;
    const { cssW, dpr } = sizeRef.current;
    if (!canvas || cssW === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scale = (cssW / BOARD_WIDTH) * dpr;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBoardBackground(ctx);
    if (offscreenRef.current) {
      ctx.drawImage(offscreenRef.current, 0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    }
    if (currentStrokeRef.current) {
      renderStroke(ctx, currentStrokeRef.current);
    }
  }, []);

  const scheduleComposite = useCallback(() => {
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      composite();
    });
  }, [composite]);

  // 筆觸變更（自己提交或輪詢同步進來）→ 重畫離屏畫布；外部變更時重置復原堆疊
  useEffect(() => {
    if (strokes !== lastEmittedRef.current) {
      lastEmittedRef.current = strokes;
      setHistory(historyInit());
    }
    renderOffscreen();
    composite();
  }, [strokes, renderOffscreen, composite]);

  // 容器尺寸 / DPR 變化 → 重設畫布解析度並重畫
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const observer = new ResizeObserver(() => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { cssW: rect.width, cssH: rect.height, dpr };
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      renderOffscreen();
      composite();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [renderOffscreen, composite]);

  useEffect(
    () => () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  // ---- 復原 / 重做 / 清除 ----
  const commit = useCallback(
    (next: Stroke[]) => {
      setHistory((h) => historyPush(h, strokesRef.current));
      emit(next);
    },
    [emit],
  );

  const undo = useCallback(() => {
    const result = historyUndo(history, strokesRef.current);
    if (!result) return;
    setHistory(result.history);
    emit(result.strokes);
  }, [history, emit]);

  const redo = useCallback(() => {
    const result = historyRedo(history, strokesRef.current);
    if (!result) return;
    setHistory(result.history);
    emit(result.strokes);
  }, [history, emit]);

  useEffect(() => {
    if (!canEdit) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, undo, redo]);

  // ---- 指標繪圖（滑鼠 / 觸控 / 觸控筆） ----
  function toLogical(e: ReactPointerEvent<HTMLCanvasElement>): Point {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * BOARD_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT;
    return [
      Math.min(BOARD_WIDTH, Math.max(0, x)),
      Math.min(BOARD_HEIGHT, Math.max(0, y)),
    ];
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!canEdit || activePointerRef.current != null) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerRef.current = e.pointerId;
    currentStrokeRef.current = createStroke(tool, color, baseSize, toLogical(e));
    onDrawingActiveChange?.(true);
    scheduleComposite();
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (activePointerRef.current !== e.pointerId) return;
    const stroke = currentStrokeRef.current;
    if (!stroke) return;
    e.preventDefault();
    const events =
      typeof e.nativeEvent.getCoalescedEvents === "function"
        ? e.nativeEvent.getCoalescedEvents()
        : [e.nativeEvent];
    let changed = false;
    for (const ev of events) {
      const rect = e.currentTarget.getBoundingClientRect();
      const point: Point = [
        Math.min(
          BOARD_WIDTH,
          Math.max(0, ((ev.clientX - rect.left) / rect.width) * BOARD_WIDTH),
        ),
        Math.min(
          BOARD_HEIGHT,
          Math.max(0, ((ev.clientY - rect.top) / rect.height) * BOARD_HEIGHT),
        ),
      ];
      if (isShapeTool(stroke.tool)) {
        const end = ev.shiftKey
          ? constrainShapePoint(stroke.tool, stroke.points[0], point)
          : point;
        changed = appendPoint(stroke, end) || changed;
      } else {
        changed = appendPoint(stroke, point) || changed;
      }
    }
    if (changed) scheduleComposite();
  }

  function finishStroke(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (activePointerRef.current !== e.pointerId) return;
    activePointerRef.current = null;
    const stroke = currentStrokeRef.current;
    currentStrokeRef.current = null;
    onDrawingActiveChange?.(false);
    if (stroke && isMeaningfulStroke(stroke)) {
      commit([...strokesRef.current, stroke]);
    } else {
      composite();
    }
  }

  function exportPng() {
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = BOARD_WIDTH * scale;
    canvas.height = BOARD_HEIGHT * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBoardBackground(ctx);
    // 橡皮擦筆觸需要 destination-out，先畫在透明離屏畫布再合成
    const off = document.createElement("canvas");
    off.width = BOARD_WIDTH * scale;
    off.height = BOARD_HEIGHT * scale;
    const offCtx = off.getContext("2d");
    if (!offCtx) return;
    offCtx.setTransform(scale, 0, 0, scale, 0, 0);
    renderStrokes(offCtx, strokesRef.current);
    ctx.drawImage(off, 0, 0, BOARD_WIDTH, BOARD_HEIGHT);
    canvas.toBlob((blob) => {
      if (!blob) {
        toast.error("匯出失敗，請再試一次");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${boardTitle.replace(/[\\/:*?"<>|]/g, "_") || "白板"}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  }

  const previewSize = Math.min(28, Math.max(2, strokeSizeFor(tool, baseSize)));

  return (
    <div className="space-y-3">
      {/* 工具列 */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border bg-card p-2.5">
        {canEdit ? (
          <>
            <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="繪圖工具" onKeyDown={radioGroupKeyDown}>
              {TOOLS.map(({ id, label, Icon }, toolIdx) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={tool === id ? "default" : "outline"}
                  role="radio" aria-checked={tool === id} tabIndex={radioTabIndex(toolIdx, TOOLS.findIndex((t) => t.id === tool))}
                  title={label}
                  className="min-h-11 rounded-xl px-2.5"
                  onClick={() => setTool(id)}
                >
                  <Icon aria-hidden className="h-4 w-4 sm:mr-1.5" />
                  <span className="sr-only text-xs sm:not-sr-only">{label}</span>
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-0.5" role="radiogroup" aria-label="顏色" onKeyDown={radioGroupKeyDown}>
              {PRESET_COLORS.map((c, colorIdx) => {
                const selectedIdx = PRESET_COLORS.findIndex((p) => p.value === color);
                return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={color === c.value}
                  tabIndex={radioTabIndex(colorIdx, selectedIdx >= 0 ? selectedIdx : null)}
                  aria-label={`顏色：${c.name}`}
                  title={c.name}
                  onClick={() => setColor(c.value)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "h-9 w-9 rounded-full border border-black/10 transition-transform hover:scale-110",
                      color === c.value && "ring-2 ring-primary ring-offset-2 ring-offset-card",
                    )}
                    style={{ backgroundColor: c.value }}
                  />
                </button>
                );
              })}
              <label
                title="自訂顏色"
                className="relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
              >
                <span
                  aria-hidden
                  className={cn(
                    "h-9 w-9 rounded-full border border-black/10",
                    !PRESET_COLORS.some((p) => p.value === color) &&
                      "ring-2 ring-primary ring-offset-2 ring-offset-card",
                  )}
                  style={{
                    background:
                      "conic-gradient(#ef4444,#f97316,#eab308,#22c55e,#3b82f6,#8b5cf6,#ec4899,#ef4444)",
                  }}
                />
                <input
                  type="color"
                  aria-label="自訂顏色"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>

            <div className="flex items-center gap-2" aria-label="筆刷粗細">
              <span className="text-xs text-muted-foreground">粗細</span>
              <Slider
                value={[baseSize]}
                min={1}
                max={24}
                step={1}
                onValueChange={(v) => setBaseSize(v[0] ?? 4)}
                className="w-24 sm:w-32"
                aria-label="筆刷粗細"
              />
              <span className="flex h-7 w-7 items-center justify-center" aria-hidden>
                <span
                  className="rounded-full"
                  style={{
                    width: previewSize,
                    height: previewSize,
                    backgroundColor: tool === "eraser" ? "#9ca3af" : color,
                    opacity: tool === "highlighter" ? 0.35 : 1,
                  }}
                />
              </span>
            </div>

            <div className="ml-auto flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-11 w-11 rounded-xl"
                title="復原"
                aria-label="復原"
                disabled={history.past.length === 0}
                onClick={undo}
              >
                <Undo2 aria-hidden className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-11 w-11 rounded-xl"
                title="重做"
                aria-label="重做"
                disabled={history.future.length === 0}
                onClick={redo}
              >
                <Redo2 aria-hidden className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-11 w-11 rounded-xl text-destructive hover:text-destructive"
                title="清除全部"
                aria-label="清除全部"
                disabled={strokes.length === 0}
                onClick={() => setClearOpen(true)}
              >
                <Trash2 aria-hidden className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11 rounded-xl px-2.5"
                title="匯出 PNG"
                onClick={exportPng}
              >
                <Download aria-hidden className="h-4 w-4 sm:mr-1.5" />
                <span className="sr-only text-xs sm:not-sr-only">匯出 PNG</span>
              </Button>
            </div>
          </>
        ) : (
          <>
            <span className="px-1 text-xs text-muted-foreground">
              唯讀模式：只能觀看畫布
            </span>
            <div className="ml-auto">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11 rounded-xl px-2.5"
                title="匯出 PNG"
                onClick={exportPng}
              >
                <Download aria-hidden className="h-4 w-4 sm:mr-1.5" />
                <span className="sr-only text-xs sm:not-sr-only">匯出 PNG</span>
              </Button>
            </div>
          </>
        )}
      </div>

      {/* 畫布：固定 16:10 邏輯座標，等比縮放；touch-none 防止繪圖時捲動頁面 */}
      <div
        ref={containerRef}
        className="whiteboard-surface relative aspect-[16/10] w-full overflow-hidden rounded-2xl border bg-white shadow-sm"
      >
        <canvas
          ref={canvasRef}
          className={cn(
            "absolute inset-0 block h-full w-full touch-none select-none",
            canEdit ? "cursor-crosshair" : "cursor-default",
          )}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onContextMenu={(e) => e.preventDefault()}
          role="img"
          aria-label={`白板畫布「${boardTitle}」，共 ${strokes.length} 筆筆觸${canEdit ? "，可用指標拖曳繪圖" : "，唯讀"}`}
        />
        {strokes.length === 0 && canEdit && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <p className="rounded-full bg-white/80 px-3 py-1 text-xs text-muted-foreground">
              在畫布上拖曳即可繪圖，筆觸會自動儲存
            </p>
          </div>
        )}
      </div>

      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>清除全部筆觸？</AlertDialogTitle>
            <AlertDialogDescription>
              畫布上的所有筆觸都會被清除（便條不受影響）。清除後仍可用「復原」救回。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setClearOpen(false);
                commit([]);
              }}
            >
              清除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
