// 全站門鎖畫面（2026-12-17）：門鎖開啟且未解鎖時，全站只顯示此密碼頁，
// 不渲染官網/遊戲/教學/隊伍平台任何內容；同時標記 noindex 擋搜尋引擎。
// 狀態查詢失敗時 fail-closed 顯示重試（API 本身也已由 Worker 閘門擋下）。
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Loader2, Lock } from "lucide-react";
import { fetchSiteLockStatus, unlockSite } from "@/lib/site-lock";
import { normalizeFullWidthAscii } from "@/lib/input-normalize";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";

type GateState = "checking" | "open" | "locked" | "error";

export default function SiteLockGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>("checking");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    try {
      const s = await fetchSiteLockStatus();
      setState(!s.locked || s.unlocked ? "open" : "locked");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => { void check(); }, [check]);

  // 使用中門鎖被開啟/解鎖失效（API 回 site_locked）：立刻回到密碼頁。
  useEffect(() => {
    const onLocked = () => setState("locked");
    window.addEventListener("frc:site-locked", onLocked);
    return () => window.removeEventListener("frc:site-locked", onLocked);
  }, []);

  // 鎖定/查詢期間標記 noindex 且不露網站標題內容。
  useEffect(() => {
    if (state === "open") return;
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = "網站關閉中";
    return () => {
      meta.remove();
      document.title = prevTitle;
    };
  }, [state]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    try {
      await unlockSite(password);
      setPassword("");
      setState("open");
    } catch (err) {
      setError(err instanceof Error ? err.message : "解鎖失敗，請稍後再試。");
    } finally {
      setBusy(false);
    }
  }

  if (state === "open") return <>{children}</>;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4">
      {state === "checking" ? (
        <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col items-center gap-3">
          <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">載入中…</p>
        </div>
      ) : state === "error" ? (
        <div role="alert" className="flex max-w-sm flex-col items-center gap-3 text-center">
          <Lock aria-hidden="true" className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">目前無法連線到伺服器，請檢查網路後再試一次。</p>
          <Button type="button" className="rounded-xl" onClick={() => { setState("checking"); void check(); }}>
            重新連線
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
          <img src="/team-logo.png" alt="FRC Team 7526 隊徽" width={96} height={96} decoding="async"
            className="h-24 w-24 rounded-full bg-white object-contain ring-1 ring-border" />
          <Lock aria-hidden="true" className="h-6 w-6 text-muted-foreground" />
          <div>
            <h1 className="text-xl font-bold">網站目前關閉中</h1>
            <p className="mt-1 text-sm text-muted-foreground">請輸入門鎖密碼進入。</p>
          </div>
          <PasswordInput
            toggleLabel="門鎖密碼"
            wrapperClassName="w-full"
            aria-label="門鎖密碼"
            autoComplete="current-password"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="門鎖密碼"
            value={password}
            onChange={(e) => setPassword(normalizeFullWidthAscii(e.target.value))}
            className="w-full rounded-xl"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">{error}</p>
          )}
          <Button type="submit" aria-busy={busy} disabled={busy || !password} className="w-full rounded-xl">
            {busy ? "確認中…" : "進入網站"}
          </Button>
        </form>
      )}
    </div>
  );
}
