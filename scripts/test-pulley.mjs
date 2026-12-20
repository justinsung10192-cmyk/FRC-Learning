// 皮帶輪生成器測試（/pulley）：幾何水密性、已知尺寸、STL/STEP 可解析。
// 用法：node scripts/test-pulley.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(root, ".tmp-pulley-test-"));
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}

try {
  execFileSync(
    "npx",
    ["tsc", "src/lib/pulley.ts", "--outDir", tmp, "--module", "nodenext",
     "--target", "es2022", "--moduleResolution", "nodenext", "--skipLibCheck"],
    { cwd: root, stdio: "pipe" },
  );
  const m = await import(join(tmp, "pulley.js"));

  // 已知尺寸（與 Fusion 版 README 相同）：GT2 20T PD 12.73 OD 12.22；
  // HTD 5M 24T PD 38.20 OD 37.05
  const gt2 = m.pulleyDims({ ...m.DEFAULT_PULLEY, profile: "GT2 (2MGT)", teeth: 20 });
  check("GT2 20T PD/OD", Math.abs(gt2.pitchDia - 12.73) < 0.01 && Math.abs(gt2.outsideDia - 12.22) < 0.01,
    `PD ${gt2.pitchDia.toFixed(2)} OD ${gt2.outsideDia.toFixed(2)}`);
  const htd = m.pulleyDims(m.DEFAULT_PULLEY);
  check("HTD 5M 24T PD/OD", Math.abs(htd.pitchDia - 38.2) < 0.01 && Math.abs(htd.outsideDia - 37.05) < 0.01,
    `PD ${htd.pitchDia.toFixed(2)} OD ${htd.outsideDia.toFixed(2)}`);

  function manifold(tris) {
    const em = new Map(), dm = new Map();
    const vk = (i) => [tris[i], tris[i + 1], tris[i + 2]]
      .map((x) => Math.round(x * 1e5)).join(",");
    for (let i = 0; i < tris.length; i += 9) {
      const v = [vk(i), vk(i + 3), vk(i + 6)];
      for (let e = 0; e < 3; e++) {
        const a = v[e], b = v[(e + 1) % 3];
        const k = a < b ? a + "|" + b : b + "|" + a;
        em.set(k, (em.get(k) || 0) + 1);
        dm.set(a + ">" + b, (dm.get(a + ">" + b) || 0) + 1);
      }
    }
    let bad = 0, dbad = 0;
    for (const c of em.values()) if (c !== 2) bad++;
    for (const [k, c] of dm) {
      const [a, b] = k.split(">");
      if (c !== 1 || dm.get(b + ">" + a) !== 1) dbad++;
    }
    return { bad, dbad };
  }

  const cases = [
    ["預設 HTD 5M 24T", m.DEFAULT_PULLEY],
    ["圓孔+鍵槽", { ...m.DEFAULT_PULLEY, boreType: "round", bore: 8, keyway: true }],
    ["六角 3/8", { ...m.DEFAULT_PULLEY, bore: 9.525 }],
    ["圓孔無鍵槽", { ...m.DEFAULT_PULLEY, boreType: "round", bore: 8 }],
    ["無擋邊無輪轂", { ...m.DEFAULT_PULLEY, flanges: "none", hubDia: 0 }],
    ["單邊擋邊", { ...m.DEFAULT_PULLEY, flanges: "one" }],
    ["GT2 20T", { ...m.DEFAULT_PULLEY, profile: "GT2 (2MGT)", teeth: 20, beltWidth: 6, bore: 5, hubDia: 10, hubLength: 15, boreType: "round", flangeExtra: 3 }],
    ["T10 24T", { ...m.DEFAULT_PULLEY, profile: "T10", beltWidth: 16, bore: 12, hubDia: 32, hubLength: 30 }],
    ["120T", { ...m.DEFAULT_PULLEY, teeth: 120 }],
  ];
  for (const prof of Object.keys(m.BELT_PROFILES)) {
    const dims = m.pulleyDims({ ...m.DEFAULT_PULLEY, profile: prof });
    cases.push([prof, {
      ...m.DEFAULT_PULLEY, profile: prof, beltWidth: 9,
      hubDia: Math.min(22, Math.floor(dims.rootDia) - 2), hubLength: 22,
    }]);
  }
  for (const [label, p] of cases) {
    const tris = m.buildPulleyTriangles(p);
    const { bad, dbad } = manifold(tris);
    check(`${label} 水密`, bad === 0 && dbad === 0 && m.meshVolume(tris) > 0,
      `${tris.length / 9} 三角形, 體積 ${m.meshVolume(tris).toFixed(0)} mm³`);
  }

  // 驗證規則
  check("預設參數合法", m.validatePulley(m.DEFAULT_PULLEY).length === 0);
  check("孔太大被擋", m.validatePulley({ ...m.DEFAULT_PULLEY, bore: 40 }).length > 0);
  check("輪轂埋齒被擋", m.validatePulley({ ...m.DEFAULT_PULLEY, hubDia: 40 }).length > 0);
  check("六角對角超過齒根被擋",
    m.validatePulley({ ...m.DEFAULT_PULLEY, bore: 30 }).length > 0);
  check("預設六角 12.7 合法且檔名標 hex",
    m.DEFAULT_PULLEY.boreType === "hex" && m.DEFAULT_PULLEY.bore === 12.7 &&
    m.pulleyFileName(m.DEFAULT_PULLEY, "step").includes("hex12.7"));

  // STL 可解析：binary header + 三角形數 + 檔案長度
  const tris = m.buildPulleyTriangles(m.DEFAULT_PULLEY);
  const stl = m.trianglesToSTL(tris, "test");
  const dv = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  check("STL 結構", dv.getUint32(80, true) === tris.length / 9 &&
    stl.length === 84 + (tris.length / 9) * 50,
    `${tris.length / 9} 三角形, ${stl.length} bytes`);

  // STEP 可解析：實體引用完整、面數 = 三角形數、封閉殼與單位存在
  const step = m.trianglesToSTEP(tris, "Pulley-HTD5M-24T");
  const defined = new Set([...step.matchAll(/^#(\d+)=/gm)].map((x) => x[1]));
  const refs = [...step.matchAll(/#(\d+)/g)].map((x) => x[1]);
  const dangling = refs.filter((r) => !defined.has(r));
  check("STEP 引用完整", dangling.length === 0, `${defined.size} 實體`);
  const faceCount = (step.match(/ADVANCED_FACE/g) || []).length;
  check("STEP 共平面合併面數", faceCount > 0 && faceCount < tris.length / 9,
    `${faceCount} 面 / ${tris.length / 9} 三角形`);
  const oe = [...step.matchAll(/ORIENTED_EDGE\('',\*,\*,#(\d+),/g)].map((x) => x[1]);
  const oeCount = new Map();
  for (const id of oe) oeCount.set(id, (oeCount.get(id) || 0) + 1);
  check("STEP 每邊恰被兩面共用",
    [...oeCount.values()].every((c) => c === 2), `${oeCount.size} 邊`);
  check("STEP 封閉殼/單位/產品",
    step.includes("CLOSED_SHELL") && step.includes("MANIFOLD_SOLID_BREP") &&
    step.includes("SI_UNIT(.MILLI.,.METRE.)") &&
    step.includes("SHAPE_DEFINITION_REPRESENTATION") &&
    step.startsWith("ISO-10303-21;") && step.trimEnd().endsWith("END-ISO-10303-21;"));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\ntest-pulley: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
