// 同步皮帶輪生成器核心（網站版）
// 齒形規格沿用 Fusion 版 PulleyGenerator（~/workspace/your_files/PulleyGenerator）：
// PD = 節距×齒數/π、OD = PD − 2×PLD、齒槽深/槽寬依公開規格表；
// 圓弧齒（GT/HTD）為平滑曲線近似（原廠齒形未公開），梯形齒（T/MXL/XL）直齒側。
// 實體以逐層環面直接建模（齒圈/擋邊/輪轂外輪廓、圓孔＋鍵槽／六角孔內輪廓），
// 輸出水密三角網格，供 3D 預覽、STL 與 STEP（平面 B-rep）下載。
// 純幾何運算、無外部依賴，可在 Node 離線測試。

export interface BeltProfile {
  pitch: number; // 節距 mm
  pld: number; // pitch-line differential
  depth: number; // 齒槽深
  grooveW: number; // 齒槽頂寬
  rootW?: number; // 齒槽底寬（梯形）
  kind: "round" | "trap";
  minTeeth: number;
  widths: string; // 常用皮帶寬提示
}

export const BELT_PROFILES: Record<string, BeltProfile> = {
  "GT2 (2MGT)": { pitch: 2.0, pld: 0.254, depth: 0.75, grooveW: 1.4, kind: "round", minTeeth: 12, widths: "6 / 9" },
  "GT3 (3MGT)": { pitch: 3.0, pld: 0.381, depth: 1.14, grooveW: 2.05, kind: "round", minTeeth: 12, widths: "6 / 9 / 15" },
  "HTD 3M": { pitch: 3.0, pld: 0.381, depth: 1.28, grooveW: 1.9, kind: "round", minTeeth: 12, widths: "6 / 9 / 15" },
  "HTD 5M": { pitch: 5.0, pld: 0.572, depth: 2.16, grooveW: 3.25, kind: "round", minTeeth: 14, widths: "9 / 15 / 25" },
  "T2.5": { pitch: 2.5, pld: 0.25, depth: 0.65, grooveW: 1.48, rootW: 0.95, kind: "trap", minTeeth: 10, widths: "6 / 10" },
  T5: { pitch: 5.0, pld: 0.5, depth: 1.25, grooveW: 2.96, rootW: 2.05, kind: "trap", minTeeth: 10, widths: "6 / 10 / 16 / 25" },
  T10: { pitch: 10.0, pld: 1.0, depth: 2.5, grooveW: 5.92, rootW: 4.1, kind: "trap", minTeeth: 12, widths: "16 / 25 / 32" },
  MXL: { pitch: 2.032, pld: 0.254, depth: 0.64, grooveW: 1.22, rootW: 0.72, kind: "trap", minTeeth: 10, widths: "4.8 / 6.4" },
  XL: { pitch: 5.08, pld: 0.508, depth: 1.4, grooveW: 2.57, rootW: 1.55, kind: "trap", minTeeth: 10, widths: "6.4 / 9.5" },
};

export type FlangeMode = "none" | "one" | "both";
export type BoreType = "hex" | "round";

export interface PulleyParams {
  profile: string;
  teeth: number;
  beltWidth: number;
  faceExtra: number;
  boreType: BoreType;
  bore: number; // 圓孔=直徑；六角孔=對邊距離（across flats）
  hubDia: number; // 0 = 無輪轂
  hubLength: number;
  flanges: FlangeMode;
  flangeExtra: number; // 擋邊外徑 = OD + 此值
  flangeThickness: number;
  keyway: boolean;
  keywayWidth: number;
  clearance: number; // 齒形間隙（列印調校）
}

export const DEFAULT_PULLEY: PulleyParams = {
  profile: "HTD 5M",
  teeth: 24,
  beltWidth: 15,
  faceExtra: 1,
  boreType: "hex",
  bore: 12.7, // 1/2" 六角軸
  hubDia: 22,
  hubLength: 26,
  flanges: "both",
  flangeExtra: 4,
  flangeThickness: 1.5,
  keyway: false,
  keywayWidth: 3,
  clearance: 0,
};

