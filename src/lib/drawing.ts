// 白板畫布核心邏輯：筆觸資料格式、簡化、復原堆疊與渲染。
// 純函式、無 React 依賴，可用 node 直接測試（scripts/test-drawing.mjs）。
// 座標系固定為邏輯座標 1600×1000，前端等比縮放到容器，跨裝置位置一致。

export const BOARD_WIDTH = 1600;
export const BOARD_HEIGHT = 1000;

/** scene_data JSON 字元上限，與後端 worker 驗證一致。 */
export const SCENE_DATA_MAX_CHARS = 1_500_000;

/** 筆觸點最小距離（邏輯單位），小於此距離的點不記錄，控制 JSON 大小。 */
export const MIN_POINT_DISTANCE = 2;

export type DrawTool =
  | "pen"
  | "marker"
  | "highlighter"
  | "eraser"
  | "line"
  | "rect"
  | "ellipse";

export type Point = [number, number];

export interface Stroke {
  id: string;
  tool: DrawTool;
  color: string;
  /** 邏輯座標寬度（已套用工具倍率）。 */
  size: number;
  /** 0–1，螢光筆為半透明。 */
  opacity: number;
  /** 自由筆觸為多點；形狀工具為 [起點, 終點]。 */
  points: Point[];
}

export interface DrawingData {
  version: 1;
  width: number;
  height: number;
  strokes: Stroke[];
}

const TOOL_PRESETS: Record<DrawTool, { sizeMultiplier: number; opacity: number }> = {
  pen: { sizeMultiplier: 1, opacity: 1 },
  marker: { sizeMultiplier: 2.5, opacity: 1 },
  highlighter: { sizeMultiplier: 4, opacity: 0.35 },
  eraser: { sizeMultiplier: 3, opacity: 1 },
  line: { sizeMultiplier: 1, opacity: 1 },
  rect: { sizeMultiplier: 1, opacity: 1 },
  ellipse: { sizeMultiplier: 1, opacity: 1 },
};

export const DRAW_TOOLS: DrawTool[] = [
  "pen",
  "marker",
  "highlighter",
  "eraser",
  "line",
  "rect",
  "ellipse",
];

export function isShapeTool(tool: DrawTool): boolean {
  return tool === "line" || tool === "rect" || tool === "ellipse";
}

export function strokeSizeFor(tool: DrawTool, baseSize: number): number {
  return Math.round(baseSize * TOOL_PRESETS[tool].sizeMultiplier * 10) / 10;
}

export function opacityFor(tool: DrawTool): number {
  return TOOL_PRESETS[tool].opacity;
}

export function emptyDrawing(): DrawingData {
  return { version: 1, width: BOARD_WIDTH, height: BOARD_HEIGHT, strokes: [] };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function roundPoint(p: Point): Point {
  return [round1(p[0]), round1(p[1])];
}

let fallbackId = 0;
function newStrokeId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  fallbackId += 1;
  return `stroke-${Date.now()}-${fallbackId}`;
}

export function createStroke(
  tool: DrawTool,
  color: string,
  baseSize: number,
  start: Point,
  id?: string,
): Stroke {
  const p = roundPoint(start);
  return {
    id: id ?? newStrokeId(),
    tool,
    color,
    size: strokeSizeFor(tool, baseSize),
    opacity: opacityFor(tool),
    points: isShapeTool(tool) ? [p, p] : [p],
  };
}

/**
 * 將新點加入筆觸（就地修改）。自由筆觸做最小距離過濾；
 * 形狀工具直接更新終點。回傳是否真的有變更。
 */
export function appendPoint(stroke: Stroke, point: Point): boolean {
  const p = roundPoint(point);
  if (isShapeTool(stroke.tool)) {
    const end = stroke.points[1];
    if (end && end[0] === p[0] && end[1] === p[1]) return false;
    stroke.points[1] = p;
    return true;
  }
  const last = stroke.points[stroke.points.length - 1];
  if (last) {
    const dx = p[0] - last[0];
    const dy = p[1] - last[1];
    if (dx * dx + dy * dy < MIN_POINT_DISTANCE * MIN_POINT_DISTANCE) return false;
  }
  stroke.points.push(p);
  return true;
}

/** 形狀工具按住 Shift 時的約束：矩形/圓形等邊、直線吸附 45 度。 */
export function constrainShapePoint(tool: DrawTool, start: Point, end: Point): Point {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (tool === "rect" || tool === "ellipse") {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    return [
      round1(start[0] + (dx < 0 ? -side : side)),
      round1(start[1] + (dy < 0 ? -side : side)),
    ];
  }
  if (tool === "line") {
    const angle = Math.atan2(dy, dx);
    const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    const len = Math.hypot(dx, dy);
    return [
      round1(start[0] + Math.cos(snapped) * len),
      round1(start[1] + Math.sin(snapped) * len),
    ];
  }
  return roundPoint(end);
}

