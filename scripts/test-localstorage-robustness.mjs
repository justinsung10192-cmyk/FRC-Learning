// localStorage 健壯性測試（2026-12-16 持續優化）。
// 用法：node scripts/test-localstorage-robustness.mjs
// 盤點結論：api.ts（token）、code-draft、AppSidebar、SiteContentAdmin、
// OfficialSite 的 localStorage 存取皆已 try/catch 守衛；未守衛四處——
// ProfileContext applyAuth/clearAuth/useEffect 的 profile 快取寫入/清除
// （無痕模式/空間不足時拋錯，會中斷登入、登出與掛載 effect；refresh 的
// setItem 在 API try 內，拋錯會被誤當 API 錯誤）、AiDebug save/clear
// （拋錯無提示、假裝已儲存）。另 loadAiConfig 未驗證欄位型別，本機資料
// 被手改成非字串時後續 .trim() 會拋錯。
// 已修：ProfileContext 統一走 storeProfileCache 守衛 helper；AiDebug
// save 失敗明講並保留輸入、clear 守衛、loadAiConfig 型別守衛。
// 本測試動態掃描全站 src：每個 localStorage 方法呼叫都必須落在 try
// 區塊內（新增未守衛呼叫會失敗），並檢查上述修正點。
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const root = new URL("../src", import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
  }
})(root);

// 去除註解與字串內容（保留長度與換行），避免字串/註解內的
// localStorage 提及與大括號干擾掃描。範本字串整段視為字串
// （${} 內的呼叫不在本掃描範圍，現況無此寫法）。
function stripNoise(src) {
  const out = src.split("");
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1] || "";
    if (c === "/" && n === "/") {
      while (i < src.length && src[i] !== "\n") { out[i] = " "; i += 1; }
    } else if (c === "/" && n === "*") {
      out[i] = " "; out[i + 1] = " "; i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] !== "\n") out[i] = " ";
        i += 1;
      }
      if (i < src.length) { out[i] = " "; out[i + 1] = " "; i += 2; }
    } else if (c === "'" || c === '"' || c === "`") {
      const q = c;
      out[i] = " "; i += 1;
      while (i < src.length && src[i] !== q) {
        if (src[i] === "\\") {
          out[i] = " ";
          if (src[i + 1] && src[i + 1] !== "\n") out[i + 1] = " ";
          i += 2;
        } else {
          if (src[i] !== "\n") out[i] = " ";
          i += 1;
        }
      }
      if (i < src.length) { out[i] = " "; i += 1; }
    } else {
      i += 1;
    }
  }
  return out.join("");
}

// 找出所有 try { ... } 區塊的 [起, 迄] 索引範圍（大括號配對）。
function tryRanges(clean) {
  const ranges = [];
  for (const m of clean.matchAll(/\btry\s*\{/g)) {
    const open = m.index + m[0].length - 1;
    let depth = 0;
    for (let i = open; i < clean.length; i += 1) {
      if (clean[i] === "{") depth += 1;
      else if (clean[i] === "}") {
        depth -= 1;
        if (depth === 0) { ranges.push([open, i]); break; }
      }
    }
  }
  return ranges;
}

console.log("\n== 全站動態掃描：localStorage 呼叫皆在 try 內 ==");
const unguarded = [];
let callCount = 0;
for (const f of files) {
  const clean = stripNoise(readFileSync(f, "utf8"));
  const ranges = tryRanges(clean);
  for (const m of clean.matchAll(/\blocalStorage\.(?:getItem|setItem|removeItem)\s*\(/g)) {
    callCount += 1;
    if (!ranges.some(([a, b]) => m.index > a && m.index < b)) {
      const line = clean.slice(0, m.index).split("\n").length;
      unguarded.push(`${f.slice(root.length + 1)}:${line}`);
    }
  }
}
check("掃描涵蓋全站 ts/tsx 且有 localStorage 呼叫", files.length > 50 && callCount > 0,
  `${files.length} 檔、${callCount} 處呼叫`);
check("無未守衛 localStorage 呼叫", unguarded.length === 0, unguarded.join(", "));

console.log("\n== 本輪修正點 ==");
const profile = read("src/context/ProfileContext.tsx");
check("ProfileContext 快取走 storeProfileCache 守衛 helper",
  /function storeProfileCache\(profile: Profile \| null\) \{\s*try \{/.test(profile));
check("ProfileContext applyAuth/clearAuth/refresh/effect 皆用 helper（4 處）",
  (profile.match(/storeProfileCache\(/g) || []).length === 5); // 定義 1 + 呼叫 4
check("ProfileContext 無裸 localStorage 寫入（僅 helper 內）",
  (profile.match(/localStorage\.(?:setItem|removeItem)/g) || []).length === 2);

const ai = read("src/pages/AiDebug.tsx");
check("AiDebug save 失敗明講並保留輸入",
  ai.includes("儲存失敗：瀏覽器拒絕本機儲存") && ai.includes("輸入內容還保留著"));
check("AiDebug loadAiConfig 欄位型別守衛",
  ai.includes('typeof parsed.endpoint === "string"') &&
  ai.includes('typeof parsed.key === "string"') &&
  ai.includes('typeof parsed.model === "string"'));
check("AiDebug 外部連結附 NewWindowHint",
  ai.includes("前往官方申請頁<NewWindowHint />"));
check("AiDebug 套用設定藍底按鈕焦點環有 ring-offset-2",
  /bg-blue-600[^"]*ring-offset-2/.test(ai) &&
  (ai.match(/bg-blue-600/g) || []).length ===
    (ai.match(/bg-blue-600[^"]*ring-offset-2/g) || []).length);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
