// 互動課共用 scaffold（2026-12-19 階段 1）：小關卡進度、完成回報、
// 綜合挑戰指向同頁下方驗收區。版型依提案第 4 節：
// 標頭→開場問題→觀念卡→範例先行→小關卡→解剖表→綜合挑戰→回顧。
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  EditionNote,
  LessonSection,
  MiniShellCounterContext,
} from "@/components/interactive-lesson";

export interface InteractiveLessonProps {
  edition: "2026" | "2027";
  /** 觀念課小關卡全過時呼叫（寫進度）；綜合課不傳 */
  onAllChallengesDone?: () => void;
}

/**
 * 小關卡部分進度回報（2026-12-20）：LessonPage 以 context 提供回報函式，
 * useChallenges 在完成數變化時通知（LessonPage 端 debounce 後寫
 * POST /api/progress miniDone/miniTotal，供幹部看卡點）。
 * 不影響完成判定：觀念課全過仍走 onAllDone、綜合課仍走判題/模擬驗收。
 */
export const MiniProgressContext = createContext<
  ((doneCount: number, total: number) => void) | null
>(null);

/** 小關卡完成狀態：mark(i) 標記第 i 關完成，全過時回報一次。 */
export function useChallenges(total: number, onAllDone?: () => void) {
  const [done, setDone] = useState<boolean[]>(Array(total).fill(false));
  const reported = useRef(false);
  const reportMiniProgress = useContext(MiniProgressContext);
  const mark = (i: number) =>
    setDone((prev) => {
      if (prev[i]) return prev;
      const next = [...prev];
      next[i] = true;
      return next;
    });
  const doneCount = done.filter(Boolean).length;
  useEffect(() => {
    // 初始 0 不回報，避免一進課就建立進度列、污染最近活動。
    if (doneCount > 0) reportMiniProgress?.(doneCount, total);
  }, [doneCount, total, reportMiniProgress]);
  useEffect(() => {
    if (doneCount === total && total > 0 && !reported.current) {
      reported.current = true;
      onAllDone?.();
    }
  }, [doneCount, total, onAllDone]);
  return { done, mark, doneCount, total };
}

export function InteractiveShell({
  edition,
  editionDifferences = [],
  doneCount,
  total,
  isConcept = false,
  children,
}: {
  edition: "2026" | "2027";
  editionDifferences?: string[];
  doneCount: number;
  total: number;
  isConcept?: boolean;
  children: ReactNode;
}) {
  // 小關卡序號（作答紀錄用）：ChallengeShell 依出現順序取號，與 mark(i) 對齊。
  const counterRef = useRef(0);
  const counter = useRef({ next: () => counterRef.current++ }).current;
  return (
    <MiniShellCounterContext.Provider value={counter}>
    <div className="space-y-4">
      <EditionNote edition={edition} differences={editionDifferences} />
      <div className="rounded-2xl border bg-card p-4 shadow-sm">
        <p className="text-sm font-medium" role="status">
          小關卡進度：{doneCount} / {total}
          {doneCount === total &&
            (isConcept
              ? "　全部完成，本課完成 🎉 前往下一課吧。"
              : "　全部完成，可以挑戰本頁下方的綜合驗收了 🎉")}
        </p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }}
          />
        </div>
      </div>
      {children}
    </div>
    </MiniShellCounterContext.Provider>
  );
}

/** 綜合挑戰說明：指向同頁下方既有判題/模擬驗收區（不動驗收本身）。 */
export function FinalChallengeSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <LessonSection id="final" step="綜合挑戰" title={title}>
      {children}
      <p className="rounded-xl bg-muted p-3 text-sm leading-relaxed">
        👇 綜合挑戰就在<strong>本頁下方</strong>的驗收區：小關卡都做完，
        你已經用過本課全部新語法，往下捲就能開始。通過後程式存為
        passed_code，之後匯出機器人程式時會組裝進去。
      </p>
    </LessonSection>
  );
}

/** 回顧：自檢清單＋螺旋複習變形題提示＋下一課預告。 */
export function ReviewSection({
  checks,
  spiralNote,
  nextLesson,
}: {
  checks: string[];
  spiralNote: string;
  nextLesson: string;
}) {
  return (
    <LessonSection id="review" step="回顧" title="離開前，檢查自己真的懂了">
      <ul className="list-disc space-y-1 pl-5">
        {checks.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <p className="text-sm leading-relaxed">🌀 螺旋複習：{spiralNote}</p>
      <p className="text-sm text-muted-foreground">下一課：{nextLesson}</p>
    </LessonSection>
  );
}
