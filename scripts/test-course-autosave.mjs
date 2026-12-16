// 課程編輯器本機自動暫存測試（2026-12-17 持續優化）。
// 用法：node scripts/test-course-autosave.mjs
// 缺口：官網編輯器有自動暫存可救回，課程內容管理只有 beforeunload，
// 誤換頁/當機/強制重整後未儲存的課程/引擎修改仍無聲遺失。
// 已修：綁帳號＋版本的本機自動暫存，載入時提示救回/捨棄。
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const course = read("src/pages/admin/CourseContentAdmin.tsx");

check("暫存鍵綁帳號＋版本（換幹部/換版不串）",
  course.includes("`frc.courseAutosave.${profile?.id || \"anon\"}.${edition}`"));
check("dirty 時寫入課程＋引擎暫存、乾淨時清除",
  course.includes("if (courseDirty) localStorage.setItem(autosaveKey, JSON.stringify(") &&
  course.includes("{ content, engineText, at: new Date().toISOString() }") &&
  course.includes("else localStorage.removeItem(autosaveKey);"));
check("切版載入期間不把舊版內容寫進新版暫存",
  course.includes("data?.edition !== edition") &&
  course.includes("content.edition !== edition"));
check("救回提示待決時不刪暫存（重新整理仍可救）",
  course.includes("|| autosaveRestore"));
check("跨分頁換帳號後不寫入/刪除新帳號暫存",
  course.includes("loadedProfileRef.current !== profile?.id") &&
  course.includes("loadedProfileRef.current = profileIdRef.current;"));
check("載入時偵測暫存且版本/結構驗證後才提示",
  course.includes("auto?.content?.edition === ed") &&
  course.includes("Array.isArray(auto.content.programming?.lessons)") &&
  course.includes("typeof auto.engineText === \"string\""));
check("暫存與目前草稿相同時不提示",
  course.includes("JSON.stringify(auto.content) !== JSON.stringify(initial)") &&
  course.includes("auto.engineText !== engineInit"));
check("救回同時還原課程、引擎與課程選擇",
  course.includes("setContent(clone(autosaveRestore.content));") &&
  course.includes("setEngineText(autosaveRestore.engineText);") &&
  course.includes("autosaveRestore.content.programming.lessons[0]?.id"));
check("捨棄暫存會清除本機暫存",
  course.includes("不用了</button>") &&
  (course.match(/localStorage\.removeItem\(autosaveKey\)/g) || []).length >= 3);
check("切版捨棄修改時一併清除舊版暫存",
  course.includes("含本機自動暫存") &&
  course.indexOf("含本機自動暫存") < course.indexOf("editionRef.current = ed;"));
check("暫存失敗不擋編輯（try/catch）",
  course.includes("暫存失敗（容量滿等）不擋編輯"));
check("beforeunload 提醒保留（與暫存並存）",
  course.includes("useUnsavedWarning(courseDirty);"));

console.log(`\n${passed}/${passed + failed} 通過`);
if (failed > 0) process.exit(1);
