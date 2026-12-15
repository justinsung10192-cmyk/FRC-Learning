// 模擬器共用 UI（2026-12-14）：外殼（標題/目標/通過狀態）、一次性 onPass、
// 回饋訊息。所有模擬器手機可用：觸控目標 ≥ 40px、滑桿全寬、SVG 自適應寬度。
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import type { SimPassMetrics } from "./sim-logic";

export function useSimPass(onPass: (metrics: SimPassMetrics) => void) {
  const [passed, setPassed] = useState(false);
  const firedRef = useRef(false);
  const pass = useCallback(
    (metrics: SimPassMetrics) => {
      setPassed(true);
      if (!firedRef.current) {
        firedRef.current = true;
        onPass(metrics);
      }
    },
    [onPass],
  );
  return { passed, pass };
}

// 宿主標題層級（2026-12-16 WCAG 1.3.1）：預設 h3（直屬 h2 驗收區）；
// 巢狀於 h3「配套模擬器」之下時由宿主以 Provider 指定 h4，避免同層巢狀。
export const SimHeadingLevelContext = createContext<3 | 4>(3);

export function SimShell({
  title,
  goal,
  passed,
  children,
}: {
  title: string;
  goal: string;
  passed: boolean;
  children: ReactNode;
}) {
  const Heading = useContext(SimHeadingLevelContext) === 4 ? "h4" : "h3";
  return (
    <section className="space-y-4 rounded-2xl border p-4">
      <div>
        <Heading className="text-base font-bold">
          {title}
          {passed && (
            <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">
              已通過 ✓
            </span>
          )}
        </Heading>
        <p className="mt-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">任務目標：</span>
          {goal}
        </p>
      </div>
      {children}
      {passed && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-800 dark:bg-green-950 dark:text-green-200"
        >
          ✓ 任務達成，進度已記錄。下一步：可以繼續練習（不會重複記錄），或捲到頁面下方前往下一課。
        </p>
      )}
    </section>
  );
}

export function SimFeedback({ kind, text }: { kind: "ok" | "warn" | "error" | "info"; text: string }) {
  if (!text) return null;
  const styles = {
    ok: "border-green-300 bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200",
    warn: "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
    error: "border-red-300 bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
    info: "border-slate-300 bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-200",
  } as const;
  const icon = { ok: "✓ ", warn: "⚠ ", error: "✗ ", info: "ℹ " }[kind];
  return (
    <p
      role="status"
      aria-live="polite"
      className={`rounded-xl border p-3 text-sm ${styles[kind]}`}
    >
      <span aria-hidden className="font-bold">{icon}</span>
      {text}
    </p>
  );
}

export const simButtonClass =
  "min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
export const simSecondaryButtonClass =
  "min-h-11 rounded-xl border px-4 py-2 text-sm font-medium disabled:opacity-50";
export const simInputClass =
  "min-h-11 w-full rounded-lg border px-3 py-2 text-base sm:w-48";
export const simRangeClass = "h-11 w-full touch-pan-y accent-blue-600";

export function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}
