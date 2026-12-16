import { Component, type ErrorInfo, type ReactNode } from "react";
import { isChunkLoadError } from "@/lib/chunk-recovery";

// App 層錯誤邊界：任一頁面渲染出錯時顯示可重載的提示，不要整站白屏。
// 錯誤細節只寫主控台，不把堆疊訊息顯示給使用者。
// Lazy chunk 載入失敗（舊分頁遇到新部署）通常已由 lib/chunk-recovery
// 自動重新載入一次；會走到這裡代表守門擋下（短時間內第二次失敗），
// 顯示可理解的說明（疑似網站剛更新/網路問題）與手動重新載入按鈕，
// 一般渲染錯誤維持原訊息。
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; isChunkError: boolean }
> {
  state = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, isChunkError: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("頁面發生錯誤：", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const { isChunkError } = this.state;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4">
        <div className="flex max-w-sm flex-col items-center gap-4 text-center">
          <h1 className="text-2xl font-bold">
            {isChunkError ? "頁面需要重新載入" : "頁面發生錯誤"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isChunkError
              ? "網站可能剛更新，或網路連線不穩定，導致這個頁面載入失敗。請按「重新載入」取得最新版；若一直發生，請檢查網路後再試，或聯絡管理者。"
              : "這個頁面載入時出了問題，請重新載入；若一直發生，請聯絡管理者。"}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {isChunkError ? "重新載入" : "重新載入頁面"}
          </button>
        </div>
      </div>
    );
  }
}