export interface PulleyDims {
  pitchDia: number;
  outsideDia: number;
  rootDia: number;
  faceWidth: number;
  bodyLength: number;
  totalLength: number;
}

export function pulleyDims(p: PulleyParams): PulleyDims {
  const prof = BELT_PROFILES[p.profile];
  const pd = (prof.pitch * p.teeth) / Math.PI;
  const od = pd - 2 * prof.pld;
  const face = p.beltWidth + p.faceExtra;
  const nFlange = p.flanges === "both" ? 2 : p.flanges === "one" ? 1 : 0;
  const body = face + (nFlange ? p.flangeThickness * nFlange : 0);
  return {
    pitchDia: pd,
    outsideDia: od,
    rootDia: od - 2 * prof.depth,
    faceWidth: face,
    bodyLength: body,
    totalLength: Math.max(body, p.hubDia > 0 ? p.hubLength : 0),
  };
}

export function validatePulley(p: PulleyParams): string[] {
  const errs: string[] = [];
  const prof = BELT_PROFILES[p.profile];
  if (!prof) return ["皮帶類型不存在"];
  const dims = pulleyDims(p);
  if (!Number.isInteger(p.teeth) || p.teeth < 8) errs.push("齒數至少 8");
  if (p.teeth < prof.minTeeth)
    errs.push(`齒數低於建議最小值 ${prof.minTeeth}（皮帶彎曲半徑過小）`);
  if (p.teeth > 200) errs.push("齒數上限 200");
  const boreExtent = p.boreType === "hex" ? (p.bore * 2) / Math.sqrt(3) : p.bore;
  if (p.bore <= 0) errs.push("中心孔尺寸必須大於 0");
  if (boreExtent >= dims.rootDia - 2)
    errs.push(p.boreType === "hex"
      ? `六角孔太大：對角 ${boreExtent.toFixed(2)} mm，齒根直徑 ${dims.rootDia.toFixed(2)} mm，對角須至少小 2 mm`
      : `中心孔太大：齒根直徑 ${dims.rootDia.toFixed(2)} mm，孔徑須至少小 2 mm`);
  if (p.hubDia > 0 && p.hubDia < boreExtent + 2)
    errs.push("輪轂外徑須至少比孔徑大 2 mm（壁厚）");
  if (p.hubDia > dims.rootDia)
    errs.push(`輪轂外徑須小於齒根直徑 ${dims.rootDia.toFixed(2)} mm，否則齒會被輪轂埋掉`);
  if (p.beltWidth <= 0) errs.push("皮帶寬必須大於 0");
  if (p.faceExtra < 0) errs.push("齒面額外寬不能為負");
  if (p.flanges !== "none" && p.flangeExtra <= 0)
    errs.push("擋邊外徑增量必須大於 0（擋邊要比齒頂大）");
  if (p.boreType === "round" && p.keyway && (p.keywayWidth <= 0 || p.keywayWidth >= p.bore))
    errs.push("鍵槽寬必須大於 0 且小於孔徑");
  if (p.clearance < 0 || p.clearance > 0.5) errs.push("齒形間隙請填 0–0.5 mm");
  return errs;
}


// ---------------------------------------------------------------------------
// 向量小工具
// ---------------------------------------------------------------------------
type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
interface Poly { v: V3[] }
const makePoly = (v: V3[]): Poly => ({ v });

// ---------------------------------------------------------------------------
// 齒形輪廓（與 Fusion 版 outline_points 相同公式）
// ---------------------------------------------------------------------------
function grooveRadius(
  prof: BeltProfile, u: number, rTip: number, clearance: number,
): number {
  const depth = prof.depth + clearance;
  const rRoot = rTip - depth;
  const halfTop = prof.grooveW / 2 + clearance;
  const au = Math.abs(u);
  if (au >= halfTop) return rTip;
  if (prof.kind === "round") {
    const t = au / halfTop;
    const blend = 0.5 - 0.5 * Math.cos(Math.PI * t);
    return rRoot + depth * Math.pow(blend, 0.85);
  }
  const halfRoot = (prof.rootW ?? 0) / 2 + clearance;
  if (au <= halfRoot) return rRoot;
  const t = (au - halfRoot) / Math.max(halfTop - halfRoot, 1e-6);
  return rRoot + depth * t;
}

