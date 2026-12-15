// 標籤含名稱複查測試（2026-12-16 持續優化，WCAG 2.5.3 Label in Name）。
// 語音控制使用者唸畫面上看得到的文字標籤即可啟用元件：有可見文字的
// 互動元件，其 accessible name（aria-label 覆蓋時）須包含該可見文字。
// 與圖示按鈕 aria-label（無可見文字）、2.4.6 標題/標籤描述性、3.2.4
// 一致性辨識分工，本支只驗「可見文字 ⊆ accessible name」。
// 2026-12-16 盤點（全站 tsx 241 處 aria-label、3 處 aria-labelledby）：
// 多數清單動作已是「編輯公告：標題」式且含可見文字；真缺口 6 處靜態
// 文字不含於名稱（Attendance 取消旗標、AdminExtras 刪除此日期、
// Assignments 刪除繳交、TeachingAdmin 刪除繳交（管理員）、
// PublicProfilesAdmin 在隊中、OfficialSite 語言切換 EN）＋4 個無相鄰
// 可見標籤的 SelectTrigger 其唯一可見文字（目前選取值）不在名稱內
// （OJ 分類/難度、AdminAccounts 角色、Brainstorming 提案狀態），
// 皆改為可見文字在名稱開頭。Assignments GitHub 分支/Whiteboards
// 白板類型有相鄰 Label 且與 aria-label 相同，未改。卡片型按鈕
// （會議/討論串/白板）名稱含標題，可見的 meta（位與會者、項待辦、
// 管理員徽章、品牌副標）非標籤本身，列入下方具名排除；busy 暫態
// 文字（刪除中…等）名稱描述的是動作本身，亦排除。placeholder 為
// 提示非標籤（欄位皆另有 label/aria-label），不在 2.5.3 範圍。
// 新增可見文字與 aria-label 不一致會失敗。真語音控制實測不在範圍。
// 用：node scripts/test-label-in-name.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
function tsxFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(join(root, p)).isDirectory()) return tsxFiles(p);
    return n.endsWith(".tsx") ? [p] : [];
  });
}
const all = tsxFiles("src").map((f) => [f, read(f)]);
const byPath = Object.fromEntries(all);

// --- 本輪修正接線（可見文字在 accessible name 開頭） ---
const wiring = [
  ["src/pages/Attendance.tsx", '"取消旗標" : "標記異常"'],
  ["src/pages/admin/AdminExtras.tsx", "aria-label={`刪除此日期："],
  ["src/pages/Assignments.tsx", "aria-label={`刪除繳交：${name}`}"],
  ["src/pages/admin/TeachingAdmin.tsx", "aria-label={`刪除繳交（管理員）："],
  ["src/pages/admin/PublicProfilesAdmin.tsx",
    'aria-label={`${m.isActiveMember ? "在隊中" : "不在隊"}：${m.name} 在隊狀態，點按切換`}'],
  ["src/pages/public/OfficialSite.tsx",
    'aria-label={L(lang, "EN：Switch to English", "中文：切換為中文")}'],
  ["src/pages/oj/OjIndex.tsx", "，依題目分類篩選`}"],
  ["src/pages/oj/OjIndex.tsx", "，依題目難度篩選`}"],
  ["src/pages/AdminAccounts.tsx", "，調整角色：${u.name"],
  ["src/pages/Brainstorming.tsx",
    "aria-label={`${IDEA_STATUS_LABELS[idea.status]}，變更提案狀態：${idea.title}`}"],
];
for (const [f, needle] of wiring)
  check(`${f.split("/").pop()} 名稱含可見文字`, byPath[f].includes(needle), needle.slice(0, 40));

// 無相鄰可見標籤的 SelectTrigger：名稱須以目前選取值（唯一可見文字）開頭。
check("OJ 分類名稱以選取值開頭",
  byPath["src/pages/oj/OjIndex.tsx"].includes(
    'aria-label={`${category === "all" ? "全部分類" : OJ_CATEGORIES[category] ?? category}，依題目分類篩選`}'));
