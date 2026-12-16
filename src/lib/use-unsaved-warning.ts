// 未儲存離開提醒（2026-12-17 持續優化）：dirty 時攔截關閉分頁/重新整理/
// 離開網站，跳瀏覽器原生確認。官網編輯器（SiteContentAdmin）原本自帶
// 一份、課程內容管理（CourseContentAdmin）完全沒有——同為長篇編輯器，
// 後者關分頁或重整會無聲遺失未儲存的課程/引擎修改。抽成共用 hook
// 讓兩個編輯器行為一致，之後的新編輯器直接沿用。
// 注意：站內 SPA 換頁不會觸發 beforeunload（BrowserRouter 無 useBlocker），
// 這只擋瀏覽器層級離開；官網編輯器另有本機自動暫存可救回。
import { useEffect } from "react";

export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // 部分瀏覽器仍需 returnValue 才顯示確認框。
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
