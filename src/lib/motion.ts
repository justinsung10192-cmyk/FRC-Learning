// 減少動態（prefers-reduced-motion）共用 helper（2026-12-15 持續優化）。
// CSS 動畫/transition 由 globals.css 的 reduced-motion 區塊全域降級；
// JS 主動捲動（scrollTo/scrollIntoView 的 behavior:"smooth"）CSS 管不到，
// 必須經這裡：使用者要求減少動態時改 instant（auto），其餘維持 smooth。

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 純函式版（可單元測試）：reduced 時不平滑捲動。 */
export function scrollBehaviorFor(reduced: boolean): ScrollBehavior {
  return reduced ? "auto" : "smooth";
}

/** JS 捲動一律用這個取代寫死的 "smooth"。 */
export function scrollBehavior(): ScrollBehavior {
  return scrollBehaviorFor(prefersReducedMotion());
}
