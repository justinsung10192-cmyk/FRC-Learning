// 表單 autocomplete / input type / inputMode 盤點測試（2026-12-15 持續優化）。
// 原則：登入密碼 current-password、註冊/改密碼/重設 new-password（密碼管理器正確區分）；
// 加入金鑰/自訂金鑰/AI 金鑰不是一次性驗證碼，一律 autoComplete="off"，不得標 one-time-code，
// 也不得讓瀏覽器把 AI 金鑰當站台密碼儲存；搜尋欄 type="search"+off；
// 數字欄 inputMode numeric/decimal；網址欄 type="url"（可填 #錨點的 href 欄只給 inputMode="url"，
// 不用 type="url" 以免瀏覽器驗證擋下錨點）。
// 用法：node scripts/test-form-autocomplete.mjs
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
// 取出含 needle 的 JSX 標籤全文（往前往後找 <Input/<input 與結尾 >）
// 掃描 JSX 標籤：大括號深度歸零後的 > 才是標籤結尾（避開 onChange 的 =>）
function scanTag(src, start) {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") depth--;
    else if (src[i] === ">" && depth === 0) return src.slice(start, i + 1);
  }
  return src.slice(start);
}
function allInputTags(src) {
  const tags = [];
  for (const m of src.matchAll(/<(?:PasswordInput|Input|input)\b/g)) tags.push(scanTag(src, m.index));
  return tags;
}
function tagWith(src, needle) {
  return allInputTags(src).find((t) => t.includes(needle)) ?? "";
}

console.log("\n== 登入/註冊/改密碼（既有正確標記不得回退）==");
const account = read("src/pages/Account.tsx");
check("註冊姓名 autoComplete=name", tagWith(account, 'id="account-name"').includes('autoComplete="name"'));
check("email type=email + autoComplete=email",
  tagWith(account, 'id="account-email"').includes('type="email"') && tagWith(account, 'id="account-email"').includes('autoComplete="email"'));
check("登入/註冊密碼依模式 current/new-password",
  account.includes('autoComplete={mode === "login" ? "current-password" : "new-password"}'));
check("註冊確認密碼 new-password", tagWith(account, 'id="account-password2"').includes('autoComplete="new-password"'));
check("改密碼：目前密碼 current-password", tagWith(account, 'id="account-current-password"').includes('autoComplete="current-password"'));
check("改密碼：新密碼與確認皆 new-password",
  tagWith(account, 'id="account-new-password"').includes('autoComplete="new-password"') &&
  tagWith(account, 'id="account-new-password2"').includes('autoComplete="new-password"'));
check("加入金鑰 autoComplete=off（非一次性驗證碼）",
  tagWith(account, 'id="account-team-key"').includes('autoComplete="off"'));

console.log("\n== 個人資料 ==");
check("個人資料姓名 autoComplete=name", tagWith(account, 'id="account-display-name"').includes('autoComplete="name"'));
check("學號 autoComplete=off", tagWith(account, 'id="account-student-id"').includes('autoComplete="off"'));
check("頭像網址 type=url + autoComplete=photo",
  tagWith(account, 'id="account-avatar-url"').includes('type="url"') && tagWith(account, 'id="account-avatar-url"').includes('autoComplete="photo"'));
const profile = read("src/components/PublicProfileEditor.tsx");
check("公開資料顯示名稱 autoComplete=name", tagWith(profile, "-display-name").includes('autoComplete="name"'));
check("幹部職稱 autoComplete=organization-title", tagWith(profile, "-officer-title").includes('autoComplete="organization-title"'));
check("社群連結 type=url + autoComplete=off",
  tagWith(profile, "value={s.url}").includes('type="url"') && tagWith(profile, "value={s.url}").includes('autoComplete="off"'));
check("入學年份 type=number + inputMode=numeric",
  tagWith(profile, "-enrollment-year").includes('type="number"') && tagWith(profile, "-enrollment-year").includes('inputMode="numeric"'));

console.log("\n== 金鑰欄位（不得被瀏覽器當密碼儲存）==");
const siteAdmin = read("src/pages/admin/SiteContentAdmin.tsx");
check("CMS AI 金鑰預設 type=password（可切換顯示）+ autoComplete=off",
  (tagWith(siteAdmin, "value={aiKey}").includes('type="password"') ||
    tagWith(siteAdmin, "value={aiKey}").includes('showAiKey ? "text" : "password"')) &&
  tagWith(siteAdmin, "value={aiKey}").includes('autoComplete="off"'));
check("CMS AI 自訂端點 type=url + autoComplete=off",
  tagWith(siteAdmin, "value={aiBaseUrl}").includes('type="url"') && tagWith(siteAdmin, "value={aiBaseUrl}").includes('autoComplete="off"'));