export function outlinePoints(
  p: PulleyParams, samplesPerTooth?: number,
): Array<[number, number]> {
  const prof = BELT_PROFILES[p.profile];
  const dims = pulleyDims(p);
  const rTip = dims.outsideDia / 2;
  const rPitch = dims.pitchDia / 2;
  const spt =
    samplesPerTooth ?? (p.teeth > 60 ? 8 : p.teeth > 36 ? 12 : 16);
  const pts: Array<[number, number]> = [];
  for (let tooth = 0; tooth < p.teeth; tooth++) {
    const base = (2 * Math.PI * tooth) / p.teeth;
    for (let i = 0; i < spt; i++) {
      const u = -prof.pitch / 2 + (prof.pitch * i) / spt;
      const r = grooveRadius(prof, u, rTip, p.clearance);
      const ang = base + u / rPitch;
      pts.push([r * Math.cos(ang), r * Math.sin(ang)]);
    }
  }
  return pts;
}

// ---------------------------------------------------------------------------
// 逐層環面建模：外輪廓 r(θ,z) = 各元件（齒圈/擋邊/輪轂）在該 z 的最大值，
// 內輪廓 r_in(θ) = 中心孔＋鍵槽的徑向出口。同一 θ 格線貫穿所有環，
// 產生的四邊形網格天然水密（每邊恰被兩個面共用）。
// ---------------------------------------------------------------------------
function teethRadius(p: PulleyParams, theta: number): number {
  const prof = BELT_PROFILES[p.profile];
  const dims = pulleyDims(p);
  const phase = ((theta * p.teeth) / (2 * Math.PI)) % 1;
  const signed = phase > 0.5 ? phase - 1 : phase;
  return grooveRadius(prof, signed * prof.pitch, dims.outsideDia / 2, p.clearance);
}

function innerRadius(p: PulleyParams, theta: number): number {
  if (p.boreType === "hex") {
    // 六角孔：對邊距離 bore，邊心距 a=bore/2，平面法向每 60° 一面
    const a = p.bore / 2;
    const sector = Math.PI / 3;
    const local = ((theta % sector) + sector) % sector - sector / 2;
    return a / Math.cos(local);
  }
  const rb = p.bore / 2;
  if (!p.keyway) return rb;
  const w = p.keywayWidth;
  const dx = Math.cos(theta), dy = Math.sin(theta);
  // 射線與鍵槽矩形 x∈[-w/2,w/2], y∈[0.4rb, rb+w/2] 的交段
  let t0 = -Infinity, t1 = Infinity;
  if (Math.abs(dx) < 1e-12) {
    if (Math.abs(0) > w / 2) return rb;
  } else {
    const ta = -w / 2 / dx, tb = w / 2 / dx;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
  }
  if (Math.abs(dy) < 1e-12) return rb;
  const ta = (rb * 0.4) / dy, tb = (rb + w / 2) / dy;
  t0 = Math.max(t0, Math.min(ta, tb));
  t1 = Math.min(t1, Math.max(ta, tb));
  // 交段與孔圓連通（t0 <= rb）時，出口延伸到矩形外緣
  if (t1 > rb && t0 <= rb) return t1;
  return rb;
}

interface ZSegment { z0: number; z1: number; outer: (theta: number) => number }

