// Object URL 生命週期測試（2026-12-16 持續優化）。
// 用法：node scripts/test-object-url-lifecycle.mjs
// 盤點結論：wpilib-export 下載後延遲 revoke（Safari/iOS 立刻 revoke 可能
// 取消下載），但其餘 7 處下載（CSV/證書 PNG/白板 PNG/備份 JSON 等）
// click 後立刻 revoke；sim-code 的 Worker blob URL 從未釋放（每次模擬
// 執行洩漏一個，harness-fallback 有釋放）；Assignments 預覽圖離開頁面
// 未釋放。修法：下載一律延遲 1 秒 revoke、terminate 釋放 blob URL、
// 預覽圖 useEffect cleanup 釋放。
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

// 下載型 revoke 必須延遲（不得有裸的 URL.revokeObjectURL(url) 在 click 後）
const downloaders = [
  "src/lib/team-ops-api.ts",
  "src/lib/wpilib-export.ts",
  "src/components/certificate-card.tsx",
  "src/components/whiteboard-canvas.tsx",
  "src/pages/AttendanceReport.tsx",
  "src/pages/admin/TeachingAdmin.tsx",
  "src/pages/admin/SiteContentAdmin.tsx",
  "src/pages/admin/CourseContentAdmin.tsx",
];
for (const p of downloaders) {
  const s = read(p);
  const bare = s.split("\n").filter((l) =>
    /URL\.revokeObjectURL\(/.test(l) && !/setTimeout/.test(l));
  check(`${p}：下載 revoke 皆延遲`, bare.length === 0,
    bare.length ? bare[0].trim() : "");
  check(`${p}：有延遲 revoke`, /setTimeout\(\(\) => URL\.revokeObjectURL\(/.test(s));
}

// sim-code Worker blob URL 儲存並於 terminate 釋放
const sim = read("src/lib/sim-code.ts");
check("sim-code：儲存 blobUrl", /this\.blobUrl = URL\.createObjectURL\(blob\)/.test(sim));
check("sim-code：terminate 釋放 blobUrl",
  /terminate\(\): void \{[\s\S]{0,400}?URL\.revokeObjectURL\(this\.blobUrl\)/.test(sim));

// Assignments 預覽圖卸載釋放
const asg = read("src/pages/Assignments.tsx");
check("Assignments：預覽圖 useEffect cleanup 釋放",
  /useEffect\(\(\) => \(\) => \{\s*if \(previewImageUrl\) URL\.revokeObjectURL\(previewImageUrl\);/.test(asg));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
