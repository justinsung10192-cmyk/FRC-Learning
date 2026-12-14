// STL 幾何驗證測試（2026-12-14）：自製 STL 測試資料（binary/ascii 方盒、
// 四面體、旋轉軸向、單位錯誤、破洞網格、壞檔）驗證包絡尺寸/體積計算與
// geometrySpec 容差判定。用 node 直接 import src/lib/stl-check.ts（型別剝除）。
// 用法：node scripts/test-stl-check.mjs
import {
  parseStl,
  checkGeometry,
  checkStlAgainstSpec,
} from "../src/lib/stl-check.ts";

let passed = 0;
let failed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

/** 方盒 12 三角面，尺寸 sx×sy×sz，左下角在原點。 */
function boxTriangles(sx, sy, sz, ox = 0, oy = 0, oz = 0) {
  const v = [
    [ox, oy, oz], [ox + sx, oy, oz], [ox + sx, oy + sy, oz], [ox, oy + sy, oz],
    [ox, oy, oz + sz], [ox + sx, oy, oz + sz], [ox + sx, oy + sy, oz + sz], [ox, oy + sy, oz + sz],
  ];
  const quads = [
    [0, 3, 2, 1], // 底
    [4, 5, 6, 7], // 頂
    [0, 1, 5, 4], // 前
    [2, 3, 7, 6], // 後
    [0, 4, 7, 3], // 左
    [1, 2, 6, 5], // 右
  ];
  const tris = [];
  for (const [a, b, c, d] of quads) {
    tris.push([v[a], v[b], v[c]]);
    tris.push([v[a], v[c], v[d]]);
  }
  return tris;
}

function toBinaryStl(triangles, headerText = "") {
  const buf = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buf);
  const header = new TextEncoder().encode(headerText.slice(0, 80));
  new Uint8Array(buf).set(header, 0);
  view.setUint32(80, triangles.length, true);
  let offset = 84;
  for (const tri of triangles) {
    offset += 12; // 法向量留 0
    for (const vertex of tri) {
      view.setFloat32(offset, vertex[0], true);
      view.setFloat32(offset + 4, vertex[1], true);
      view.setFloat32(offset + 8, vertex[2], true);
      offset += 12;
    }
    offset += 2;
  }
  return buf;
}

function toAsciiStl(triangles, name = "test") {
  let out = `solid ${name}\n`;
  for (const tri of triangles) {
    out += "  facet normal 0 0 0\n    outer loop\n";
    for (const v of tri) out += `      vertex ${v[0]} ${v[1]} ${v[2]}\n`;
    out += "    endloop\n  endfacet\n";
  }
  out += `endsolid ${name}\n`;
  return new TextEncoder().encode(out);
}

console.log("\n== STL 解析：binary 方盒 60×40×5 ==");
{
  const parsed = parseStl(toBinaryStl(boxTriangles(60, 40, 5)));
  check("格式 binary", parsed.format === "binary");
  check("面數 12", parsed.triangleCount === 12, `got ${parsed.triangleCount}`);
  check(
    "包絡 60×40×5",
    near(parsed.bboxSizeMm[0], 60) && near(parsed.bboxSizeMm[1], 40) && near(parsed.bboxSizeMm[2], 5),
    parsed.bboxSizeMm.join("×"),
  );
  check("體積 12000 mm³", near(parsed.volumeMm3, 12000, 0.5), `got ${parsed.volumeMm3}`);
  check("表面積 5800 mm²", near(parsed.surfaceAreaMm2, 5800, 0.5), `got ${parsed.surfaceAreaMm2}`);
  check("封閉度 1", near(parsed.manifoldEdgeRatio, 1), `got ${parsed.manifoldEdgeRatio}`);
  check("退化面 0", parsed.degenerateCount === 0);
}

console.log("\n== STL 解析：ascii 方盒 + 位移原點 ==");
{
  const parsed = parseStl(toAsciiStl(boxTriangles(10, 20, 30, 100, -50, 5)));
  check("格式 ascii", parsed.format === "ascii");
  check(
    "包絡 10×20×30（位移不影響尺寸）",
    near(parsed.bboxSizeMm[0], 10) && near(parsed.bboxSizeMm[1], 20) && near(parsed.bboxSizeMm[2], 30),
  );
  check("體積 6000 mm³", near(parsed.volumeMm3, 6000, 0.5), `got ${parsed.volumeMm3}`);
  check("bboxMin 正確", near(parsed.bboxMinMm[0], 100) && near(parsed.bboxMinMm[1], -50));
}

console.log("\n== STL 解析：binary header 以 solid 開頭仍判 binary ==");
{
  const parsed = parseStl(toBinaryStl(boxTriangles(2, 2, 2), "solid this is actually binary"));
  check("判為 binary 且面數正確", parsed.format === "binary" && parsed.triangleCount === 12);
  check("體積 8 mm³", near(parsed.volumeMm3, 8, 0.01));
}