function zSegments(p: PulleyParams): ZSegment[] {
  const dims = pulleyDims(p);
  const nFlange = p.flanges === "both" ? 2 : p.flanges === "one" ? 1 : 0;
  const flangeT = nFlange ? p.flangeThickness : 0;
  const zFace0 = p.flanges === "both" ? flangeT : 0;
  const rFlange = (dims.outsideDia + p.flangeExtra) / 2;
  const comps: Array<{ z0: number; z1: number; r: (t: number) => number }> = [
    { z0: zFace0, z1: zFace0 + dims.faceWidth, r: (t) => teethRadius(p, t) },
  ];
  if (nFlange) {
    comps.push({ z0: 0, z1: flangeT, r: () => rFlange });
    if (nFlange === 2)
      comps.push({
        z0: flangeT + dims.faceWidth,
        z1: flangeT * 2 + dims.faceWidth,
        r: () => rFlange,
      });
  }
  if (p.hubDia > 0 && p.hubLength > 0)
    comps.push({ z0: 0, z1: p.hubLength, r: () => p.hubDia / 2 });

  const breaks = [...new Set(comps.flatMap((c) => [c.z0, c.z1]))].sort(
    (a, b) => a - b,
  );
  const segs: ZSegment[] = [];
  for (let i = 0; i + 1 < breaks.length; i++) {
    const z0 = breaks[i], z1 = breaks[i + 1];
    if (z1 - z0 < 1e-9) continue;
    const mid = (z0 + z1) / 2;
    const active = comps.filter((c) => mid >= c.z0 && mid <= c.z1);
    if (!active.length) continue;
    segs.push({
      z0, z1,
      outer: (t) => Math.max(...active.map((c) => c.r(t))),
    });
  }
  return segs;
}

