import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ProfileProvider } from "@/context/ProfileContext";
import { installPreloadErrorRecovery } from "@/lib/chunk-recovery";

// 舊分頁遇到新部署時 chunk 預載會失敗：自動重新載入一次取得新版
// （60 秒守門防迴圈，見 lib/chunk-recovery.ts）。
installPreloadErrorRecovery();

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <ProfileProvider>
      <App />
    </ProfileProvider>
  </ThemeProvider>,
);
