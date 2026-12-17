// 表單錯誤訊息 aria-describedby 全站一致性盤點測試（2026-12-15 持續優化）。
// 原則：欄位級錯誤以 aria-invalid+aria-describedby 關聯對應欄位、錯誤容器
// role="alert"（即時提示與 toast 不重複朗讀者除外）；格式/必填 hint 以
// describedby 關聯；判定不出欄位的全域錯誤只靠 role="alert"，不硬掛欄位。
// 既有完成部分（Account/AttendanceReport/AdminExtras/PublicProfileEditor/
// SignoffForm/AdminAccounts 重設密碼/PublicProfilesAdmin）由
// test-form-error-fields 與 test-motion-form-a11y 涵蓋，本檔只鎖本輪缺口
// 與全站一致性不變式。用法：node scripts/test-form-error-describedby.mjs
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
const allSrc = tsxFiles("src").map((f) => [f, read(f)]);

console.log("\n== 全站一致性不變式 ==");
// 條件式 inline 錯誤 <p>（{xxxError && <p ...> / {error && <p ...>）皆須 role="alert"，
// 唯一例外：AdminAccounts 重設密碼即時字數提示（逐字朗讀噪音，已由 describedby 關聯）。
const bareErrors = [];
for (const [f, src] of allSrc) {
  for (const m of src.matchAll(/\{(?:\w*[Ee]rror) && <p\b[^>]*>/g)) {
    if (!m[0].includes('role="alert"')) bareErrors.push(`${f}: ${m[0]}`);
  }
}
check("條件式 inline 錯誤 <p> 全數 role=\"alert\"", bareErrors.length === 0, bareErrors.join(" | "));
// aria-describedby 引用的靜態 id 在同一檔案須有對應 id= 定義（動態 useId 模板除外）。
const dangling = [];
for (const [f, src] of allSrc) {
  for (const m of src.matchAll(/aria-describedby="([\w-]+)"/g)) {
    if (!src.includes(`id="${m[1]}"`)) dangling.push(`${f}#${m[1]}`);
  }
}
check("靜態 aria-describedby 皆有同檔 id 定義", dangling.length === 0, dangling.join(","));
// 錯誤容器 id 命名慣例：*-error 且與 role="alert" 同現（即時提示 reset-password-error 除外）。
const errIds = allSrc.flatMap(([, s]) => [...s.matchAll(/<p id="([\w-]*error)"([^>]*)>/g)]);
check("靜態錯誤容器 id 皆 *-error 且 role=\"alert\"（reset 即時提示除外）",
  errIds.length > 0 && errIds.every((m) => m[1] === "reset-password-error" || m[2].includes('role="alert"')),
  errIds.map((m) => m[1]).join(","));

console.log("\n== Assignments：分支錯誤/hint、repo hint、預覽錯誤 ==");
const asg = read("src/pages/Assignments.tsx");
check("GitHub 分支 Select 以 describedby 關聯錯誤或 hint（載入失敗非使用者填錯，不掛 aria-invalid）",
  asg.includes('aria-describedby={branchesError ? "submission-branch-error" : "submission-branch-hint"}')
  && asg.includes('<p id="submission-branch-error" role="alert"')
  && asg.includes('<p id="submission-branch-hint"'));
check("追蹤儲存庫欄位以 describedby 關聯格式 hint",
  asg.includes('aria-describedby="repo-hint"') && asg.includes('<p id="repo-hint"'));
check("預覽/檔案載入錯誤 role=\"alert\"",
  asg.includes('<p role="alert" className="p-3 text-sm text-destructive">{previewError}</p>')
  && asg.includes('<p role="alert" className="text-sm text-destructive">{fileError}</p>'));
check("Assignments 驗證文案未動",
  asg.includes('toast.error("請選擇 GitHub 分支")')
  && asg.includes('toast.error("格式錯誤，請使用「擁有者/儲存庫」格式")'));

console.log("\n== PublicProfileEditor：入學年份 hint 與錯誤同時關聯 ==");
const prof = read("src/components/PublicProfileEditor.tsx");
check("入學年份 hint 有 useId id 且欄位 describedby 含 hint",
  prof.includes('id={`${uid}-enrollment-year-hint`}')
  && prof.includes('${uid}-enrollment-year-hint`'));
check("出錯時 describedby 同時含錯誤 id 與 hint id、aria-invalid 保留",
  prof.includes('`${enrollmentErrorProps["aria-describedby"]} ${uid}-enrollment-year-hint`')
  && prof.includes('aria-invalid={enrollmentErrorProps["aria-invalid"]}'));
check("PublicProfileEditor 驗證文案未動",
  prof.includes('setError("入學年份請填 2015–2035 的整數年份，或留空。")'));

console.log("\n== AdminAccounts：金鑰/授權代碼格式提示關聯 ==");
const adm = read("src/pages/AdminAccounts.tsx");
check("自訂金鑰格式以 aria-description 關聯（與 placeholder 同文案）",
  adm.includes('aria-description="10–64 個字，不能含空白"')
  && adm.includes('placeholder="自訂金鑰（10–64 個字，不能含空白）"'));
check("授權代碼欄位以 describedby 關聯含至少 12 字說明的 CardDescription",
  adm.includes('<CardDescription id="admin-code-hint">')
  && adm.includes('aria-describedby="admin-code-hint"'));
check("AdminAccounts 驗證文案未動",
  adm.includes('toast.error("金鑰至少需要 10 個字")')
  && adm.includes('toast.error("授權代碼至少需要 12 個字")'));

console.log("\n== 其餘 inline 錯誤/成功訊息 role 一致性 ==");
const lesson = read("src/pages/learn/LessonPage.tsx");
check("LessonPage 判題 submitError role=\"alert\"（與同檔其他錯誤一致）",
  lesson.includes('{submitError && <p role="alert" className="mt-2 text-sm text-red-600">{submitError}</p>}'));
const cert = read("src/components/certificate-card.tsx");
check("證書卡三處 error role=\"alert\"、三處 notice role=\"status\"（含分享控制）",
  (cert.match(/\{error && <p role="alert"/g) || []).length === 3
  && (cert.match(/\{notice && <p role="status"/g) || []).length === 3);
const judge = read("src/components/judge-help.tsx");
check("參考解載入 error role=\"alert\"",
  judge.includes('{error && <p role="alert" className="mt-2 text-red-600">{error}</p>}'));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
