// 未儲存離開提醒（2026-12-17 持續優化）：dirty 時攔截關閉分頁/重新整理/
// 離開網站，跳瀏覽器原生確認。官網編輯器（SiteContentAdmin）原本自帶
// 一份、課程內容管理（CourseContentAdmin）完全沒有——同為長篇編輯器，
// 後者關分頁或重整會無聲遺失未儲存的課程/引擎修改。抽成共用 hook
// 讓兩個編輯器行為一致，之後的新編輯器直接沿用。
//
// 站內 SPA 換頁（2026-12-17 白天輪補上）：beforeunload 不會因站內點
// 側欄/連結換頁觸發（BrowserRouter 無 useBlocker），課程編輯器修改
// 會無聲遺失。不做 data router 架構遷移，改用共用 dirty registry：
// useUnsavedWarning 註冊 dirty 狀態，App 啟動時安裝一次全域 capture
// 攔截（installUnsavedNavigationGuard），dirty 時點站內連結先跳確認，
// 使用者取消就擋下換頁。所有 useUnsavedWarning 使用者自動受惠。
// 已知限制：程式化 navigate()（非連結點擊，如登出按鈕）不在攔截
// 範圍；官網編輯器另有本機自動暫存可救回。
import { useEffect } from "react";

// 目前處於 dirty 的編輯器登記表：每個 hook 實例用自己的 token 註冊，
// 卸載或 dirty 解除時移除，支援多個編輯器同時存在。
const dirtySources = new Set<object>();

export function hasUnsavedChanges(): boolean {
  return dirtySources.size > 0;
}

export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const token = {};
    dirtySources.add(token);
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // 部分瀏覽器仍需 returnValue 才顯示確認框。
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      dirtySources.delete(token);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);
}

// 判斷一次連結點擊是否屬於「會離開目前頁面的站內換頁」而需要確認。
// 純函式方便測試；回傳 true 表示應攔截並跳確認。
export function shouldGuardNavigation(input: {
  href: string;
  currentHref: string;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  target: string | null;
  hasDownload: boolean;
  defaultPrevented: boolean;
}): boolean {
  // 已被其他 handler 處理、非左鍵（中鍵開新分頁）、修飾鍵點擊
  // （Ctrl/Cmd/Shift 開新分頁或視窗）都不攔截。
  if (input.defaultPrevented) return false;
  if (input.button !== 0) return false;
  if (input.metaKey || input.ctrlKey || input.shiftKey || input.altKey) {
    return false;
  }
  // 新分頁/新視窗與下載不離開目前頁面，不攔截。
  if (input.target && input.target !== "_self") return false;
  if (input.hasDownload) return false;

  let dest: URL;
  let current: URL;
  try {
    current = new URL(input.currentHref);
    dest = new URL(input.href, current);
  } catch {
    return false;
  }
  // mailto:/tel:/blob:/javascript: 等非 http(s) 不換頁，不攔截。
  if (dest.protocol !== "http:" && dest.protocol !== "https:") return false;
  // 外部連結交給 beforeunload 處理（整頁離開本來就會跳原生確認），
  // 這裡只管站內 SPA 換頁，避免跳兩次確認。
  if (dest.origin !== current.origin) return false;
  // 同頁錨點（只改 hash）或連回同一頁不卸載編輯器，不攔截。
  if (dest.pathname === current.pathname && dest.search === current.search) {
    return false;
  }
  return true;
}

let guardInstalled = false;

// 全域站內換頁攔截，App 啟動時安裝一次（main.tsx）。
// capture 階段先於 React Router 的連結 onClick，取消時 stopPropagation
// 即可擋下換頁；確認離開則完全不干預，交給 Router 正常換頁。
export function installUnsavedNavigationGuard() {
  if (guardInstalled || typeof document === "undefined") return;
  guardInstalled = true;
  document.addEventListener(
    "click",
    (e) => {
      if (!hasUnsavedChanges()) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]");
      if (!anchor) return;
      const guard = shouldGuardNavigation({
        href: anchor.getAttribute("href") ?? "",
        currentHref: window.location.href,
        button: e.button,
        metaKey: e.metaKey,
        ctrlKey: e.ctrlKey,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        target: anchor.getAttribute("target"),
        hasDownload: anchor.hasAttribute("download"),
        defaultPrevented: e.defaultPrevented,
      });
      if (!guard) return;
      const leave = window.confirm(
        "你有尚未儲存的修改，離開此頁將遺失這些修改。確定要離開嗎？",
      );
      if (!leave) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
}
