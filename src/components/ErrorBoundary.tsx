import { Component, type ErrorInfo, type ReactNode } from "react";

// App 層錯誤邊界：任一頁面渲染出錯時顯示可重載的提示，不要整站白屏。
// 錯誤細節只寫主控台，不把堆疊訊息顯示給使用者。
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("頁面發生錯誤：", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-4">
        <div className="flex max-w-sm flex-col items-center gap-4 text-center">
          <h1 className="text-2xl font-bold">頁面發生錯誤</h1>
          <p className="text-sm text-muted-foreground">
            這個頁面載入時出了問題，請重新載入；若一直發生，請聯絡管理者。
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            重新載入頁面
          </button>
        </div>
      </div>
    );
  }
}
