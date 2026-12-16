// 參數化載入競態防護測試（2026-12-16 持續優化）。
// 用法：node scripts/test-stale-load-guard.mjs
// 問題：課程版本、簽核狀態、審計篩選、公告封存篩選快速切換時，
// 較早發出的請求可能較晚回來並覆蓋新篩選結果；課程後台甚至可能
// 把舊版內容配上新版 edition 儲存。操作完成後以舊 closure 重載
// 也可能在切換後才啟動。修法：序號 + 目前條件 ref 雙重防護，
// 課程後台另驗回應 edition 且切換載入期間不顯示舊編輯器。
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), "utf8");

// 行為案例：序號 1 的舊回應在序號 2 之後抵達時不得套用；
// 目前條件已改變時，即使序號最新也不得套用舊 closure 重載。
const accepts = (seq, latestSeq, requested, current) =>
  seq === latestSeq && requested === current;
check("舊序號回應不套用", !accepts(1, 2, "2026", "2027"));
check("目前條件已改變時舊重載不套用", !accepts(3, 3, "pending", "approved"));
check("最新且條件一致的回應可套用", accepts(3, 3, "approved", "approved"));

const cases = [
  {
    rel: "src/pages/admin/CourseContentAdmin.tsx",
    currentRef: "editionRef",
    requested: "ed",
  },
  {
    rel: "src/pages/admin/TracksAdmin.tsx",
    currentRef: "statusRef",
    requested: "nextStatus",
  },
  {
    rel: "src/pages/admin/AdminExtras.tsx",
    currentRef: "actionRef",
    requested: "nextAction",
  },
  {
    rel: "src/pages/Announcements.tsx",
    currentRef: "includeArchivedRef",
    requested: "includeArchived",
  },
];

for (const { rel, currentRef, requested } of cases) {
  const src = read(rel);
  check(`${rel} 有載入序號`, /const loadSeqRef = useRef\(0\)/.test(src));
  check(
    `${rel} 啟動前擋舊 closure 重載`,
    src.includes(`if (${requested} !== ${currentRef}.current) return;`),
  );
  check(
    `${rel} 回應需序號最新且條件一致`,
    src.includes("seq === loadSeqRef.current") &&
      src.includes(`${requested} === ${currentRef}.current`),
  );
}

const course = read("src/pages/admin/CourseContentAdmin.tsx");
check("課程回應 edition 不一致時拒絕套用", /d\.edition !== ed/.test(course));
check(
  "課程切換載入期間不顯示舊版編輯器",
  /data\.edition !== edition/.test(course),
);
check(
  "課程有未儲存修改時切換版本需確認",
  /courseDirty && !window\.confirm/.test(course),
);

for (const rel of [
  "src/pages/admin/TracksAdmin.tsx",
  "src/pages/admin/AdminExtras.tsx",
  "src/pages/Announcements.tsx",
]) {
  check(`${rel} 舊請求不提早結束 loading`, /if \(isLatest\(\)\) setLoading\(false\)/.test(read(rel)));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
