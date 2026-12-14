// STL 幾何驗證（2026-12-14，TRACKS_SPEC）：瀏覽器端解析 STL（binary / ascii），
// 算包絡尺寸（bounding box）、體積、三角面數，對課程 geometrySpec 做容差判定。
//
// 誠實標示判定範圍：這只驗「外形包絡尺寸 + 體積 + 面數」，不判孔位/孔徑的
// 精確位置、倒角、螺紋、特徵是否正確，也無法分辨同包絡同體積的不同零件。
// 尺寸三邊排序後比對（容許 Fusion 匯出時 Y-up / Z-up 軸向不同），所以
// 長寬互換的旋轉匯出也會通過；需要嚴格特徵驗收的課請走幹部簽核備援。
// 單位假設：STL 本身不帶單位，本站課程一律以 mm 匯出（Fusion 匯出 STL 時
// 選 millimeter），若學生以 cm/inch 匯出，尺寸會差 10 / 25.4 倍而判定不通過，
// 判定訊息會提示檢查匯出單位。
// 本檔無任何 import，方便 scripts/test-stl-check.mjs 直接以 node 測試。

export interface StlGeometrySpec {
  name: string;
  bboxMm: [number, number, number];
  bboxTolMm: number;
  volumeMm3?: number;
  volumeTolPct?: number;
  note?: string;
}

export interface ParsedStl {
  format: "binary" | "ascii";
  triangleCount: number;
  /** 包絡尺寸 [x, y, z]（mm，依檔案軸向，未排序）。 */
  bboxSizeMm: [number, number, number];
  bboxMinMm: [number, number, number];
  bboxMaxMm: [number, number, number];
  /** 封閉網格的體積（mm³，取絕對值）；網格不封閉時僅供參考。 */
  volumeMm3: number;
  surfaceAreaMm2: number;
  /** 面積趨近 0 的退化三角面數。 */
  degenerateCount: number;
  /**
   * 每條邊恰被兩個三角面共用的邊數比例（0–1）。1 代表（拓樸上）封閉流形；
   * 小於 1 表示有破洞/重疊面，體積計算可能失真。頂點以 1e-4 mm 量化比對。
   */
  manifoldEdgeRatio: number;
}

export interface GeometryCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface GeometryCheckResult {
  passed: boolean;
  checks: GeometryCheck[];
  parsed: ParsedStl;
}

export const STL_CHECK_LIMITATIONS =
  "判定範圍：只驗包絡尺寸（三邊排序後比對，容許匯出軸向不同）、體積與三角面數；" +
  "不判孔位/孔徑精確位置、倒角、螺紋與特徵正確性。STL 需以 mm 匯出。" +
  "若判定結果與實際零件不符，可改走下方幹部簽核備援，由幹部人工確認。";

type Vec3 = [number, number, number];

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function summarize(format: "binary" | "ascii", triangles: Vec3[][]): ParsedStl {
  if (triangles.length === 0) {
    throw new Error("STL 內沒有任何三角面，請確認匯出的是實體（solid body）而不是草圖或曲面。");
  }
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let signedVolume6 = 0;
  let surfaceArea = 0;
  let degenerate = 0;
  const edgeUse = new Map<string, number>();
  const vertexKey = (v: Vec3) =>
    `${Math.round(v[0] * 10000)},${Math.round(v[1] * 10000)},${Math.round(v[2] * 10000)}`;

  for (const tri of triangles) {
    const [a, b, c] = tri;
    for (const v of tri) {
      for (let i = 0; i < 3; i++) {
        if (!Number.isFinite(v[i])) {
          throw new Error("STL 含有無效座標（NaN/無限大），檔案可能已損壞，請重新匯出。");
        }
        if (v[i] < min[i]) min[i] = v[i];
        if (v[i] > max[i]) max[i] = v[i];
      }
    }
    // 有號四面體體積法：V = Σ dot(a, cross(b, c)) / 6，封閉網格取絕對值。
    signedVolume6 += dot(a, cross(b, c));
    const cr = cross(sub(b, a), sub(c, a));
    const area = 0.5 * Math.sqrt(dot(cr, cr));
    surfaceArea += area;
    if (area < 1e-9) degenerate += 1;
    const keys = tri.map(vertexKey);
    for (let i = 0; i < 3; i++) {
      const k1 = keys[i];
      const k2 = keys[(i + 1) % 3];
      const edge = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      edgeUse.set(edge, (edgeUse.get(edge) ?? 0) + 1);
    }
  }

  let manifoldEdges = 0;
  for (const count of edgeUse.values()) {
    if (count === 2) manifoldEdges += 1;
  }

  return {
    format,
    triangleCount: triangles.length,
    bboxSizeMm: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    bboxMinMm: min,
    bboxMaxMm: max,
    volumeMm3: Math.abs(signedVolume6) / 6,
    surfaceAreaMm2: surfaceArea,
    degenerateCount: degenerate,
    manifoldEdgeRatio: edgeUse.size === 0 ? 0 : manifoldEdges / edgeUse.size,
  };
}

function parseBinary(view: DataView, triangleCount: number): ParsedStl {
  const triangles: Vec3[][] = [];
  let offset = 84;
  for (let i = 0; i < triangleCount; i++) {
    offset += 12; // 法向量（判定不需要，略過）
    const tri: Vec3[] = [];
    for (let v = 0; v < 3; v++) {
      tri.push([
        view.getFloat32(offset, true),
        view.getFloat32(offset + 4, true),
        view.getFloat32(offset + 8, true),
      ]);
      offset += 12;
    }
    offset += 2; // attribute byte count
    triangles.push(tri);
  }
  return summarize("binary", triangles);
}

