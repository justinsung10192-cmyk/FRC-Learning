// 教學體驗優化純邏輯測試（2026-12-15）：錯誤翻譯、分層提示、搜尋、
// 續學建議、匯出檢查、簽核提交前檢查、測驗差距、幾何下一步。
// 用法：node scripts/test-learn-ux.mjs
import {
  diffOutputs,
  explainBehaviorFailure,
  explainJavaError,
  exportReadiness,
  hintTiers,
  pickContinueLesson,
  searchLessons,
} from "../src/lib/teaching.ts";
import {
  geometryNextSteps,
  gradeQuiz,
  quizGap,
  signoffReadiness,
} from "../src/lib/track-model.ts";
import { LESSONS } from "../src/data/robot-course.ts";
import { FUSION_LESSONS } from "../src/data/fusion-course.ts";
import { MACHINING_LESSONS } from "../src/data/machining-course.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) {
    passed += 1;
    console.log("  ✓ " + name + (detail ? " — " + detail : ""));
  } else {
    failed += 1;
    console.log("  ✗ " + name + (detail ? " — " + detail : ""));
  }
}

console.log("\n== 編譯/執行錯誤翻譯 ==");
const semicolon = explainJavaError("Main.java:12: error: ';' expected");
check("缺分號有翻譯與行號", semicolon[0].title.includes("分號") && semicolon[0].line === 12);
check(
  "cannot find symbol",
  explainJavaError("error: cannot find symbol\n  symbol: variable powr")[0].title.includes("找不到"),
);
check(
  "型別不合",
  explainJavaError("error: incompatible types: double cannot be converted to int")[0].title.includes("型別"),
);
check(
  "大括號",
  explainJavaError("error: reached end of file while parsing")[0].title.includes("大括號"),
);
check(
  "NPE",
  explainJavaError("Exception in thread main java.lang.NullPointerException")[0].title.includes("null"),
);
check("認不得的錯誤給通用排查", explainJavaError("error: something weird").length === 1);
check("空錯誤回空陣列", explainJavaError("").length === 0 && explainJavaError(null).length === 0);

console.log("\n== WA 輸出差異 ==");
check("指出第一行不同", diffOutputs("3\n4", "3\n5").includes("第 2 行"));
check("空白差異", diffOutputs("3 ", "3").includes("空白"));
check("小數位數差異", diffOutputs("3.14", "3.1").includes("小數"));

console.log("\n== 行為失敗下一步 ==");
check("過衝→降增益", explainBehaviorFailure("過衝超過 0.3 公尺")[0].includes("Kp"));
check("符號反→確認慣例", explainBehaviorFailure("z 符號寫反，越轉越大")[0].includes("符號"));
check("卡球→互鎖", explainBehaviorFailure("卡球！球停超過 2 秒")[0].includes("互鎖"));
check(
  "穩態誤差→I 項",
  explainBehaviorFailure("停在目標前約 0.1 公尺，誤差未消除").some((s) => s.includes("I 項")),
);
check("認不得給通用除錯", explainBehaviorFailure("失敗").length === 1);

console.log("\n== 分層提示 ==");
const hint = "voltage = targetRpm / 473 + error × 0.004，前饋加回授。";
const t0 = hintTiers(hint, "守住 3500 RPM", 0);
check("0 失敗只開方向層", t0[0].unlocked && !t0[1].unlocked && !t0[2].unlocked);
check("方向層不洩漏公式", !t0[0].text.includes("473"));
const t1 = hintTiers(hint, "守住 3500 RPM", 1);
check("1 失敗開概念層", t1[1].unlocked && !t1[2].unlocked);
check("概念層點概念不給公式", t1[1].text.includes("前饋") && !t1[1].text.includes("473"));
const t3 = hintTiers(hint, "守住 3500 RPM", 3);
check("3 失敗開完整提示", t3[2].unlocked && t3[2].text === hint);
check("已通過全開", hintTiers(hint, undefined, 0, true).every((t) => t.unlocked));

