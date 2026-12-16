import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ProfileProvider } from "@/context/ProfileContext";
import { installPreloadErrorRecovery } from "@/lib/chunk-recovery";
import { installUnsavedNavigationGuard } from "@/lib/use-unsaved-warning";

// 舊分頁遇到新部署時 chunk 預載會失敗：自動重新載入一次取得新版
// （60 秒守門防迴圈，見 lib/chunk-recovery.ts）。
installPreloadErrorRecovery();
// 編輯器有未儲存修改時，站內點連結換頁先跳確認（dirty registry 見
// lib/use-unsaved-warning.ts）；無 dirty 時完全不干預。
installUnsavedNavigationGuard();

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <ProfileProvider>
      <App />
    </ProfileProvider>
  </ThemeProvider>,
);
