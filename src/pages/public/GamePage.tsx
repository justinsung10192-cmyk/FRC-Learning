// 2026 REBUILT 機器人遊戲獨立介面（/game，公開、免登入）
// 使用者 2026-12-16 指示：遊戲介面獨立、不是嵌在官網捲軸裡，
// 遊玩時上方官網導覽列隱藏——本頁不渲染官網導覽，遊戲佔滿畫面，
// 只留一條精簡遊戲工具列（返回官網／語言／全螢幕）。
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);

const makeRobotGame = () => lazy(() => import("@/components/robot-game"));

/** 遊戲專用錯誤邊界：載入/執行失敗顯示重試，頁面不空白、不消失。 */
class GameErrorBoundary extends Component<
  { lang: Lang; onRetry: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    const { lang } = this.props;
    return (
      <div className="rounded-3xl border border-white/15 bg-white/5 px-6 py-14 text-center text-white" role="alert">
        <p className="text-4xl" aria-hidden>🎮</p>
        <p className="mt-3 font-black">{L(lang, "遊戲載入失敗，別擔心，你的組裝和程式都有保存。", "The game failed to load — your build and program are saved.")}</p>
        <button type="button" onClick={() => { this.setState({ failed: false }); this.props.onRetry(); }}
          className="mt-5 min-h-12 rounded-full bg-blue-600 px-6 font-black text-white hover:bg-blue-500">
          🔁 {L(lang, "重新載入遊戲", "Reload the game")}</button>
      </div>
    );
  }
}

function initialLang(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (q === "en" || q === "zh") return q;
    const saved = localStorage.getItem("frc.siteLang");
    if (saved === "en" || saved === "zh") return saved;
    return navigator.language?.toLowerCase().startsWith("zh") ? "zh" : "en";
  } catch { return "zh"; }
}

export default function GamePage() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [attempt, setAttempt] = useState(0);
  const [Game, setGame] = useState(makeRobotGame);
  const [fsNote, setFsNote] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant-TW" : "en";
    return () => { document.documentElement.lang = "zh-Hant-TW"; };
  }, [lang]);

  const toggleLang = () => {
    const next: Lang = lang === "zh" ? "en" : "zh";
    setLang(next);
    try {
      localStorage.setItem("frc.siteLang", next);
      const url = new URL(window.location.href);
      url.searchParams.set("lang", next);
      window.history.replaceState(null, "", url);
    } catch { /* ignore */ }
  };

  // 全螢幕：整個遊戲介面進全螢幕（支援裝置鎖定橫向，建議橫螢幕遊玩）
  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); return; }
      const el = rootRef.current;
      if (el?.requestFullscreen) {
        await el.requestFullscreen();
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        await orientation.lock?.("landscape").catch(() => undefined);
        setFsNote("");
      } else {
        setFsNote(L(lang, "📱 橫過來，或加入主畫面再開", "📱 Rotate, or add to home screen"));
      }
    } catch {
      setFsNote(L(lang, "📱 橫過來畫面更大", "📱 Rotate for a bigger view"));
    }
  };

  return (
    // 真全螢幕：畫布填滿 100dvw×100dvh，工具列/條款全浮動疊加，不佔版面列。
    <div ref={rootRef}
      className="relative h-dvh w-dvw overflow-hidden bg-slate-950 text-white">
      <main className="absolute inset-0 bg-background text-foreground">
        <GameErrorBoundary key={attempt} lang={lang}
          onRetry={() => { setGame(makeRobotGame); setAttempt((a) => a + 1); }}>
          <Suspense fallback={
            <p className="flex h-full items-center justify-center text-lg font-black" role="status">
              {L(lang, "🎮 遊戲載入中…", "🎮 Loading the game…")}</p>}>
            <Game lang={lang} />
          </Suspense>
        </GameErrorBoundary>
      </main>
      {/* 浮動小圖示：返回／隊徽／語言／全螢幕（建議橫螢幕遊玩） */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-50 flex items-start gap-2"
        style={{ paddingTop: "calc(0.5rem + env(safe-area-inset-top))",
          paddingLeft: "calc(0.5rem + env(safe-area-inset-left))",
          paddingRight: "calc(0.5rem + env(safe-area-inset-right))" }}>
        <Link to="/#game" aria-label={L(lang, "返回官網", "Back to site")}
          title={L(lang, "返回官網", "Back to site")}
          className="pointer-events-auto flex min-h-11 min-w-11 items-center justify-center rounded-full bg-slate-950/70 text-lg font-black text-white shadow backdrop-blur hover:bg-slate-950/90">
          ←</Link>
        <img src="/team-logo.png" alt="" width={36} height={36} decoding="async"
          className="mt-1 h-9 w-9 shrink-0 rounded-full bg-white/90 object-contain shadow" />
        <h1 className="sr-only">2026 REBUILT {L(lang, "機器人遊戲", "Robot Game")}</h1>
        <span className="ml-auto flex gap-2">
          <button type="button" onClick={toggleLang}
            className="pointer-events-auto min-h-11 min-w-11 rounded-full bg-slate-950/70 px-2 text-sm font-black text-white shadow backdrop-blur hover:bg-slate-950/90"
            lang={lang === "zh" ? "en" : "zh-TW"}
            aria-label={lang === "zh" ? "EN — Switch to English" : "中文 — 切換為中文"}>
            {lang === "zh" ? "EN" : "中文"}</button>
          <button type="button" onClick={toggleFullscreen}
            aria-label={L(lang, "全螢幕", "Fullscreen")}
            title={L(lang, "全螢幕（建議橫螢幕遊玩）", "Fullscreen (landscape recommended)")}
            className="pointer-events-auto flex min-h-11 min-w-11 items-center justify-center rounded-full bg-amber-500 text-lg font-black text-slate-950 shadow hover:bg-amber-400">
            ⛶</button>
        </span>
      </header>
      {fsNote && (
        <p className="absolute bottom-14 left-1/2 z-50 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-950/80 px-3 py-1.5 text-center text-xs font-black text-amber-200 shadow backdrop-blur" role="status">
          {fsNote}</p>)}
      {/* 條款收成右下小字浮動，不佔列 */}
      <p className="absolute bottom-1 right-2 z-40 text-[10px] text-white/70"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <Link to="/legal#terms" className="px-1 underline-offset-2 hover:underline">{L(lang, "使用條款", "Terms")}</Link>
        <Link to="/legal#privacy" className="px-1 underline-offset-2 hover:underline">{L(lang, "隱私權政策", "Privacy")}</Link>
        <Link to="/legal#disclaimer" className="px-1 underline-offset-2 hover:underline">{L(lang, "免責聲明", "Disclaimer")}</Link>
      </p>
    </div>
  );
}