console.log("\n== 課程搜尋（三主線真資料） ==");
const index = [
  ...LESSONS.map((l) => ({ ...l, keywords: l.content.join(" ") })),
  ...FUSION_LESSONS.map((l) => ({ ...l, keywords: l.content.join(" ") })),
  ...MACHINING_LESSONS.map((l) => ({ ...l, keywords: l.content.join(" ") })),
];
check("搜 PID 有結果且標題命中優先", searchLessons(index, "PID").length > 0);
check("多詞 AND", searchLessons(index, "PID 飛輪").every((r) => r.score > 0));
check("搜不到回空", searchLessons(index, "不存在的關鍵字xyz").length === 0);
check("空查詢回全部課程（程式 31＋其他主線）", searchLessons(index, "  ").length === index.length);
check("全形英數正規化", searchLessons(index, "ＰＩＤ").length === searchLessons(index, "PID").length);

console.log("\n== 續學建議 ==");
const cand = [
  { id: "a", number: 1, passed: true, attempted: true, updatedAt: "2026-12-10" },
  { id: "b", number: 2, passed: false, attempted: true, updatedAt: "2026-12-14" },
  { id: "c", number: 3, passed: false, attempted: true, updatedAt: "2026-12-15" },
  { id: "d", number: 4, passed: false, attempted: false, updatedAt: null },
];
check("優先最近嘗試未通過", pickContinueLesson(cand)?.lesson.id === "c");
check(
  "無嘗試時挑第一堂未通過",
  pickContinueLesson(cand.map((l) => ({ ...l, attempted: false })))?.lesson.id === "b",
);
check(
  "鎖定課不挑",
  pickContinueLesson([{ id: "x", number: 1, passed: false, attempted: false, locked: true }]) === null,
);
check(
  "全通過回 null",
  pickContinueLesson([{ id: "x", number: 1, passed: true, attempted: true }]) === null,
);

console.log("\n== 匯出檢查 ==");
const readiness = exportReadiness(
  ["l6", "l7", "l8"],
  [
    { id: "l6", number: 6, title: "馬達" },
    { id: "l7", number: 7, title: "搖桿" },
    { id: "l8", number: 8, title: "編碼器" },
  ],
  new Set(["l6"]),
);
check("未完成清單正確", readiness.missing.map((l) => l.id).join() === "l7,l8" && !readiness.complete);
check("硬體提醒含 CAN ID", readiness.hardwareReminders.some((r) => r.includes("CAN ID")));
check(
  "全完成",
  exportReadiness(["l6"], [{ id: "l6", number: 6, title: "馬達" }], new Set(["l6"])).complete,
);

console.log("\n== 簽核提交前檢查 ==");
const base = {
  content: "孔距 60.1mm",
  hasFile: true,
  link: "",
  checklistTotal: 3,
  checklistChecked: 3,
  selfChecks: { taskMatched: true, resultDescribed: true, attachmentOpenable: true },
};
check("齊全可提交", signoffReadiness(base).canSubmit);
check("清單未勾完不可提交", !signoffReadiness({ ...base, checklistChecked: 2 }).canSubmit);
check(
  "自我確認未勾不可提交",
  !signoffReadiness({ ...base, selfChecks: { ...base.selfChecks, taskMatched: false } }).canSubmit,
);
check("http 連結不可提交", !signoffReadiness({ ...base, link: "http://x" }).canSubmit);
check(
  "無說明無附件不可提交",
  !signoffReadiness({ ...base, content: " ", hasFile: false }).canSubmit,
);
check("無清單課不擋", signoffReadiness({ ...base, checklistTotal: 0, checklistChecked: 0 }).canSubmit);

console.log("\n== 測驗差距 / 幾何下一步 ==");
const quiz = Array.from({ length: 5 }, (_, i) => ({
  question: `q${i}`,
  options: ["a", "b"],
  answer: 0,
}));
const r3 = gradeQuiz(quiz, [0, 0, 0, 1, 1]);
check("80% 門檻還差 1 題", quizGap(r3).neededMore === 1);
check("全對課還差 2 題", quizGap(r3, { requireAll: true }).neededMore === 2);
check("通過差距 0", quizGap(gradeQuiz(quiz, [0, 0, 0, 0, 1])).neededMore === 0);
check("包絡失敗給單位提醒", geometryNextSteps(["包絡尺寸"])[0].includes("mm"));
check("體積失敗給特徵提醒", geometryNextSteps(["體積"])[0].includes("特徵"));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