function parseAscii(text: string): ParsedStl {
  const triangles: Vec3[][] = [];
  let current: Vec3[] = [];
  const vertexRe =
    /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
  let match: RegExpExecArray | null;
  while ((match = vertexRe.exec(text)) !== null) {
    current.push([Number(match[1]), Number(match[2]), Number(match[3])]);
    if (current.length === 3) {
      triangles.push(current);
      current = [];
    }
  }
  if (triangles.length === 0) {
    throw new Error("讀不到 STL 三角面：檔案可能不是 STL，或匯出時選錯格式。請在 Fusion 以 STL（mm）重新匯出。");
  }
  return summarize("ascii", triangles);
}

/**
 * 解析 STL。binary 判定以檔案長度為準（84 + 50×面數），因為有些 binary STL
 * 的 header 也以 "solid" 開頭，不能只看開頭文字。
 */
export function parseStl(data: ArrayBuffer | Uint8Array): ParsedStl {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength === 0) {
    throw new Error("檔案是空的，請重新選擇 STL 檔。");
  }
  if (bytes.byteLength >= 84) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const triangleCount = view.getUint32(80, true);
    if (triangleCount > 0 && 84 + triangleCount * 50 === bytes.byteLength) {
      return parseBinary(view, triangleCount);
    }
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (/^\s*solid\b/.test(text) && text.includes("facet")) {
    return parseAscii(text);
  }
  throw new Error(
    "無法辨識這個 STL（既不是 binary 也不是 ascii 格式，或檔案不完整）。請在 Fusion 重新匯出 STL（單位 mm）。",
  );
}

function fmt(n: number, digits = 2): string {
  return n.toFixed(digits);
}

/** 對 geometrySpec 做容差判定；回傳每項檢查與整體是否通過。 */
export function checkGeometry(
  spec: StlGeometrySpec,
  parsed: ParsedStl,
): { passed: boolean; checks: GeometryCheck[] } {
  const checks: GeometryCheck[] = [];

  checks.push({
    name: "三角面數",
    passed: parsed.triangleCount > 0,
    detail: `共 ${parsed.triangleCount} 個三角面（${parsed.format} STL）` +
      (parsed.degenerateCount > 0 ? `，其中退化面 ${parsed.degenerateCount} 個` : ""),
  });

  // 三邊排序後逐邊比對：容許匯出軸向不同（Y-up/Z-up、長寬互換）。
  const actual = [...parsed.bboxSizeMm].sort((a, b) => a - b);
  const target = [...spec.bboxMm].sort((a, b) => a - b);
  const axisLabel = ["最短邊", "中間邊", "最長邊"];
  for (let i = 0; i < 3; i++) {
    const diff = Math.abs(actual[i] - target[i]);
    const passed = diff <= spec.bboxTolMm;
    let detail =
      `實際 ${fmt(actual[i])} mm，目標 ${fmt(target[i])} mm，` +
      `誤差 ${fmt(diff)} mm（容差 ±${fmt(spec.bboxTolMm)} mm）`;
    if (!passed && target[i] > 0) {
      const ratio = actual[i] / target[i];
      if (Math.abs(ratio - 10) < 0.5 || Math.abs(ratio - 0.1) < 0.05) {
        detail += "；誤差約 10 倍，可能是匯出單位選了 cm，請改以 mm 匯出";
      } else if (Math.abs(ratio - 25.4) < 1 || Math.abs(ratio - 1 / 25.4) < 0.01) {
        detail += "；誤差約 25.4 倍，可能是匯出單位選了 inch，請改以 mm 匯出";
      }
    }
    checks.push({ name: `包絡尺寸（${axisLabel[i]}）`, passed, detail });
  }

  if (spec.volumeMm3 != null && spec.volumeMm3 > 0) {
    const tolPct = spec.volumeTolPct ?? 5;
    const diffPct = (Math.abs(parsed.volumeMm3 - spec.volumeMm3) / spec.volumeMm3) * 100;
    checks.push({
      name: "體積",
      passed: diffPct <= tolPct,
      detail:
        `實際 ${fmt(parsed.volumeMm3, 1)} mm³，目標 ${fmt(spec.volumeMm3, 1)} mm³，` +
        `誤差 ${fmt(diffPct, 1)}%（容差 ±${fmt(tolPct, 1)}%）` +
        (parsed.manifoldEdgeRatio < 0.99
          ? `；注意網格封閉度 ${(parsed.manifoldEdgeRatio * 100).toFixed(1)}%，體積可能失真`
          : ""),
    });
  }

  checks.push({
    name: "網格封閉度",
    passed: parsed.manifoldEdgeRatio >= 0.99,
    detail:
      parsed.manifoldEdgeRatio >= 0.99
        ? "網格封閉（每條邊被兩個三角面共用），體積計算可信"
        : `僅 ${(parsed.manifoldEdgeRatio * 100).toFixed(1)}% 的邊被兩個三角面共用，` +
          "網格可能有破洞或重疊面；請確認匯出的是封閉實體，或改走幹部簽核備援",
  });

  return { passed: checks.every((c) => c.passed), checks };
}

/** 一次完成解析 + 判定（解析失敗丟出中文錯誤訊息）。 */
export function checkStlAgainstSpec(
  spec: StlGeometrySpec,
  data: ArrayBuffer | Uint8Array,
): GeometryCheckResult {
  const parsed = parseStl(data);
  const { passed, checks } = checkGeometry(spec, parsed);
  return { passed, checks, parsed };
}