check("CMS AI 模型 autoComplete=off", tagWith(siteAdmin, "value={aiModel}").includes('autoComplete="off"'));
const aiDebug = read("src/pages/AiDebug.tsx");
check("AI 除錯 Key autoComplete=off", tagWith(aiDebug, "value={keyInput}").includes('autoComplete="off"'));
check("AI 除錯端點 type=url + autoComplete=off",
  tagWith(aiDebug, "value={endpoint}").includes('type="url"') && tagWith(aiDebug, "value={endpoint}").includes('autoComplete="off"'));
check("AI 除錯模型 autoComplete=off", tagWith(aiDebug, "value={model}").includes('autoComplete="off"'));
const adminAccounts = read("src/pages/AdminAccounts.tsx");
check("自訂加入金鑰 autoComplete=off", tagWith(adminAccounts, 'aria-label="自訂加入金鑰"').includes('autoComplete="off"'));
check("新管理員授權代碼 new-password", tagWith(adminAccounts, 'aria-label="新的管理員授權代碼"').includes('autoComplete="new-password"'));
check("重設密碼 new-password", tagWith(adminAccounts, 'id="reset-password"').includes('autoComplete="new-password"'));
check("右上角授權代碼 autoComplete=off", tagWith(read("src/components/layout/AppHeader.tsx"), 'id="admin-code"').includes('autoComplete="off"'));

console.log("\n== 搜尋欄 ==");
for (const [file, needle, label] of [
  ["src/components/page-header.tsx", "value={value}", "共用搜尋欄"],
  ["src/pages/learn/LearnIndex.tsx", "value={query}", "三主線搜尋"],
  ["src/pages/learn/TrackIndex.tsx", "value={query}", "主線內搜尋"],
]) {
  const tag = tagWith(read(file), needle);
  check(`${label} type=search + autoComplete=off`, tag.includes('type="search"') && tag.includes('autoComplete="off"'));
}
check("CMS 全域搜尋 type=search + autoComplete=off",
  tagWith(siteAdmin, "value={searchQ}").includes('type="search"') && tagWith(siteAdmin, "value={searchQ}").includes('autoComplete="off"'));
check("CMS 文字欄位搜尋 type=search + autoComplete=off",
  tagWith(siteAdmin, "value={textSearch}").includes('type="search"') && tagWith(siteAdmin, "value={textSearch}").includes('autoComplete="off"'));

console.log("\n== 數字 / 網址欄 ==");
check("課程長度 inputMode=numeric", tagWith(read("src/pages/Courses.tsx"), 'id="course-duration"').includes('inputMode="numeric"'));
check("CMS 統計數字 inputMode=numeric", tagWith(siteAdmin, "value={s.value}").includes('inputMode="numeric"'));
const teaching = read("src/pages/admin/TeachingAdmin.tsx");
check("批改分數 inputMode=decimal", tagWith(teaching, "value={g.score}").includes('inputMode="decimal"'));
check("飛輪/齒輪比 inputMode=decimal、RPM numeric",
  tagWith(teaching, "value={wheel}").includes('inputMode="decimal"') &&
  tagWith(teaching, "value={gear}").includes('inputMode="decimal"') &&
  tagWith(teaching, "value={maxRpm}").includes('inputMode="numeric"'));
check("CMS 聯絡方式 email/url 依欄位切換 + autoComplete=off",
  tagWith(siteAdmin, "value={content.contact[k]}").includes('k === "email" ? "email" : "url"') &&
  tagWith(siteAdmin, "value={content.contact[k]}").includes('autoComplete="off"'));
const hrefTags = ["value={b.href}", "value={n.href}", "value={item.href}", "value={m.url}"];
check("CMS href/媒體連結 inputMode=url + autoComplete=off（不用 type=url 擋 #錨點）",
  hrefTags.every((n) => { const t = tagWith(siteAdmin, n); return t.includes('inputMode="url"') && t.includes('autoComplete="off"'); }));

console.log("\n== 全站一致性 ==");
const all = tsxFiles("src").map((f) => [f, read(f)]);
check("全站無 one-time-code 誤標", all.every(([, s]) => !s.includes("one-time-code")));
const passwordTags = all.flatMap(([f, s]) =>
  allInputTags(s).filter((t) => t.includes('type="password"') || t.startsWith("<PasswordInput")).map((t) => [f, t]));
check("所有密碼欄位（type=password/PasswordInput）皆有 autoComplete", passwordTags.every(([, t]) => t.includes("autoComplete")),
  `${passwordTags.length} 個密碼欄`);
const numberTags = all.flatMap(([f, s]) =>
  allInputTags(s).filter((t) => t.includes('type="number"')).map((t) => [f, t]));
check("所有 type=number 欄位皆有 inputMode", numberTags.every(([, t]) => t.includes("inputMode")),
  `${numberTags.length} 個數字欄`);
const searchTags = all.flatMap(([f, s]) =>
  allInputTags(s).filter((t) => t.includes('type="search"')).map((t) => [f, t]));
check("所有 type=search 欄位皆 autoComplete=off", searchTags.every(([, t]) => t.includes('autoComplete="off"')),
  `${searchTags.length} 個搜尋欄`);

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