check("OJ 難度名稱以選取值開頭",
  byPath["src/pages/oj/OjIndex.tsx"].includes(
    'aria-label={`${difficulty === "all" ? "全部難度" : difficulty}，依題目難度篩選`}'));
check("AdminAccounts 角色名稱以選取值開頭",
  byPath["src/pages/AdminAccounts.tsx"].includes(
    'aria-label={`${u.role === "admin" ? "管理員" : u.role === "officer" ? "幹部" : "社員"}，調整角色：'));
// 有相鄰 Label 的 SelectTrigger：Label 文字須與 aria-label 相同（可見標籤在名稱內）。
check("Assignments 分支 Label 與 aria-label 相同",
  byPath["src/pages/Assignments.tsx"].includes("<Label>GitHub 分支</Label>")
  && byPath["src/pages/Assignments.tsx"].includes('aria-label="GitHub 分支"'));
check("Whiteboards 類型 Label 與 aria-label 相同",
  byPath["src/pages/Whiteboards.tsx"].includes("<Label>白板類型</Label>")
  && byPath["src/pages/Whiteboards.tsx"].includes('aria-label="白板類型"'));

// --- 動態掃描：Button/button/a/Link 有 aria-label 時，靜態可見文字須含於名稱 ---
// 具名排除：卡片 meta 與品牌副標（非標籤）、busy 暫態文字。
const EXCLUDED = new Set(["位與會者", "項待辦", "管理員"]);
const isBusy = (t) => /中…$/.test(t);

