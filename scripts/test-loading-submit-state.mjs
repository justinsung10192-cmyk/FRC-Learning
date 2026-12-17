// 文字型載入提示＋表單送出中狀態一致性測試（2026-12-15 持續優化）。
// 用法：node scripts/test-loading-submit-state.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("../", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");
function walk(dir, out = []) {
  for (const n of readdirSync(join(root, dir))) {
    const rel = `${dir}/${n}`;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out);
    else if (rel.endsWith(".tsx")) out.push(rel);
  }
  return out;
}
const files = walk("src");
const all = files.map((f) => [f, read(f)]);

console.log("\n== 表單送出按鈕 disabled＋aria-busy ==");
let submitTotal = 0;
const submitBad = [];
for (const [f, s] of all) {
  for (const m of s.matchAll(/<(?:Button|button)\b[^>]*type="submit"[^>]*>/gs)) {
    submitTotal += 1;
    if (!m[0].includes("disabled=") || !/aria-busy=\{[A-Za-z_$]/.test(m[0])) submitBad.push(f);
  }
}
check(`全站 type=submit 共 ${submitTotal} 顆皆 disabled＋aria-busy`, submitTotal === 20 && submitBad.length === 0, submitBad.join(","));

console.log("\n== 防重複送出守衛（Enter 連按不重送）==");
const guards = [
  ["src/components/PublicProfileEditor.tsx", "if (busy) return;"],
  ["src/pages/Account.tsx", "if (busy) return;"],
  ["src/pages/Account.tsx", "if (!profile || savingMember) return;"],
  ["src/pages/Account.tsx", "if (savingName) return;"],
  ["src/pages/Account.tsx", "if (savingPassword) return;"],
  ["src/pages/Attendance.tsx", "if (!profile || checkInBusy) return;"],
  ["src/pages/Attendance.tsx", "if (!profile || !proxyForm.memberId || proxyBusy) return;"],
  ["src/pages/Meetings.tsx", "if (!profile || saving) return;"],
  ["src/pages/Courses.tsx", "if (!profile || saving) return;"],
  ["src/pages/Whiteboards.tsx", "if (!profile || busy) return;"],
  ["src/pages/Brainstorming.tsx", "if (!profile || saving) return;"],
  ["src/pages/Brainstorming.tsx", "if (!profile || threadSaving) return;"],
  ["src/pages/Assignments.tsx", "if (!profile || saving) return;"],
  ["src/pages/Assignments.tsx", "if (!profile || !submitting || submitBusy) return;"],
  ["src/pages/AdminAccounts.tsx", "if (teamKeyBusy) return;"],
  ["src/pages/AdminAccounts.tsx", "if (adminCodeBusy) return;"],
  ["src/pages/AdminAccounts.tsx", "if (!title.trim() || sending) return;"],
  ["src/pages/AdminAccounts.tsx", "if (!resetTarget || resetBusy) return;"],
  ["src/pages/Announcements.tsx", "if (saving) return;"],
  ["src/components/layout/AppHeader.tsx", "if (!trimmed || !profile || codeBusy) return;"],
  ["src/pages/learn/LearnAssignments.tsx", "if (submittingId) return;"],
  ["src/pages/learn/LearnAssignments.tsx", "if (creating) return;"],
  ["src/pages/learn/LearnAssignments.tsx", "disabled={submittingId !== null} aria-busy={submittingId === a.id}"],
  ["src/pages/learn/LearnAssignments.tsx", "disabled={creating} aria-busy={creating}"],
  // 幹部後台（2026-12-16 缺口 A/B）：公開資料管理三操作守衛＋錯誤提示、簽核個別/批次互斥
  ["src/pages/admin/PublicProfilesAdmin.tsx", "if (busyKey) return;"],
  ["src/pages/admin/PublicProfilesAdmin.tsx", "disabled={busyKey !== null} aria-busy={busyKey === `mentor:${m.id}`}"],
  ["src/pages/admin/PublicProfilesAdmin.tsx", "disabled={busyKey !== null} aria-busy={busyKey === `year:${m.profileId}`}"],
  ["src/pages/admin/PublicProfilesAdmin.tsx", "disabled={busyKey !== null} aria-busy={busyKey === `takedown:${m.profileId}`}"],
  ["src/pages/admin/PublicProfilesAdmin.tsx", 'toast.error(err instanceof Error ? err.message : "刪除失敗，請稍後再試")'],
  ["src/pages/admin/PublicProfilesAdmin.tsx", 'toast.error(err instanceof Error ? err.message : "下架失敗，請稍後再試")'],
  ["src/pages/admin/TracksAdmin.tsx", "if (busyId || batchBusy) return;"],
  ["src/pages/admin/TracksAdmin.tsx", "if (batchBusy || busyId || selected.size === 0) return;"],
  ["src/pages/admin/TracksAdmin.tsx", "disabled={busyId !== null || batchBusy} aria-busy={busyId === submission.id}"],
  ["src/pages/admin/TracksAdmin.tsx", "disabled={batchBusy || busyId !== null} aria-busy={batchBusy}"],
];
for (const [f, needle] of guards) check(`${f} 守衛 ${needle}`, read(f).includes(needle));

console.log("\n== 文字型載入提示 role=status＋aria-busy ==");
const loadingSites = [
  ["src/components/certificate-card.tsx", 'role="status" aria-busy="true" className="text-sm text-muted-foreground">證書狀態載入中…', 2],
  ["src/pages/learn/LearnIndex.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">進度載入中…', 1],
  ["src/pages/learn/TrackIndex.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">進度載入中…', 1],
  ["src/pages/learn/TrackLessonPage.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">進度載入中…', 1],
  ["src/pages/learn/LessonPage.tsx", 'aria-busy="true" className="mt-2 text-sm text-muted-foreground">判題題目載入中…', 1],
  ["src/pages/admin/TeachingAdmin.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">管理資料載入中…', 1],
  ["src/pages/admin/TeachingAdmin.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">載入中…', 1],
  ["src/pages/admin/TeachingAdmin.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">明細載入中…', 1],
  ["src/pages/admin/PublicProfilesAdmin.tsx", 'role="status" aria-busy="true" className="p-6 text-muted-foreground">載入中…', 1],
  ["src/pages/admin/SiteContentAdmin.tsx", 'fallback={<p role="status" aria-busy="true" className="p-6 text-sm">預覽載入中…', 2],
  ["src/pages/Account.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">確認登入狀態中…', 1],
  ["src/pages/Account.tsx", 'aria-busy="true" className="text-sm text-muted-foreground">載入中…', 1],
  ["src/pages/Assignments.tsx", 'role="status" aria-busy="true" className="flex items-center justify-center gap-2 p-6', 2],
  ["src/App.tsx", 'role="status" aria-live="polite" aria-busy="true"', 1],
  ["src/components/ProtectedRoute.tsx", 'role="status" aria-busy="true"', 1],
];
for (const [f, needle, n] of loadingSites) {
  const got = read(f).split(needle).length - 1;
  check(`${f} 載入提示 ×${n}`, got === n, `實際 ${got}`);
}
// 裸文字載入 <p> 不得再出現（LoadingState/容器內文案除外，其標籤非 <p className=…>載入中）
const bare = [];
for (const [f, s] of all) {
  for (const m of s.matchAll(/<p className="[^"]*">[^<]*載入中…<\/p>/g)) { if (m[0].includes("頁面載入中")) continue; bare.push(`${f}: ${m[0].slice(0, 60)}`); }
}
check("無裸 <p>載入中…</p>（皆有 role/aria-busy）", bare.length === 0, bare.join(" | "));

console.log("\n== 骨架/Spinner 容器 ==");
const containers = [
  ["src/pages/Index.tsx", 'aria-label={loading ? "統計載入中" : undefined}'],
  ["src/pages/Attendance.tsx", 'aria-label="簽到紀錄載入中"'],
  ["src/pages/Whiteboards.tsx", 'aria-label="白板清單載入中"'],
  ["src/pages/Brainstorming.tsx", 'aria-label="提案清單載入中"'],
  ["src/pages/Brainstorming.tsx", 'aria-label="討論串清單載入中"'],
  ["src/pages/admin/TracksAdmin.tsx", 'role="status" aria-busy="true" className="space-y-3" aria-label="簽核清單載入中"'],
  ["src/pages/AttendanceReport.tsx", 'role="status" aria-busy="true" className="space-y-3" aria-label="出席率報表載入中"'],
  ["src/pages/AdminAccounts.tsx", 'aria-label="帳號資料載入中"'],
  ["src/pages/AdminAccounts.tsx", 'aria-label="成員清單載入中"'],
  ["src/pages/AdminAccounts.tsx", 'aria-busy={!teamKey || undefined}'],
  ["src/components/judge-help.tsx", "aria-busy={loading}"],
  ["src/components/upload-progress.tsx", "aria-busy={busy}"],
  ["src/components/notification-bell.tsx", "aria-busy={busy}"],
];
for (const [f, needle] of containers) check(`${f} ${needle.slice(0, 48)}`, read(f).includes(needle));

console.log("\n== 圖片 loading 策略評估（不硬改）==");
const official = read("src/pages/public/OfficialSite.tsx");
check("官網首屏 logo 不 lazy（eager 預設）、有固定尺寸",
  /cms\.logoData[\s\S]{0,200}width=\{40\} height=\{40\}/.test(official)
  && !/cms\.logoData[\s\S]{0,200}loading="lazy"/.test(official));
check("官網非首屏圖 lazy", (official.match(/loading="lazy"/g) || []).length >= 5);
// 2026-12-16 修訂：使用者主動開啟的圖片預覽可用 fetchPriority=high
// （Assignments 兩處、Courses 課程預覽對話框一處），
// 官網首屏仍不得硬加（首屏無真圖、logo 為 CMS 資料）。
// 2026-12-17：校內伺服器圖片元件 ServerFileImage 亦同，僅 eager（放大檢視）
// 時 high、預設 lazy；逐處驗閘門，不得無條件 high。
const serverFileLink = read("src/components/server-file-link.tsx");
check("fetchPriority 僅限圖片預覽、官網首屏無硬加",
  !official.includes("fetchPriority")
  && serverFileLink.includes('...(eager ? { fetchPriority: "high" as const } : {})')
  && serverFileLink.includes('loading={eager ? "eager" : "lazy"}')
  && all.filter(([, s]) => s.includes("fetchPriority")).every(([f]) =>
    f.endsWith("Assignments.tsx") || f.endsWith("Courses.tsx") || f.endsWith("server-file-link.tsx")));

console.log("\n== 文案/驗證未動（抽查）==");
check("登入驗證文案不變", read("src/pages/Account.tsx").includes('throw new Error("請輸入姓名")'));
check("金鑰驗證不變", read("src/pages/AdminAccounts.tsx").includes('toast.error("金鑰至少需要 10 個字")'));
check("載入文案不變", read("src/pages/learn/LearnIndex.tsx").includes("進度載入中…")
  && read("src/pages/admin/TeachingAdmin.tsx").includes("管理資料載入中…"));

console.log("\n== 2026-12-16 17:03 提案狀態/幹部回饋防重複 ==");
check("Brainstorming changeStatus busy 守衛", read("src/pages/Brainstorming.tsx").includes("if (statusBusyId) return;"));
check("Brainstorming 狀態下拉 disabled+aria-busy+更新中文案", read("src/pages/Brainstorming.tsx").includes("disabled={statusBusyId !== null}") && read("src/pages/Brainstorming.tsx").includes("（更新中…）"));
check("Assignments saveFeedback busy 守衛", read("src/pages/Assignments.tsx").includes("if (feedbackBusyIds.includes(submission.id)) return;"));
check("Assignments 回饋欄 disabled+aria-busy", read("src/pages/Assignments.tsx").includes("disabled={feedbackBusyIds.includes(s.id)}") && read("src/pages/Assignments.tsx").includes("aria-busy={feedbackBusyIds.includes(s.id)}"));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