console.log("\n== STL 解析：四面體體積 ==");
{
  // 直角四面體三邊 30：V = 30³/6 = 4500
  const o = [0, 0, 0], a = [30, 0, 0], b = [0, 30, 0], c = [0, 0, 30];
  const tris = [[o, b, a], [o, a, c], [o, c, b], [a, b, c]];
  const parsed = parseStl(toBinaryStl(tris));
  check("面數 4", parsed.triangleCount === 4);
  check("體積 4500 mm³", near(parsed.volumeMm3, 4500, 0.5), `got ${parsed.volumeMm3}`);
  check("封閉度 1", near(parsed.manifoldEdgeRatio, 1));
}

console.log("\n== geometrySpec 判定 ==");
const spec = {
  name: "支架底板",
  bboxMm: [60, 40, 5],
  bboxTolMm: 0.5,
  volumeMm3: 12000,
  volumeTolPct: 5,
};
{
  const ok = checkStlAgainstSpec(spec, toBinaryStl(boxTriangles(60, 40, 5)));
  check("正確尺寸通過", ok.passed, ok.checks.map((c) => `${c.name}:${c.passed}`).join(" "));

  const rotated = checkStlAgainstSpec(spec, toBinaryStl(boxTriangles(40, 5, 60)));
  check("軸向旋轉（40×5×60）仍通過", rotated.passed);

  const withinTol = checkStlAgainstSpec(spec, toBinaryStl(boxTriangles(60.4, 39.7, 5.2)));
  check("容差內尺寸通過（體積誤差亦在 5% 內）", withinTol.passed,
    withinTol.checks.filter((c) => !c.passed).map((c) => c.detail).join("; "));

  const tooBig = checkStlAgainstSpec(spec, toBinaryStl(boxTriangles(70, 40, 5)));
  check("尺寸超容差不通過", !tooBig.passed);
  check("不通過項有中文 detail", tooBig.checks.some((c) => !c.passed && c.detail.includes("誤差")));

  const cm = checkStlAgainstSpec(spec, toBinaryStl(boxTriangles(6, 4, 0.5)));
  check("cm 匯出（小 10 倍）不通過", !cm.passed);
  check("cm 匯出有單位提示", cm.checks.some((c) => c.detail.includes("cm")));

  const inch = checkStlAgainstSpec(spec, toBinaryStl(boxTriangles(60 * 25.4, 40 * 25.4, 5 * 25.4)));
  check("inch 匯出有單位提示", !inch.passed && inch.checks.some((c) => c.detail.includes("inch")));

  // 同包絡但挖空（體積太小）：用薄殼近似——兩個盒子體積相減無法以單一網格
  // 簡單模擬，改以高度正確但體積規格較大的 spec 驗證體積檢查會擋。
  const volSpec = { ...spec, volumeMm3: 20000, volumeTolPct: 5 };
  const volFail = checkStlAgainstSpec(volSpec, toBinaryStl(boxTriangles(60, 40, 5)));
  check("體積不符不通過", !volFail.passed && volFail.checks.some((c) => c.name === "體積" && !c.passed));

  const noVolSpec = { name: "x", bboxMm: [60, 40, 5], bboxTolMm: 0.5 };
  const noVol = checkGeometry(noVolSpec, parseStl(toBinaryStl(boxTriangles(60, 40, 5))));
  check("無體積規格時不查體積", noVol.passed && !noVol.checks.some((c) => c.name === "體積"));
}

console.log("\n== 破洞網格與壞檔 ==");
{
  const open = boxTriangles(60, 40, 5).slice(0, 10); // 少一個面
  const parsed = parseStl(toBinaryStl(open));
  check("破洞封閉度 < 1", parsed.manifoldEdgeRatio < 1, `got ${parsed.manifoldEdgeRatio}`);
  const result = checkGeometry(spec, parsed);
  check("破洞網格判定不通過", !result.passed);

  let threw = 0;
  for (const bad of [
    new ArrayBuffer(0),
    new TextEncoder().encode("hello world, not an stl"),
    toBinaryStl(boxTriangles(1, 1, 1)).slice(0, 100), // 截斷
    new TextEncoder().encode("solid empty\nendsolid empty\n"),
  ]) {
    try {
      parseStl(bad);
    } catch (err) {
      if (err instanceof Error && err.message.length > 0) threw += 1;
    }
  }
  check("壞檔丟中文錯誤（4/4）", threw === 4, `threw=${threw}`);
}

console.log(`\n結果：${passed} 通過，${failed} 失敗`);
if (failed > 0) {
  console.log("失敗項目：" + failures.join("、"));
  process.exit(1);
}