// 找標籤結尾的 >（尊重引號/模板/大括號深度）。
function tagEnd(s, i) {
  let depth = 0, quote = null, tpl = false;
  for (let j = i; j < s.length; j += 1) {
    const c = s[j];
    if (quote) { if (c === quote && s[j - 1] !== "\\") quote = null; }
    else if (tpl) {
      if (c === "`") tpl = false;
      else if (c === "$" && s[j + 1] === "{") {
        let d = 1; j += 2;
        while (j < s.length && d) { if (s[j] === "{") d += 1; else if (s[j] === "}") d -= 1; j += 1; }
        j -= 1;
      }
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "`") tpl = true;
    else if (c === "{") depth += 1;
    else if (c === "}") depth -= 1;
    else if (c === ">" && depth === 0) return j;
  }
  return -1;
}
// 取 aria-label 的值運算式（字面或 {...} 平衡內容）。
function ariaExpr(opening) {
  const i = opening.indexOf("aria-label=");
  if (i < 0) return null;
  const rest = opening.slice(i + "aria-label=".length);
  if (rest.startsWith('"')) return rest.slice(1, rest.indexOf('"', 1));
  if (!rest.startsWith("{")) return null;
  let depth = 0, quote = null, tpl = false;
  for (let j = 0; j < rest.length; j += 1) {
    const c = rest[j];
    if (quote) { if (c === quote && rest[j - 1] !== "\\") quote = null; }
    else if (tpl) { if (c === "`") tpl = false; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === "`") tpl = true;
    else if (c === "{") depth += 1;
    else if (c === "}") { depth -= 1; if (depth === 0) return rest.slice(1, j); }
  }
  return null;
}
// 名稱的靜態文字片段：所有引號字串＋模板字面靜態段。
function nameText(expr) {
  if (!/["'`]/.test(expr)) return expr; // aria-label="…" 字面值
  const parts = [];
  for (const m of expr.matchAll(/"([^"]*)"|'([^']*)'/g)) parts.push(m[1] ?? m[2]);
  for (const m of expr.matchAll(/`([^`]*)`/g))
    parts.push(m[1].replace(/\$\{[^}]*\}/g, " "));
  return parts.join(" ");
}
// 子內容的可見靜態文字：JSX 文字＋三元運算子分支字串（比較運算元不算）。
function visibleText(inner) {
  // 先移除子標籤（保留其間文字）。
  let text = "", i = 0;
  while (i < inner.length) {
    if (inner[i] === "<") { const e = tagEnd(inner, i); if (e < 0) break; text += " "; i = e + 1; }
    else { text += inner[i]; i += 1; }
  }
  const frags = [];
  // {expr} 以外是 JSX 文字；expr 內只取 ? / : 後的字串與模板靜態段。
  const exprs = [];
  let plain = "", depth = 0, cur = "";
  for (const c of text) {
    if (c === "{") { if (depth === 0) { plain += " "; cur = ""; } else cur += c; depth += 1; }
    else if (c === "}") { depth -= 1; if (depth === 0) exprs.push(cur); else cur += c; }
    else if (depth > 0) cur += c;
    else plain += c;
  }
  for (const part of plain.split(/\s{2,}|\n/)) {
    const t = part.replace(/\s+/g, " ").trim();
    if (t) frags.push(t);
  }
  for (const expr of exprs) {
    for (const m of expr.matchAll(/[?:]\s*"([^"]+)"|[?:]\s*`([^`]+)`/g)) {
      const v = (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, " ").trim();
      if (v) frags.push(v);
    }
  }
  return frags;
}

const mismatches = [];
let scanned = 0;
for (const [f, s] of all) {
  for (const m of s.matchAll(/<(Button|button|a|Link)\b/g)) {
    const tag = m[1];
    const e = tagEnd(s, m.index);
    if (e < 0) continue;
    const opening = s.slice(m.index, e + 1);
    if (!opening.includes("aria-label") || opening.trimEnd().endsWith("/>")) continue;
    // 找對應關閉標籤（同名巢狀計數）。
    let depth = 1, pos = e + 1, inner = null;
    const pat = new RegExp(`</?${tag}\\b`, "g");
    pat.lastIndex = pos;
    let mm;
    while ((mm = pat.exec(s))) {
      const ee = tagEnd(s, mm.index);
      if (ee < 0) break;
      if (s[mm.index + 1] === "/") { depth -= 1; if (depth === 0) { inner = s.slice(e + 1, mm.index); break; } }
      else if (!s.slice(mm.index, ee + 1).trimEnd().endsWith("/>")) depth += 1;
      pat.lastIndex = ee + 1;
    }
    if (inner === null || inner.length > 1500) continue;
    const expr = ariaExpr(opening);
    if (expr === null) continue;
    scanned += 1;
    const name = nameText(expr);
    for (let frag of visibleText(inner)) {
      frag = frag.replace(/[↑↓←→✓×·\d\s]/g, " ").replace(/\s+/g, " ").trim();
      if (!frag || EXCLUDED.has(frag) || isBusy(frag)) continue;
      if (!/[\u4e00-\u9fffA-Za-z]/.test(frag)) continue;
      if (!name.includes(frag))
        mismatches.push(`${f}:${s.slice(0, m.index).split("\n").length} 可見「${frag}」不在名稱「${name.trim().slice(0, 40)}」`);
    }
  }
}
check(`動態掃描 ${scanned} 個有 aria-label 的按鈕/連結，可見文字皆含於名稱`,
  mismatches.length === 0, mismatches.join(" | "));

// aria-labelledby 只用於區塊/面板（名稱來自標題文字本身），不得用於按鈕/連結
// 造成可見標籤與名稱脫節；新增此類用法須人工複查。
const labelledbyButtons = [];
for (const [f, s] of all)
  for (const m of s.matchAll(/<(Button|button|a|Link)\b[^>]*aria-labelledby/g))
    labelledbyButtons.push(f);
check("按鈕/連結無 aria-labelledby（名稱不與可見標籤脫節）",
  labelledbyButtons.length === 0, labelledbyButtons.join(", "));

console.log(`\ntest-label-in-name: ${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
