// 圖片 CLS 防護＋課程錯誤 role=alert＋屆次 inline 錯誤測試（2026-12-15 持續優化）。
// 用法：node scripts/test-image-cls-alerts.mjs
import { readFileSync } from "node:fs";
import { enrollmentYearError } from "../src/lib/form-errors.ts";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== 入學年份驗證（文案與原 toast 相同）==");
const MSG = "入學年份請填 2015–2035 的整數年份，或留空清除";
check("留空合法（清除屆次）", enrollmentYearError("") === null);
check("空白合法", enrollmentYearError("  ") === null);
check("下限 2015 合法", enrollmentYearError("2015") === null);
check("上限 2035 合法", enrollmentYearError("2035") === null);
check("2024 合法", enrollmentYearError("2024") === null);
check("2014 不合法", enrollmentYearError("2014") === MSG);
check("2036 不合法", enrollmentYearError("2036") === MSG);
check("小數不合法", enrollmentYearError("2024.5") === MSG);
check("非數字不合法", enrollmentYearError("abc") === MSG);

console.log("\n== PublicProfilesAdmin 屆次 inline 錯誤 ==");
const admin = read("src/pages/admin/PublicProfilesAdmin.tsx");
check("逐列欄位 id", admin.includes("id={`enrollment-year-${m.profileId}`}"));
check("aria-invalid 依錯誤切換", admin.includes("aria-invalid={yearErrors[m.profileId] ? true : undefined}"));
check("aria-describedby 指向逐列錯誤", admin.includes("`enrollment-year-error-${m.profileId}`"));
check("錯誤 role=alert", /id=\{`enrollment-year-error-\$\{m\.profileId\}`\} role="alert"/.test(admin));
check("驗證錯誤不再 toast", !admin.includes('toast.error("入學年份請填'));
check("儲存失敗改 inline", admin.includes('"儲存失敗，請稍後再試"') && !admin.includes('toast.error(err instanceof Error ? err.message : "儲存失敗'));
check("成功 toast 保留", admin.includes("toast.success(year ?"));
check("輸入時清除該列錯誤", (admin.match(/delete next\[m\.profileId\]/g) || []).length >= 3);

console.log("\n== LessonPage / TrackLessonPage 錯誤朗讀 ==");
const lesson = read("src/pages/learn/LessonPage.tsx");
check("測驗錯誤 role=alert", lesson.includes('{error && <p role="alert" className="text-sm text-amber-700'));
check("階段一保存錯誤 role=alert", lesson.includes('{saveError && <p role="alert" className="mt-2'));
check("判題錯誤 role=alert", lesson.includes('{error && <p role="alert" className="rounded-lg bg-red-50'));
check("模擬保存錯誤 role=alert", lesson.includes('{saveError && <p role="alert" className="text-sm text-red-600'));
check("匯出錯誤 role=alert", lesson.includes('{error && <p role="alert" className="text-sm text-red-600'));
check("測驗得分 role=status", lesson.includes('<span role="status" className="text-sm text-muted-foreground">'));
check("判分邏輯未動（scoreQuiz 呼叫保留）", lesson.includes("{ quiz: quiz.map((q) => ({ ...q, answerIndex: q.answer, explanation: q.explanation ?? \"\" })) }"));
const track = read("src/pages/learn/TrackLessonPage.tsx");
check("記錄錯誤 role=alert", track.includes('{recordError && <p role="alert"'));
check("幾何錯誤 role=alert", track.includes('{geometryError && <p role="alert"'));
check("記錄成功 role=status", track.includes('{recordNotice && <p role="status"'));
check("LoadError 本有 role=alert（不重複改）", read("src/components/page-header.tsx").includes('role="alert"'));

console.log("\n== 圖片 CLS：高度未保留者補保留，已固定者不動 ==");
const official = read("src/pages/public/OfficialSite.tsx");
check("自訂區塊圖 aspect-[4/3]", official.includes('aspect-[4/3] max-h-[32rem] w-full'));
check("贊助 logo 固定 h-12 w-40", official.includes('className="h-12 w-40 max-w-full object-contain"'));
check("成員照片原固定尺寸不動", official.includes('width={64} height={64}'));
check("新聞/照片牆 h-44 固定高不動", (official.match(/h-44 w-full object-cover/g) || []).length === 2);
check("官網 Logo 40x40 不動", official.includes('width={40} height={40}'));
const siteAdmin = read("src/pages/admin/SiteContentAdmin.tsx");
check("PhotoField 預覽固定 h-28 w-40 contain", siteAdmin.includes('className="h-28 w-40 max-w-full rounded-xl border bg-muted/40 object-contain"'));
check("Courses 圖片 aspect-video", read("src/pages/Courses.tsx").includes('aspect-video max-h-[60vh] w-full'));
const assign = read("src/pages/Assignments.tsx");
check("作業放大圖 aspect-video", assign.includes('aspect-video max-h-[70vh] w-full'));
check("GitHub 預覽圖保留 min-h", assign.includes('max-h-[50vh] min-h-48 w-full rounded-lg object-contain'));
check("作業縮圖固定尺寸不動", assign.includes('className="h-24 w-24 object-cover"') && assign.includes('className="h-20 w-20 rounded-lg border object-cover"'));
// 全站 img 盤點：每張 img 必須有固定高/寬或 aspect/min-h 保留
import { readdirSync, statSync } from "node:fs";
function walk(dir) {
  return readdirSync(new URL("../" + dir, import.meta.url)).flatMap((n) => {
    const p = dir + "/" + n;
    return statSync(new URL("../" + p, import.meta.url)).isDirectory() ? walk(p) : [p];
  });
}
const imgs = walk("src").filter((p) => p.endsWith(".tsx"))
  .flatMap((p) => [...read(p).matchAll(/<img\b[^>]*>/gs)].map((m) => [p, m[0]]));
check("全站 img 數量盤點", imgs.length === 19, `${imgs.length} 張`);
check("ServerFileImage 佔位/失敗繼承呼叫端尺寸（簽名等待不塌陷）",
  read("src/components/server-file-link.tsx").includes('block bg-muted ${className') &&
  read("src/components/server-file-link.tsx").includes('text-muted-foreground ${className'));
for (const [p, tag] of imgs) {
  if (p.endsWith("server-file-link.tsx")) continue; // 尺寸由呼叫端 className 決定，見上
  const reserved = /aspect-|h-\d|h-\[|min-h-/.test(tag) && !/max-h-/.test(tag.replace(/aspect-[^\s"]+|min-h-[^\s"]+/g, ""))
    || /aspect-|min-h-/.test(tag) || /\bh-\d+\b/.test(tag);
  check(`${p} img 有高度保留`, reserved, tag.replace(/\s+/g, " ").slice(0, 90));
  check(`${p} img 有 decoding`, tag.includes('decoding="async"'));
}

console.log("\n== 課程影片 CLS：preload=none 先保留 16:9 高度 ==");
check("TrackLessonPage 影片 width/height 854x480",
  track.includes("width={854}") && track.includes("height={480}"));
check("TrackLessonPage 影片 aspect-video 保留高度",
  track.includes('className="aspect-video h-auto w-full max-w-full rounded-xl border bg-black"'));
check("TrackLessonPage 影片維持 preload=none", track.includes('preload="none"'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
