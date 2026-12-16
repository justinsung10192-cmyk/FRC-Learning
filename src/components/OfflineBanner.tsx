import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

// 離線提示（2026-12-15）：學校網路不穩時，明確告訴使用者目前離線、
// 送出/判題/儲存會失敗，避免誤以為網站壞掉或作業已交出。
// 只在離線時顯示，恢復連線自動消失；不攔截任何操作。
export default function OfflineBanner() {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    setOnline(navigator.onLine);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (online) return null;
  return (
    <div
      data-offline-banner
      role="alert"
      className="print:hidden fixed inset-x-0 bottom-0 z-[70] flex max-h-[50dvh] items-center justify-center gap-2 overflow-y-auto bg-amber-500 px-4 py-2.5 text-center text-sm font-bold text-amber-950 shadow-lg"
      style={{ paddingBottom: "calc(0.625rem + env(safe-area-inset-bottom))", paddingLeft: "max(1rem, env(safe-area-inset-left))", paddingRight: "max(1rem, env(safe-area-inset-right))" }}
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
      <span>目前離線：判題、送出與儲存暫時無法使用，恢復連線後請再試一次。</span>
    </div>
  );
}