function thetaGrid(p: PulleyParams): number[] {
  const spt = p.teeth > 60 ? 8 : 12;
  const n = p.teeth * spt;
  const angles = new Set<number>();
  for (let i = 0; i < n; i++) angles.add((2 * Math.PI * i) / n);
  if (p.boreType === "hex") {
    for (let k = 0; k < 6; k++) angles.add(Math.PI / 6 + (k * Math.PI) / 3);
  }
  if (p.boreType === "round" && p.keyway) {
    // 補鍵槽轉角角度，鍵槽邊角才銳利
    const rb = p.bore / 2, w = p.keywayWidth;
    const crit = [
      Math.atan2(rb + w / 2, w / 2),
      Math.atan2(rb + w / 2, -w / 2),
      Math.atan2(Math.sqrt(Math.max(rb * rb - (w / 2) ** 2, 0)), w / 2),
      Math.atan2(Math.sqrt(Math.max(rb * rb - (w / 2) ** 2, 0)), -w / 2),
    ];
    for (const a of crit) angles.add(((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
  }
  // 去除與格線幾乎重合的角度（六角轉角常與格線重合，避免退化細縫）
  const sorted = [...angles].sort((a, b) => a - b);
  return sorted.filter((a, i) => i === 0 || a - sorted[i - 1] > 1e-9);
}

// ---------------------------------------------------------------------------
// 組裝皮帶輪 -> 三角形陣列（每 9 個數一個三角形，mm，z 為軸向）
// ---------------------------------------------------------------------------
export function buildPulleyTriangles(p: PulleyParams): Float32Array {
  const dims = pulleyDims(p);
  const segs = zSegments(p);
  const thetas = thetaGrid(p);
  const n = thetas.length;
  const total = dims.totalLength;

  const ring = (rFn: (t: number) => number, z: number): V3[] =>
    thetas.map((t) => {
      const r = rFn(t);
      return [r * Math.cos(t), r * Math.sin(t), z] as V3;
    });

  const polys: Poly[] = [];
  const quadStrip = (a: V3[], b: V3[], flip = false) => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const same = (x: V3, y: V3) =>
        Math.abs(x[0] - y[0]) < 1e-9 && Math.abs(x[1] - y[1]) < 1e-9 &&
        Math.abs(x[2] - y[2]) < 1e-9;
      if (same(a[i], b[i]) && same(a[j], b[j])) continue; // 退化階梯
      const q: V3[] = flip
        ? [a[i], b[i], b[j], a[j]]
        : [a[i], a[j], b[j], b[i]];
      polys.push(makePoly(q));
    }
  };

  // 外壁：每段側壁 + 段間階梯環面
  let prevTop: V3[] | null = null;
  segs.forEach((seg) => {
    const bottom = ring(seg.outer, seg.z0);
    const top = ring(seg.outer, seg.z1);
    if (prevTop) quadStrip(prevTop, bottom); // 階梯（同 z、半徑不同）
    quadStrip(bottom, top);
    prevTop = top;
  });
  // 內壁（孔＋鍵槽），法向朝軸心
  const innerBottom = ring((t) => innerRadius(p, t), 0);
  const innerTop = ring((t) => innerRadius(p, t), total);
  quadStrip(innerBottom, innerTop, true);
  // 底/頂環面
  quadStrip(ring(segs[0].outer, 0), innerBottom, true);
  quadStrip(innerTop, ring(segs[segs.length - 1].outer, total), true);

  const tris: number[] = [];
  for (const poly of polys) {
    for (let i = 1; i + 1 < poly.v.length; i++) {
      for (const v of [poly.v[0], poly.v[i], poly.v[i + 1]])
        tris.push(v[0], v[1], v[2]);
    }
  }
  return new Float32Array(tris);
}

export function meshVolume(tris: Float32Array): number {
  let vol = 0;
  for (let i = 0; i < tris.length; i += 9) {
    const a = [tris[i], tris[i + 1], tris[i + 2]];
    const b = [tris[i + 3], tris[i + 4], tris[i + 5]];
    const c = [tris[i + 6], tris[i + 7], tris[i + 8]];
    vol +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
  }
  return vol;
}

export function pulleyFileName(p: PulleyParams, ext: string): string {
  const prof = p.profile.replace(/[^A-Za-z0-9.]+/g, "");
  return `Pulley-${prof}-${p.teeth}T-${p.boreType}${p.bore}.${ext}`;
}

// ---------------------------------------------------------------------------
// STL（binary）
// ---------------------------------------------------------------------------
export function trianglesToSTL(tris: Float32Array, name: string): Uint8Array {
  const count = tris.length / 9;
  const buf = new ArrayBuffer(84 + count * 50);
  const dv = new DataView(buf);
  const header = new TextEncoder().encode(name.slice(0, 79));
  new Uint8Array(buf).set(header, 0);
  dv.setUint32(80, count, true);
  let off = 84;
  for (let i = 0; i < tris.length; i += 9) {
    const a: V3 = [tris[i], tris[i + 1], tris[i + 2]];
    const b: V3 = [tris[i + 3], tris[i + 4], tris[i + 5]];
    const c: V3 = [tris[i + 6], tris[i + 7], tris[i + 8]];
    const n = norm(cross(sub(b, a), sub(c, a)));
    for (const v of [n, a, b, c]) {
      dv.setFloat32(off, v[0], true);
      dv.setFloat32(off + 4, v[1], true);
      dv.setFloat32(off + 8, v[2], true);
      off += 12;
    }
    dv.setUint16(off, 0, true);
    off += 2;
  }
  return new Uint8Array(buf);
}

// ---------------------------------------------------------------------------
// STEP AP214（平面 ADVANCED_FACE B-rep，共用頂點/邊，單位 mm）
// ---------------------------------------------------------------------------
export function trianglesToSTEP(tris: Float32Array, name: string): string {
  // 頂點去重（量化 1e-6 mm）
  const vMap = new Map<string, number>();
  const verts: V3[] = [];
  const triIdx: Array<[number, number, number]> = [];
  const vid = (x: number, y: number, z: number) => {
    const key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let id = vMap.get(key);
    if (id === undefined) {
      id = verts.length;
      vMap.set(key, id);
      verts.push([x, y, z]);
    }
    return id;
  };
  for (let i = 0; i < tris.length; i += 9) {
    triIdx.push([
      vid(tris[i], tris[i + 1], tris[i + 2]),
      vid(tris[i + 3], tris[i + 4], tris[i + 5]),
      vid(tris[i + 6], tris[i + 7], tris[i + 8]),
    ]);
  }

  const lines: string[] = [];
  let nextId = 1;
  const emit = (body: string) => {
    const id = nextId++;
    lines.push(`#${id}=${body};`);
    return id;
  };
  const fmt = (x: number) => {
    const s = x.toFixed(4).replace(/\.?0+$/, "");
    return s.includes(".") || s.includes("e") ? s : s + ".";
  };

  const vertPoint = verts.map((v) =>
    emit(`CARTESIAN_POINT('',(${fmt(v[0])},${fmt(v[1])},${fmt(v[2])}))`),
  );
  const vertEntity = vertPoint.map((pt) => emit(`VERTEX_POINT('',#${pt})`));

  // 邊去重：無向邊 -> EDGE_CURVE（方向取第一次出現）
  const edgeMap = new Map<string, { id: number; from: number; to: number }>();
  const orientedEdge = (from: number, to: number) => {
    const key = from < to ? `${from}_${to}` : `${to}_${from}`;
    let e = edgeMap.get(key);
    if (!e) {
      const a = verts[from], b = verts[to];
      const d = sub(b, a);
      const len = Math.hypot(d[0], d[1], d[2]);
      const dir = emit(
        `DIRECTION('',(${fmt(d[0] / len)},${fmt(d[1] / len)},${fmt(d[2] / len)}))`,
      );
      const vec = emit(`VECTOR('',#${dir},${fmt(len)})`);
      const line = emit(`LINE('',#${vertPoint[from]},#${vec})`);
      const id = emit(
        `EDGE_CURVE('',#${vertEntity[from]},#${vertEntity[to]},#${line},.T.)`,
      );
      e = { id, from, to };
      edgeMap.set(key, e);
    }
    const same = e.from === from;
    return emit(`ORIENTED_EDGE('',*,*,#${e.id},${same ? ".T." : ".F."})`);
  };

  // 共平面三角形合併成多邊形面（格線壁面/環面大幅減少 STEP 面數）：
  // 同平面群組內部邊互相抵消，剩餘邊界串成迴圈（外圈＋內圈）。
  interface FaceDef { loops: number[][]; normal: V3; origin: V3 }
  const planeGroups = new Map<string, { tris: Array<[number, number, number]>; normal: V3 }>();
  for (const t of triIdx) {
    const a = verts[t[0]], b = verts[t[1]], c = verts[t[2]];
    const n = norm(cross(sub(b, a), sub(c, a)));
    const d = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
    const key = [...n, d].map((x) => Math.round(x * 1000)).join(",");
    let g = planeGroups.get(key);
    if (!g) { g = { tris: [], normal: n }; planeGroups.set(key, g); }
    g.tris.push(t);
  }
  const faceDefs: FaceDef[] = [];
  for (const g of planeGroups.values()) {
    const edgeCount = new Map<string, number>();
    for (const [ia, ib, ic] of g.tris)
      for (const [u, v] of [[ia, ib], [ib, ic], [ic, ia]] as const)
        edgeCount.set(`${u}>${v}`, (edgeCount.get(`${u}>${v}`) || 0) + 1);
    const boundary: Array<[number, number]> = [];
    for (const [k, c] of edgeCount) {
      const [u, v] = k.split(">").map(Number);
      if (!edgeCount.has(`${v}>${u}`)) boundary.push([u, v]);
      else if (c > 1) boundary.push([u, v]); // 異常重複邊，交給 fallback 檢查
    }
    // 串接邊界迴圈；頂點出邊不唯一（尖點相觸）則整組 fallback 逐三角形
    const nextOf = new Map<number, number[]>();
    for (const [u, v] of boundary) {
      if (!nextOf.has(u)) nextOf.set(u, []);
      nextOf.get(u)!.push(v);
    }
    const ambiguous = [...nextOf.values()].some((vs) => vs.length !== 1);
    if (ambiguous || boundary.length < 3) {
      for (const t of g.tris)
        faceDefs.push({ loops: [[...t]], normal: g.normal, origin: verts[t[0]] });
      continue;
    }
    const loops: number[][] = [];
    const visited = new Set<number>();
    for (const [start] of boundary) {
      if (visited.has(start)) continue;
      const loop: number[] = [];
      let cur = start;
      while (!visited.has(cur)) {
        visited.add(cur);
        loop.push(cur);
        cur = nextOf.get(cur)![0];
      }
      if (loop.length >= 3) loops.push(loop);
    }
    if (!loops.length) {
      for (const t of g.tris)
        faceDefs.push({ loops: [[...t]], normal: g.normal, origin: verts[t[0]] });
      continue;
    }
    faceDefs.push({ loops, normal: g.normal, origin: verts[loops[0][0]] });
  }

  const faceIds: number[] = [];
  for (const fd of faceDefs) {
    // 以迴圈面積（投影）分外圈/內圈：面積最大者為外圈
    const n = fd.normal;
    const ref: V3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const uAxis = norm(cross(ref, n));
    const vAxis = cross(n, uAxis);
    const loopArea = (loop: number[]) => {
      let area = 0;
      for (let i = 0; i < loop.length; i++) {
        const a = verts[loop[i]], b = verts[loop[(i + 1) % loop.length]];
        area += (a[0] * uAxis[0] + a[1] * uAxis[1] + a[2] * uAxis[2]) *
                (b[0] * vAxis[0] + b[1] * vAxis[1] + b[2] * vAxis[2]) -
                (b[0] * uAxis[0] + b[1] * uAxis[1] + b[2] * uAxis[2]) *
                (a[0] * vAxis[0] + a[1] * vAxis[1] + a[2] * vAxis[2]);
      }
      return area / 2;
    };
    const sorted = [...fd.loops].sort(
      (a, b) => Math.abs(loopArea(b)) - Math.abs(loopArea(a)),
    );
    const bounds = sorted.map((loop, li) => {
      const edges = loop.map((v, i) =>
        orientedEdge(v, loop[(i + 1) % loop.length]),
      );
      const loopId = emit(`EDGE_LOOP('',(${edges.map((e) => "#" + e).join(",")}))`);
      return emit(
        `${li === 0 ? "FACE_OUTER_BOUND" : "FACE_BOUND"}('',#${loopId},.T.)`,
      );
    });
    const x = uAxis;
    const nDir = emit(`DIRECTION('',(${fmt(n[0])},${fmt(n[1])},${fmt(n[2])}))`);
    const xDir = emit(`DIRECTION('',(${fmt(x[0])},${fmt(x[1])},${fmt(x[2])}))`);
    // 平面原點須在平面上：用外圈第一個頂點
    const originPt = vertPoint[sorted[0][0]];
    const axis = emit(`AXIS2_PLACEMENT_3D('',#${originPt},#${nDir},#${xDir})`);
    const plane = emit(`PLANE('',#${axis})`);
    faceIds.push(
      emit(`ADVANCED_FACE('',(${bounds.map((b) => "#" + b).join(",")}),#${plane},.T.)`),
    );
  }

  const shell = emit(
    `CLOSED_SHELL('',(${faceIds.map((f) => "#" + f).join(",")}))`,
  );
  const brep = emit(`MANIFOLD_SOLID_BREP('${name}',#${shell})`);

  // 單位與產品結構
  const lenUnit = emit(
    "( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )",
  );
  const angUnit = emit(
    "( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )",
  );
  const solUnit = emit(
    "( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )",
  );
  const uncertainty = emit(
    `UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${lenUnit},'DISTANCE_ACCURACY_VALUE','')`,
  );
  const context = emit(
    `( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lenUnit},#${angUnit},#${solUnit})) REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY') )`,
  );
  const origin = emit("CARTESIAN_POINT('',(0.,0.,0.))");
  const zDir = emit("DIRECTION('',(0.,0.,1.))");
  const xDir2 = emit("DIRECTION('',(1.,0.,0.))");
  const placement = emit(`AXIS2_PLACEMENT_3D('',#${origin},#${zDir},#${xDir2})`);
  const rep = emit(
    `ADVANCED_BREP_SHAPE_REPRESENTATION('${name}',(#${placement},#${brep}),#${context})`,
  );
  const appContext = emit("APPLICATION_CONTEXT('mechanical design')");
  emit(
    `APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appContext})`,
  );
  const product = emit(`PRODUCT('${name}','${name}','',(#${appContext}))`);
  const formation = emit(`PRODUCT_FORMATION('','',#${product})`);
  const propDef = emit(`PROPERTY_DEFINITION('shape','',#${formation})`);
  emit(`SHAPE_DEFINITION_REPRESENTATION(#${propDef},#${rep})`);

  const stamp = new Date().toISOString().replace(/\.\d+Z$/, "");
  return [
    "ISO-10303-21;",
    "HEADER;",
    `FILE_DESCRIPTION(('FRC 7526 pulley generator'),'2;1');`,
    `FILE_NAME('${name}.step','${stamp}',(''),(''),'frc7526.com/pulley','','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 }'));",
    "ENDSEC;",
    "DATA;",
    ...lines,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