/** 形狀筆觸是否值得保留（零面積矩形/圓形丟棄，直線與自由筆觸保留）。 */
export function isMeaningfulStroke(stroke: Stroke): boolean {
  if (stroke.points.length === 0) return false;
  if (stroke.tool === "rect" || stroke.tool === "ellipse") {
    const [a, b] = stroke.points;
    if (!a || !b) return false;
    return Math.abs(b[0] - a[0]) >= 1 && Math.abs(b[1] - a[1]) >= 1;
  }
  return true;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const MAX_STROKES = 5000;
const MAX_POINTS_PER_STROKE = 20000;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeStroke(raw: unknown): Stroke | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.tool !== "string" || !DRAW_TOOLS.includes(s.tool as DrawTool)) return null;
  if (!Array.isArray(s.points) || s.points.length === 0) return null;
  const points: Point[] = [];
  for (const pt of s.points.slice(0, MAX_POINTS_PER_STROKE)) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = Number(pt[0]);
    const y = Number(pt[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    points.push([
      round1(clamp(x, -BOARD_WIDTH, BOARD_WIDTH * 2)),
      round1(clamp(y, -BOARD_HEIGHT, BOARD_HEIGHT * 2)),
    ]);
  }
  if (points.length === 0) return null;
  const tool = s.tool as DrawTool;
  if (isShapeTool(tool) && points.length === 1) points.push(points[0]);
  const size = Number(s.size);
  const opacity = Number(s.opacity);
  return {
    id: typeof s.id === "string" && s.id ? s.id : newStrokeId(),
    tool,
    color: typeof s.color === "string" && HEX_COLOR.test(s.color) ? s.color : "#1f2937",
    size: Number.isFinite(size) ? clamp(size, 0.5, 200) : 4,
    opacity: Number.isFinite(opacity) ? clamp(opacity, 0.05, 1) : opacityFor(tool),
    points: isShapeTool(tool) ? points.slice(0, 2) : points,
  };
}

/**
 * 把後端 scene_data.drawing（可能是舊資料缺欄位或任意 JSON）正規化為 DrawingData。
 * 無效筆觸直接丟棄，確保前端永遠拿到可渲染的結構。
 */
export function normalizeDrawing(raw: unknown): DrawingData {
  const base = emptyDrawing();
  if (!raw || typeof raw !== "object") return base;
  const d = raw as Record<string, unknown>;
  if (!Array.isArray(d.strokes)) return base;
  const strokes: Stroke[] = [];
  for (const item of d.strokes.slice(0, MAX_STROKES)) {
    const stroke = normalizeStroke(item);
    if (stroke) strokes.push(stroke);
  }
  return { ...base, strokes };
}

export function drawingJsonChars(drawing: DrawingData): number {
  return JSON.stringify(drawing).length;
}

// ---- 復原 / 重做（快照式，筆觸陣列淺拷貝） ----

export interface StrokeHistory {
  past: Stroke[][];
  future: Stroke[][];
}

const HISTORY_LIMIT = 100;

export function historyInit(): StrokeHistory {
  return { past: [], future: [] };
}

/** 變更前呼叫：把目前筆觸推入 past，並清空 future。 */
export function historyPush(history: StrokeHistory, current: Stroke[]): StrokeHistory {
  const past = [...history.past, current].slice(-HISTORY_LIMIT);
  return { past, future: [] };
}

export function historyUndo(
  history: StrokeHistory,
  current: Stroke[],
): { history: StrokeHistory; strokes: Stroke[] } | null {
  if (history.past.length === 0) return null;
  const strokes = history.past[history.past.length - 1];
  return {
    history: {
      past: history.past.slice(0, -1),
      future: [current, ...history.future].slice(0, HISTORY_LIMIT),
    },
    strokes,
  };
}

export function historyRedo(
  history: StrokeHistory,
  current: Stroke[],
): { history: StrokeHistory; strokes: Stroke[] } | null {
  if (history.future.length === 0) return null;
  const strokes = history.future[0];
  return {
    history: {
      past: [...history.past, current].slice(-HISTORY_LIMIT),
      future: history.future.slice(1),
    },
    strokes,
  };
}

// ---- 渲染 ----

/** 白板底：白底＋淺色點陣格線（邏輯座標）。 */
export function drawBoardBackground(
  ctx: CanvasRenderingContext2D,
  width: number = BOARD_WIDTH,
  height: number = BOARD_HEIGHT,
): void {
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#e2e8f0";
  const gap = 40;
  const r = 1.6;
  for (let x = gap; x < width; x += gap) {
    for (let y = gap; y < height; y += gap) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 畫單一筆觸。ctx 的 transform 須已對應邏輯座標；橡皮擦用 destination-out。 */
export function renderStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const { points } = stroke;
  if (points.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation =
    stroke.tool === "eraser" ? "destination-out" : "source-over";
  ctx.globalAlpha = stroke.tool === "eraser" ? 1 : stroke.opacity;
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (stroke.tool === "rect" || stroke.tool === "ellipse") {
    const [a, b] = points;
    if (a && b) {
      const x = Math.min(a[0], b[0]);
      const y = Math.min(a[1], b[1]);
      const w = Math.abs(b[0] - a[0]);
      const h = Math.abs(b[1] - a[1]);
      ctx.beginPath();
      if (stroke.tool === "rect") {
        ctx.rect(x, y, w, h);
      } else {
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (points.length === 1) {
    // 單點：畫一個圓點（點一下也留得下痕跡，橡皮擦同理）
    ctx.beginPath();
    ctx.arc(points[0][0], points[0][1], stroke.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 自由筆觸 / 直線：以中點二次曲線平滑
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  if (points.length === 2) {
    ctx.lineTo(points[1][0], points[1][1]);
  } else {
    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i][0] + points[i + 1][0]) / 2;
      const midY = (points[i][1] + points[i + 1][1]) / 2;
      ctx.quadraticCurveTo(points[i][0], points[i][1], midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last[0], last[1]);
  }
  ctx.stroke();
  ctx.restore();
}

export function renderStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[]): void {
  for (const stroke of strokes) renderStroke(ctx, stroke);
}
