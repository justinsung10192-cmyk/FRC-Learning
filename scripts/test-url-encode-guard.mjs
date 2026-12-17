// 外連 URL 參數編碼守衛測試（2026-12-17 持續優化，夜間本機輪）。
// 用法：node scripts/test-url-encode-guard.mjs
// 問題：GitHub 分支名可含 #（git 允許）、檔案路徑可含空白/中文，
// githubFileUrl 與作業繳交的 tree 連結未編碼直接拼 URL，# 後段被
// 當 fragment 截斷、空白使連結失效；Drive 檔案 ID 亦未編碼拼入
// thumbnail/preview/download 連結，舊資料含特殊字元即壞連結。
// 修法：owner/repo 與 Drive ID 用 encodeURIComponent；分支/路徑
// 逐段編碼（encodedPath，保留斜線）。
import { readFileSync } from "node:fs";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(root + p, "utf8");

const gh = read("src/lib/github.ts");
check("githubFileUrl 逐段編碼分支與路徑", gh.includes("blob/${encodedPath(branch)}/${encodedPath(path)}"));
check("encodedPath 已 export 供共用", gh.includes("export function encodedPath"));
check("GitHub API owner/repo 已編碼", !gh.includes("/repos/${parsed.owner}/${parsed.repo}/"));

const asg = read("src/pages/Assignments.tsx");
check("作業舊 Drive 連結 ID 已編碼（legacyImageLink）",
  asg.includes("/file/d/${encodeURIComponent(value)}/view"));
check("ServerFileImage 舊 Drive 縮圖/連結 ID 已編碼", (() => { const s = read("src/components/server-file-link.tsx"); return s.includes("thumbnail?id=${encodeURIComponent(fileRef)}") && s.includes("/file/d/${encodeURIComponent(fileRef)}/view"); })());
check("作業 GitHub tree 連結逐段編碼",
  asg.includes("github.com/${encodedPath(githubRepo)}/tree/${encodedPath(submitForm.branch)}"));

const courses = read("src/pages/Courses.tsx");
check("教材檔案網址由後端簽發、刪除 ID 已編碼", !courses.includes("drive.google.com") && courses.includes("/api/files/${encodeURIComponent(uploadedFile.id)}"));

// 行為案例：與 encodedPath 相同規則
const encodedPath = (path) => path.split("/").map(encodeURIComponent).join("/");
check("分支含 # 編碼不截斷", encodedPath("fix#1") === "fix%231");
check("分支斜線保留", encodedPath("feature/intake") === "feature/intake");
check("路徑空白與中文編碼", encodedPath("src/我的 程式.java") === "src/%E6%88%91%E7%9A%84%20%E7%A8%8B%E5%BC%8F.java");
check("一般分支不變", encodedPath("main") === "main");
check("Drive ID 一般字元不變", encodeURIComponent("1AbC-_xYz") === "1AbC-_xYz");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
