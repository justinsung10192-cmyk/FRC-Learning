// 2026 REBUILT 機器人遊戲獨立介面（/game，公開、免登入）
// 使用者 2026-12-16 指示：遊戲介面獨立、不是嵌在官網捲軸裡，
// 遊玩時上方官網導覽列隱藏——本頁不渲染官網導覽，遊戲佔滿畫面，
// 只留一條精簡遊戲工具列（返回官網／語言／全螢幕）。
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { fetchSiteContent, pick, safeHref } from "@/lib/site-content";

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
  // 玩法影片來源可替換：後台 CMS「機器人遊戲」欄位改影片/海報/字幕連結即可換，
  // 使用者提供新影片後改連結（或換站內檔案）直接上線，不用改程式。
  const [video, setVideo] = useState({ src: "/videos/robot-game-intro.mp4",
    poster: "/videos/robot-game-intro-poster.jpg", subtitle: "" });
  useEffect(() => {
    let alive = true;
    fetchSiteContent().then((c) => {
      if (!alive) return;
      const src = safeHref(pick(c.texts?.gameVideoUrl, "zh"), "");
      const poster = safeHref(pick(c.texts?.gameVideoPoster, "zh"), "");
      const subtitle = safeHref(pick(c.texts?.gameVideoSubtitle, "zh"), "");
      setVideo((v) => ({ src: src || v.src, poster: poster || v.poster, subtitle }));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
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
        setFsNote(L(lang,
          "這個瀏覽器不支援全螢幕按鈕——把手機橫過來，或加入主畫面再打開，畫面會更大。",
          "Fullscreen button isn't supported here — rotate your phone sideways, or add this page to your home screen for a bigger view."));
      }
    } catch {
      setFsNote(L(lang,
        "全螢幕被瀏覽器擋下了——把手機橫過來畫面也很大！",
        "Fullscreen was blocked — rotate your phone sideways for a bigger view!"));
    }
  };

  return (
    // scroll-pt calc(7rem+safe-area)：全螢幕時本容器成為捲動容器（html scroll-padding 不適用），
    // sticky 工具列換行時高約 113px，焦點捲入不得被蓋（WCAG 2.4.11）。
    <div ref={rootRef}
      className="min-h-dvh scroll-pt-[calc(7rem+env(safe-area-inset-top))] overflow-y-auto bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* 精簡遊戲工具列（不是官網導覽）：返回／標題／語言／全螢幕 */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/90 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 py-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
          <Link to="/#game"
            className="min-h-11 rounded-full bg-white/10 px-4 py-2.5 font-black hover:bg-white/20">
            ← {L(lang, "返回官網", "Back to site")}</Link>
          <img src="/team-logo.png" alt="" width={36} height={36} decoding="async"
            className="h-9 w-9 shrink-0 rounded-full bg-white object-contain" />
          <h1 className="text-base font-black sm:text-lg">
            🎮 2026 REBUILT {L(lang, "機器人遊戲", "Robot Game")}</h1>
          <span className="hidden rounded-full bg-amber-500 px-3 py-1 text-xs font-black text-slate-950 sm:inline">
            📱 {L(lang, "建議橫螢幕遊玩", "Landscape recommended")}</span>
          <span className="ml-auto flex gap-2">
            <button type="button" onClick={toggleLang}
              className="min-h-11 rounded-full bg-white/10 px-4 font-black hover:bg-white/20"
              lang={lang === "zh" ? "en" : "zh-TW"}
              aria-label={lang === "zh" ? "EN — Switch to English" : "中文 — 切換為中文"}>
              {lang === "zh" ? "EN" : "中文"}</button>
            <button type="button" onClick={toggleFullscreen}
              className="min-h-11 rounded-full bg-amber-500 px-4 font-black text-slate-950 hover:bg-amber-400">
              ⛶ {L(lang, "全螢幕", "Fullscreen")}</button>
          </span>
        </div>
        {fsNote && <p className="mx-auto w-full max-w-6xl px-3 pb-2 text-sm font-bold text-amber-200 sm:px-6" role="status">{fsNote}</p>}
      </header>

      <main className="mx-auto w-full max-w-6xl py-3 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:py-5 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]" style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}>
        {/* 遊戲本體用站台主題底色，確保亮/暗模式文字對比不變 */}
        <div className="rounded-[1.75rem] bg-background p-3 text-foreground shadow-2xl sm:p-5">
        <GameErrorBoundary key={attempt} lang={lang}
          onRetry={() => { setGame(makeRobotGame); setAttempt((a) => a + 1); }}>
          <Suspense fallback={
            <p className="py-24 text-center text-lg font-black" role="status">
              {L(lang, "🎮 遊戲載入中…", "🎮 Loading the game…")}</p>}>
            <Game lang={lang} videoSrc={video.src} videoPoster={video.poster} videoSubtitle={video.subtitle} />
          </Suspense>
        </GameErrorBoundary>
        </div>
        <p className="mt-5 text-center text-sm text-slate-300">
          {L(lang, "喜歡這種感覺嗎？真正的 7526 隊員每個賽季都在做一樣的事——",
            "Love this feeling? Real 7526 members do this every season — ")}
          <Link to="/#join" className="font-black text-sky-300 underline">
            {L(lang, "看看怎麼加入我們 →", "see how to join us →")}</Link>
        </p>
        <p className="mt-3 text-center text-xs text-slate-400">
          <Link to="/legal#terms" className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">{L(lang, "使用條款", "Terms")}</Link>
          <Link to="/legal#privacy" className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">{L(lang, "隱私權政策", "Privacy")}</Link>
          <Link to="/legal#disclaimer" className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline">{L(lang, "免責聲明", "Disclaimer")}</Link>
        </p>
      </main>
    </div>
  );
}
