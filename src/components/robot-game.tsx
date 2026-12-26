// 2026 REBUILT 機器人試開遊戲（官網公開、免登入）
// 主題查證：2026 FRC「REBUILT presented by Haas」，考古/重建過去主題；
// 機器人收集黃色泡棉球 Fuel 射入 Hub 得分，Hub 輪流啟動，終局爬 Tower。
// 本遊戲為試玩簡化版：比賽時間縮短、三打三、計分依公開規則概念（Fuel 1 分、爬塔分級）。
import { useEffect, useRef, useState, type ReactNode } from "react";
import { setGameActive } from "@/lib/chunk-recovery";
import { prefersReducedMotion } from "@/lib/motion";
import { NewWindowHint } from "@/components/external-link";
import { buttonGroupFocusKeyDown, radioGroupKeyDown, radioTabIndex } from "@/lib/quiz-keyboard";
import * as THREE from "three";
import { resolveRobotCollisions } from "@/lib/robot-collision";

type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);

/* ---------- 音效與背景音樂：WebAudio 程序生成（無外部素材、無版權音樂） ----------
   音效：按鈕、切割、安裝吸附、得分、錯誤。音樂：五聲音階琶音＋低音的程序循環。
   設定存 localStorage；瀏覽器要求使用者手勢後才能出聲，第一次點擊時啟動。 */
const AUDIO_KEY = "frc7526.gameAudio";
interface AudioSettings { sfx: boolean; music: boolean; volume: number }
function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_KEY);
    if (raw) { const d = JSON.parse(raw); return {
      sfx: d.sfx !== false, music: d.music !== false,
      volume: Math.min(1, Math.max(0, Number(d.volume ?? 0.85))) }; }
  } catch { /* ignore */ }
  return { sfx: true, music: true, volume: 0.85 };
}
const gameAudio = (() => {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let musicGain: GainNode | null = null;
  let musicTimer: ReturnType<typeof setInterval> | null = null;
  let settings = loadAudioSettings();
  const ensure = () => {
    if (ctx) { if (ctx.state !== "running") void ctx.resume().catch(() => {}); return ctx; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = settings.volume;
    master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.9; musicGain.connect(master);
    return ctx;
  };
  const whenRunning = (fn: (c: AudioContext) => void) => {
    const c = ensure(); if (!c) return;
    if (c.state === "running") fn(c);
    else void c.resume().then(() => { if (c.state === "running") fn(c); }).catch(() => {});
  };
  const tone = (freq: number, dur: number, type: OscillatorType, vol: number,
    dest?: GainNode | null, slideTo?: number, delay = 0) => {
    whenRunning((c) => { if (!master) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator(); const g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(dest ?? master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
    });
  };
  const noise = (dur: number, vol: number, freq: number) => {
    whenRunning((c) => { if (!master) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const filter = c.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = freq;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(filter); filter.connect(g); g.connect(master); src.start();
    });
  };
  // 背景音樂：C 大調五聲音階琶音＋根音低音，程序生成循環（原創旋律）
  const MELODY = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33,
    523.25, 659.25, 783.99, 1046.5, 880, 783.99, 659.25, 587.33];
  const BASS = [130.81, 196, 220, 196];
  let step = 0;
  const playStep = () => {
    if (!settings.music || !ctx || ctx.state !== "running") return;
    tone(MELODY[step % MELODY.length], 0.42, "triangle", 0.2, musicGain);
    if (step % 4 === 0) tone(BASS[(step / 4) % BASS.length], 1.1, "sine", 0.24, musicGain);
    step++;
  };
  return {
    get settings() { return settings; },
    unlock() {
      const c = ensure(); if (!c) return;
      // iOS Safari：在手勢當下播一格無聲 buffer 並 resume，AudioContext 才真的解鎖
      try {
        const src = c.createBufferSource();
        src.buffer = c.createBuffer(1, 1, c.sampleRate);
        src.connect(c.destination); src.start(0);
      } catch { /* ignore */ }
      const startMusic = () => {
        if (settings.music && !musicTimer && c.state === "running") {
          playStep(); musicTimer = setInterval(playStep, 430);
        }
      };
      if (c.state === "running") startMusic();
      else void c.resume().then(startMusic).catch(() => {});
    },
    apply(next: AudioSettings) {
      settings = next;
      try { localStorage.setItem(AUDIO_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      if (master && ctx) master.gain.linearRampToValueAtTime(next.volume, ctx.currentTime + 0.1);
      if (next.music) this.unlock();
      else if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    },
    stop() {
      // 離開遊戲頁：停音樂計時器並釋放 AudioContext，回官網不殘留聲音
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
      if (ctx) { const c = ctx; ctx = null; master = null; musicGain = null; void c.close().catch(() => {}); }
    },
    click() { if (settings.sfx) tone(660, 0.07, "triangle", 0.2); },
    cut() { if (settings.sfx) { noise(0.28, 0.24, 2600); tone(180, 0.25, "sawtooth", 0.05, null, 120); } },
    snap() { if (settings.sfx) { tone(392, 0.1, "triangle", 0.18); tone(784, 0.16, "triangle", 0.18, null, undefined, 0.07); } },
    score() { if (settings.sfx) [659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.22, "triangle", 0.16, null, undefined, i * 0.09)); },
    error() { if (settings.sfx) tone(220, 0.2, "square", 0.07, null, 160); },
    finish() { if (settings.sfx) [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.3, "triangle", 0.16, null, undefined, i * 0.11)); },
  };
})();
function AudioControls({ lang }: { lang: Lang }) {
  const [settings, setSettings] = useState<AudioSettings>(() => gameAudio.settings);
  const update = (next: AudioSettings) => { setSettings(next); gameAudio.apply(next); };
  return (
    <span className="flex items-center gap-0.5 rounded-full bg-slate-950/55 px-1 py-0.5 text-white shadow backdrop-blur" role="group"
      aria-label={L(lang, "音效與音樂設定", "Sound and music settings")}>
      <button type="button" aria-pressed={settings.sfx}
        aria-label={L(lang, settings.sfx ? "關閉音效" : "開啟音效", settings.sfx ? "Mute sound effects" : "Unmute sound effects")}
        title={L(lang, "音效", "Sound effects")}
        onClick={() => update({ ...settings, sfx: !settings.sfx })}
        className="flex h-9 w-9 items-center justify-center rounded-full text-base hover:bg-white/15">
        {settings.sfx ? "🔊" : "🔇"}</button>
      <button type="button" aria-pressed={settings.music}
        aria-label={L(lang, settings.music ? "關閉背景音樂" : "開啟背景音樂", settings.music ? "Stop background music" : "Play background music")}
        title={L(lang, "背景音樂（程序生成）", "Background music (procedurally generated)")}
        onClick={() => update({ ...settings, music: !settings.music })}
        className={`flex h-9 w-9 items-center justify-center rounded-full text-base hover:bg-white/15 ${settings.music ? "" : "opacity-45"}`}>
        🎵</button>
      <label className="hidden items-center gap-1 text-xs font-black min-[640px]:flex">
        <span className="sr-only">{L(lang, "音量", "Volume")}</span>
        <input type="range" min={0} max={100} value={Math.round(settings.volume * 100)}
          aria-label={L(lang, "音量", "Volume")}
          aria-valuetext={`${Math.round(settings.volume * 100)}%`}
          onChange={(e) => update({ ...settings, volume: Number(e.target.value) / 100 })}
          className="w-12 accent-blue-500" />
      </label>
    </span>
  );
}
/** 互動指引：一步一短句＋跳動箭頭，做對自動換下一步（陌生人免看說明） */
function GuideHint({ text }: { text: string }) {
  return (
    <p className="flex max-w-full items-center gap-1 rounded-full bg-blue-600/95 px-3 py-1 text-center text-[11px] font-black leading-5 text-white shadow-lg backdrop-blur sm:text-xs" role="status">
      <span className="shrink-0 animate-bounce text-sm" aria-hidden>👉</span>
      <span className="truncate">{text}</span>
    </p>
  );
}
/** 玩法教學：目標圖示化＋操作說明，隨時可重看（❓ 按鈕） */
function HelpOverlay({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const rows: [string, string, string][] = [
    ["🟡", "開車撿黃球（Fuel）", "Drive over yellow Fuel to pick it up"],
    ["🎯", "按 A 把球射進亮起的 Hub（+1 分）", "Press A to shoot into the lit Hub (+1)"],
    ["📤", "在中場按 B 把球傳回自己那邊", "In midfield, press B to pass Fuel back"],
    ["🧗", "最後按 X 爬塔拿高分", "Near the end, press X to climb the tower"],
  ];
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3" role="dialog" aria-modal="true"
      aria-label={L(lang, "玩法教學", "How to play")}>
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-white">
        <p className="text-xl font-black">❓ {L(lang, "怎麼玩？", "How to play")}</p>
        <p className="mt-1 text-sm font-bold text-muted-foreground">
          {L(lang, "三打三比賽：分數比對方高就贏。照下面四步做：", "3v3 match — outscore the other team. Four steps:")}</p>
        <ol className="mt-3 grid gap-2">
          {rows.map(([icon, zh, en], i) => (
            <li key={icon} className="flex items-center gap-3 rounded-2xl bg-muted/60 px-3 py-2.5 font-black">
              <span className="text-2xl" aria-hidden>{icon}</span>
              <span>{i + 1}. {L(lang, zh, en)}</span>
            </li>))}
        </ol>
        <p className="mt-3 rounded-2xl bg-blue-600/10 px-3 py-2.5 text-sm font-bold leading-relaxed">
          🕹️ {L(lang, "手機：左下搖桿開車，右邊 A 射球、B 傳回、X 爬塔。電腦：WASD 開車、J 射球、K 傳回、L 爬塔。",
            "Phone: left joystick drives, A shoots, B passes, X climbs. Computer: WASD drives, J shoots, K passes, L climbs.")}</p>
        <p className="mt-2 text-sm font-bold leading-relaxed text-muted-foreground">
          🤖 {L(lang, "比賽一開始是自動階段，機器人照你拼的程式自己動，不用操作；之後才換你開車。",
            "The match starts in autonomous — your program drives, hands off. Then you take over.")}</p>
        <button type="button" onClick={onClose} autoFocus
          className="mt-4 min-h-12 w-full rounded-full bg-blue-600 px-6 text-lg font-black text-white shadow hover:bg-blue-500">
          {L(lang, "懂了，開始玩！", "Got it — play!")}</button>
      </div>
    </div>
  );
}
/** 拖曳手勢示範：手指圖示沿路徑移動，第一次操作後消失 */
function DragGestureHint({ lang }: { lang: Lang }) {
  return (
    <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" aria-hidden>
      <span className="flex items-center gap-1.5 rounded-full bg-slate-950/55 px-3 py-1.5 text-white backdrop-blur">
        <span className="animate-[draghint_1.6s_ease-in-out_infinite] text-xl">👆</span>
        <span className="text-xs font-black">{L(lang, "拖曳我試試", "Drag to try")}</span>
      </span>
      <style>{`@keyframes draghint{0%,100%{transform:translate(-26px,6px)}50%{transform:translate(26px,-6px)}}`}</style>
    </span>
  );
}


/** 完整釋放 Three.js 資源（幾何/材質/貼圖），避免手機記憶體壓力重載頁面。 */
function disposeObject(rootObj: THREE.Object3D) {
  rootObj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      const map = (m as THREE.MeshStandardMaterial).map;
      if (map) map.dispose();
      m.dispose();
    }
  });
}
function releaseRenderer(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  disposeObject(scene);
  renderer.dispose();
  renderer.forceContextLoss(); // 真正歸還 WebGL context，避免 context 數量上限
  renderer.domElement.remove();
}

/* ---------- 簡單組裝：4 類、每類 2–3 個選擇 ---------- */
export interface BuildChoice { chassis: string; intake: string; shooter: string; climber: string }
/** 玩家尚未選完的組裝：每一類一開始都是 null（未選），由玩家自己選。 */
export type PartialBuild = { [K in keyof BuildChoice]: string | null };
const PARTS: { key: keyof BuildChoice; title: [string, string]; options: { id: string; name: [string, string]; desc: [string, string] }[] }[] = [
  { key: "chassis", title: ["底盤", "Chassis"], options: [
    { id: "swerve", name: ["四輪全向・靈活型", "4-wheel omni · Agile"], desc: ["可水平移動、旋轉快", "Strafes sideways, quick rotation"] },
    { id: "tank", name: ["四輪全向・抓地型", "4-wheel omni · Grippy"], desc: ["大輪抓地、不易被撞偏", "Big grippy wheels, hard to push"] },
    { id: "light", name: ["四輪全向・輕快型", "4-wheel omni · Light"], desc: ["小輪跑最快、水平移動靈活", "Small wheels, fastest strafe"] },
  ]},
  { key: "intake", title: ["撿球機構", "Intake"], options: [
    { id: "wide", name: ["寬口滾輪", "Wide roller"], desc: ["一次撿很多球", "Picks up lots of Fuel"] },
    { id: "narrow", name: ["精準小口", "Precise"], desc: ["撿得少但車身輕快", "Lighter, smaller capacity"] },
  ]},
  { key: "shooter", title: ["射球機構", "Shooter"], options: [
    { id: "turret", name: ["旋轉砲塔", "Turret"], desc: ["自動瞄準、遠距也準", "Auto-aim, accurate far"] },
    { id: "fixed", name: ["固定砲口", "Fixed"], desc: ["連射快、要對準方向", "Rapid fire, aim by driving"] },
  ]},
  { key: "climber", title: ["爬塔機構", "Climber"], options: [
    { id: "high", name: ["高塔吊掛", "High climb"], desc: ["終局高分、車稍重", "Big endgame points, heavier"] },
    { id: "low", name: ["低塔吊掛", "Low climb"], desc: ["穩定拿基本分", "Safe basic climb points"] },
    { id: "none", name: ["不爬塔", "No climb"], desc: ["全心射球、跑更快", "All-in on shooting, faster"] },
  ]},
];
export const EMPTY_BUILD: PartialBuild = { chassis: null, intake: null, shooter: null, climber: null };
export const isBuildComplete = (b: PartialBuild): b is BuildChoice =>
  PARTS.every((part) => b[part.key] !== null);
export const missingParts = (b: PartialBuild) => PARTS.filter((part) => b[part.key] === null);
export function buildStats(b: BuildChoice) {
  const speed = (b.chassis === "light" ? 6.4 : b.chassis === "swerve" ? 5.6 : 5.0)
    + (b.intake === "narrow" ? 0.3 : 0) + (b.climber === "none" ? 0.4 : b.climber === "high" ? -0.3 : 0);
  return {
    speed,
    turn: b.chassis === "swerve" ? 3.4 : b.chassis === "light" ? 2.6 : 2.2,
    capacity: b.intake === "wide" ? 8 : 4,
    pickupR: b.intake === "wide" ? 1.15 : 0.8,
    range: b.shooter === "turret" ? 9 : 6.5,
    accuracy: b.shooter === "turret" ? 0.92 : 0.78,
    fireRate: b.shooter === "fixed" ? 0.32 : 0.5,
    climbPts: b.climber === "high" ? 30 : b.climber === "low" ? 10 : 0,
    climbH: b.climber === "high" ? 1.7 : b.climber === "low" ? 0.8 : 0,
  };
}

/* ---------- 簡單方塊程式 ---------- */
export type AutoBlock = "depotPickup" | "midPickup" | "shootReturn" | "returnShoot" | "returnClimb" | "wait" | "passBack";
export const AUTO_STEPS_REQUIRED = 4;
const AUTO_BLOCKS: { id: AutoBlock; name: [string, string]; desc: [string, string]; color: string }[] = [
  { id: "depotPickup", name: ["🟡 去 Depot 撿球", "🟡 Pick up at the Depot"], desc: ["聯盟區的球倉 Depot，官方放 24 顆 Fuel", "The Depot in your alliance zone holds 24 Fuel"], color: "bg-emerald-600" },
  { id: "midPickup", name: ["🚗 中場撿球", "🚗 Midfield pickup"], desc: ["衝到中場撿 Fuel", "Dash to midfield for Fuel"], color: "bg-teal-600" },
  { id: "shootReturn", name: ["🏀 射球回聯盟區", "🏀 Shoot, return to alliance zone"], desc: ["先射球，再開回聯盟區", "Shoot first, then drive back"], color: "bg-amber-600" },
  { id: "returnShoot", name: ["🎯 回場射球", "🎯 Return and shoot"], desc: ["先回聯盟區，再射球得分", "Return to your zone, then shoot"], color: "bg-sky-600" },
  { id: "returnClimb", name: ["🧗 回場吊掛", "🧗 Return and climb"], desc: ["回聯盟區爬塔拿分", "Return and climb the tower"], color: "bg-violet-600" },
];
export interface Program { auto: AutoBlock[]; autoAim: boolean; rapid: boolean; autoClimb: boolean }
/** 方塊程式一開始沒有積木、小幫手全部關閉，玩家自己加。 */
export const EMPTY_PROGRAM: Program = { auto: [], autoAim: false, rapid: false, autoClimb: false };

/* ---------- 進階玩法：模擬操作機具加工 + Scratch 積木程式（與簡單模式同層級） ----------
   進階不提供部件選擇：固定做大吸球、自動砲塔、高吊掛（加車架底盤）。
   每個部件依特性用不同機具加工、不同方式組裝與校準，做完四個部件再逐件組裝成一台車。 */
export type GameMode = "simple" | "advanced";
export type PartKey = keyof BuildChoice;
export const ADVANCED_BUILD: BuildChoice = {
  chassis: "swerve", intake: "wide", shooter: "turret", climber: "high",
};
export type WorkshopStage = "cut" | "assemble" | "screw";
export const WORKSHOP_STAGES: { id: WorkshopStage; name: [string, string] }[] = [
  { id: "cut", name: ["🪚 切板材", "🪚 Cut the plate"] },
  { id: "assemble", name: ["🧩 組裝零件", "🧩 Assemble pieces"] },
  { id: "screw", name: ["🔩 鎖螺絲", "🔩 Drive screws"] },
];
export const WORKSHOP_PARTS: {
  key: PartKey; name: [string, string]; emoji: string; pieces: [string, string][];
  /** 每個部件依特性有不同加工流程（機具、組裝方式、鎖固/校準都不同） */
  stages: [string, string][];
}[] = [
  { key: "chassis", name: ["四輪全向底盤", "Four-wheel omni chassis"], emoji: "🛞",
    pieces: [["左前全向輪", "Front-left omni wheel"], ["右前全向輪", "Front-right omni wheel"],
      ["左後全向輪", "Rear-left omni wheel"], ["右後全向輪", "Rear-right omni wheel"]],
    stages: [["⚡ 雷射切車架板", "⚡ Laser-cut frame plate"],
      ["🛞 裝四個全向輪", "🛞 Mount four omni wheels"],
      ["🔧 鎖輪組螺絲", "🔧 Bolt the wheel modules"]] },
  { key: "intake", name: ["大吸球", "Big intake"], emoji: "🌀",
    pieces: [["左支架", "Left arm"], ["大滾輪", "Big roller"], ["右支架", "Right arm"]],
    stages: [["🪚 帶鋸切弧形支架", "🪚 Bandsaw curved arms"],
      ["🌀 串大滾輪與皮帶", "🌀 Thread roller & belt"],
      ["🎚️ 調皮帶張力", "🎚️ Tune belt tension"]] },
  { key: "shooter", name: ["自動砲塔", "Auto turret"], emoji: "🎯",
    pieces: [["旋轉底座", "Rotating base"], ["飛輪", "Flywheel"], ["瞄準鏡頭", "Aim camera"]],
    stages: [["🌀 CNC 銑砲塔座", "🌀 CNC-mill turret base"],
      ["🎯 裝飛輪與瞄準鏡頭", "🎯 Fit flywheel & camera"],
      ["⚖️ 鎖馬達校平衡", "⚖️ Bolt motor & balance"]] },
  { key: "climber", name: ["高吊掛", "High climber"], emoji: "🧗",
    pieces: [["左吊桿", "Left mast"], ["捲線絞盤", "Winch"], ["右吊桿", "Right mast"]],
    stages: [["📐 切斜角高吊桿", "📐 Cut angled tall masts"],
      ["🪢 穿絞盤繩索", "🪢 Thread winch rope"],
      ["🧗 拉緊繩索鎖棘輪", "🧗 Tension rope & ratchet"]] },
];
/** 每個部件三段加工的分數（0–100）；null = 還沒做。品質真的影響比賽性能。 */
export interface PartWork { cut: number | null; assemble: number | null; screw: number | null }
export type WorkshopMap = Record<PartKey, PartWork>;
const emptyPartWork = (): PartWork => ({ cut: null, assemble: null, screw: null });
export const EMPTY_WORKSHOP: WorkshopMap = {
  chassis: emptyPartWork(), intake: emptyPartWork(), shooter: emptyPartWork(), climber: emptyPartWork(),
};
export function partQuality(w: PartWork): number | null {
  if (w.cut === null || w.assemble === null || w.screw === null) return null;
  return Math.round((w.cut + w.assemble + w.screw) / 3);
}
export const isWorkshopComplete = (map: WorkshopMap) =>
  WORKSHOP_PARTS.every((part) => partQuality(map[part.key]) !== null);
export const averageQuality = (map: WorkshopMap): number | null => {
  const qs = WORKSHOP_PARTS.map((part) => partQuality(map[part.key]));
  return qs.every((q) => q !== null) ? Math.round(qs.reduce((a, b) => a + (b ?? 0), 0) / qs.length) : null;
};
export const qualityLabel = (q: number, lang: Lang) =>
  q >= 90 ? L(lang, "🌟 大師級", "🌟 Masterwork") : q >= 75 ? L(lang, "👍 很不錯", "👍 Great")
    : q >= 55 ? L(lang, "🙂 還可以", "🙂 OK") : L(lang, "🔧 可以重做更好", "🔧 Could redo better");

/* ---------- 車身彩繪：組裝完成後選色/圖案/隊號，比賽中真的呈現 ---------- */
export interface RobotPaint { body: string | null; accent: string | null; pattern: string | null;
  number: string; skipped: boolean }
export const EMPTY_PAINT: RobotPaint = { body: null, accent: null, pattern: null, number: "", skipped: false };
export const PAINT_COLORS: { id: string; name: [string, string] }[] = [
  { id: "#2563eb", name: ["海洋藍", "Ocean blue"] }, { id: "#dc2626", name: ["火焰紅", "Flame red"] },
  { id: "#f59e0b", name: ["陽光橘", "Sunny orange"] }, { id: "#16a34a", name: ["森林綠", "Forest green"] },
  { id: "#9333ea", name: ["星空紫", "Galaxy purple"] }, { id: "#ec4899", name: ["櫻花粉", "Sakura pink"] },
  { id: "#0f172a", name: ["夜空黑", "Midnight"] }, { id: "#f8fafc", name: ["雪白", "Snow white"] },
  { id: "#14b8a6", name: ["湖水青", "Lagoon teal"] }, { id: "#facc15", name: ["閃電黃", "Lightning yellow"] },
];
export const PAINT_PATTERNS: { id: string; name: [string, string] }[] = [
  { id: "stripes", name: ["🏁 斜條紋", "🏁 Racing stripes"] },
  { id: "stars", name: ["⭐ 星星", "⭐ Stars"] },
  { id: "lightning", name: ["⚡ 閃電", "⚡ Lightning"] },
  { id: "checker", name: ["🏎️ 格紋", "🏎️ Checker"] },
  { id: "plain", name: ["🎨 純色", "🎨 Plain"] },
];
export const isPaintComplete = (paint: RobotPaint) => paint.skipped ||
  (!!paint.body && !!paint.accent && !!paint.pattern && /^\d{1,5}$/.test(paint.number));

/* ---------- Scratch 積木程式：分類積木拖拉拼接，自動＋遙控全部由積木執行 ---------- */
export interface AdvancedProgram {
  shoot: string | null; pass: string | null; climb: string | null; drive: string | null;
}
export const EMPTY_ADVANCED: AdvancedProgram = { shoot: null, pass: null, climb: null, drive: null };
export type ScratchCategory = "event" | "action" | "control" | "sensing";
/** Scratch 樹狀積木：帽子/if 積木用 children 包住動作，if 另有 elseChildren（否則分支）。
 *  遙控程式是多條獨立程式（多頂帽子並存），每條裡可放多個「如果」分支。 */
export interface ScratchBlock { uid: string; kind: string;
  children?: ScratchBlock[]; elseChildren?: ScratchBlock[] }
export interface ScratchProgram { auto: ScratchBlock[]; teleop: ScratchBlock[] }
export const EMPTY_SCRATCH: ScratchProgram = { auto: [], teleop: [] };
export const SCRATCH_CATEGORIES: { id: ScratchCategory; name: [string, string]; color: string }[] = [
  { id: "event", name: ["事件", "Events"], color: "bg-amber-500 text-slate-950" },
  { id: "action", name: ["動作", "Motion"], color: "bg-blue-600 text-white" },
  { id: "control", name: ["控制", "Control"], color: "bg-orange-500 text-white" },
  { id: "sensing", name: ["感測", "Sensing"], color: "bg-cyan-600 text-white" },
];
export const SCRATCH_DEFS: Record<string, {
  cat: ScratchCategory; target: "auto" | "teleop"; label: [string, string];
  group?: keyof AdvancedProgram; value?: string;
  /** trigger = 事件帽子積木（自己一條程式）；ifBlock = 「如果…那麼…否則…」C 型分支積木 */
  trigger?: boolean; ifBlock?: boolean; hidden?: boolean;
}> = {
  // 自動積木（動作）：真的依序執行
  depotPickup: { cat: "action", target: "auto", label: ["去 Depot 撿球", "Pick up at the Depot"] },
  midPickup: { cat: "action", target: "auto", label: ["衝去中場撿球", "Dash to midfield pickup"] },
  shootReturn: { cat: "action", target: "auto", label: ["射球，再回聯盟區", "Shoot, then return"] },
  returnShoot: { cat: "action", target: "auto", label: ["回聯盟區射球得分", "Return and shoot"] },
  passBack: { cat: "action", target: "auto", label: ["把球射回聯盟區", "Pass Fuel back"] },
  returnClimb: { cat: "action", target: "auto", label: ["回場吊掛爬塔", "Return and climb"] },
  wait: { cat: "control", target: "auto", label: ["等 1 秒", "Wait 1 second"] },
  repeatPrev: { cat: "control", target: "auto", label: ["重複上一步", "Repeat previous step"] },
  // 遙控邏輯積木：事件/條件帽子後面接動作，拼成「當…就…」並真的執行
  joystickEvent: { cat: "event", target: "teleop", trigger: true,
    label: ["當使用搖桿時", "When joystick is used"] },
  buttonAEvent: { cat: "event", target: "teleop", trigger: true,
    label: ["當按下按鈕 A", "When button A is pressed"] },
  buttonBEvent: { cat: "event", target: "teleop", trigger: true,
    label: ["當按下按鈕 B", "When button B is pressed"] },
  buttonXEvent: { cat: "event", target: "teleop", trigger: true,
    label: ["當按下按鈕 X", "When button X is pressed"] },
  moveChassis: { cat: "action", target: "teleop",
    label: ["移動底盤（水平移動）", "Move chassis (strafe)"] },
  rotateChassis: { cat: "action", target: "teleop",
    label: ["旋轉底盤", "Rotate chassis"] },
  aimHub: { cat: "action", target: "teleop",
    label: ["轉向 Hub", "Turn toward the Hub"] },
  shootNow: { cat: "action", target: "teleop",
    label: ["射球", "Shoot Fuel"] },
  passNow: { cat: "action", target: "teleop",
    label: ["把球射回聯盟區", "Pass Fuel back"] },
  driveTower: { cat: "action", target: "teleop",
    label: ["開到塔旁", "Drive to the tower"] },
  climbNow: { cat: "action", target: "teleop",
    label: ["爬塔吊掛", "Climb the tower"] },
  ifHubLit: { cat: "control", target: "teleop", ifBlock: true,
    label: ["如果 Hub 亮起，那麼…", "If the Hub is lit, then…"] },
  ifHubDark: { cat: "control", target: "teleop", ifBlock: true,
    label: ["如果 Hub 還沒亮，那麼…", "If the Hub is not lit, then…"] },
  ifHasCargo: { cat: "sensing", target: "teleop", ifBlock: true,
    label: ["如果車上有球，那麼…", "If carrying Fuel, then…"] },
  ifNearTower: { cat: "sensing", target: "teleop", ifBlock: true,
    label: ["如果在塔旁邊，那麼…", "If next to the tower, then…"] },
  ifFullMidfield: { cat: "control", target: "teleop", ifBlock: true,
    label: ["如果球裝滿又在中場，那麼…", "If full in midfield, then…"] },
  ifTimeLeft: { cat: "sensing", target: "teleop", ifBlock: true,
    label: ["如果只剩 12 秒，那麼…", "If 12 seconds remain, then…"] },
  ifCargoFull: { cat: "sensing", target: "teleop", ifBlock: true,
    label: ["如果車上裝滿球，那麼…", "If cargo is full, then…"] },
  // 舊版遙控積木（已保存程式仍可執行，新版積木盤改用上面的邏輯積木）
  shootHold: { cat: "event", target: "teleop", group: "shoot", value: "hold", hidden: true,
    label: ["當按住射球鍵 → 連射", "While shoot key held → fire"] },
  passHold: { hidden: true, cat: "event", target: "teleop", group: "pass", value: "hold",
    label: ["當按住傳球鍵 → 射回聯盟區", "While pass key held → pass back"] },
  climbManual: { hidden: true, cat: "event", target: "teleop", group: "climb", value: "manual",
    label: ["當按下爬塔鍵 → 爬塔", "When climb key pressed → climb"] },
  shootAuto: { hidden: true, cat: "sensing", target: "teleop", group: "shoot", value: "auto",
    label: ["如果 Hub 亮起 → 自動射球", "If Hub is lit → auto-fire"] },
  passAuto: { hidden: true, cat: "sensing", target: "teleop", group: "pass", value: "auto",
    label: ["如果球裝滿又在中場 → 自動傳回", "If full in midfield → auto-pass"] },
  climbAuto: { hidden: true, cat: "sensing", target: "teleop", group: "climb", value: "auto",
    label: ["如果剩 12 秒 → 自動開去爬塔", "If 12s left → auto-climb"] },
  climbRemind: { hidden: true, cat: "sensing", target: "teleop", group: "climb", value: "remind",
    label: ["如果剩 10 秒 → 提醒我爬塔", "If 10s left → remind me"] },
  shootToggle: { hidden: true, cat: "control", target: "teleop", group: "shoot", value: "toggle",
    label: ["按一下射球鍵 → 切換連射開關", "Tap shoot key → toggle firing"] },
  passToggle: { hidden: true, cat: "control", target: "teleop", group: "pass", value: "toggle",
    label: ["按一下傳球鍵 → 切換連傳開關", "Tap pass key → toggle passing"] },
  driveNormal: { cat: "action", target: "teleop", group: "drive", value: "normal",
    label: ["一般駕駛", "Normal drive"] },
  drivePrecise: { cat: "action", target: "teleop", group: "drive", value: "precise",
    label: ["精準慢速駕駛", "Precise slow drive"] },
  driveTurbo: { cat: "action", target: "teleop", group: "drive", value: "turbo",
    label: ["渦輪加速駕駛", "Turbo drive"] },
};
/** 自動積木展開成實際執行序列（重複上一步真的複製上一個動作，等 1 秒真的停）。 */
export function scratchAutoSequence(scratch: ScratchProgram): AutoBlock[] {
  const seq: AutoBlock[] = [];
  for (const b of scratch.auto) {
    if (b.kind === "repeatPrev") {
      const prev = [...seq].reverse().find((k) => k !== "wait");
      if (prev) seq.push(prev);
    } else if (SCRATCH_DEFS[b.kind]?.target === "auto") seq.push(b.kind as AutoBlock);
  }
  return seq;
}
export const scratchAutoActionCount = (scratch: ScratchProgram) =>
  scratchAutoSequence(scratch).filter((k) => k !== "wait").length;
/** 把舊版扁平遙控積木（帽子後面接動作）轉成樹狀多分支；新版原樣通過。 */
export function normalizeTeleop(list: ScratchBlock[]): ScratchBlock[] {
  const out: ScratchBlock[] = [];
  let current: ScratchBlock | null = null;
  for (const b of list) {
    const def = SCRATCH_DEFS[b.kind];
    if (!def) continue;
    if (def.trigger) {
      current = { ...b, children: b.children ?? [] };
      out.push(current);
    } else if (def.ifBlock && !b.children && current) {
      // 舊版條件帽子：後面動作屬於這個如果分支
      const ifBlock: ScratchBlock = { ...b, children: [], elseChildren: [] };
      current.children!.push(ifBlock);
      current = ifBlock;
    } else if (def.group) {
      out.push(b); current = null;
    } else if (current) {
      (current.children ??= []).push(b);
    } else {
      out.push(b);
    }
  }
  return out;
}
/** 遞迴走訪所有積木（含分支裡面）。 */
export function walkBlocks(list: ScratchBlock[], fn: (b: ScratchBlock) => void) {
  for (const b of list) { fn(b); walkBlocks(b.children ?? [], fn); walkBlocks(b.elseChildren ?? [], fn); }
}
/** 遙控積木拼出操作邏輯：同類積木後拼的蓋掉先拼的。 */
export function deriveAdvanced(scratch: ScratchProgram): AdvancedProgram {
  const out: AdvancedProgram = { ...EMPTY_ADVANCED };
  walkBlocks(normalizeTeleop(scratch.teleop), (b) => {
    const def = SCRATCH_DEFS[b.kind];
    if (def?.group && def.value) out[def.group] = def.value;
  });
  return out;
}
/** 多分支邏輯：每頂帽子是一條獨立程式，body 是樹（動作或如果分支）。 */
export type LogicNode =
  | { type: "action"; kind: string }
  | { type: "if"; condition: string; then: LogicNode[]; else: LogicNode[] };
export interface LogicRule { trigger: string; actions: string[]; body: LogicNode[] }
const toLogicNodes = (list: ScratchBlock[]): LogicNode[] => list.flatMap((b): LogicNode[] => {
  const def = SCRATCH_DEFS[b.kind];
  if (!def) return [];
  if (def.ifBlock) return [{ type: "if", condition: b.kind,
    then: toLogicNodes(b.children ?? []), else: toLogicNodes(b.elseChildren ?? []) }];
  if (def.group) return [];
  return [{ type: "action", kind: b.kind }];
});
const collectActions = (nodes: LogicNode[]): string[] => nodes.flatMap((n) =>
  n.type === "action" ? [n.kind] : [...collectActions(n.then), ...collectActions(n.else)]);
export function deriveLogicRules(scratch: ScratchProgram): LogicRule[] {
  return normalizeTeleop(scratch.teleop)
    .filter((b) => SCRATCH_DEFS[b.kind]?.trigger)
    .map((b) => {
      const body = toLogicNodes(b.children ?? []);
      return { trigger: b.kind, actions: collectActions(body), body };
    });
}
export function logicChecklist(scratch: ScratchProgram) {
  const rules = deriveLogicRules(scratch);
  const adv = deriveAdvanced(scratch);
  const has = (trigger: string, ...actions: string[]) =>
    rules.some((r) => r.trigger === trigger && actions.every((a) => r.actions.includes(a)));
  const anyAction = (action: string) => rules.some((r) => r.actions.includes(action));
  return {
    joystick: has("joystickEvent", "moveChassis", "rotateChassis"),
    buttonA: has("buttonAEvent", "aimHub", "shootNow"),
    pass: has("buttonBEvent", "passNow") || anyAction("passNow"),
    climb: has("buttonXEvent", "climbNow") || anyAction("climbNow"),
    drive: !!adv.drive,
  };
}
export const isScratchComplete = (scratch: ScratchProgram) => {
  const adv = deriveAdvanced(scratch);
  const logic = logicChecklist(scratch);
  const legacyComplete = !!(adv.shoot && adv.pass && adv.climb && adv.drive);
  const logicComplete = logic.joystick && logic.buttonA && logic.pass && logic.climb && logic.drive;
  return scratchAutoActionCount(scratch) === AUTO_STEPS_REQUIRED &&
    (legacyComplete || logicComplete);
};

/* ---------- 3D 機器人建模（原創低多邊形） ---------- */
function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25 }));
  m.position.set(x, y, z); m.castShadow = true; return m;
}
function ghost(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.55 }));
  m.position.set(x, y, z); return m;
}
function makeRobot(build: PartialBuild, teamColor: number, label?: string, paint?: RobotPaint | null) {
  const g = new THREE.Group();
  const dark = 0x1e293b;
  // 四輪全向底盤：輪子在四角外露，保險桿改邊框，避免實心盒子吞掉輪組（穿模）
  g.add(box(0.86, 0.1, 0.86, dark, 0, 0.34, 0)); // 車架板（在輪軸上方）
  for (const [x, z, w, d] of [
    [0, 0.56, 1.2, 0.08], [0, -0.56, 1.2, 0.08],
    [-0.56, 0, 0.08, 1.04], [0.56, 0, 0.08, 1.04],
  ] as const) g.add(box(w, 0.16, d, teamColor, x, 0.24, z)); // 保險桿邊框
  const wheelR = build.chassis === "tank" ? 0.19 : build.chassis === "light" ? 0.15 : 0.17;
  for (const [x, z] of [[-0.44, -0.38], [0.44, -0.38], [-0.44, 0.38], [0.44, 0.38]] as const) {
    if (build.chassis === null) {
      g.add(ghost(0.16, 0.36, 0.36, x, 0.18, z));
      continue;
    }
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.13, 18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
    wheel.rotation.z = Math.PI / 2; // 輪軸沿 X，四輪可全向移動
    wheel.position.set(x, wheelR, z); wheel.castShadow = true; g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.145, 12),
      new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.45, metalness: 0.35 }));
    hub.rotation.z = Math.PI / 2; hub.position.set(x, wheelR, z); g.add(hub);
    // 全向輪小滾子（外側可見，不與輪胎重疊）
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rollerDot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
      rollerDot.position.set(x + (x < 0 ? -0.072 : 0.072),
        wheelR + Math.sin(a) * (wheelR - 0.025), z + Math.cos(a) * (wheelR - 0.025));
      g.add(rollerDot);
    }
    g.add(box(0.18, 0.1, 0.18, teamColor, x, 0.43, z)); // 輪組馬達座（車架板上方）
  }
  // 車身骨架：與側板/前板留間距，不互相穿入；彩繪改車身主色與側板副色（保險桿保留聯盟色好辨認）
  const bodyColor = paint?.body ? parseInt(paint.body.slice(1), 16) : 0xd6c9a8;
  const accentColor = paint?.accent ? parseInt(paint.accent.slice(1), 16) : teamColor;
  g.add(box(0.72, 0.5, 0.72, bodyColor, 0, 0.64, -0.04));
  g.add(box(0.76, 0.3, 0.06, accentColor, 0, 0.64, 0.36));
  g.add(box(0.06, 0.36, 0.62, accentColor, -0.41, 0.64, -0.04));
  g.add(box(0.06, 0.36, 0.62, accentColor, 0.41, 0.64, -0.04));
  // 車身彩繪圖案：貼在兩側板外表面（不穿入車身），比賽中看得到
  if (paint?.pattern && paint.pattern !== "plain") {
    for (const side of [-1, 1]) {
      const px = side * 0.445;
      if (paint.pattern === "stripes") {
        for (let i = 0; i < 3; i++) {
          const stripe = box(0.02, 0.09, 0.5, bodyColor, px, 0.52 + i * 0.13, -0.04);
          stripe.rotation.x = 0.5; g.add(stripe);
        }
      } else if (paint.pattern === "checker") {
        for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
          if ((r + c) % 2) continue;
          g.add(box(0.02, 0.11, 0.11, bodyColor, px, 0.56 + r * 0.13, -0.28 + c * 0.13));
        }
      } else if (paint.pattern === "stars") {
        for (const [sy, sz] of [[0.72, -0.24], [0.56, 0.02], [0.74, 0.2]] as const) {
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.075),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xa16207, emissiveIntensity: 0.45, roughness: 0.4 }));
          star.scale.x = 0.35; star.position.set(px, sy, sz); g.add(star);
        }
      } else if (paint.pattern === "lightning") {
        for (const [ly, lz, rot] of [[0.74, -0.16, 0.7], [0.58, 0.02, -0.55], [0.46, 0.16, 0.7]] as const) {
          const bolt = box(0.02, 0.2, 0.07, 0xfacc15, px, ly, lz);
          bolt.rotation.x = rot; g.add(bolt);
        }
      }
    }
  }
  // intake：滾輪在車頭外側，支架連接車身，護蓋在滾輪上方不重疊
  if (build.intake === null) g.add(ghost(0.95, 0.3, 0.28, 0, 0.24, 0.72));
  const wide = build.intake === "wide";
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, wide ? 0.92 : 0.54, 16),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }));
  roller.rotation.z = Math.PI / 2; roller.position.set(0, 0.2, 0.72); roller.name = "roller";
  roller.visible = build.intake !== null; roller.castShadow = true; g.add(roller);
  if (build.intake !== null) {
    const armX = wide ? 0.5 : 0.31;
    g.add(box(0.07, 0.07, 0.42, dark, -armX, 0.24, 0.52));
    g.add(box(0.07, 0.07, 0.42, dark, armX, 0.24, 0.52));
    g.add(box(wide ? 1.0 : 0.62, 0.05, 0.3, dark, 0, 0.39, 0.68));
  }
  // shooter：砲塔底座坐在車身上方，砲管從底座前緣伸出
  if (build.shooter === null) g.add(ghost(0.55, 0.45, 0.55, 0, 1.08, 0.02));
  else if (build.shooter === "turret") {
    const turret = new THREE.Group(); turret.name = "turret"; turret.position.set(0, 0.94, 0.04);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.33, 0.2, 20),
      new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.4, metalness: 0.4 }));
    base.position.y = 0.1; base.castShadow = true; turret.add(base);
    const barrel = box(0.19, 0.19, 0.52, dark, 0, 0.28, 0.42); barrel.rotation.x = -0.42; turret.add(barrel);
    g.add(turret);
  } else {
    const hood = box(0.44, 0.28, 0.46, teamColor, 0, 1.02, 0.08); hood.rotation.x = -0.42; g.add(hood);
    g.add(box(0.19, 0.17, 0.38, dark, 0, 1.14, 0.38));
  }
  // climber：吊桿在車尾外側，橫桿連接兩桿頂端
  if (build.climber === null) g.add(ghost(0.78, 1.1, 0.14, 0, 0.95, -0.52));
  else if (build.climber !== "none") {
    const h = build.climber === "high" ? 1.42 : 0.9;
    g.add(box(0.09, h, 0.09, 0x94a3b8, -0.34, 0.42 + h / 2, -0.52));
    g.add(box(0.09, h, 0.09, 0x94a3b8, 0.34, 0.42 + h / 2, -0.52));
    g.add(box(0.77, 0.09, 0.09, 0xf59e0b, 0, 0.42 + h + 0.045, -0.52));
    g.add(box(0.07, 0.07, 0.24, dark, -0.34, 0.48, -0.42));
    g.add(box(0.07, 0.07, 0.24, dark, 0.34, 0.48, -0.42));
  }
  // 車斗 Fuel：放在砲塔後方兩側，不穿入砲塔/吊桿
  for (let i = 0; i < 6; i++) {
    const hb = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
    hb.position.set(i % 2 === 0 ? -0.27 : 0.27, 0.98, -0.34 + Math.floor(i / 2) * 0.24);
    hb.name = `cargo${i}`; hb.visible = false; hb.castShadow = true; g.add(hb);
  }
  // 隊號牌：彩繪選的隊號真的寫在車尾（與兩側小牌），沒彩繪就用白牌
  if (paint?.number) {
    const pc = document.createElement("canvas"); pc.width = 256; pc.height = 128;
    const pctx = pc.getContext("2d")!;
    pctx.fillStyle = paint.accent ?? "#2563eb"; pctx.fillRect(0, 0, 256, 128);
    pctx.strokeStyle = "#ffffff"; pctx.lineWidth = 8; pctx.strokeRect(6, 6, 244, 116);
    pctx.fillStyle = "#ffffff"; pctx.font = "900 72px sans-serif";
    pctx.textAlign = "center"; pctx.textBaseline = "middle";
    pctx.fillText(paint.number, 128, 68);
    const plateTex = new THREE.CanvasTexture(pc);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.03), plateMat);
    plate.position.set(0, 0.64, -0.435); plate.rotation.y = Math.PI; g.add(plate);
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.22, 0.03), plateMat);
    frontPlate.position.set(0, 0.64, 0.405); g.add(frontPlate);
  } else {
    g.add(box(0.48, 0.24, 0.04, 0xf8fafc, 0, 0.64, -0.43));
  }
  if (label) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 80;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "rgba(2,6,23,0.78)"; ctx.beginPath(); ctx.roundRect(28, 8, 200, 56, 16); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 34px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, 128, 50);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: true }));
    sp.scale.set(1.0, 0.31, 1); sp.position.y = 2.05; g.add(sp);
  }
  return g;
}
function makeField(scene: THREE.Scene) {
  const W = 16.5, D = 8.2;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // 場地線
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const mkLine = (w: number, d: number, x: number, z: number, color = 0xe2e8f0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.016, z); scene.add(m);
  };
  mkLine(0.08, D, 0, 0); mkLine(W, 0.08, 0, -D / 2 + 0.1); mkLine(W, 0.08, 0, D / 2 - 0.1);
  mkLine(0.08, D, -W / 2 + 0.1, 0, 0x3b82f6); mkLine(0.08, D, W / 2 - 0.1, 0, 0xef4444);
  // 中央考古遺跡裝飾（石柱，原創）
  for (const [x, z, h] of [[-1.6, -3.4, 1.1], [1.6, 3.4, 0.9], [-1.6, 3.4, 0.7], [1.6, -3.4, 1.3]] as const) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.33, h, 10),
      new THREE.MeshStandardMaterial({ color: 0xcbb98f, roughness: 0.9 }));
    col.position.set(x, h / 2, z); col.castShadow = true; scene.add(col);
    const cap = box(0.66, 0.14, 0.66, 0xb8a678, x, h + 0.07, z); scene.add(cap);
  }
  // 聯盟區/中立區色塊（官方場地分區概念）
  const zone = (w: number, x: number, color: number, op: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, D),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.007, 0); scene.add(m);
  };
  zone(4.6, -W / 2 + 2.3, 0x2563eb, 0.16); zone(4.6, W / 2 - 2.3, 0xdc2626, 0.16);
  zone(4.4, 0, 0xf59e0b, 0.07);
  mkLine(0.08, D, -3.6, 0, 0x60a5fa); mkLine(0.08, D, 3.6, 0, 0xf87171);
  // Bump（官方高 16.5cm 障礙）與 Trench 門框：跨區要越過或鑽過
  for (const bx of [-2.8, 2.8]) {
    const bump = box(0.55, 0.17, 3.4, 0x78716c, bx, 0.085, 0); scene.add(bump);
    const stripe = box(0.57, 0.025, 3.4, 0xfacc15, bx, 0.183, 0); scene.add(stripe);
    for (const tz of [-3.1, 3.1]) {
      scene.add(box(0.16, 0.93, 0.16, 0x94a3b8, bx, 0.465, tz - 0.75));
      scene.add(box(0.16, 0.93, 0.16, 0x94a3b8, bx, 0.465, tz + 0.75));
      scene.add(box(0.5, 0.14, 1.7, 0x64748b, bx, 1.0, tz));
    }
  }
  // Depot 球倉（官方：聯盟區靠聯盟牆，賽前放 24 顆 Fuel 的小區域）
  for (const [dx, dz, dc] of [[-7.2, 2.9, 0x2563eb], [7.2, -2.9, 0xdc2626]] as const) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({ color: dc, transparent: true, opacity: 0.35 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(dx, 0.02, dz); scene.add(pad);
    scene.add(box(1.7, 0.09, 0.09, dc, dx, 0.045, dz - 0.85));
    scene.add(box(1.7, 0.09, 0.09, dc, dx, 0.045, dz + 0.85));
    scene.add(box(0.09, 0.09, 1.52, dc, dx - 0.85, 0.045, dz));
    scene.add(box(0.09, 0.09, 1.52, dc, dx + 0.85, 0.045, dz));
  }
  // 看台氛圍：階梯看台 + 觀眾點（InstancedMesh，一次繪製）
  const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  for (let row = 0; row < 3; row++) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(W + 3, 0.55, 0.9), standMat);
    stand.position.set(0, 0.3 + row * 0.55, -D / 2 - 1.1 - row * 0.85); scene.add(stand);
  }
  const crowd = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 6, 5),
    new THREE.MeshStandardMaterial({ roughness: 0.8 }), 240);
  const dummy = new THREE.Object3D(); const crowdColors = [0x38bdf8, 0xf87171, 0xfacc15, 0xe2e8f0, 0x34d399, 0xf472b6];
  for (let i = 0; i < 240; i++) {
    const row = i % 3;
    dummy.position.set(-W / 2 - 1 + Math.random() * (W + 2), 0.71 + row * 0.55, -D / 2 - 1.1 - row * 0.85);
    dummy.updateMatrix(); crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, new THREE.Color(crowdColors[i % crowdColors.length]));
  }
  scene.add(crowd);
  // 邊牆
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8, transparent: true, opacity: 0.85 });
  for (const [w, d, x, z] of [[W, 0.15, 0, -D / 2], [W, 0.15, 0, D / 2], [0.15, D - 0.3, -W / 2, 0], [0.15, D - 0.3, W / 2, 0]] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), wallMat);
    wall.position.set(x, 0.25, z); scene.add(wall);
  }
  return { W, D };
}
function makeHub(color: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 1.7, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 0.85 }));
  body.position.y = 0.85; body.castShadow = true; g.add(body);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.12, 10, 24),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 1.82; rim.name = "rim"; g.add(rim);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.58, 24),
    new THREE.MeshBasicMaterial({ color: 0x111827 }));
  hole.rotation.x = -Math.PI / 2; hole.position.y = 1.815; g.add(hole);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 }));
  beacon.position.y = 2.45; beacon.name = "beacon"; g.add(beacon);
  g.add(box(0.1, 0.38, 0.1, 0x64748b, 0, 2.1, 0));
  return g;
}
function makeTower(color: number) {
  const g = new THREE.Group();
  for (const x of [-0.55, 0.55]) g.add(box(0.14, 2.0, 0.14, 0x94a3b8, x, 1.0, 0));
  for (const [y, c] of [[0.68, 0xfbbf24], [1.14, 0xf59e0b], [1.6, color]] as const)
    g.add(box(0.96, 0.13, 0.16, c, 0, y, 0));
  return g;
}

/* ---------- 組裝 3D 預覽（可拖拉旋轉） ---------- */
function BuildPreview({ build, lang, paint = null }: { build: PartialBuild; lang: Lang; paint?: RobotPaint | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const holderRef = useRef<{ scene: THREE.Scene; robot: THREE.Group | null } | null>(null);
  const buildRef = useRef(build);
  buildRef.current = build;
  const paintRef = useRef(paint);
  paintRef.current = paint;
  // renderer 只建一次（選部件不再重建 WebGL context，避免手機 context 耗盡/頁面重載）
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(4, 7, 3); sun.castShadow = true; scene.add(sun);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(2.4, 36),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.05, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; scene.add(ring);
    for (const [x, z] of [[1.5, 0.9], [1.75, 0.35], [-1.55, 0.7]] as const) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
      b.position.set(x, 0.19, z); b.castShadow = true; scene.add(b);
    }
    const robot = makeRobot(buildRef.current, 0x2563eb, paintRef.current?.number || "7526", paintRef.current);
    scene.add(robot);
    holderRef.current = { scene, robot };
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    let angle = 0.7, dragging = false, lastX = 0, autoSpin = true, onScreen = true;
    const onDown = (e: PointerEvent) => { dragging = true; autoSpin = false; lastX = e.clientX; };
    const onMove = (e: PointerEvent) => { if (dragging) { angle += (e.clientX - lastX) * 0.012; lastX = e.clientX; } };
    const onUp = () => { dragging = false; };
    renderer.domElement.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    renderer.domElement.style.touchAction = "pan-y";
    renderer.domElement.style.cursor = "grab";
    // 離開畫面就停渲染，省電省記憶體
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }) : null;
    io?.observe(el);
    let raf = 0; const clock = new THREE.Clock();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!onScreen || document.hidden) return; // 背景/離屏不渲染
      if (autoSpin) angle += dt * 0.55;
      const cur = holderRef.current?.robot;
      if (cur) {
        cur.rotation.y = angle;
        const roller = cur.getObjectByName("roller"); if (roller) roller.rotation.x += dt * 4;
      }
      const w = el.clientWidth || 320, h = el.clientHeight || 300;
      if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) {
        renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      }
      camera.position.set(2.9, 2.1, 3.6); camera.lookAt(0, 0.75, 0);
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      holderRef.current = null;
      releaseRenderer(renderer, scene);
    };
  }, []);
  // 選部件只換機器人模型，不重建 renderer/context
  const firstBuild = useRef(true);
  useEffect(() => {
    if (firstBuild.current) { firstBuild.current = false; return; }
    const holder = holderRef.current; if (!holder) return;
    if (holder.robot) { holder.scene.remove(holder.robot); disposeObject(holder.robot); }
    const robot = makeRobot(build, 0x2563eb, paint?.number || "7526", paint);
    holder.scene.add(robot);
    holder.robot = robot;
  }, [build, paint]);
  return <div ref={ref} className="h-[26dvh] min-h-40 w-full overflow-hidden rounded-3xl bg-gradient-to-b from-sky-200 to-amber-100 dark:from-slate-900 dark:to-slate-800"
    role="img" aria-label={L(lang, "你的機器人 3D 預覽，可拖拉旋轉", "3D preview of your robot, drag to rotate")} />;
}

/* ---------- 比賽（三打三） ---------- */
interface Hud { blue: number; red: number; time: number; phase: string; cargo: number; cap: number;
  active: string; msg: string[]; done: boolean; playerScored: number; climbed: boolean;
  transitionLeft: number; descending: boolean }
const MATCH = { auto: 8, transition: 3, shift: 8, shifts: 4, end: 12 };
const MATCH_TOTAL = MATCH.auto + MATCH.transition + MATCH.shift * MATCH.shifts + MATCH.end;
function MatchGame({ build, program, lang, onExit, advanced = null, logicRules = [], buildQuality = null, paint = null }: {
  build: BuildChoice; program: Program; lang: Lang; onExit: () => void; paint?: RobotPaint | null;
  /** 進階模式：積木定義所有操作；加工品質影響玩家機器人性能 */
  advanced?: AdvancedProgram | null; logicRules?: LogicRule[]; buildQuality?: number | null;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ x: 0, y: 0, rotate: 0, shoot: false, climb: false, pass: false });
  const [hud, setHud] = useState<Hud>({ blue: 0, red: 0, time: MATCH.auto, phase: "auto", cargo: 0,
    cap: buildStats(build).capacity, active: "both", msg: [], done: false, playerScored: 0, climbed: false,
    transitionLeft: 0, descending: false });
  const [fsNote, setFsNote] = useState("");
  const [knob, setKnob] = useState({ x: 0, y: 0 }); // 搖桿頭跟隨手指（px）
  const [round, setRound] = useState(0);
  // 畫質：預設依裝置（手機=流暢、電腦=平衡），幀率太低自動降級
  type Quality = "smooth" | "balanced" | "pretty";
  const [quality, setQuality] = useState<Quality>(() =>
    typeof navigator !== "undefined" && /Android|iPhone|iPad/i.test(navigator.userAgent) ? "smooth" : "balanced");
  const qualityRef = useRef(quality);
  qualityRef.current = quality;

  const toggleFullscreen = async () => {
    const el = wrapRef.current; if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (el.requestFullscreen) {
        await el.requestFullscreen();
        // 支援的裝置鎖定橫向（建議橫螢幕遊玩）
        try { await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape"); } catch { /* 不支援就忽略 */ }
      }
      else setFsNote(L(lang, "這台裝置不支援全螢幕按鈕：把手機橫過來玩，或用瀏覽器選單「加入主畫面」後開啟，畫面會更大。",
        "Fullscreen button isn't supported here — rotate your phone sideways, or add this page to your home screen for a bigger view."));
    } catch {
      setFsNote(L(lang, "全螢幕被瀏覽器擋住了：把手機橫過來玩，畫面一樣大！",
        "Fullscreen was blocked — rotate your phone sideways for a bigger view!"));
    }
  };

  useEffect(() => {
    const el = canvasRef.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: qualityRef.current !== "smooth", powerPreference: "high-performance" });
    // 依畫質初始像素比（手機流暢=1），不要先用高解析再降級造成記憶體尖峰
    renderer.setPixelRatio(qualityRef.current === "smooth" ? 1
      : qualityRef.current === "pretty" ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = qualityRef.current !== "smooth";
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b5d6);
    scene.fog = new THREE.Fog(0x87b5d6, 24, 42);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x475569, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(8, 14, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(qualityRef.current === "pretty" ? 1024 : 512, qualityRef.current === "pretty" ? 1024 : 512);
    sun.shadow.camera.left = -12; sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
    scene.add(sun);
    const { W, D } = makeField(scene);
    const hubBlue = makeHub(0x3b82f6); hubBlue.position.set(-5.6, 0, 0); scene.add(hubBlue);
    const hubRed = makeHub(0xef4444); hubRed.position.set(5.6, 0, 0); scene.add(hubRed);
    const towerBlue = makeTower(0x3b82f6); towerBlue.position.set(-7.6, 0, -3.1); scene.add(towerBlue);
    const towerRed = makeTower(0xef4444); towerRed.position.set(7.6, 0, 3.1); scene.add(towerRed);
    const hubs = [hubBlue.position.clone(), hubRed.position.clone()];
    const towers = [towerBlue.position.clone(), towerRed.position.clone()];
    // 場地碰撞體（避免穿模）：Hub、Tower、石柱、Trench 支柱
    const circleObstacles = [
      { x: -5.6, z: 0, r: 1.72 }, { x: 5.6, z: 0, r: 1.72 },
      { x: -7.6, z: -3.1, r: 0.98 }, { x: 7.6, z: 3.1, r: 0.98 },
      { x: -3.4, z: 3.55, r: 0.72 }, { x: -3.4, z: -3.55, r: 0.72 },
      { x: 3.4, z: 3.55, r: 0.72 }, { x: 3.4, z: -3.55, r: 0.72 },
    ];
    const postObstacles = [-3.4, 3.4].flatMap((x) =>
      [-3.3, -1.8, 1.8, 3.3].map((z) => ({ x, z, r: 0.78 })));
    const groundHeight = (x: number, z: number) => {
      // Bump 是隆起地形：越過時車身抬高，不穿進 Bump
      if (Math.abs(z) > 1.7) return 0;
      for (const bx of [-3.4, 3.4]) {
        const d = Math.abs(x - bx);
        if (d < 0.3) return 0.17;
        if (d < 0.72) return 0.17 * (1 - (d - 0.3) / 0.42);
      }
      return 0;
    };

    const aiBuilds: BuildChoice[] = [
      { chassis: "tank", intake: "wide", shooter: "fixed", climber: "low" },
      { chassis: "light", intake: "narrow", shooter: "turret", climber: "high" },
      { chassis: "swerve", intake: "wide", shooter: "turret", climber: "low" },
      { chassis: "tank", intake: "narrow", shooter: "fixed", climber: "high" },
      { chassis: "light", intake: "wide", shooter: "fixed", climber: "none" },
    ];
    interface Bot { g: THREE.Group; team: 0 | 1; player: boolean; heading: number; cargo: number;
      stats: ReturnType<typeof buildStats>; build: BuildChoice; cool: number; skill: number;
      climbState: number; climbAwarded: boolean; everClimbed: boolean; name: string; scored: number; stuck: number }
    const names = lang === "zh"
      ? ["你 ⭐", "隊友小藍", "隊友阿石", "對手紅一", "對手紅二", "對手紅三"]
      : ["You ⭐", "Blue Buddy", "Rocky", "Red 1", "Red 2", "Red 3"];
    const starts: [number, number][] = [[-6.8, 1.8], [-6.8, -1.2], [-6.2, 3.1], [6.8, -1.8], [6.8, 1.2], [6.2, -3.1]];
    const bots: Bot[] = starts.map(([x, z], i) => {
      const team = (i < 3 ? 0 : 1) as 0 | 1;
      const b = i === 0 ? build : aiBuilds[i - 1];
      const g = makeRobot(b, team === 0 ? 0x2563eb : 0xdc2626, names[i], i === 0 ? paint : null); // 玩家車身彩繪在比賽中呈現
      g.position.set(x, 0, z); scene.add(g);
      return { g, team, player: i === 0, heading: team === 0 ? Math.PI / 2 : -Math.PI / 2,
        cargo: 2, stats: buildStats(b), build: b, cool: 0, skill: 0.72 + Math.random() * 0.26,
        climbState: 0, climbAwarded: false, everClimbed: false, name: names[i], scored: 0, stuck: 0 };
    });
    // 玩家標記：腳下脈衝光環＋頭上跳動箭頭，陌生人一眼找到自己的車
    const playerRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    playerRing.rotation.x = -Math.PI / 2; playerRing.position.y = 0.03; scene.add(playerRing);
    const playerArrow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 4),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    playerArrow.rotation.x = Math.PI; scene.add(playerArrow);
    // 進階模式：加工品質真的影響性能（品質越高越快、越準、撿球範圍越大）
    if (buildQuality !== null) {
      const q = buildQuality / 100;
      bots[0].stats.speed *= 0.82 + q * 0.36;
      bots[0].stats.accuracy = Math.min(0.98, bots[0].stats.accuracy * (0.75 + q * 0.4));
      bots[0].stats.pickupR *= 0.85 + q * 0.3;
      bots[0].stats.fireRate *= 1.25 - q * 0.45;
    }
    // 進階駕駛積木：精準慢速 / 渦輪加速
    if (advanced?.drive === "precise") { bots[0].stats.speed *= 0.72; bots[0].stats.turn *= 1.25; bots[0].stats.accuracy = Math.min(0.98, bots[0].stats.accuracy + 0.06); }
    if (advanced?.drive === "turbo") { bots[0].stats.speed *= 1.3; bots[0].stats.turn *= 0.8; }
    // 進階操作積木的開關狀態（按一下開關連射/連傳）
    const opState = { shootOn: false, passOn: false, prevShoot: false, prevPass: false };
    // Fuel 球
    interface Ball { m: THREE.Mesh; state: "idle" | "fly" | "gone" | "drop"; vel: THREE.Vector3; team: number; respawn: number; dropTo?: THREE.Vector3; kind?: "shot" | "pass" }
    const balls: Ball[] = [];
    // Fuel 數量接近官方密度感：官方共 504 顆（Depot/Outpost 各 24、中場 360–408、每台預裝 8）。
    // 試玩版用 160 顆：Depot 各 24、Outpost 各 12、中場 72、聯盟區散布 16；共用幾何/材質、不投影保效能。
    const ballGeo = new THREE.SphereGeometry(0.19, 10, 8);
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const scatter = (m: THREE.Mesh) => { // 球重生回中場格點，避免與其他球重疊
      m.position.set((Math.floor(Math.random() * 6) - 2.5) * 0.42, 0.19,
        (Math.floor(Math.random() * 12) - 5.5) * 0.48);
    };
    const place = (m: THREE.Mesh, x: number, z: number) => {
      m.position.set(x, 0.19, z);
    };
    const gridPlace = (m: THREE.Mesh, index: number, cx: number, cz: number,
      cols: number, dx: number, dz: number) => {
      const col = index % cols, row = Math.floor(index / cols);
      place(m, cx + (col - (cols - 1) / 2) * dx, cz + (row - 1.5) * dz);
    };
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(ballGeo, ballMat);
      // 格狀配置避免球彼此重疊穿模；Depot 球也留在邊框內
      if (i < 24) gridPlace(m, i, -7.2, 2.9, 6, 0.4, 0.4); // 藍 Depot（官方 24）
      else if (i < 48) gridPlace(m, i - 24, 7.2, -2.9, 6, 0.4, 0.4); // 紅 Depot（官方 24）
      else if (i < 60) gridPlace(m, i - 48, -7.45, -3.05, 4, 0.4, 0.4); // 藍 Outpost
      else if (i < 72) gridPlace(m, i - 60, 7.45, 3.05, 4, 0.4, 0.4); // 紅 Outpost
      else if (i < 144) { // 中場 Neutral Zone 球海（官方 360–408，試玩 72）
        const j = i - 72, col = j % 6, row = Math.floor(j / 6);
        place(m, (col - 2.5) * 0.42, (row - 5.5) * 0.48);
      } else {
        const j = i - 144, side = j % 2 ? -1 : 1, row = Math.floor(j / 2);
        place(m, side * (4.7 + (row % 3) * 0.75), -2.8 + Math.floor(row / 3) * 1.85);
      }
      scene.add(m);
      balls.push({ m, state: "idle", vel: new THREE.Vector3(), team: -1, respawn: 0 });
    }
    const settleBall = (ball: Ball) => {
      // 落地/掉回的球避開已停住的球，減少球彼此穿模
      for (let attempt = 0; attempt < 24; attempt++) {
        const overlap = balls.some((other) => other !== ball && other.state === "idle" &&
          Math.hypot(other.m.position.x - ball.m.position.x,
            other.m.position.z - ball.m.position.z) < 0.38);
        if (!overlap) break;
        ball.m.position.x += attempt % 2 === 0 ? 0.42 : -0.84;
        if (attempt % 2 === 1) ball.m.position.z += 0.48;
        ball.m.position.x = THREE.MathUtils.clamp(ball.m.position.x, -W / 2 + 0.25, W / 2 - 0.25);
        ball.m.position.z = THREE.MathUtils.clamp(ball.m.position.z, -D / 2 + 0.25, D / 2 - 0.25);
      }
    };
    // 得分特效粒子
    interface Particle { m: THREE.Mesh; vel: THREE.Vector3; life: number }
    const particles: Particle[] = [];
    const particleGeo = new THREE.SphereGeometry(0.05, 6, 6); // 共用幾何/材質，不逐顆建立
    const particleMats = new Map<number, THREE.MeshBasicMaterial>();
    const burst = (pos: THREE.Vector3, color: number) => {
      if (!particleMats.has(color)) particleMats.set(color, new THREE.MeshBasicMaterial({ color }));
      for (let i = 0; i < (qualityRef.current === "smooth" ? 6 : qualityRef.current === "pretty" ? 18 : 12); i++) {
        const m = new THREE.Mesh(particleGeo, particleMats.get(color));
        m.position.copy(pos); scene.add(m);
        particles.push({ m, life: 0.8, vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 3) });
      }
    };

    let blue = 0, red = 0, elapsed = 0, lastHud = 0, finished = false;
    const msgs: string[] = [];
    const say = (zh: string, en: string) => { msgs.unshift(L(lang, zh, en)); msgs.splice(3); };
    say("比賽開始！自動階段，你的方塊程式上場了 🤖", "Match start! Autonomous — your block program is driving 🤖");
    let autoStep = 0, autoTimer = 0, prevPhase = "auto", prevActive = "both";
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 80);
    camera.position.set(0, 11.8, 11.4); // 一開場就看得到全場，不從近處慢慢拉遠
    const clock = new THREE.Clock();
    let raf = 0;
    let appliedQuality = "";
    let fpsFrames = 0, fpsTime = 0;

    let firstShiftBlue = true; // 官方：自動得分較少的一方先啟動
    const activeHub = (t: number): "blue" | "red" | "both" => {
      if (t < MATCH.auto + MATCH.transition) return "both";
      const tele = t - MATCH.auto - MATCH.transition;
      if (tele >= MATCH.shift * MATCH.shifts) return "both";
      const shiftIdx = Math.floor(tele / MATCH.shift);
      const blueOn = shiftIdx % 2 === 0 ? firstShiftBlue : !firstShiftBlue;
      return blueOn ? "blue" : "red";
    };
    const driveToward = (bot: Bot, tx: number, tz: number, dt: number, speedMul = 1) => {
      const dx = tx - bot.g.position.x, dz = tz - bot.g.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) return dist;
      const want = Math.atan2(dx, dz);
      let diff = want - bot.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.heading += THREE.MathUtils.clamp(diff, -bot.stats.turn * dt, bot.stats.turn * dt);
      // 四輪全向底盤：平移方向與車頭方向分開，可水平移動同時旋轉
      const sp = Math.min(dist, bot.stats.speed * speedMul * dt);
      bot.g.position.x += (dx / dist) * sp;
      bot.g.position.z += (dz / dist) * sp;
      return dist;
    };
    const resolveCollisions = (bot: Bot) => {
      if (bot.climbState !== 0) return;
      for (const o of [...circleObstacles, ...postObstacles]) {
        const dx = bot.g.position.x - o.x, dz = bot.g.position.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < o.r) {
          bot.g.position.x = o.x + (dx / d) * o.r;
          bot.g.position.z = o.z + (dz / d) * o.r;
        } else if (d <= 0.001) bot.g.position.x = o.x + o.r;
      }
      bot.g.position.y = groundHeight(bot.g.position.x, bot.g.position.z);
    };
    let lastPassSay = -10, lastFarHint = -10;
    const shoot = (bot: Bot) => {
      if (bot.cargo <= 0 || bot.cool > 0) return;
      const hub = hubs[bot.team];
      const dist = bot.g.position.distanceTo(hub);
      if (dist > bot.stats.range + 1.5) {
        // 中場太遠又有遮擋，射不到 Hub：提示改射回聯盟區傳球
        if (bot.player && elapsed - lastFarHint > 5) {
          lastFarHint = elapsed;
          say("🧱 中場有遮擋、射不到 Hub！按 B（K/F 或 B 📤 按鈕）把球射回聯盟區給隊友！",
            "🧱 Too far / blocked from midfield! Press B (K/F or B 📤) to pass Fuel back to your alliance zone!");
        }
        return;
      }
      const ball = balls.find((b) => b.state === "gone") || balls.find((b) => b.state === "idle");
      if (!ball) return;
      bot.cargo--; bot.cool = bot.stats.fireRate * (program.rapid && bot.player ? 0.6 : 1);
      const aimBonus = bot.player && program.autoAim ? 0.08 : 0;
      const hit = Math.random() < bot.stats.accuracy * bot.skill + aimBonus - Math.max(0, dist - 5) * 0.03;
      const tx = hub.x + (hit ? 0 : (Math.random() - 0.5) * 2.4);
      const tz = hub.z + (hit ? 0 : (Math.random() - 0.5) * 2.4);
      ball.state = "fly"; ball.team = bot.team; ball.kind = "shot";
      ball.m.visible = true;
      ball.m.position.set(bot.g.position.x, 1.25, bot.g.position.z);
      const flight = Math.max(0.55, dist / 7);
      ball.vel.set((tx - ball.m.position.x) / flight, (1.9 - 1.25) / flight + 4.9 * flight,
        (tz - ball.m.position.z) / flight);
      (ball as Ball & { shooter?: Bot }).shooter = bot;
    };
    // 射回聯盟區（傳球）：中場撿滿球時高拋回自己聯盟區，落點可撿、隊友可接應。
    // 高弧線越過 Bump/Trench 遮擋；傳球不計分，落回地面變回可撿的球。
    const passBack = (bot: Bot) => {
      if (bot.cargo <= 0 || bot.cool > 0) return;
      const ball = balls.find((b) => b.state === "gone") || balls.find((b) => b.state === "idle");
      if (!ball) return;
      bot.cargo--; bot.cool = Math.max(bot.stats.fireRate, 0.42) * (program.rapid && bot.player ? 0.75 : 1);
      const dir = bot.team === 0 ? -1 : 1;
      // 優先傳給已在聯盟區的隊友附近接應，沒有就落到聯盟區空地
      const mate = bots.find((b) => b !== bot && b.team === bot.team && b.climbState === 0 &&
        (bot.team === 0 ? b.g.position.x < -3.6 : b.g.position.x > 3.6));
      const tx = mate ? mate.g.position.x + (Math.random() - 0.5) * 1.2
        : dir * (5.6 + Math.random() * 1.6);
      const tz = mate ? mate.g.position.z + (Math.random() - 0.5) * 1.2
        : (Math.random() - 0.5) * 4.6;
      ball.state = "fly"; ball.team = bot.team; ball.kind = "pass";
      ball.m.visible = true;
      ball.m.position.set(bot.g.position.x, 1.25, bot.g.position.z);
      const dist = Math.hypot(tx - bot.g.position.x, tz - bot.g.position.z);
      const flight = Math.max(0.9, dist / 5.5); // 高拋弧線，越過遮擋物
      ball.vel.set((tx - ball.m.position.x) / flight, (0.19 - 1.25) / flight + 4.9 * flight,
        (tz - ball.m.position.z) / flight);
      (ball as Ball & { shooter?: Bot }).shooter = bot;
      bot.heading = Math.atan2(tx - bot.g.position.x, tz - bot.g.position.z);
      if (elapsed - lastPassSay > 4) {
        lastPassSay = elapsed;
        if (bot.player) say("📤 你把 Fuel 射回聯盟區了，隊友接應得分！", "📤 You passed Fuel back — teammates, finish it!");
        else if (bot.team === 0) say(`📤 隊友 ${bot.name} 把球射回聯盟區，快去接應！`, `📤 ${bot.name} passed Fuel back — go get it!`);
      }
    };
    const nearestBall = (bot: Bot) => {
      let best: Ball | null = null, bd = 1e9;
      for (const b of balls) if (b.state === "idle") {
        const d = bot.g.position.distanceTo(b.m.position);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    };
    const aiControl = (bot: Bot, dt: number, t: number, phase: string) => {
      const hub = hubs[bot.team];
      const active = activeHub(t);
      const myActive = active === "both" || (active === "blue") === (bot.team === 0);
      const timeLeft = MATCH_TOTAL - t;
      if (phase === "teleop" && timeLeft < 12 && bot.build.climber !== "none" && bot.climbState === 0) {
        if (driveToward(bot, towers[bot.team].x, towers[bot.team].z + (bot.team === 0 ? 0.9 : -0.9), dt) < 0.7)
          bot.climbState = 1;
        return;
      }
      // 中場撿到球：Hub 未啟動或車已裝滿時，先射回聯盟區傳球，再繼續撿（ferry 策略）
      const inMidfield = bot.team === 0 ? bot.g.position.x > -2.4 : bot.g.position.x < 2.4;
      if (inMidfield && bot.cargo >= 3 && (!myActive || bot.cargo >= bot.stats.capacity)) {
        passBack(bot);
        return;
      }
      if (bot.cargo >= bot.stats.capacity || (bot.cargo >= 3 && myActive)) {
        const spot = hub.clone(); spot.x += bot.team === 0 ? 3.6 : -3.6;
        spot.z += (bot.name.charCodeAt(bot.name.length - 1) % 3 - 1) * 1.6;
        if (driveToward(bot, spot.x, spot.z, dt) < 1.1 || bot.g.position.distanceTo(hub) < 4.6) {
          bot.heading = Math.atan2(hub.x - bot.g.position.x, hub.z - bot.g.position.z);
          if (myActive) shoot(bot);
        }
      } else {
        const b = nearestBall(bot);
        if (b) driveToward(bot, b.m.position.x, b.m.position.z, dt, 0.92);
      }
    };
    const playerAuto = (dt: number) => {
      const bot = bots[0]; autoTimer += dt;
      const block = program.auto[autoStep];
      if (!block) return;
      const done = () => { autoStep++; autoTimer = 0; };
      const hub = hubs[0];
      const allianceSpot = { x: hub.x + 3.4, z: 0 }; // 聯盟區射球位（Hub 前方）
      const pickupNear = (cx: number, cz: number, radius: number) => {
        let best: Ball | null = null, bd = 1e9;
        for (const b of balls) if (b.state === "idle" &&
          Math.hypot(b.m.position.x - cx, b.m.position.z - cz) < radius) {
          const d = bot.g.position.distanceTo(b.m.position);
          if (d < bd) { bd = d; best = b; }
        }
        if (best) driveToward(bot, best.m.position.x, best.m.position.z, dt);
        else driveToward(bot, cx, cz, dt);
      };
      const aimAndShoot = () => {
        bot.heading = Math.atan2(hub.x - bot.g.position.x, hub.z - bot.g.position.z);
        shoot(bot);
      };
      // 每步約 2 秒，4 步剛好用完 8 秒自動階段
      if (block === "wait") {
        if (autoTimer > 1) done(); // Scratch「等 1 秒」真的停 1 秒
      } else if (block === "passBack") {
        passBack(bot);
        if (autoTimer > 2 || bot.cargo <= 0) done();
      } else if (block === "depotPickup") {
        pickupNear(-7.2, 2.9, 2.6); // Depot：聯盟區靠牆的球倉
        if (autoTimer > 2 || bot.cargo >= bot.stats.capacity) done();
      } else if (block === "midPickup") {
        pickupNear(0, 0, 3.4);
        if (autoTimer > 2 || bot.cargo >= bot.stats.capacity) done();
      } else if (block === "shootReturn") {
        if (autoTimer < 1.1) aimAndShoot();
        else driveToward(bot, allianceSpot.x, allianceSpot.z, dt);
        if (autoTimer > 2) done();
      } else if (block === "returnShoot") {
        const d = driveToward(bot, allianceSpot.x, allianceSpot.z, dt);
        if (d < 1.2 || autoTimer > 1.2) aimAndShoot();
        if (autoTimer > 2) done();
      } else if (block === "returnClimb") {
        if (driveToward(bot, towers[0].x, towers[0].z + 0.9, dt) < 0.7 && bot.build.climber !== "none")
          bot.climbState = 1;
        if (autoTimer > 2) done();
      }
    };
    let matchOnScreen = true;
    const matchIo = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([e]) => { matchOnScreen = e.isIntersecting; }) : null;
    matchIo?.observe(el);
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const rawDt = clock.getDelta();
      if (!matchOnScreen || document.hidden) return; // 離屏/背景暫停比賽與渲染（回來不跳時間）
      const dt = Math.min(rawDt, 0.05);
      // 效能自動降級：平均幀率 <28 持續約 2.5 秒就降一級
      fpsFrames++; fpsTime += rawDt;
      if (fpsTime > 2.5) {
        const fps = fpsFrames / fpsTime; fpsFrames = 0; fpsTime = 0;
        if (fps < 28 && qualityRef.current !== "smooth")
          setQuality(qualityRef.current === "pretty" ? "balanced" : "smooth");
      }
      if (appliedQuality !== qualityRef.current) {
        appliedQuality = qualityRef.current;
        const q = qualityRef.current;
        renderer.setPixelRatio(q === "smooth" ? 1 : q === "pretty" ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1.5));
        renderer.shadowMap.enabled = q !== "smooth";
        sun.castShadow = q !== "smooth";
        scene.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).needsUpdate = true; });
      }
      const w = el.clientWidth || 640, h = el.clientHeight || 400;
      if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) {
        renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      }
      if (!finished) {
        elapsed += dt;
        const t = elapsed;
        const phase = t < MATCH.auto ? "auto"
          : t < MATCH.auto + MATCH.transition ? "transition"
          : t < MATCH_TOTAL ? "teleop" : "done";
        if (phase !== prevPhase) {
          if (phase === "transition") {
            firstShiftBlue = blue <= red;
            // 自動→手動切換：全場暫停 3 秒；自動爬塔的機器人先從塔上下來，
            // 回到地面後才能在遙控階段重新操作（也可終局再爬一次）。
            keysRef.current.clear();
            joyRef.current = { x: 0, y: 0, rotate: 0, shoot: false, climb: false, pass: false };
            setKnob({ x: 0, y: 0 });
            for (const bot of bots) {
              if (bot.climbState === 1 || bot.climbState === 2)
                bot.climbState = 3; // 3 = 從塔上下降中
            }
            say("⏸️ 自動結束！切換手動模式中——暫停 3 秒，爬塔機器人先下來！",
              "⏸️ Auto over! Switching to manual — paused for 3 seconds while climbers come down!");
          }
          if (phase === "teleop") {
            // 保險：手動開始前所有機器人一定回到地面，不卡在塔上
            for (const bot of bots) {
              if (bot.climbState === 3 || bot.g.position.y > 0) {
                bot.g.position.y = 0;
                bot.climbState = 0;
                bot.climbAwarded = false;
              }
            }
            say("遙控階段！WASD/搖桿平移，Q/E 旋轉，A 射球 🏎️", "Teleop! WASD/joystick moves, Q/E rotates, A shoots 🏎️");
          }
          if (phase === "done") {
            finished = true;
            say(blue > red ? "🎉 藍隊獲勝！你們太棒了！" : blue === red ? "🤝 平手！勢均力敵的一場！" : "💪 紅隊獲勝，但你們拚到最後一刻！",
              blue > red ? "🎉 Blue wins! Amazing job!" : blue === red ? "🤝 It's a tie!" : "💪 Red wins, but you fought to the end!");
          }
          prevPhase = phase;
        }
        const active = activeHub(t);
        if (active !== prevActive && phase === "teleop") {
          say(active === "both" ? "⚡ 兩個 Hub 都亮了，最後衝刺！" : active === "blue" ? "🔵 藍色 Hub 啟動，快射球！" : "🔴 紅色 Hub 啟動，先撿球等機會！",
            active === "both" ? "⚡ Both Hubs active — final rush!" : active === "blue" ? "🔵 Blue Hub active — shoot!" : "🔴 Red Hub active — gather Fuel!");
          prevActive = active;
        }
        // Hub 燈號
        const setHub = (hub: THREE.Group, on: boolean) => {
          const rim = hub.getObjectByName("rim") as THREE.Mesh;
          const beacon = hub.getObjectByName("beacon") as THREE.Mesh;
          (rim.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 1.4 : 0.08;
          (beacon.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 2.2 : 0.1;
          beacon.scale.setScalar(on ? 1 + Math.sin(t * 6) * 0.18 : 0.8);
        };
        setHub(hubBlue, active === "both" || active === "blue");
        setHub(hubRed, active === "both" || active === "red");

        for (const bot of bots) {
          if (phase !== "transition") bot.cool = Math.max(0, bot.cool - dt);
          if (bot.climbState === 3) {
            // 切換手動的 3 秒暫停期間：爬塔機器人平穩下降回地面
            bot.g.position.y = Math.max(0, bot.g.position.y - dt * 1.35);
            if (bot.g.position.y <= 0) {
              bot.g.position.y = 0;
              bot.climbState = 0;
              bot.climbAwarded = false; // 已回到地面，終局可再爬塔得分
            }
          } else if (bot.climbState === 1 || bot.climbState === 2) {
            // 對齊塔面：車尾吊桿靠塔，車身不斜穿塔架
            const tower = towers[bot.team];
            const targetX = THREE.MathUtils.clamp(tower.x, -W / 2 + 0.7, W / 2 - 0.7);
            const targetZ = tower.z + (bot.team === 0 ? 0.95 : -0.95);
            bot.g.position.x += (targetX - bot.g.position.x) * Math.min(1, dt * 5);
            bot.g.position.z += (targetZ - bot.g.position.z) * Math.min(1, dt * 5);
            bot.heading = bot.team === 0 ? 0 : Math.PI;
            if (bot.climbState === 1)
              bot.g.position.y = Math.min(bot.stats.climbH, bot.g.position.y + dt * 0.55);
            if (bot.g.position.y >= bot.stats.climbH && !bot.climbAwarded) {
              bot.climbAwarded = true; bot.everClimbed = true; bot.climbState = 2;
              const pts = elapsed < MATCH.auto ? 15 : bot.stats.climbPts;
              if (bot.team === 0) blue += pts; else red += pts;
              burst(bot.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), bot.team === 0 ? 0x60a5fa : 0xf87171);
              say(`🧗 ${bot.name} 爬塔成功 +${pts} 分！`, `🧗 ${bot.name} climbed +${pts}!`);
            }
          } else if (bot.player && phase === "auto") playerAuto(dt);
          else if (bot.player && phase === "teleop") {
            const k = keysRef.current, j = joyRef.current;
            const timeLeft = MATCH_TOTAL - t;
            const hubActive = active === "both" || active === "blue";
            // 四輪全向底盤：移動與旋轉分開。WASD/左搖桿平移，Q/E 或旋轉鈕轉車頭。
            let moveX = (k.has("d") || k.has("arrowright") ? 1 : 0)
              - (k.has("a") || k.has("arrowleft") ? 1 : 0) + j.x;
            let moveZ = (k.has("s") || k.has("arrowdown") ? 1 : 0)
              - (k.has("w") || k.has("arrowup") ? 1 : 0) + j.y;
            const moveLen = Math.hypot(moveX, moveZ);
            if (moveLen > 1) { moveX /= moveLen; moveZ /= moveLen; }
            const rotateInput = (k.has("q") ? 1 : 0) - (k.has("e") ? 1 : 0) + j.rotate;
            const buttonA = k.has("j") || k.has(" ") || j.shoot;
            const buttonB = k.has("k") || k.has("f") || j.pass;
            const buttonX = k.has("l") || k.has("c") || j.climb;
            const hasLogic = !!advanced && logicRules.length > 0;
            const joystickRule = logicRules.find((r) => r.trigger === "joystickEvent");
            const canMove = !hasLogic || !!joystickRule?.actions.includes("moveChassis");
            const canRotate = !hasLogic || !!joystickRule?.actions.includes("rotateChassis");
            // 進階爬塔積木「自動」：最後 12 秒程式接管，自動開去塔邊爬塔
            const autoClimbDrive = advanced?.climb === "auto" && timeLeft < 12 &&
              bot.build.climber !== "none" && bot.climbState === 0;
            if (autoClimbDrive) {
              if (driveToward(bot, towers[0].x, towers[0].z + 0.9, dt) < 0.7) bot.climbState = 1;
            } else {
              if (canRotate) bot.heading += THREE.MathUtils.clamp(rotateInput, -1, 1) * bot.stats.turn * dt;
              if (canMove) {
                bot.g.position.x += moveX * bot.stats.speed * dt;
                bot.g.position.z += moveZ * bot.stats.speed * dt;
              }
            }
            if (hasLogic) {
              // Scratch 多分支真的執行：多條程式各自跑，「如果…那麼…否則…」依條件選分支
              const conditionActive = (condition: string) =>
                condition === "ifHubLit" ? hubActive && bot.cargo > 0 &&
                    bot.g.position.distanceTo(hubs[0]) < bot.stats.range
                : condition === "ifHubDark" ? !hubActive
                : condition === "ifHasCargo" ? bot.cargo > 0
                : condition === "ifNearTower" ? bot.g.position.distanceTo(towers[0]) < 1.6
                : condition === "ifFullMidfield" ? bot.cargo >= bot.stats.capacity && bot.g.position.x > -3.4
                : condition === "ifCargoFull" ? bot.cargo >= bot.stats.capacity
                : condition === "ifTimeLeft" ? timeLeft < 12
                : false;
              const triggerActive = (trigger: string) =>
                trigger === "joystickEvent" ? moveLen > 0.08 || Math.abs(rotateInput) > 0.08
                : trigger === "buttonAEvent" ? buttonA
                : trigger === "buttonBEvent" ? buttonB
                : trigger === "buttonXEvent" ? buttonX
                : conditionActive(trigger);
              const runAction = (action: string, ruleActions: string[]) => {
                if (action === "aimHub") {
                  const want = Math.atan2(hubs[0].x - bot.g.position.x, hubs[0].z - bot.g.position.z);
                  let diff = want - bot.heading;
                  while (diff > Math.PI) diff -= Math.PI * 2;
                  while (diff < -Math.PI) diff += Math.PI * 2;
                  bot.heading += THREE.MathUtils.clamp(diff, -bot.stats.turn * 1.6 * dt, bot.stats.turn * 1.6 * dt);
                } else if (action === "shootNow") shoot(bot);
                else if (action === "passNow") passBack(bot);
                else if (action === "driveTower") {
                  if (driveToward(bot, towers[0].x, towers[0].z + 0.9, dt) < 0.7 &&
                    ruleActions.includes("climbNow") && bot.build.climber !== "none")
                    bot.climbState = 1;
                } else if (action === "climbNow") {
                  if (bot.build.climber !== "none" &&
                    bot.g.position.distanceTo(towers[0]) < 1.6) bot.climbState = 1;
                }
              };
              const runNodes = (nodes: LogicNode[], ruleActions: string[]) => {
                for (const node of nodes) {
                  if (node.type === "if") {
                    // 如果分支：條件成立跑「那麼」，不成立跑「否則」；多個如果各自判斷
                    runNodes(conditionActive(node.condition) ? node.then : node.else, ruleActions);
                  } else runAction(node.kind, ruleActions);
                }
              };
              for (const rule of logicRules) {
                if (!triggerActive(rule.trigger)) continue;
                runNodes(rule.body, rule.actions);
              }
            } else {
              // 簡單模式 / 舊版進階積木：按住操作，開關積木仍相容
              const shootKey = buttonA;
              const passKey = buttonB;
              if (shootKey && !opState.prevShoot) opState.shootOn = !opState.shootOn;
              if (passKey && !opState.prevPass) opState.passOn = !opState.passOn;
              opState.prevShoot = shootKey; opState.prevPass = passKey;
              const wantShoot = !advanced || advanced.shoot === "hold" ? shootKey
                : advanced.shoot === "toggle" ? opState.shootOn
                : hubActive && bot.cargo > 0 && bot.g.position.distanceTo(hubs[0]) < bot.stats.range;
              const wantPass = !advanced || advanced.pass === "hold" ? passKey
                : advanced.pass === "toggle" ? opState.passOn
                : bot.cargo >= bot.stats.capacity && bot.g.position.x > -3.4;
              if (wantShoot) shoot(bot);
              if (wantPass) passBack(bot);
              if ((buttonX || (program.autoClimb && timeLeft < 10)) &&
                bot.build.climber !== "none" &&
                bot.g.position.distanceTo(towers[0]) < 1.6) bot.climbState = 1;
            }
            if ((program.autoClimb || advanced?.climb === "remind") && timeLeft < 10 && timeLeft > 9.8)
              say("🧗 最後 10 秒！開到藍色塔旁按 X 爬塔！", "🧗 Last 10s! Drive to the blue tower and press X!");
          } else if (phase === "auto" || phase === "teleop") aiControl(bot, dt, t, phase);
          // transition 階段玩家與 AI 全部暫停，只讓爬塔機器人下降
          // 邊界與障礙碰撞（Hub/Tower/石柱/Trench/Bump，避免穿模）
          bot.g.position.x = THREE.MathUtils.clamp(bot.g.position.x, -W / 2 + 0.7, W / 2 - 0.7);
          bot.g.position.z = THREE.MathUtils.clamp(bot.g.position.z, -D / 2 + 0.7, D / 2 - 0.7);
          resolveCollisions(bot);
          bot.g.position.x = THREE.MathUtils.clamp(bot.g.position.x, -W / 2 + 0.7, W / 2 - 0.7);
          bot.g.position.z = THREE.MathUtils.clamp(bot.g.position.z, -D / 2 + 0.7, D / 2 - 0.7);
          bot.g.rotation.y = bot.heading;
          for (let ci = 0; ci < 6; ci++) {
            const cb = bot.g.getObjectByName(`cargo${ci}`);
            if (cb) cb.visible = bot.cargo > ci;
          }
          const roller = bot.g.getObjectByName("roller");
          if (roller && phase !== "transition") roller.rotation.x += dt * 6;
          const turret = bot.g.getObjectByName("turret");
          if (turret && phase !== "transition") {
            const hub = hubs[bot.team];
            const want = Math.atan2(hub.x - bot.g.position.x, hub.z - bot.g.position.z) - bot.heading;
            turret.rotation.y += (want - turret.rotation.y) * Math.min(1, dt * 5);
          }
          // 撿球（切換暫停期間不撿）
          if (phase !== "transition" && bot.climbState === 0) for (const b of balls) {
            if (b.state === "idle" && bot.cargo < bot.stats.capacity &&
              bot.g.position.distanceTo(b.m.position) < bot.stats.pickupR) {
              b.state = "gone"; b.m.visible = false; b.respawn = 6 + Math.random() * 5; bot.cargo++;
              if (bot.player && bot.cargo >= bot.stats.capacity)
                say("🎒 車上裝滿 Fuel 了！去 Hub 射球吧！", "🎒 Full of Fuel! Head to the Hub!");
            }
          }
        }
        // 機器人碰撞分離：迭代求解互推＋牆壁＋Hub/Tower 障礙，推擠滑開不穿模
        // （爬塔中的車不被推；切換暫停期間不推擠）
        if (phase !== "transition") {
          const bodies = bots.map((bot) => ({
            x: bot.g.position.x, z: bot.g.position.z, movable: bot.climbState === 0,
          }));
          resolveRobotCollisions(bodies, [...circleObstacles, ...postObstacles],
            { halfW: W / 2, halfD: D / 2 });
          bots.forEach((bot, i) => {
            if (bot.climbState !== 0) return;
            bot.g.position.x = bodies[i].x;
            bot.g.position.z = bodies[i].z;
            bot.g.position.y = groundHeight(bot.g.position.x, bot.g.position.z);
          });
        }
        // 飛行中的球（切換暫停期間球也停住，倒數結束再繼續）
        if (phase !== "transition") for (const b of balls) {
          if (b.state === "gone") {
            b.respawn -= dt;
            if (b.respawn <= 0) { scatter(b.m); b.state = "idle"; b.m.visible = true; }
            continue;
          }
          if (b.state === "drop") {
            // 掉落動畫：從 Hub 口落下，往聯盟區彈跳滾動，落地後變回可撿的球
            const target = b.dropTo!;
            b.vel.y -= 9.8 * dt;
            const toTarget = target.clone().sub(b.m.position); toTarget.y = 0;
            const distT = toTarget.length();
            if (distT > 0.05) {
              const step = Math.min(distT, dt * 3.2);
              b.m.position.addScaledVector(toTarget.normalize(), step);
            }
            b.m.position.y += b.vel.y * dt;
            if (b.m.position.y <= 0.19) {
              b.m.position.y = 0.19;
              if (Math.abs(b.vel.y) > 2.2 && distT > 0.4) b.vel.y = Math.abs(b.vel.y) * 0.42; // 彈跳
              else if (distT <= 0.4) { b.state = "idle"; b.vel.set(0, 0, 0); settleBall(b); }
              else b.vel.y = 1.6; // 小跳著往聯盟區滾
            }
            b.m.rotation.x += dt * 5;
            continue;
          }
          if (b.state !== "fly") continue;
          b.vel.y -= 9.8 * dt;
          b.m.position.addScaledVector(b.vel, dt);
          const hub = hubs[b.team];
          const dxz = Math.hypot(b.m.position.x - hub.x, b.m.position.z - hub.z);
          if (b.kind !== "pass" && b.vel.y < 0 && b.m.position.y < 2.05 && b.m.position.y > 1.55 && dxz < 0.62) {
            const on = active === "both" || (active === "blue") === (b.team === 0);
            const shooter = (b as Ball & { shooter?: Bot }).shooter;
            if (on) {
              if (b.team === 0) blue++; else red++;
              if (shooter) shooter.scored++;
              burst(hub.clone().add(new THREE.Vector3(0, 2.15, 0)), b.team === 0 ? 0x38bdf8 : 0xfb7185);
              if (shooter?.player) { gameAudio.score(); say("🎯 +1 分！", "🎯 +1!"); }
              else if (shooter && shooter.team === 0 && Math.random() < 0.5)
                say(`👏 隊友 ${shooter.name} 得分！配合得好！`, `👏 Teammate ${shooter.name} scored!`);
            } else if (shooter?.player) say("💡 Hub 還沒亮，這球不算分——等它亮起來！", "💡 Hub wasn't active — wait for it to light up!");
            // 球進洞後掉回聯盟區（不消失）：先落進 Hub，再滾/彈回聯盟區地面可再撿
            b.state = "drop"; b.m.visible = true;
            b.m.position.set(hub.x, 1.95, hub.z);
            b.dropTo = new THREE.Vector3(
              (b.team === 0 ? -1 : 1) * (6.15 + Math.floor(Math.random() * 3) * 0.45), 0.19,
              (Math.floor(Math.random() * 12) - 5.5) * 0.48);
            b.vel.set(0, -1.2, 0);
          } else if (b.m.position.y <= 0.19) {
            b.m.position.y = 0.19; b.state = "idle";
            // 落地球留在場內，不穿牆/不掉到場外
            b.m.position.x = THREE.MathUtils.clamp(b.m.position.x, -W / 2 + 0.25, W / 2 - 0.25);
            b.m.position.z = THREE.MathUtils.clamp(b.m.position.z, -D / 2 + 0.25, D / 2 - 0.25);
            settleBall(b);
          }
        }
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i]; p.life -= dt;
          p.vel.y -= 6 * dt; p.m.position.addScaledVector(p.vel, dt);
          if (p.life <= 0) { scene.remove(p.m); particles.splice(i, 1); }
        }
        if (t - lastHud > 0.15 || finished) {
          lastHud = t;
          setHud({ blue, red, phase,
            time: Math.max(0, Math.ceil((phase === "auto" ? MATCH.auto
              : phase === "transition" ? MATCH.auto + MATCH.transition : MATCH_TOTAL) - t)),
            cargo: bots[0].cargo, cap: bots[0].stats.capacity, active, msg: [...msgs],
            done: finished, playerScored: bots[0].scored, climbed: bots[0].everClimbed,
            transitionLeft: phase === "transition"
              ? Math.max(1, Math.ceil(MATCH.auto + MATCH.transition - t)) : 0,
            descending: bots.some((bot) => bot.climbState === 3) });
        }
      }
      // 相機：跟隨玩家但看得到全場
      const p = bots[0].g.position;
      playerRing.position.set(p.x, 0.03, p.z);
      const ringScale = 1 + Math.sin(performance.now() / 280) * 0.12;
      playerRing.scale.setScalar(ringScale);
      playerArrow.position.set(p.x, 2.15 + Math.abs(Math.sin(performance.now() / 350)) * 0.3, p.z);
      playerArrow.rotation.y = performance.now() / 500;
      camera.position.lerp(new THREE.Vector3(p.x * 0.3, 11.8, 11.4 + p.z * 0.2), 0.04);
      camera.lookAt(p.x * 0.3, 0, 0);
      renderer.render(scene, camera);
    };
    tick();
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (down) keysRef.current.add(k); else keysRef.current.delete(k);
    };
    const kd = onKey(true), ku = onKey(false);
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => {
      cancelAnimationFrame(raf);
      matchIo?.disconnect();
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
      releaseRenderer(renderer, scene); // 含材質/貼圖釋放與 forceContextLoss
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const joyHandlers = (() => {
    const update = (e: React.PointerEvent<HTMLDivElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      // 以搖桿中心為原點，力道依距離、方向依角度，搖桿頭跟著手指走（限制在底座內）
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const max = r.width / 2 - 24;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      setKnob({ x: dx, y: dy });
      joyRef.current.x = dx / max;
      joyRef.current.y = dy / max;
    };
    const release = () => { setKnob({ x: 0, y: 0 }); joyRef.current.x = 0; joyRef.current.y = 0; };
    return {
      onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId); update(e);
      },
      onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => { if (e.buttons) update(e); },
      onPointerUp: release,
      onPointerCancel: release,
    };
  })();
  const award = hud.playerScored >= 8 ? L(lang, "🏆 神射手！", "🏆 Sharpshooter!")
    : hud.climbed ? L(lang, "🧗 爬塔英雄！", "🧗 Climb Hero!")
    : hud.playerScored >= 3 ? L(lang, "⭐ 最佳新秀！", "⭐ Rookie Star!")
    : L(lang, "🌱 勇敢的新手駕駛！", "🌱 Brave New Driver!");
  return (
    <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden bg-slate-950 text-white">
      {/* 比賽 HUD：頂部中央單一比分膠囊，右側小圖示 */}
      <div className="pointer-events-none absolute inset-x-0 top-[6.25rem] z-30 flex items-start justify-center px-2 text-xs font-bold min-[640px]:top-[3.75rem] sm:text-sm [&_button]:pointer-events-auto [&_label]:pointer-events-auto [&_select]:pointer-events-auto">
        <span className="flex max-w-[94vw] items-center gap-2 truncate rounded-full bg-slate-950/70 px-3 py-1 shadow backdrop-blur" role="status">
          <span className="text-blue-300">🔵 {hud.blue}</span>
          <span aria-hidden>·</span>
          <span className="text-red-300">{hud.red} 🔴</span>
          <span aria-hidden>·</span>
          <span>{hud.phase === "auto" ? L(lang, "🤖 自動", "🤖 Auto")
            : hud.phase === "transition" ? L(lang, "⏸️ 切換手動", "⏸️ Switching")
            : hud.phase === "teleop" ? L(lang, "🏎️ 遙控", "🏎️ Teleop") : L(lang, "🏁 結束", "🏁 Done")} {hud.time}s</span>
          <span aria-hidden>·</span>
          <span className="text-amber-300">🟡 {hud.cargo}/{hud.cap}</span>
          <span className="hidden min-[640px]:inline">{hud.active === "both" ? L(lang, "⚡ Hub 全亮", "⚡ Both Hubs") : hud.active === "blue" ? L(lang, "🔵 藍 Hub 亮", "🔵 Blue Hub") : L(lang, "🔴 紅 Hub 亮", "🔴 Red Hub")}</span>
        </span>
        <span className="absolute right-2 top-2 flex flex-row items-center gap-1.5 min-[640px]:top-10">
          <label className="flex items-center gap-1 rounded-full bg-slate-950/60 px-2 py-0.5 backdrop-blur">
            <span aria-hidden>🎨</span>
            <select aria-label={L(lang, "畫質", "Quality")} value={quality}
              onChange={(e) => setQuality(e.target.value as Quality)}
              className="min-h-9 bg-transparent text-xs font-bold text-white [&>option]:text-slate-900">
              <option value="smooth">{L(lang, "流暢", "Smooth")}</option>
              <option value="balanced">{L(lang, "平衡", "Balanced")}</option>
              <option value="pretty">{L(lang, "精緻", "Pretty")}</option>
            </select></label>
          <button type="button" onClick={toggleFullscreen} aria-label={L(lang, "全螢幕", "Fullscreen")}
            title={L(lang, "全螢幕", "Fullscreen")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/60 font-bold backdrop-blur hover:bg-slate-950/80">
            ⛶</button>
          <button type="button" onClick={onExit}
            className="min-h-9 rounded-full bg-slate-950/60 px-3 text-xs font-bold backdrop-blur hover:bg-slate-950/80">
            {L(lang, "離開比賽", "Exit")}</button>
        </span>
      </div>
      {fsNote && <p className="absolute bottom-40 left-1/2 z-30 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-black text-amber-200" role="status">{fsNote}</p>}
      <div className="absolute inset-0">
        <div ref={canvasRef} className="h-full w-full" role="img"
          aria-label={L(lang, "三打三機器人比賽 3D 畫面", "3v3 robot match 3D view")} />
        <div className={`pointer-events-none absolute left-2 top-28 max-w-[62%] space-y-1 ${hud.phase === "transition" ? "hidden" : ""}`} aria-live="polite">
          {hud.msg.slice(0, 2).map((m, i) => (
            <p key={`${m}-${i}`} className={`rounded-2xl px-3 py-1.5 text-sm font-bold shadow ${i === 0 ? "bg-slate-950/85 text-amber-200" : "bg-slate-950/55 text-white/85"}`}>{m}</p>
          ))}
        </div>
        {hud.phase === "auto" && (
          <p className="pointer-events-none absolute bottom-40 left-1/2 z-20 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-950/80 px-4 py-2 text-center text-sm font-black text-sky-200 shadow-lg backdrop-blur" role="status">
            🤖 {L(lang, "自動階段：你的程式在開車，先不用操作", "Autonomous: your program is driving — hands off")}</p>)}
        {hud.phase === "transition" && (
          <div className="absolute inset-0 z-20 flex cursor-wait items-end justify-center border-8 border-amber-400 bg-slate-950/25 p-3 sm:p-4"
            role="status" aria-live="assertive"
            aria-label={L(lang, `自動切換手動模式，暫停 ${hud.transitionLeft || MATCH.transition} 秒`,
              `Switching from autonomous to manual, paused for ${hud.transitionLeft || MATCH.transition} seconds`)}>
            <div className="flex w-full max-w-xl items-center gap-4 rounded-3xl border-4 border-amber-300 bg-slate-950/90 px-5 py-3 shadow-2xl sm:gap-6 sm:px-7">
              <div className="min-w-0 flex-1">
                <p className="text-2xl font-black tracking-wide text-amber-300 sm:text-4xl">
                  ⏸️ {L(lang, "自動 → 手動模式", "Auto → Manual")}
                </p>
                <p className="mt-1 text-base font-black text-white sm:text-xl">
                  {L(lang, "暫停切換中，倒數結束才能操作",
                    "Paused while switching — controls unlock at zero")}
                </p>
                {hud.descending && (
                  <p className="mt-2 inline-block rounded-full bg-violet-600 px-4 py-1.5 text-sm font-black text-white sm:text-base">
                    🧗 {L(lang, "爬塔機器人正在從塔上下來…", "Climbed robots are coming down…")}
                  </p>
                )}
              </div>
              <p className="shrink-0 text-8xl font-black leading-none text-white drop-shadow-[0_0_18px_rgba(251,191,36,0.85)] sm:text-9xl"
                aria-hidden>{hud.transitionLeft || MATCH.transition}</p>
            </div>
          </div>
        )}
        {hud.done && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="max-w-md rounded-3xl bg-white p-6 text-center text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-white">
              <p className="text-4xl" aria-hidden>{hud.blue >= hud.red ? "🎉" : "💪"}</p>
              <h2 className="mt-2 text-2xl font-black">
                {hud.blue > hud.red ? L(lang, "藍隊獲勝！", "Blue wins!")
                  : hud.blue === hud.red ? L(lang, "平手！", "It's a tie!")
                  : L(lang, "紅隊獲勝，你們拚得很精彩！", "Red wins — what a fight!")}</h2>
              <p className="mt-1 font-bold">🔵 {hud.blue} : {hud.red} 🔴</p>
              <p className="mt-3 rounded-2xl bg-amber-100 px-4 py-2 font-black text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">{award}</p>
              <p className="mt-3 text-sm leading-relaxed">
                {L(lang, `你親手射進 ${hud.playerScored} 顆 Fuel${hud.climbed ? "，還成功爬塔" : ""}。這就是 FRC 隊員每個賽季在做的事——組裝、寫程式、上場比賽！`,
                  `You scored ${hud.playerScored} Fuel yourself${hud.climbed ? " and climbed the tower" : ""}. That's what FRC teams do every season — build, code, compete!`)}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => setRound((r) => r + 1)}
                  className="min-h-12 rounded-full bg-blue-600 px-6 font-black text-white hover:bg-blue-500">
                  🔁 {L(lang, "再戰一場", "Rematch")}</button>
                <button type="button" onClick={onExit}
                  className="min-h-12 rounded-full border px-6 font-black">
                  {L(lang, "回去改機器人", "Tweak my robot")}</button>
              </div>
            </div>
          </div>
        )}
        {/* 手機控制 */}
        <div className="absolute bottom-12 left-2 h-24 w-24 touch-none rounded-full border-2 border-white/40 bg-slate-950/45"
          {...joyHandlers} role="application"
          aria-label={L(lang, "虛擬搖桿：拖動駕駛機器人", "Virtual joystick: drag to drive")}>
          <div className="absolute left-1/2 top-1/2 flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-xl shadow-lg"
            style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
              transition: knob.x === 0 && knob.y === 0 ? "transform 120ms" : "none" }} aria-hidden>🕹️</div>
        </div>
        <div className="absolute bottom-12 left-[7rem] flex gap-1.5">
          <button type="button" className="h-12 w-12 touch-none rounded-full bg-slate-800/80 text-xl font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "逆時針旋轉底盤", "Rotate chassis counter-clockwise")}
            onPointerDown={() => { joyRef.current.rotate = 1; }}
            onPointerUp={() => { joyRef.current.rotate = 0; }}
            onPointerLeave={() => { joyRef.current.rotate = 0; }}>↺</button>
          <button type="button" className="h-12 w-12 touch-none rounded-full bg-slate-800/80 text-xl font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "順時針旋轉底盤", "Rotate chassis clockwise")}
            onPointerDown={() => { joyRef.current.rotate = -1; }}
            onPointerUp={() => { joyRef.current.rotate = 0; }}
            onPointerLeave={() => { joyRef.current.rotate = 0; }}>↻</button>
        </div>
        <div className="absolute bottom-12 right-2 flex flex-col items-end gap-1.5">
          <button type="button" className="h-14 w-14 touch-none rounded-full bg-amber-500 text-lg font-black text-slate-950 shadow-lg active:scale-95 max-[900px]:h-12 max-[900px]:w-12"
            aria-label={L(lang, "按鈕 A 射球（按住連射）", "Button A shoot (hold)")}
            onPointerDown={() => { joyRef.current.shoot = true; }}
            onPointerUp={() => { joyRef.current.shoot = false; }}
            onPointerLeave={() => { joyRef.current.shoot = false; }}>A <span aria-hidden="true">🏀</span></button>
          <button type="button" className="min-h-11 w-[4.5rem] touch-none rounded-full bg-sky-600 text-xs font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "按鈕 B 傳回：射回聯盟區（按住連傳）", "Button B Pass: pass back to alliance zone (hold)")}
            onPointerDown={() => { joyRef.current.pass = true; }}
            onPointerUp={() => { joyRef.current.pass = false; }}
            onPointerLeave={() => { joyRef.current.pass = false; }}>B <span aria-hidden="true">📤</span> {L(lang, "傳回", "Pass")}</button>
          <button type="button" className="min-h-11 w-[4.5rem] touch-none rounded-full bg-violet-600 text-xs font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "按鈕 X 爬塔", "Button X climb")}
            onPointerDown={() => { joyRef.current.climb = true; }}
            onPointerUp={() => { joyRef.current.climb = false; }}
            onPointerLeave={() => { joyRef.current.climb = false; }}>X <span aria-hidden="true">🧗</span> {L(lang, "爬塔", "Climb")}</button>
        </div>
      </div>
    </div>
  );
}


/* ---------- 進階加工：3D 機具操作（每部件不同機具、不同玩法） ----------
   車架=雷射切割機拖切割頭沿框線；大吸球=帶鋸機推板材過鋸片走弧線；
   砲塔=CNC 銑床拖主軸繞圓；高吊掛=斜切鋸對準刻度壓下鋸片切兩刀。
   組裝=3D 空間拖曳零件到虛線幽靈位置（可旋轉視角）；校準=3D 鎖固工具按住放開。 */
const CUT_CONFIG: Record<PartKey, {
  tool: string; machine: [string, string]; instruction: [string, string]; scoreFactor: number;
}> = {
  chassis: { tool: "⚡", machine: ["雷射切割機", "laser cutter"], scoreFactor: 58,
    instruction: ["拖著雷射切割頭，沿發光框線切出車架板，轉角要俐落",
      "Drag the laser head along the glowing frame outline, crisp corners"] },
  intake: { tool: "🪚", machine: ["帶鋸機", "bandsaw"], scoreFactor: 68,
    instruction: ["鋸片固定不動——拖著板材慢慢推進，讓鋸片沿弧線切出支架",
      "The blade stays put — push the plate through it along the curve"] },
  shooter: { tool: "🌀", machine: ["CNC 銑床", "CNC mill"], scoreFactor: 48,
    instruction: ["拖著旋轉的主軸，繞圓銑出砲塔旋轉座，圓要順",
      "Drag the spinning spindle around the circle to mill the turret base"] },
  climber: { tool: "📐", machine: ["斜切鋸", "miter saw"], scoreFactor: 90,
    instruction: ["左右拖鋸片對準發光刻度，再往下拖壓下鋸片切斷吊桿，共切兩刀",
      "Slide the saw to the glowing mark, then drag down to chop — two cuts"] },
};
const SCREW_CONFIG: Record<PartKey, {
  target: [number, number]; duration: number; tool: string;
  action: [string, string]; gauge: [string, string]; warning: [string, string];
  points: [number, number, number][];
}> = {
  chassis: { target: [62, 80], duration: 1400, tool: "🔧",
    action: ["鎖輪組螺絲", "bolt wheel modules"], gauge: ["輪組鎖緊力道", "wheel bolt torque"],
    warning: ["太鬆輪子會晃、太緊軸承會卡", "Too loose wobbles; too tight binds the bearings"],
    points: [[-1.1, 0.62, -0.75], [1.1, 0.62, -0.75], [-1.1, 0.62, 0.75], [1.1, 0.62, 0.75]] },
  intake: { target: [55, 72], duration: 1900, tool: "🎚️",
    action: ["調皮帶張力", "tune belt tension"], gauge: ["皮帶張力", "belt tension"],
    warning: ["太鬆皮帶打滑、太緊滾輪轉不動", "Too loose slips; too tight stalls the roller"],
    points: [[-1.1, 0.75, 0], [0, 0.8, 0], [1.1, 0.75, 0]] },
  shooter: { target: [76, 90], duration: 1200, tool: "⚖️",
    action: ["鎖馬達校飛輪平衡", "bolt motor & balance flywheel"], gauge: ["飛輪平衡力道", "flywheel balance"],
    warning: ["力道不均飛輪會震、射球會歪", "Uneven force vibrates and skews shots"],
    points: [[-0.55, 0.55, -0.55], [0.55, 0.55, -0.55], [-0.55, 0.55, 0.55], [0.55, 0.55, 0.55]] },
  climber: { target: [80, 94], duration: 2100, tool: "🧗",
    action: ["拉緊繩索鎖棘輪", "tension rope & lock ratchet"], gauge: ["繩索張力", "rope tension"],
    warning: ["太鬆吊不起來、太緊繩索會受傷", "Too loose cannot lift; too tight damages rope"],
    points: [[-0.8, 1.55, 0], [0, 0.75, 0.35], [0.8, 1.55, 0]] },
};
const ASSEMBLE_3D: Record<PartKey, {
  icon: string; instruction: [string, string];
  targets: [number, number, number][];
}> = {
  chassis: { icon: "🛞",
    instruction: ["把四個全向輪拖到車架四角的幽靈位置，之後才能水平移動加旋轉",
      "Drag the four omni wheels to the ghost spots at the frame corners"],
    targets: [[-1.1, 0.34, -0.75], [1.1, 0.34, -0.75], [-1.1, 0.34, 0.75], [1.1, 0.34, 0.75]] },
  intake: { icon: "🌀",
    instruction: ["先放左右支架，再把大滾輪橫串進中間",
      "Place both arms, then thread the big roller across the middle"],
    targets: [[-1.1, 0.45, 0], [0, 0.45, 0], [1.1, 0.45, 0]] },
  shooter: { icon: "🎯",
    instruction: ["旋轉底座在下、飛輪在上、瞄準鏡頭朝前右邊",
      "Rotating base below, flywheel above, camera front-right"],
    targets: [[0, 0.28, 0], [0, 1.0, 0], [0.9, 0.9, 0.55]] },
  climber: { icon: "🪢",
    instruction: ["兩支高吊桿直立，絞盤放中間前方穿繩",
      "Stand both tall masts upright with the winch centered in front"],
    targets: [[-0.8, 0.85, 0], [0, 0.4, 0.4], [0.8, 0.85, 0]] },
};
function cyl(r: number, h: number, color: number, x = 0, y = 0, z = 0, seg = 18) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg),
    new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3 }));
  m.position.set(x, y, z); m.castShadow = true; return m;
}
function labelSprite(text: string, bg = "rgba(2,6,23,0.78)") {
  const c = document.createElement("canvas"); c.width = 320; c.height = 84;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(6, 8, 308, 68, 20); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 160, 44);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  sp.scale.set(1.25, 0.33, 1); return sp;
}
/** 進階部件的 3D 零件模型（組裝拖曳與校準共用） */
function makeWorkshopPiece(partKey: PartKey, index: number) {
  const g = new THREE.Group();
  const colors = [0x38bdf8, 0xf59e0b, 0x34d399, 0xa78bfa];
  const c = colors[index % colors.length];
  if (partKey === "chassis") { // 全向輪
    const tire = cyl(0.34, 0.2, 0x0f172a); tire.rotation.z = Math.PI / 2; g.add(tire);
    const hub = cyl(0.13, 0.24, c); hub.rotation.z = Math.PI / 2; g.add(hub);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }));
      dot.position.set(0.11, Math.sin(a) * 0.29, Math.cos(a) * 0.29); g.add(dot);
    }
    g.add(box(0.3, 0.16, 0.3, c, 0, 0.38, 0)); // 馬達座
  } else if (partKey === "intake" && index === 1) { // 大滾輪
    const roller = cyl(0.3, 1.9, 0xf59e0b); roller.rotation.z = Math.PI / 2; g.add(roller);
    for (const x of [-0.7, -0.25, 0.25, 0.7]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 }));
      ring.rotation.y = Math.PI / 2; ring.position.x = x; g.add(ring);
    }
  } else if (partKey === "intake") { // 支架（弧形兩段）
    const lower = box(0.16, 0.85, 0.3, c, 0, -0.1, 0.12); lower.rotation.x = 0.35; g.add(lower);
    const upper = box(0.16, 0.7, 0.3, c, 0, 0.32, -0.12); upper.rotation.x = -0.3; g.add(upper);
    const axle = cyl(0.09, 0.3, 0x334155, 0, 0.05, 0); axle.rotation.z = Math.PI / 2; g.add(axle);
  } else if (partKey === "shooter" && index === 0) { // 旋轉底座
    g.add(cyl(0.72, 0.3, 0x475569, 0, -0.05, 0, 24));
    g.add(cyl(0.55, 0.24, c, 0, 0.2, 0, 24));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.add(box(0.1, 0.12, 0.1, 0xfacc15, Math.cos(a) * 0.68, -0.05, Math.sin(a) * 0.68));
    }
  } else if (partKey === "shooter" && index === 1) { // 飛輪＋砲管
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.14, 12, 28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 }));
    wheel.castShadow = true; g.add(wheel);
    const hub = cyl(0.14, 0.3, c); hub.rotation.x = Math.PI / 2; g.add(hub);
    for (let i = 0; i < 3; i++) {
      const spoke = box(0.09, 0.78, 0.08, c); spoke.rotation.z = (i / 3) * Math.PI; g.add(spoke);
    }
    const barrel = box(0.26, 0.26, 0.7, 0x334155, 0, 0.18, 0.55); barrel.rotation.x = -0.35; g.add(barrel);
  } else if (partKey === "shooter") { // 瞄準鏡頭
    g.add(box(0.42, 0.34, 0.42, 0x0f172a));
    const lens = cyl(0.13, 0.18, 0x38bdf8, 0, 0.02, 0.28); lens.rotation.x = Math.PI / 2; g.add(lens);
    const eye = cyl(0.07, 0.2, 0x020617, 0, 0.02, 0.3); eye.rotation.x = Math.PI / 2; g.add(eye);
    g.add(box(0.1, 0.4, 0.1, c, 0, -0.36, 0));
  } else if (partKey === "climber" && index === 1) { // 絞盤
    const drum = cyl(0.3, 0.8, 0x92400e); drum.rotation.z = Math.PI / 2; g.add(drum);
    for (const x of [-0.45, 0.45]) {
      const flange = cyl(0.42, 0.08, c, x, 0, 0); flange.rotation.z = Math.PI / 2; g.add(flange);
    }
    for (let i = 0; i < 4; i++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 }));
      wrap.rotation.y = Math.PI / 2; wrap.position.x = -0.24 + i * 0.16; g.add(wrap);
    }
  } else { // 高吊桿
    g.add(box(0.18, 1.7, 0.18, 0x94a3b8));
    g.add(box(0.26, 0.14, 0.26, c, 0, 0.88, 0));
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 18, Math.PI * 1.4),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.5 }));
    hook.position.set(0, 1.05, 0); hook.rotation.z = 2.4; hook.castShadow = true; g.add(hook);
    for (const y of [-0.55, 0, 0.55]) g.add(box(0.24, 0.08, 0.24, c, 0, y, 0));
  }
  g.traverse((o) => { o.userData.pieceIndex = index; });
  return g;
}
function Workshop3D({ lang, part, stage, value, onDone }: {
  lang: Lang; part: (typeof WORKSHOP_PARTS)[number]; stage: WorkshopStage;
  value: number | null; onDone: (score: number) => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [resetKey, setResetKey] = useState(0);
  const [progress, setProgress] = useState(0); // 0–100
  const [score, setScore] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [gauge, setGauge] = useState(0);
  const [placed, setPlaced] = useState<boolean[]>(() => part.pieces.map(() => false));
  const [touched, setTouched] = useState(false);
  const onDoneRef = useRef(onDone); onDoneRef.current = onDone;
  // 加工機具操作按鈕（方向/按住/旋轉視角）；組裝維持拖曳、無按鈕
  const actionRef = useRef<{ rotate: (d: number) => void;
    holdStart: () => void; holdEnd: () => void; nudgeCut: (dx: number, dz: number) => void }>(
    { rotate: () => {}, holdStart: () => {}, holdEnd: () => {}, nudgeCut: () => {} });
  const partKey = part.key;
  const cutCfg = CUT_CONFIG[partKey];
  const screwCfg = SCREW_CONFIG[partKey];
  const asmCfg = ASSEMBLE_3D[partKey];
  const reset = () => {
    setScore(null); setProgress(0); setNote(""); setGauge(0);
    setPlaced(part.pieces.map(() => false)); setResetKey((k) => k + 1);
  };

  useEffect(() => {
    const el = mountRef.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // 中階手機可玩：像素比上限 1.5
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none"; // 手機觸控拖曳不捲頁
    renderer.domElement.style.cursor = "grab";
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x475569, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(4, 7, 4); sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.left = -4; sun.shadow.camera.right = 4;
    sun.shadow.camera.top = 4; sun.shadow.camera.bottom = -4;
    scene.add(sun);
    // 工作台＋洞洞板背景
    const bench = box(6.2, 0.18, 4.2, 0xb45309, 0, -0.09, 0); bench.receiveShadow = true; scene.add(bench);
    scene.add(box(6.2, 0.1, 4.2, 0x92400e, 0, -0.24, 0));
    for (const [x, z] of [[-2.8, -1.8], [2.8, -1.8], [-2.8, 1.8], [2.8, 1.8]] as const)
      scene.add(box(0.18, 1.1, 0.18, 0x57534e, x, -0.8, z));
    const peg = box(6.2, 3.0, 0.1, 0x334155, 0, 1.5, -2.15); scene.add(peg);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 11; c++)
      scene.add(box(0.07, 0.07, 0.04, 0x1e293b, -2.7 + c * 0.54, 0.45 + r * 0.55, -2.08));
    const title = labelSprite(`${part.emoji} ${L(lang, part.name[0], part.name[1])}`);
    title.position.set(-2.1, 2.75, -1.9); scene.add(title);

    // 火花/碎屑粒子池（共用幾何材質，中階手機不卡）
    interface Spark { m: THREE.Mesh; vel: THREE.Vector3; life: number }
    const sparks: Spark[] = [];
    const sparkGeo = new THREE.SphereGeometry(0.035, 6, 5);
    const sparkMats = [0xfacc15, 0xfb923c, 0xe2e8f0].map((c) => new THREE.MeshBasicMaterial({ color: c }));
    const spawnSparks = (pos: THREE.Vector3, n = 5) => {
      for (let i = 0; i < n && sparks.length < 90; i++) {
        const m = new THREE.Mesh(sparkGeo, sparkMats[i % sparkMats.length]);
        m.position.copy(pos); scene.add(m);
        sparks.push({ m, life: 0.55, vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4) });
      }
    };

    let finished = false;
    const finish = (s: number) => {
      if (finished) return; finished = true;
      const clamped = Math.max(25, Math.min(100, Math.round(s)));
      setScore(clamped); setProgress(100); gameAudio.finish(); onDoneRef.current(clamped);
    };
    const report = (pct: number) => setProgress((prev) =>
      Math.abs(prev - Math.round(pct)) >= 1 ? Math.round(pct) : prev);

    /* ---- 各階段場景與互動 ---- */
    let tickExtra: (dt: number, now: number) => void = () => {};
    let pointerDown: (e: PointerEvent, pt: THREE.Vector3 | null) => void = () => {};
    let pointerMove: (e: PointerEvent, pt: THREE.Vector3 | null) => void = () => {};
    let pointerUp: () => void = () => {};
    const raycaster = new THREE.Raycaster();
    const planeY = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    let camAngle = 0.62, camDist = 7.4, camH = 4.4;
    actionRef.current.rotate = (d) => { camAngle += d; };
    const pointerPoint = (e: PointerEvent): THREE.Vector3 | null => {
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const out = new THREE.Vector3();
      return raycaster.ray.intersectPlane(planeY, out) ? out : null;
    };
    const pick = (e: PointerEvent, objs: THREE.Object3D[]) => {
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(objs, true);
      return hits.length ? hits[0].object : null;
    };
    const pathLine = (pts: THREE.Vector3[], color: number, dashed = true) => {
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, dashed
        ? new THREE.LineDashedMaterial({ color, dashSize: 0.14, gapSize: 0.1, linewidth: 2 })
        : new THREE.LineBasicMaterial({ color }));
      line.computeLineDistances(); return line;
    };

    if (stage === "cut" && partKey !== "climber") {
      // 路徑型機具：雷射（框線）/ 帶鋸（推板走弧線）/ CNC（繞圓）
      const checkpoints: THREE.Vector3[] = [];
      if (partKey === "chassis") {
        const corners: [number, number][] = [[-1.25, -0.75], [1.25, -0.75], [1.25, 0.75], [-1.25, 0.75]];
        for (let eIdx = 0; eIdx < 4; eIdx++) {
          const [x1, z1] = corners[eIdx], [x2, z2] = corners[(eIdx + 1) % 4];
          const n = eIdx % 2 === 0 ? 8 : 5;
          for (let i = 0; i < n; i++)
            checkpoints.push(new THREE.Vector3(x1 + (x2 - x1) * (i / n), 0.1, z1 + (z2 - z1) * (i / n)));
        }
      } else if (partKey === "intake") {
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          checkpoints.push(new THREE.Vector3(-1.2 + t * 2.4, 0.1, 0.5 * Math.sin(t * Math.PI * 1.35)));
        }
      } else {
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          checkpoints.push(new THREE.Vector3(Math.cos(a) * 0.85, 0.26, Math.sin(a) * 0.85));
        }
      }
      let idx = 0, devSum = 0, devN = 0, active = false;
      const toolPos = checkpoints[0].clone();
      const toolTarget = checkpoints[0].clone();
      let plateGroup: THREE.Group | null = null;
      let headGroup: THREE.Group | null = null;
      let spinner: THREE.Object3D | null = null;
      if (partKey === "chassis") { // 雷射切割機：龍門架＋切割頭＋紅色光束
        scene.add(box(3.4, 0.12, 2.4, 0x475569, 0, 0.02, 0)); // 切割床
        const plate = box(3.0, 0.07, 2.0, 0x93c5fd, 0, 0.08, 0); plate.receiveShadow = true; scene.add(plate);
        for (const z of [-1.15, 1.15]) scene.add(box(3.4, 0.14, 0.14, 0x1e293b, 0, 0.55, z));
        headGroup = new THREE.Group();
        headGroup.add(box(0.22, 0.16, 2.5, 0xf59e0b, 0, 0.62, 0)); // 龍門橫樑（隨頭 X 移動）
        const carriage = box(0.42, 0.34, 0.42, 0xdc2626, 0, 0.62, 0); carriage.name = "carriage";
        headGroup.add(carriage);
        const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 14),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 }));
        nozzle.rotation.x = Math.PI; nozzle.position.y = 0.32; nozzle.name = "nozzle"; headGroup.add(nozzle);
        const beam = cyl(0.022, 0.24, 0xef4444, 0, 0.12, 0, 8);
        (beam.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(0xef4444);
        beam.name = "beam"; headGroup.add(beam);
        scene.add(headGroup);
        scene.add(pathLine([...checkpoints, checkpoints[0]], 0x2563eb));
      } else if (partKey === "intake") { // 帶鋸機：機身＋固定鋸片，板材被推動
        scene.add(box(0.7, 2.2, 0.8, 0x166534, 0, 1.1, -1.25)); // 機柱
        scene.add(box(0.7, 0.5, 1.5, 0x15803d, 0, 2.15, -0.6)); // 上臂
        scene.add(box(2.6, 0.1, 2.2, 0x78716c, 0, 0.0, 0.25)); // 鋸台
        const blade = box(0.035, 1.5, 0.16, 0xe2e8f0, 0, 0.85, 0);
        (blade.material as THREE.MeshStandardMaterial).metalness = 0.85;
        scene.add(blade); spinner = blade;
        scene.add(box(0.3, 0.5, 0.34, 0xfacc15, 0, 1.45, 0)); // 護罩
        const bladeLabel = labelSprite(L(lang, "🪚 鋸片在這裡", "🪚 Blade here"), "rgba(22,101,52,0.85)");
        bladeLabel.position.set(0, 2.0, 0.35); scene.add(bladeLabel);
        plateGroup = new THREE.Group();
        const plate = box(2.9, 0.08, 1.8, 0xd6c9a8, 0, 0.06, 0); plate.receiveShadow = true;
        plateGroup.add(plate);
        plateGroup.add(pathLine(checkpoints, 0x166534));
        plateGroup.position.set(-checkpoints[0].x, 0.06, -checkpoints[0].z);
        scene.add(plateGroup);
      } else { // CNC 銑床：圓形毛坯＋旋轉主軸
        scene.add(box(3.2, 0.16, 2.6, 0x475569, 0, 0.02, 0));
        for (let i = -2; i <= 2; i++) scene.add(box(3.2, 0.04, 0.08, 0x1e293b, 0, 0.11, i * 0.5));
        const blank = cyl(1.1, 0.24, 0xc0c8d4, 0, 0.14, 0, 36); blank.receiveShadow = true; scene.add(blank);
        scene.add(box(0.8, 2.4, 0.7, 0x1d4ed8, 0, 1.2, -1.55)); // 立柱
        scene.add(box(0.7, 0.55, 1.7, 0x2563eb, 0, 2.3, -0.8)); // 主軸箱臂
        headGroup = new THREE.Group();
        const motor = cyl(0.3, 0.75, 0x334155, 0, 0.95, 0, 20); headGroup.add(motor);
        const bit = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 12),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.7 }));
        bit.rotation.x = Math.PI; bit.position.y = 0.42; bit.name = "bit"; headGroup.add(bit);
        spinner = bit;
        scene.add(headGroup);
        scene.add(pathLine([...checkpoints, checkpoints[0]], 0x7c3aed));
      }
      // 路徑發光點＋下一個目標標記（線太細時也看得清楚往哪走）
      const dotColor = partKey === "chassis" ? 0x2563eb : partKey === "intake" ? 0x16a34a : 0x7c3aed;
      const dotGeo = new THREE.SphereGeometry(0.045, 8, 6);
      const dotMat = new THREE.MeshStandardMaterial({ color: dotColor, emissive: dotColor, emissiveIntensity: 0.85 });
      checkpoints.forEach((cp, i) => {
        if (i % 2) return;
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(cp.x, cp.y + 0.05, cp.z);
        if (plateGroup) plateGroup.add(dot); else scene.add(dot);
      });
      const nextMarker = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 1.1 }));
      scene.add(nextMarker);
      // 切痕（橘色線跟著工具走）
      const trailMax = 700;
      const trailPos = new Float32Array(trailMax * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
      trailGeo.setDrawRange(0, 0);
      const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xf97316 }));
      scene.add(trail);
      let trailN = 0, lastTrail = new THREE.Vector3(99, 99, 99);
      const dragOffset = new THREE.Vector3();
      pointerDown = (_e, pt) => {
        if (!pt || finished) return; active = true;
        if (plateGroup) dragOffset.copy(pt).sub(plateGroup.position);
        else toolTarget.set(THREE.MathUtils.clamp(pt.x, -1.7, 1.7), toolPos.y,
          THREE.MathUtils.clamp(pt.z, -1.2, 1.2));
      };
      pointerMove = (_e, pt) => {
        if (!active || !pt || finished) return;
        if (plateGroup) {
          plateGroup.position.x = THREE.MathUtils.clamp(pt.x - dragOffset.x, -2.4, 2.4);
          plateGroup.position.z = THREE.MathUtils.clamp(pt.z - dragOffset.z, -1.6, 1.6);
        } else {
          toolTarget.set(THREE.MathUtils.clamp(pt.x, -1.7, 1.7), toolPos.y,
            THREE.MathUtils.clamp(pt.z, -1.2, 1.2));
        }
      };
      pointerUp = () => { active = false; };
      // 拖曳替代（WCAG 2.5.7）：方向按鈕一步步移動工具/板材，
      // 每按一下短暫啟動切割判定，與拖曳共用同一套檢查點與計分。
      let nudgeTimer: ReturnType<typeof setTimeout> | undefined;
      actionRef.current.nudgeCut = (dx, dz) => {
        if (finished) return;
        const step = 0.18;
        if (plateGroup) {
          plateGroup.position.x = THREE.MathUtils.clamp(plateGroup.position.x - dx * step, -2.4, 2.4);
          plateGroup.position.z = THREE.MathUtils.clamp(plateGroup.position.z - dz * step, -1.6, 1.6);
        } else {
          toolTarget.set(THREE.MathUtils.clamp(toolTarget.x + dx * step, -1.7, 1.7), toolPos.y,
            THREE.MathUtils.clamp(toolTarget.z + dz * step, -1.2, 1.2));
        }
        active = true;
        clearTimeout(nudgeTimer);
        nudgeTimer = setTimeout(() => { active = false; }, 400);
      };
      tickExtra = (dt) => {
        if (spinner && partKey === "shooter") spinner.rotation.y += dt * (active ? 22 : 6);
        if (spinner && partKey === "intake") spinner.position.y = 0.85 + Math.sin(performance.now() * 0.09) * 0.012;
        // 工具實際位置（帶鋸：鋸片在板材座標的位置）
        const toolWorld = plateGroup
          ? new THREE.Vector3(-plateGroup.position.x, 0.1, -plateGroup.position.z)
          : toolPos;
        if (!plateGroup) toolPos.lerp(toolTarget, Math.min(1, dt * 10));
        if (headGroup) {
          headGroup.position.set(toolPos.x, 0, 0);
          const carriage = headGroup.getObjectByName("carriage");
          const nozzle = headGroup.getObjectByName("nozzle");
          const beam = headGroup.getObjectByName("beam");
          const bit = headGroup.getObjectByName("bit");
          if (carriage) carriage.position.z = toolPos.z;
          if (nozzle) nozzle.position.z = toolPos.z;
          if (beam) { beam.position.z = toolPos.z; beam.visible = active && !finished; }
          if (bit) bit.position.z = 0;
          if (partKey === "shooter") headGroup.position.z = toolPos.z;
        }
        if (idx < checkpoints.length) {
          const cp = checkpoints[idx];
          nextMarker.position.set(cp.x + (plateGroup?.position.x ?? 0), cp.y + 0.14,
            cp.z + (plateGroup?.position.z ?? 0));
          nextMarker.scale.setScalar(1 + Math.sin(performance.now() * 0.01) * 0.3);
          nextMarker.visible = !finished;
        } else nextMarker.visible = false;
        if (active && !finished && idx < checkpoints.length) {
          const cp = checkpoints[idx];
          const prev = idx === 0 ? cp : checkpoints[idx - 1];
          // 到目前線段的距離當偏差
          const seg = cp.clone().sub(prev); const len2 = seg.lengthSq() || 1;
          const t = THREE.MathUtils.clamp(toolWorld.clone().sub(prev).dot(seg) / len2, 0, 1);
          const closest = prev.clone().add(seg.multiplyScalar(t));
          devSum += Math.hypot(toolWorld.x - closest.x, toolWorld.z - closest.z); devN++;
          while (idx < checkpoints.length &&
            Math.hypot(toolWorld.x - checkpoints[idx].x, toolWorld.z - checkpoints[idx].z) < 0.42) idx++;
          report((idx / checkpoints.length) * 100);
          const sparkAt = plateGroup ? new THREE.Vector3(0, 0.18, 0)
            : new THREE.Vector3(toolPos.x, 0.16, toolPos.z);
          if (Math.random() < 0.75) spawnSparks(sparkAt, 4);
          if (trailN < trailMax && sparkAt.distanceTo(lastTrail) > 0.07) {
            const p = plateGroup
              ? new THREE.Vector3(toolWorld.x, 0.16, toolWorld.z).add(plateGroup.position)
              : sparkAt;
            trailPos[trailN * 3] = p.x; trailPos[trailN * 3 + 1] = 0.16; trailPos[trailN * 3 + 2] = p.z;
            trailN++; trailGeo.setDrawRange(0, trailN);
            (trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
            lastTrail.copy(sparkAt);
          }
          if (idx >= checkpoints.length) {
            const avg = devN ? devSum / devN : 0.4;
            finish(100 - avg * cutCfg.scoreFactor);
          }
        }
      };
    } else if (stage === "cut") { // 高吊掛：斜切鋸（對準刻度＋壓下鋸片，兩刀）
      scene.add(box(4.4, 0.16, 1.6, 0x475569, 0, 0.0, 0.15));
      scene.add(box(4.4, 0.5, 0.12, 0x334155, 0, 0.3, -0.55)); // 靠山
      const bar = box(3.6, 0.22, 0.22, 0x94a3b8, 0, 0.2, 0); scene.add(bar);
      const marks = [-0.85, 0.85];
      const markRings = marks.map((mx) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.9 }));
        ring.rotation.y = Math.PI / 2; ring.position.set(mx, 0.2, 0); scene.add(ring); return ring;
      });
      const saw = new THREE.Group();
      const disc = cyl(0.58, 0.05, 0xe2e8f0, 0, 0, 0, 36); disc.rotation.z = Math.PI / 2; saw.add(disc);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        saw.add(box(0.06, 0.09, 0.09, 0x94a3b8, 0, Math.sin(a) * 0.58, Math.cos(a) * 0.58));
      }
      const guard = box(0.16, 0.4, 1.0, 0xdc2626, 0, 0.42, 0); saw.add(guard);
      saw.add(box(0.14, 0.14, 0.8, 0x1e293b, 0, 0.68, 0.45)); // 把手
      scene.add(saw);
      scene.add(box(0.5, 1.6, 0.5, 0x7c2d12, -2.0, 0.8, -0.4)); // 機身柱
      let cutIdx = 0, sawX = -1.7, depth = 0, devSum = 0, dragging = false;
      let startClient = { x: 0, y: 0 }, startSawX = sawX, startDepth = 0;
      const cutPieces: THREE.Mesh[] = [];
      pointerDown = (e) => {
        if (finished) return; dragging = true;
        startClient = { x: e.clientX, y: e.clientY }; startSawX = sawX; startDepth = depth;
      };
      const completeCutIfDeep = () => {
        if (depth >= 0.98 && cutIdx < marks.length) {
          devSum += Math.abs(sawX - marks[cutIdx]);
          markRings[cutIdx].visible = false;
          const piece = box(0.75, 0.22, 0.22, 0xcbd5e1, marks[cutIdx] + (cutIdx === 0 ? -0.45 : 0.45), 0.2, 0.35);
          scene.add(piece); cutPieces.push(piece);
          spawnSparks(new THREE.Vector3(sawX, 0.25, 0), 16);
          cutIdx++; depth = 0; startDepth = 0; startSawX = sawX;
          report((cutIdx / marks.length) * 100);
          setNote(cutIdx < marks.length
            ? L(lang, `切好一刀！再對準第 ${cutIdx + 1} 個綠色刻度壓下鋸片`, `One cut done! Line up mark ${cutIdx + 1} and chop again`)
            : "");
          if (cutIdx >= marks.length) finish(100 - (devSum / marks.length) * cutCfg.scoreFactor);
          return true;
        }
        return false;
      };
      pointerMove = (e) => {
        if (!dragging || finished) return;
        sawX = THREE.MathUtils.clamp(startSawX + (e.clientX - startClient.x) * 0.008, -1.8, 1.8);
        depth = THREE.MathUtils.clamp(startDepth + (e.clientY - startClient.y) * 0.006, 0, 1);
        if (completeCutIfDeep()) startClient = { x: e.clientX, y: e.clientY };
      };
      // 拖曳替代（WCAG 2.5.7）：左右鈕移鋸片、上下鈕壓下/抬起，
      // 與拖曳共用同一套切斷判定與計分。
      actionRef.current.nudgeCut = (dx, dz) => {
        if (finished) return;
        sawX = THREE.MathUtils.clamp(sawX + dx * 0.15, -1.8, 1.8);
        depth = THREE.MathUtils.clamp(depth + dz * 0.25, 0, 1);
        completeCutIfDeep();
      };
      pointerUp = () => { dragging = false; if (depth < 0.98) depth = Math.max(0, depth - 0.4); };
      tickExtra = (dt) => {
        saw.position.set(sawX, 1.02 - depth * 0.72, 0);
        disc.rotation.x += dt * (dragging ? 26 : 8);
        markRings.forEach((ring, i) => {
          if (ring.visible) ring.scale.setScalar(i === cutIdx ? 1 + Math.sin(performance.now() * 0.008) * 0.18 : 0.8);
        });
        for (const piece of cutPieces) {
          if (piece.position.y > 0.12) { piece.position.y -= dt * 0.7; piece.rotation.z += dt * 1.6; }
        }
        if (dragging && depth > 0.55 && Math.random() < 0.8)
          spawnSparks(new THREE.Vector3(sawX, 0.28, 0), 5);
      };
    } else if (stage === "assemble") { // 3D 拖曳零件組裝
      camDist = 6.9; camH = 4.3;
      // 底座/骨架（已固定在工作台上）
      if (partKey === "chassis") {
        const frame = box(2.5, 0.16, 1.8, 0x334155, 0, 0.52, 0); frame.receiveShadow = true; scene.add(frame);
        scene.add(box(2.7, 0.1, 0.14, 0x2563eb, 0, 0.42, 0.95));
        scene.add(box(2.7, 0.1, 0.14, 0x2563eb, 0, 0.42, -0.95));
      } else if (partKey === "intake") {
        scene.add(box(2.9, 0.14, 1.1, 0x57534e, 0, 0.08, 0));
        scene.add(box(2.9, 0.5, 0.12, 0x78716c, 0, 0.35, -0.55));
      } else if (partKey === "shooter") {
        const table = cyl(1.15, 0.16, 0x475569, 0, 0.08, 0, 28); table.receiveShadow = true; scene.add(table);
        scene.add(box(0.16, 0.9, 0.16, 0x334155, 0.9, 0.45, 0.55));
      } else {
        scene.add(box(2.4, 0.16, 1.2, 0x334155, 0, 0.08, 0.1));
      }
      const tray = box(4.6, 0.1, 1.15, 0x92400e, 0, 0.03, 1.95); scene.add(tray);

      const pieces: THREE.Group[] = [];
      const ghosts: THREE.Group[] = [];
      const rings: THREE.Mesh[] = [];
      const starts: THREE.Vector3[] = [];
      const placedFlags = part.pieces.map(() => false);
      let mistakes = 0, selected: number | null = null, dragging: number | null = null;
      let rotating = false, lastClientX = 0;
      const dragOffset = new THREE.Vector3();
      const returning = new Map<number, THREE.Vector3>();
      part.pieces.forEach((pieceName, i) => {
        const target = new THREE.Vector3(...asmCfg.targets[i]);
        const ghostPiece = makeWorkshopPiece(partKey, i);
        ghostPiece.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) mesh.material = new THREE.MeshBasicMaterial({
            color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.5 });
          o.userData.ghostIndex = i;
        });
        ghostPiece.position.copy(target); scene.add(ghostPiece); ghosts.push(ghostPiece);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 28),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 }));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(target.x, Math.max(0.06, target.y - 0.42), target.z);
        ring.name = `ring${i}`; scene.add(ring); rings.push(ring);
        const piece = makeWorkshopPiece(partKey, i);
        const start = new THREE.Vector3((i - (part.pieces.length - 1) / 2) * 1.35, 0.45, 1.95);
        starts.push(start); piece.position.copy(start); scene.add(piece); pieces.push(piece);
        const lbl = labelSprite(L(lang, pieceName[0], pieceName[1]));
        lbl.scale.set(0.88, 0.24, 1); lbl.position.set(0, 0.72, 0); piece.add(lbl);
      });
      const tryDrop = (i: number) => {
        rings[i].scale.setScalar(1); ghosts[i].scale.setScalar(1);
        const target = new THREE.Vector3(...asmCfg.targets[i]);
        const p = pieces[i].position;
        if (Math.hypot(p.x - target.x, p.z - target.z) < 0.62) {
          pieces[i].position.copy(target); placedFlags[i] = true; selected = null;
          ghosts[i].visible = false;
          const ring = scene.getObjectByName(`ring${i}`) as THREE.Mesh | undefined;
          if (ring) (ring.material as THREE.MeshStandardMaterial).color.set(0x22c55e);
          setPlaced([...placedFlags]);
          report((placedFlags.filter(Boolean).length / placedFlags.length) * 100);
          spawnSparks(target.clone().add(new THREE.Vector3(0, 0.4, 0)), 10);
          gameAudio.snap();
          setNote(L(lang, `✅ ${part.pieces[i][0]}裝好了！`, `✅ ${part.pieces[i][1]} mounted!`));
          if (placedFlags.every(Boolean)) finish(Math.max(40, 100 - mistakes * 12));
        } else {
          mistakes++; gameAudio.error(); returning.set(i, starts[i].clone());
          setNote(L(lang, `放錯位置彈回來了（${mistakes} 次），對準發光幽靈位置再放`,
            `Wrong spot — it bounced back (${mistakes}). Aim for the glowing ghost`));
        }
      };
      pointerDown = (e, pt) => {
        if (finished) return;
        const hitPiece = pick(e, pieces.filter((_, i) => !placedFlags[i]));
        if (hitPiece && typeof hitPiece.userData.pieceIndex === "number") {
          dragging = hitPiece.userData.pieceIndex; selected = dragging;
          returning.delete(dragging);
          if (pt) dragOffset.copy(pt).sub(pieces[dragging].position);
          pieces[dragging].position.y = Math.max(pieces[dragging].position.y, 0.9);
          return;
        }
        const hitGhost = pick(e, ghosts.filter((_, i) => !placedFlags[i]));
        if (hitGhost && selected !== null && !placedFlags[selected]) {
          if (hitGhost.userData.ghostIndex === selected) {
            pieces[selected].position.set(asmCfg.targets[selected][0],
              asmCfg.targets[selected][1], asmCfg.targets[selected][2]);
            tryDrop(selected); return;
          }
          mistakes++;
          setNote(L(lang, "那是別的零件的位置喔，先點正確的幽靈位置",
            "That ghost spot belongs to another piece"));
          return;
        }
        rotating = true; lastClientX = e.clientX; // 拖背景旋轉視角
      };
      pointerMove = (e, pt) => {
        if (dragging !== null && pt) {
          pieces[dragging].position.x = THREE.MathUtils.clamp(pt.x - dragOffset.x, -2.8, 2.8);
          pieces[dragging].position.z = THREE.MathUtils.clamp(pt.z - dragOffset.z, -1.7, 2.5);
          pieces[dragging].position.y = 0.95;
          // 接近定位點高亮：光環變綠放大、幽靈放大，放手即吸附
          const tgt = asmCfg.targets[dragging];
          const near = Math.hypot(pieces[dragging].position.x - tgt[0],
            pieces[dragging].position.z - tgt[2]) < 0.62;
          const ringMat = rings[dragging].material as THREE.MeshStandardMaterial;
          ringMat.color.set(near ? 0x22c55e : 0x38bdf8);
          ringMat.emissive.set(near ? 0x16a34a : 0x0284c7);
          rings[dragging].scale.setScalar(near ? 1.35 : 1);
          ghosts[dragging].scale.setScalar(near ? 1.12 : 1);
        } else if (rotating) {
          camAngle += (e.clientX - lastClientX) * 0.01; lastClientX = e.clientX;
        }
      };
      pointerUp = () => {
        if (dragging !== null) { tryDrop(dragging); dragging = null; }
        rotating = false;
      };
      tickExtra = (dt) => {
        ghosts.forEach((g, i) => { if (g.visible) g.rotation.y += dt * 0.7; });
        for (const [i, dest] of [...returning]) {
          pieces[i].position.lerp(dest, Math.min(1, dt * 7));
          if (pieces[i].position.distanceTo(dest) < 0.05) returning.delete(i);
        }
      };
    } else { // screw：3D 鎖固/校準（組裝好的部件＋工具壓下旋轉）
      if (partKey === "chassis") scene.add(box(2.5, 0.16, 1.8, 0x334155, 0, 0.52, 0));
      if (partKey === "intake") scene.add(box(2.9, 0.14, 1.1, 0x57534e, 0, 0.08, 0));
      if (partKey === "shooter") scene.add(cyl(1.15, 0.16, 0x475569, 0, 0.08, 0, 28));
      if (partKey === "climber") scene.add(box(2.4, 0.16, 1.2, 0x334155, 0, 0.08, 0.1));
      part.pieces.forEach((_, i) => {
        const piece = makeWorkshopPiece(partKey, i);
        piece.position.set(asmCfg.targets[i][0], asmCfg.targets[i][1], asmCfg.targets[i][2]);
        scene.add(piece);
      });
      const points = screwCfg.points.map((p) => new THREE.Vector3(...p));
      const heads = points.map((p) => {
        const head = cyl(0.17, 0.12, 0xe2e8f0, p.x, p.y, p.z, 6);
        scene.add(head);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 }));
        ring.rotation.x = Math.PI / 2; ring.position.copy(p).y += 0.05; scene.add(ring);
        return { head, ring };
      });
      const driver = new THREE.Group();
      driver.add(cyl(0.16, 0.55, 0xdc2626, 0, 0.75, 0, 14)); // 把手
      driver.add(cyl(0.05, 0.55, 0x94a3b8, 0, 0.28, 0, 10)); // 軸
      const bit = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.3 }));
      bit.rotation.x = Math.PI; bit.position.y = -0.05; driver.add(bit);
      scene.add(driver);
      let activeIdx = 0, holding = false, holdT0 = 0, gaugeVal = 0;
      const scores: (number | null)[] = points.map(() => null);
      const holdStart = () => {
        if (finished || holding || activeIdx >= points.length) return;
        holding = true; holdT0 = performance.now();
      };
      const holdEnd = () => {
        if (!holding) return; holding = false;
        const [lo, hi] = screwCfg.target;
        const s = gaugeVal >= lo && gaugeVal <= hi ? 100
          : gaugeVal < lo ? Math.round(40 + (gaugeVal / lo) * 45)
          : Math.max(25, Math.round(100 - (gaugeVal - hi) * 5));
        scores[activeIdx] = s;
        (heads[activeIdx].head.material as THREE.MeshStandardMaterial).color.set(s >= 85 ? 0x22c55e : 0xf59e0b);
        heads[activeIdx].ring.visible = false;
        spawnSparks(points[activeIdx].clone().add(new THREE.Vector3(0, 0.15, 0)), 8);
        activeIdx++; gaugeVal = 0; setGauge(0);
        report((activeIdx / points.length) * 100);
        if (activeIdx >= points.length)
          finish(scores.reduce((a, b) => a + (b ?? 0), 0) / scores.length);
      };
      actionRef.current.holdStart = holdStart;
      actionRef.current.holdEnd = holdEnd;
      pointerDown = () => holdStart();
      pointerUp = () => holdEnd();
      tickExtra = (dt) => {
        const target = points[Math.min(activeIdx, points.length - 1)];
        driver.position.lerp(new THREE.Vector3(target.x, target.y + 0.32 - gaugeVal * 0.0016, target.z),
          Math.min(1, dt * 8));
        if (holding) {
          gaugeVal = Math.min(100, ((performance.now() - holdT0) / screwCfg.duration) * 100);
          setGauge(Math.round(gaugeVal));
          driver.rotation.y += dt * 14;
          if (gaugeVal >= 100) holdEnd();
        }
        heads.forEach(({ ring }, i) => {
          if (ring.visible) ring.scale.setScalar(i === activeIdx
            ? 1 + Math.sin(performance.now() * 0.008) * 0.2 : 0.75);
        });
      };
    }

    const onPointerDown = (e: PointerEvent) => {
      renderer.domElement.setPointerCapture(e.pointerId);
      if (stage === "cut") gameAudio.cut();
      pointerDown(e, pointerPoint(e));
    };
    const onPointerMove = (e: PointerEvent) => { if (e.buttons) pointerMove(e, pointerPoint(e)); };
    const onPointerUp = () => pointerUp();
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    let onScreen = true;
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }) : null;
    io?.observe(el);
    let raf = 0; const clock = new THREE.Clock();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!onScreen || document.hidden) return; // 離屏/背景暫停，省電省記憶體
      tickExtra(dt, performance.now());
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i]; sp.life -= dt;
        sp.vel.y -= dt * 6; sp.m.position.addScaledVector(sp.vel, dt);
        if (sp.life <= 0) { scene.remove(sp.m); sparks.splice(i, 1); }
      }
      const w = el.clientWidth || 360, h = el.clientHeight || 340;
      if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) {
        renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      }
      camera.position.set(Math.sin(camAngle) * camDist, camH, Math.cos(camAngle) * camDist);
      camera.lookAt(0, 0.45, 0);
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf); io?.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      releaseRenderer(renderer, scene);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partKey, stage, resetKey, lang]);

  const instruction = stage === "cut"
    ? L(lang, `🥽 戴上護目鏡！3D 操作${cutCfg.machine[0]}：${cutCfg.instruction[0]}。越貼線品質越高。`,
        `🥽 Goggles on! Operate the 3D ${cutCfg.machine[1]}: ${cutCfg.instruction[1]}.`)
    : stage === "assemble"
      ? L(lang, `${asmCfg.icon} 3D 拖曳組裝：${asmCfg.instruction[0]}。把零件拖到發光的幽靈位置，也可以先點零件、再點幽靈位置；拖空白處旋轉視角。放錯會彈回來喔！`,
          `${asmCfg.icon} 3D drag assembly: ${asmCfg.instruction[1]}. Drag pieces to the glowing ghosts, or tap a piece then its ghost; drag empty space to orbit.`)
      : L(lang, `${screwCfg.tool} 3D 校準：${screwCfg.action[0]}。按住畫面或按鈕，工具會壓下旋轉，看${screwCfg.gauge[0]}表在綠色區放開。${screwCfg.warning[0]}！`,
          `${screwCfg.tool} 3D calibration: ${screwCfg.action[1]}. Hold the scene or button — the tool presses and spins; release in the green. ${screwCfg.warning[1]}!`);
  const [scoreFlash, setScoreFlash] = useState(false);
  useEffect(() => {
    if (score === null) return;
    setScoreFlash(true);
    const t = setTimeout(() => setScoreFlash(false), 2600);
    return () => clearTimeout(t);
  }, [score]);
  const shownScore = scoreFlash ? score : null;
  return (
    <div className="absolute inset-0">
      <p className="sr-only">{instruction}</p>
      <div className="absolute inset-0">
        <div ref={mountRef} onPointerDownCapture={() => setTouched(true)}
          className="h-full w-full touch-none select-none overflow-hidden bg-gradient-to-b from-sky-200 via-amber-50 to-amber-200 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900"
          role="application"
          aria-label={L(lang, `3D 加工坊：${part.name[0]}${stage === "cut" ? cutCfg.machine[0] : stage === "assemble" ? "拖曳組裝" : screwCfg.action[0]}`,
            `3D workshop: ${part.name[1]}`)} />
        {!touched && score === null && <DragGestureHint lang={lang} />}
        <span className="absolute right-2 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-1.5">
          <button type="button" aria-label={L(lang, "向左旋轉 3D 視角", "Orbit view left")}
            onClick={() => actionRef.current.rotate(-0.45)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/60 font-black text-white backdrop-blur">↺</button>
          <button type="button" aria-label={L(lang, "向右旋轉 3D 視角", "Orbit view right")}
            onClick={() => actionRef.current.rotate(0.45)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/60 font-black text-white backdrop-blur">↻</button>
        </span>
      </div>
      <div className="absolute inset-x-0 top-0 z-20 h-1.5 overflow-hidden bg-slate-950/30" role="progressbar"
        aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}
        aria-label={L(lang, "加工進度", "Machining progress")}>
        <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all"
          style={{ width: `${progress}%` }} />
      </div>
      {stage === "screw" && (
        <div className="absolute bottom-[7.5rem] left-1/2 z-20 h-7 w-[min(88vw,26rem)] -translate-x-1/2 overflow-hidden rounded-full shadow-lg bg-gradient-to-r from-red-300 via-amber-200 to-red-400"
          role="img" aria-label={L(lang, `${screwCfg.gauge[0]}表，綠色區最剛好`, `${screwCfg.gauge[1]} gauge — green is just right`)}>
          <div className="absolute inset-y-0 bg-emerald-500/80"
            style={{ left: `${screwCfg.target[0]}%`, width: `${screwCfg.target[1] - screwCfg.target[0]}%` }} aria-hidden />
          <span className="absolute inset-y-0 flex items-center justify-center text-xs font-black text-white"
            style={{ left: `${screwCfg.target[0]}%`, width: `${screwCfg.target[1] - screwCfg.target[0]}%` }}>
            {L(lang, "剛好", "Just right")}</span>
          <div className="absolute inset-y-0 w-1.5 bg-slate-950" style={{ left: `calc(${gauge}% - 3px)` }} aria-hidden />
        </div>
      )}
      {note && <p className="absolute bottom-[10rem] left-1/2 z-20 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-slate-950/80 px-3 py-1 text-center text-xs font-black text-amber-200" role="status">{note}</p>}
      <div className={`absolute bottom-12 left-1/2 z-20 flex w-max max-w-[96vw] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-full bg-card/90 px-2 py-1 shadow-lg backdrop-blur`}>
        {stage === "cut" && (
          <span className="flex flex-wrap items-center gap-1.5" role="group"
            aria-label={L(lang, "加工方向按鈕", "Machining direction buttons")}>
            {([[-1, 0, "⬅", "向左移", "Move left"], [1, 0, "➡", "向右移", "Move right"],
              [0, -1, "⬆", "向前移／抬起", "Move away / raise"],
              [0, 1, "⬇", "向後移／壓下", "Move closer / press down"]] as const).map(
              ([dx, dz, icon, zh, en]) => (
                <button key={zh} type="button" disabled={score !== null}
                  aria-label={L(lang, zh, en)}
                  onClick={() => actionRef.current.nudgeCut(dx, dz)}
                  className="min-h-11 min-w-11 rounded-full border px-3 font-black hover:bg-muted disabled:opacity-45">
                  {icon}</button>
              ))}
            <span className="sr-only">
              {L(lang, "拖曳或用方向按鈕一步步移動",
                "Drag, or step with the direction buttons")}</span>
          </span>
        )}
        {stage === "screw" && (
          <button type="button" disabled={score !== null}
            className="min-h-12 touch-none select-none rounded-full bg-blue-600 px-5 font-black text-white shadow hover:bg-blue-500 disabled:opacity-45"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); actionRef.current.holdStart(); }}
            onPointerUp={() => actionRef.current.holdEnd()}
            onPointerCancel={() => actionRef.current.holdEnd()}
            onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); actionRef.current.holdStart(); } }}
            onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") actionRef.current.holdEnd(); }}>
            {screwCfg.tool} {score !== null ? L(lang, "全部校準完成！", "Calibration complete!")
              : L(lang, "按住，綠區放開", "Hold, release in green")}</button>
        )}
        {shownScore !== null && (
          <span className="font-black" role="status">
            {L(lang, `${stage === "cut" ? "切割" : stage === "assemble" ? "組裝" : "校準"}品質 ${shownScore} 分`,
              `Quality ${shownScore}`)}
            {shownScore >= 85 ? " 🎯" : shownScore >= 60 ? " 👍"
              : L(lang, "（可以重做更好）", " (redo for better)")}</span>)}
        <button type="button" onClick={reset}
          aria-label={stage === "cut" ? L(lang, "重新切一塊", "Cut a fresh plate")
            : stage === "assemble" ? L(lang, "拆掉重組", "Take apart & rebuild")
            : L(lang, "全部重校準", "Redo calibration")}
          title={stage === "cut" ? L(lang, "重新切一塊", "Cut a fresh plate")
            : stage === "assemble" ? L(lang, "拆掉重組", "Take apart & rebuild")
            : L(lang, "全部重校準", "Redo calibration")}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full border text-lg hover:bg-muted">
          🔁</button>
      </div>
    </div>
  );
}

/* ---------- 車身彩繪面板：選主色/副色/圖案/隊號（無預設，可略過） ---------- */
function PaintPanel({ lang, paint, setPaint }: {
  lang: Lang; paint: RobotPaint; setPaint: (p: RobotPaint) => void;
}) {
  const done = isPaintComplete(paint);
  const colorRow = (field: "body" | "accent", title: [string, string]) => (
    <div>
      <p className="font-black">{L(lang, title[0], title[1])}
        <span className={`ml-2 rounded-full px-2.5 py-0.5 align-middle text-xs font-black ${paint[field]
          ? "bg-emerald-600 text-white" : "bg-amber-500 text-slate-950"}`}>
          {paint[field] ? L(lang, "✅ 已選", "✅ Picked") : L(lang, "未選", "Not picked")}</span></p>
      <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={L(lang, title[0], title[1])} onKeyDown={radioGroupKeyDown}>
        {PAINT_COLORS.map((c, i) => (
          <button key={c.id} type="button" role="radio" aria-checked={paint[field] === c.id}
            tabIndex={radioTabIndex(i, PAINT_COLORS.findIndex((x) => x.id === paint[field]))}
            aria-label={L(lang, c.name[0], c.name[1])} title={L(lang, c.name[0], c.name[1])}
            onClick={() => setPaint({ ...paint, [field]: paint[field] === c.id ? null : c.id, skipped: false })}
            className={`h-12 w-12 rounded-full border-4 shadow transition hover:scale-110 ${paint[field] === c.id
              ? "border-slate-950 ring-4 ring-emerald-500/60 dark:border-white" : "border-white/70"}`}
            style={{ backgroundColor: c.id }} />
        ))}
      </div>
    </div>
  );
  return (
    <div className={`mx-auto max-w-2xl rounded-3xl border-2 p-3 ${done && !paint.skipped
      ? "border-emerald-600 bg-emerald-500/10" : "border-dashed bg-card"}`}>
      <h2 className="font-black">🎨 {L(lang, "車身彩繪", "Body paint")}</h2>
      <div className="mt-4 grid gap-4">
        {colorRow("body", ["🚗 車身主色", "🚗 Body color"])}
        {colorRow("accent", ["🪟 側板副色", "🪟 Panel color"])}
        <div>
          <p className="font-black">{L(lang, "✨ 圖案", "✨ Pattern")}
            <span className={`ml-2 rounded-full px-2.5 py-0.5 align-middle text-xs font-black ${paint.pattern
              ? "bg-emerald-600 text-white" : "bg-amber-500 text-slate-950"}`}>
              {paint.pattern ? L(lang, "✅ 已選", "✅ Picked") : L(lang, "未選", "Not picked")}</span></p>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={L(lang, "彩繪圖案", "Paint pattern")} onKeyDown={radioGroupKeyDown}>
            {PAINT_PATTERNS.map((pat, i) => (
              <button key={pat.id} type="button" role="radio" aria-checked={paint.pattern === pat.id}
                tabIndex={radioTabIndex(i, PAINT_PATTERNS.findIndex((x) => x.id === paint.pattern))}
                onClick={() => setPaint({ ...paint, pattern: paint.pattern === pat.id ? null : pat.id, skipped: false })}
                className={`min-h-12 rounded-full px-4 font-black ${paint.pattern === pat.id
                  ? "bg-violet-600 text-white shadow" : "border-2 border-dashed hover:bg-muted"}`}>
                {paint.pattern === pat.id ? "✅ " : "⬜ "}{L(lang, pat.name[0], pat.name[1])}</button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="paint-team-number" className="font-black">
            🔢 {L(lang, "隊號（1–5 位數字，寫在車身號碼牌上）", "Team number (1–5 digits, on the number plate)")}</label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input id="paint-team-number" inputMode="numeric" autoComplete="off" maxLength={5}
              value={paint.number} placeholder={L(lang, "例如 7526", "e.g. 7526")}
              onChange={(e) => setPaint({ ...paint, number: e.target.value.replace(/\D/g, "").slice(0, 5), skipped: false })}
              className="min-h-12 w-36 rounded-2xl border-2 bg-background px-4 text-center text-xl font-black tracking-widest" />
            <button type="button" onClick={() => setPaint({ ...paint, number: "7526", skipped: false })}
              className="min-h-12 rounded-full border-2 border-dashed px-4 font-black hover:bg-muted">
              {L(lang, "用 7526（我們隊）", "Use 7526 (our team)")}</button>
            {paint.number && !/^\d{1,5}$/.test(paint.number) && (
              <span className="text-sm font-bold text-red-600">{L(lang, "隊號要是 1–5 位數字", "1–5 digits please")}</span>)}
          </div>
        </div>
      </div>
      {done && !paint.skipped && (
        <p className="mt-3 font-black text-emerald-800 dark:text-emerald-200" role="status">
          🎉 {L(lang, `彩繪完成！${paint.number} 號機器人準備上場！`, `Paint done! Robot #${paint.number} is ready!`)}</p>)}
      {paint.skipped && (
        <p className="mt-3 font-black text-muted-foreground" role="status">
          {L(lang, "已略過彩繪，用原本的配色上場。想畫隨時回來選！",
            "Paint skipped — racing in the original colors. Come back anytime!")}</p>)}
      <div className="mt-3 flex flex-wrap gap-2">
        {!paint.skipped && (
          <button type="button" onClick={() => setPaint({ ...EMPTY_PAINT, skipped: true })}
            className="min-h-11 rounded-full border px-4 font-black hover:bg-muted">
            {L(lang, "先不彩繪，直接下一步", "Skip paint for now")}</button>)}
        {(paint.body || paint.accent || paint.pattern || paint.number || paint.skipped) && (
          <button type="button" onClick={() => setPaint({ ...EMPTY_PAINT })}
            className="min-h-11 rounded-full border px-4 font-black hover:bg-muted">
            🧽 {L(lang, "清除彩繪重畫", "Clear paint & repaint")}</button>)}
      </div>
    </div>
  );
}


/* ---------- 最後組裝：3D 拖曳四個部件到車上定位點吸附（無按鈕操作） ---------- */
function makeFinalPart(key: PartKey) {
  const g = new THREE.Group();
  if (key === "chassis") { // 四輪全向底盤
    g.add(box(1.9, 0.16, 1.4, 0x334155, 0, 0.28, 0));
    g.add(box(2.0, 0.22, 0.12, 0x2563eb, 0, 0.18, 0.72));
    g.add(box(2.0, 0.22, 0.12, 0x2563eb, 0, 0.18, -0.72));
    for (const [x, z] of [[-0.8, -0.62], [0.8, -0.62], [-0.8, 0.62], [0.8, 0.62]] as const) {
      const wheel = cyl(0.26, 0.16, 0x0f172a, x, 0.26, z); wheel.rotation.x = Math.PI / 2; g.add(wheel);
      const hub = cyl(0.1, 0.2, 0x38bdf8, x, 0.26, z); hub.rotation.x = Math.PI / 2; g.add(hub);
    }
  } else if (key === "intake") { // 大吸球：滾輪＋兩側支架
    const roller = cyl(0.26, 1.7, 0xf59e0b, 0, 0.3, 0); roller.rotation.z = Math.PI / 2; g.add(roller);
    for (const x of [-0.85, 0.85]) {
      const arm = box(0.14, 0.7, 0.5, 0x78716c, x, 0.35, -0.15); arm.rotation.x = 0.3; g.add(arm);
    }
    g.add(box(1.8, 0.1, 0.55, 0x57534e, 0, 0.05, -0.3));
  } else if (key === "shooter") { // 自動砲塔
    g.add(cyl(0.55, 0.28, 0x475569, 0, 0.14, 0, 24));
    g.add(cyl(0.42, 0.3, 0x7c3aed, 0, 0.42, 0, 24));
    const barrel = box(0.3, 0.3, 0.85, 0x1e293b, 0, 0.62, 0.35); barrel.rotation.x = -0.35; g.add(barrel);
    g.add(box(0.34, 0.26, 0.34, 0x0f172a, 0.45, 0.55, 0.1));
    const lens = cyl(0.1, 0.14, 0x38bdf8, 0.45, 0.55, 0.3); lens.rotation.x = Math.PI / 2; g.add(lens);
  } else { // 高吊掛：兩支吊桿＋絞盤
    for (const x of [-0.65, 0.65]) {
      g.add(box(0.16, 1.6, 0.16, 0x94a3b8, x, 0.8, 0));
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 18, Math.PI * 1.4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.5 }));
      hook.position.set(x, 1.72, 0); hook.rotation.z = 2.4; hook.castShadow = true; g.add(hook);
    }
    const drum = cyl(0.24, 0.8, 0x92400e, 0, 0.3, 0.25); drum.rotation.z = Math.PI / 2; g.add(drum);
  }
  g.traverse((o) => { o.userData.finalKey = key; });
  return g;
}
const FINAL_TARGETS: Record<PartKey, [number, number, number]> = {
  chassis: [0, 0.12, -0.35], intake: [0, 0.32, 0.85],
  shooter: [0, 0.62, -0.35], climber: [0, 0.45, -1.05],
};
function FinalAssembly3D({ lang, enabled, mounted, setMounted }: {
  lang: Lang; enabled: boolean; mounted: PartKey[]; setMounted: (m: PartKey[]) => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 3000);
    return () => clearTimeout(t);
  }, [note]);
  const mountedRef = useRef(mounted); mountedRef.current = mounted;
  const setMountedRef = useRef(setMounted); setMountedRef.current = setMounted;
  const enabledRef = useRef(enabled); enabledRef.current = enabled;

  useEffect(() => {
    const el = mountRef.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x475569, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(4, 7, 4); sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.left = -4; sun.shadow.camera.right = 4;
    sun.shadow.camera.top = 4; sun.shadow.camera.bottom = -4;
    scene.add(sun);
    const bench = box(6.2, 0.18, 4.6, 0xb45309, 0, -0.09, 0.2); bench.receiveShadow = true; scene.add(bench);
    scene.add(box(6.2, 3.0, 0.1, 0x334155, 0, 1.5, -2.0));
    const tray = box(5.6, 0.1, 1.2, 0x92400e, 0, 0.03, 2.05); scene.add(tray);
    // 車體定位框（底盤落點）
    scene.add(box(2.3, 0.06, 2.6, 0x1e3a5f, 0, 0.03, -0.2));

    const keys = WORKSHOP_PARTS.map((x) => x.key);
    const starts = new Map<PartKey, THREE.Vector3>();
    const parts = new Map<PartKey, THREE.Group>();
    const rings = new Map<PartKey, THREE.Mesh>();
    const ghosts = new Map<PartKey, THREE.Group>();
    keys.forEach((key, i) => {
      const meta = WORKSHOP_PARTS[i];
      const target = new THREE.Vector3(...FINAL_TARGETS[key]);
      const ghost = makeFinalPart(key);
      ghost.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.material = new THREE.MeshBasicMaterial({
          color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.45 });
      });
      ghost.position.copy(target); scene.add(ghost); ghosts.set(key, ghost);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 32),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(target.x, Math.max(0.08, target.y), target.z);
      scene.add(ring); rings.set(key, ring);
      const startPos: Record<PartKey, [number, number]> = {
        chassis: [-2.15, 1.85], intake: [2.15, 1.85], shooter: [-2.35, 0.1], climber: [2.35, 0.1] };
      const start = new THREE.Vector3(startPos[key][0], 0.12, startPos[key][1]);
      starts.set(key, start);
      const part = makeFinalPart(key);
      const lbl = labelSprite(`${meta.emoji} ${L(lang, meta.name[0], meta.name[1])}`);
      lbl.scale.set(1.05, 0.28, 1); lbl.position.set(0, key === "climber" ? 2.05 : 1.05, 0);
      part.add(lbl);
      part.position.copy(mountedRef.current.includes(key) ? target : start);
      scene.add(part); parts.set(key, part);
    });

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    let camAngle = 0.38;
    const raycaster = new THREE.Raycaster();
    const planeY = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointerPoint = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const out = new THREE.Vector3();
      return raycaster.ray.intersectPlane(planeY, out) ? out : null;
    };
    let dragging: PartKey | null = null, rotating = false, lastX = 0;
    const dragOffset = new THREE.Vector3();
    const returning = new Map<PartKey, THREE.Vector3>();
    const setHighlight = (key: PartKey, near: boolean) => {
      const ring = rings.get(key)!;
      const mat = ring.material as THREE.MeshStandardMaterial;
      mat.color.set(near ? 0x22c55e : 0x38bdf8);
      mat.emissive.set(near ? 0x16a34a : 0x0284c7);
      ring.scale.setScalar(near ? 1.3 : 1);
      ghosts.get(key)!.scale.setScalar(near ? 1.08 : 1);
    };
    const onDown = (e: PointerEvent) => {
      renderer.domElement.setPointerCapture(e.pointerId);
      if (!enabledRef.current) {
        setNote(L(lang, "先把四個部件全部加工完，才能拖來組裝喔！",
          "Machine all four parts first, then drag them together!"));
        return;
      }
      const r = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hits = raycaster.intersectObjects([...parts.values()], true);
      const key = hits.length ? hits[0].object.userData.finalKey as PartKey : null;
      if (key) {
        dragging = key; returning.delete(key);
        const pt = pointerPoint(e);
        if (pt) dragOffset.copy(pt).sub(parts.get(key)!.position);
        parts.get(key)!.position.y = Math.max(parts.get(key)!.position.y, 0.9);
        renderer.domElement.style.cursor = "grabbing";
      } else { rotating = true; lastX = e.clientX; }
    };
    const onMove = (e: PointerEvent) => {
      if (dragging) {
        const pt = pointerPoint(e); if (!pt) return;
        const part = parts.get(dragging)!;
        part.position.x = THREE.MathUtils.clamp(pt.x - dragOffset.x, -2.9, 2.9);
        part.position.z = THREE.MathUtils.clamp(pt.z - dragOffset.z, -1.8, 2.6);
        part.position.y = 0.95;
        const t = FINAL_TARGETS[dragging];
        setHighlight(dragging, Math.hypot(part.position.x - t[0], part.position.z - t[2]) < 0.75);
      } else if (rotating) {
        camAngle += (e.clientX - lastX) * 0.01; lastX = e.clientX;
      }
    };
    const onUp = () => {
      rotating = false;
      renderer.domElement.style.cursor = "grab";
      if (!dragging) return;
      const key = dragging; dragging = null;
      setHighlight(key, false);
      const part = parts.get(key)!;
      const t = new THREE.Vector3(...FINAL_TARGETS[key]);
      const meta = WORKSHOP_PARTS.find((x) => x.key === key)!;
      if (Math.hypot(part.position.x - t.x, part.position.z - t.z) < 0.75) {
        part.position.copy(t);
        if (!mountedRef.current.includes(key))
          setMountedRef.current([...mountedRef.current, key]);
        gameAudio.snap();
        setNote(L(lang, `✅ ${meta.name[0]}裝上車了！`, `✅ ${meta.name[1]} mounted!`));
      } else {
        // 放錯位置：彈回零件盤；已裝好的拖離定位點＝拆下
        if (mountedRef.current.includes(key))
          setMountedRef.current(mountedRef.current.filter((k) => k !== key));
        gameAudio.error();
        returning.set(key, starts.get(key)!.clone());
        setNote(L(lang, `${meta.name[0]}彈回零件盤了，對準發光的定位點再放`,
          `${meta.name[1]} bounced back — aim for the glowing spot`));
      }
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    let onScreen = true;
    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }) : null;
    io?.observe(el);
    let raf = 0; const clock = new THREE.Clock();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!onScreen || document.hidden) return;
      for (const [key, dest] of [...returning]) {
        parts.get(key)!.position.lerp(dest, Math.min(1, dt * 7));
        if (parts.get(key)!.position.distanceTo(dest) < 0.05) returning.delete(key);
      }
      // 外部狀態同步（例如刪除紀錄）：未拖曳中的部件對齊已裝/未裝位置
      for (const key of keys) {
        if (key === dragging || returning.has(key)) continue;
        const dest = mountedRef.current.includes(key)
          ? new THREE.Vector3(...FINAL_TARGETS[key]) : starts.get(key)!;
        if (parts.get(key)!.position.distanceTo(dest) > 0.02)
          parts.get(key)!.position.lerp(dest, Math.min(1, dt * 7));
        const isMounted = mountedRef.current.includes(key);
        ghosts.get(key)!.visible = enabledRef.current && !isMounted;
        rings.get(key)!.visible = enabledRef.current && !isMounted;
      }
      const w = el.clientWidth || 360, h = el.clientHeight || 340;
      if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) {
        renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      }
      camera.position.set(Math.sin(camAngle) * 8.8, 5.2, Math.cos(camAngle) * 8.8);
      camera.lookAt(0, 0.5, 0.2);
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf); io?.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointercancel", onUp);
      releaseRenderer(renderer, scene);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  return (
    <div className="absolute inset-0">
      <div ref={mountRef} onPointerDownCapture={() => setTouched(true)}
        className="absolute inset-0 touch-none select-none overflow-hidden bg-gradient-to-b from-sky-200 via-amber-50 to-amber-200 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900"
        role="application"
        aria-label={L(lang, "3D 最後組裝：拖曳部件到發光定位點", "3D final assembly: drag parts to the glowing spots")}>
        {enabled && !touched && mounted.length === 0 && <DragGestureHint lang={lang} />}
      </div>
      <div className="absolute bottom-12 left-2 z-20 flex max-w-[92vw] flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-slate-950/70 px-2.5 py-1 text-xs font-black text-white shadow backdrop-blur" role="status">
          {L(lang, `已裝上 ${mounted.length}/4 個部件`, `${mounted.length}/4 parts mounted`)}</span>
        {mounted.length > 0 && (
          <button type="button" onClick={() => { setMounted([]); setNote(""); }}
            aria-label={L(lang, "全部拆下重組", "Take all apart")}
            title={L(lang, "全部拆下重組", "Take all apart")}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/60 text-base text-white shadow backdrop-blur hover:bg-slate-950/80">
            🔁</button>)}
        {note && <span className="rounded-full bg-slate-950/80 px-3 py-1.5 text-xs font-black text-amber-200 shadow" role="status">{note}</span>}
      </div>
    </div>
  );
}

/* ---------- 進階加工總覽：四部件依序加工 → 逐件組裝成一台車 ---------- */
function WorkshopPanel({ lang, workshop, setWorkshop, mounted, setMounted, paint, setPaint }: {
  lang: Lang; workshop: WorkshopMap; setWorkshop: (w: WorkshopMap) => void;
  mounted: PartKey[]; setMounted: (m: PartKey[]) => void;
  paint: RobotPaint; setPaint: (p: RobotPaint) => void;
}) {
  const firstIncompletePart = WORKSHOP_PARTS.find((p) => partQuality(workshop[p.key]) === null)?.key;
  const [sel, setSel] = useState<{ part: PartKey; stage: WorkshopStage } | null>(null);
  const activeKey = sel?.part ?? firstIncompletePart ?? "chassis";
  const part = WORKSHOP_PARTS.find((p) => p.key === activeKey)!;
  const work = workshop[activeKey];
  const firstStage = WORKSHOP_STAGES.find((s) => work[s.id] === null)?.id;
  const stage = sel && sel.part === activeKey ? sel.stage : firstStage ?? "screw";
  const quality = partQuality(work);
  const allDone = isWorkshopComplete(workshop);
  // 固定一畫面：加工／組裝／彩繪分頁，做完自動進下一頁
  const autoSection = !allDone ? "machine" : mounted.length < WORKSHOP_PARTS.length ? "final" : "paint";
  const [section, setSection] = useState<"machine" | "final" | "paint" | null>(null);
  const sec = section ?? autoSection;
  const prevAuto = useRef(autoSection);
  useEffect(() => {
    if (prevAuto.current !== autoSection) { prevAuto.current = autoSection; setSection(null); }
  }, [autoSection]);
  const onStageDone = (score: number) => {
    const nextWork = { ...work, [stage]: score };
    const nextMap = { ...workshop, [activeKey]: nextWork };
    setWorkshop(nextMap);
    const nextStage = WORKSHOP_STAGES.find((s) => nextWork[s.id] === null)?.id;
    if (nextStage) setSel({ part: activeKey, stage: nextStage });
    else {
      const nextPart = WORKSHOP_PARTS.find((p) => partQuality(nextMap[p.key]) === null)?.key;
      if (nextPart) setSel({ part: nextPart, stage: "cut" });
    }
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const stageIdx = WORKSHOP_STAGES.findIndex((x) => x.id === stage);
  const crumb = sec === "machine"
    ? `${part.emoji} ${L(lang, part.name[0], part.name[1])} · ${stageIdx + 1}/3 ${L(lang, part.stages[stageIdx][0], part.stages[stageIdx][1])}`
    : sec === "final" ? L(lang, "🚗 組裝成一台車", "🚗 Final assembly")
    : L(lang, "🎨 車身彩繪", "🎨 Body paint");
  return (
    <div className="relative min-h-0 flex-1">
      {/* HUD 分區：左上只顯示當前步驟，其餘收進選單 */}
      <div className="absolute left-2 top-[3.75rem] z-30 flex max-w-[calc(100vw-12.5rem)] items-center gap-1.5">
        <button type="button" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}
          aria-label={L(lang, "部件與步驟選單", "Parts and steps menu")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-950/60 text-white shadow backdrop-blur hover:bg-slate-950/80">
          ☰</button>
        <span className="truncate rounded-full bg-slate-950/60 px-2.5 py-1 text-xs font-black text-white shadow backdrop-blur" role="status">
          {crumb}</span>
      </div>
      {menuOpen && (
        <div className="absolute left-2 top-[6.5rem] z-40 grid max-h-[calc(100dvh-10rem)] w-[min(92vw,24rem)] gap-3 overflow-y-auto rounded-3xl bg-card/95 p-3 shadow-2xl backdrop-blur">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={L(lang, "加工坊分頁", "Workshop sections")}>
            {([["machine", "🏭", "加工", "Machine", true],
              ["final", "🚗", "組裝", "Assemble", allDone],
              ["paint", "🎨", "彩繪", "Paint", mounted.length === WORKSHOP_PARTS.length]] as const).map(
              ([id, emoji, zh, en, enabled]) => (
                <button key={id} type="button" role="tab" aria-selected={sec === id} disabled={!enabled}
                  onClick={() => { setSection(id); setMenuOpen(false); }}
                  className={`min-h-9 rounded-full px-3 text-sm font-black disabled:cursor-not-allowed disabled:opacity-40 ${sec === id
                    ? "bg-violet-600 text-white shadow" : "border bg-card hover:bg-muted"}`}>
                  {emoji} {L(lang, zh, en)}</button>
              ))}
          </div>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={L(lang, "選擇要加工的部件", "Pick a part to machine")} onKeyDown={radioGroupKeyDown}>
            {WORKSHOP_PARTS.map((x, i) => {
              const q = partQuality(workshop[x.key]);
              const doneStages = WORKSHOP_STAGES.filter((st) => workshop[x.key][st.id] !== null).length;
              return (
                <button key={x.key} type="button" role="radio" aria-checked={activeKey === x.key}
                  tabIndex={radioTabIndex(i, WORKSHOP_PARTS.findIndex((pp) => pp.key === activeKey))}
                  onClick={() => { setSel({ part: x.key, stage: WORKSHOP_STAGES.find((st) => workshop[x.key][st.id] === null)?.id ?? "screw" }); setSection("machine"); setMenuOpen(false); }}
                  className={`min-h-9 whitespace-nowrap rounded-full px-2.5 text-xs font-black ${activeKey === x.key
                    ? "bg-blue-600 text-white shadow" : "border bg-card hover:bg-muted"}`}>
                  {q !== null ? "✅ " : doneStages > 0 ? `🔧 ${doneStages}/3 ` : "⬜ "}
                  {x.emoji} {L(lang, x.name[0], x.name[1])}</button>
              );
            })}
          </div>
          <ol className="flex flex-wrap gap-1.5" aria-label={L(lang, "加工步驟", "Machining steps")} onKeyDown={buttonGroupFocusKeyDown}>
            {WORKSHOP_STAGES.map((st, i) => {
              const locked = i > 0 && work[WORKSHOP_STAGES[i - 1].id] === null;
              return (
                <li key={st.id}>
                  <button type="button" disabled={locked} data-arrow-nav
                    onClick={() => { setSel({ part: activeKey, stage: st.id }); setSection("machine"); setMenuOpen(false); }}
                    aria-current={stage === st.id ? "step" : undefined}
                    className={`min-h-9 whitespace-nowrap rounded-full px-2.5 text-xs font-black disabled:cursor-not-allowed disabled:opacity-45 ${stage === st.id
                      ? "bg-violet-600 text-white shadow" : "border hover:bg-muted"}`}>
                    {locked ? "🔒 " : work[st.id] !== null ? "✅ " : ""}{i + 1}. {L(lang, part.stages[i][0], part.stages[i][1])}</button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {sec === "machine" && (
      <fieldset className="absolute inset-0">
        <legend className="sr-only">
          {part.emoji} {L(lang, `加工${part.name[0]}`, `Machine the ${part.name[1]}`)}
          {quality !== null && <span className="ml-2 rounded-full bg-emerald-600 px-2.5 py-0.5 align-middle text-xs font-black text-white">
            {L(lang, `品質 ${quality}`, `Quality ${quality}`)} {qualityLabel(quality, lang)}</span>}
        </legend>
        <Workshop3D key={`${activeKey}-${stage}`} lang={lang} part={part} stage={stage}
          value={work[stage]} onDone={onStageDone} />
      </fieldset>
      )}
      {sec === "final" && (
      <div className="absolute inset-0">
        <h2 className="sr-only">🚗 {L(lang, "把四個部件拖到車上", "Drag all four parts onto the robot")}</h2>
        <div className="absolute inset-0">
          <FinalAssembly3D lang={lang} enabled={allDone} mounted={mounted} setMounted={setMounted} />
        </div>
      </div>)}
      {sec === "paint" && mounted.length === WORKSHOP_PARTS.length && (
        <div className="absolute inset-x-0 bottom-14 top-0 overflow-y-auto bg-background px-3 pb-4 pt-[6.5rem]">
          <PaintPanel lang={lang} paint={paint} setPaint={setPaint} />
        </div>)}
    </div>
  );
}

/* ---------- 進階程式：Scratch 積木編輯器（多條程式＋如果分支，像 Scratch） ---------- */
function ScratchEditor({ lang, scratch, setScratch }: {
  lang: Lang; scratch: ScratchProgram; setScratch: (s: ScratchProgram) => void;
}) {
  const dragRef = useRef<{ source: "palette" | "auto" | "teleop"; kind?: string; uid?: string } | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [category, setCategory] = useState("event");
  // 插入點：點一條程式/一個分支的內部，之後點積木就加到那裡（手機不用拖）
  const [insertAt, setInsertAt] = useState<string | null>(null);
  const logic = logicChecklist(scratch);
  const autoCount = scratchAutoActionCount(scratch);
  const teleop = normalizeTeleop(scratch.teleop);
  const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const totalBlocks = (() => { let n = 0; walkBlocks([...scratch.auto, ...teleop], () => n++); return n; })();

  const makeBlock = (kind: string): ScratchBlock => {
    const def = SCRATCH_DEFS[kind];
    return { uid: uid(), kind,
      ...(def?.trigger ? { children: [] } : {}),
      ...(def?.ifBlock ? { children: [], elseChildren: [] } : {}) };
  };
  // 在樹裡依 path 找容器陣列：path = "root" 或 "<uid>:children" / "<uid>:elseChildren"
  const findList = (root: ScratchBlock[], path: string): ScratchBlock[] | null => {
    if (path === "root") return root;
    const [id, slot] = path.split(":");
    let found: ScratchBlock[] | null = null;
    walkBlocks(root, (b) => {
      if (b.uid === id) found = slot === "elseChildren" ? (b.elseChildren ??= []) : (b.children ??= []);
    });
    return found;
  };
  const removeByUid = (list: ScratchBlock[], id: string): ScratchBlock | null => {
    const i = list.findIndex((b) => b.uid === id);
    if (i >= 0) return list.splice(i, 1)[0];
    for (const b of list) {
      const hit = removeByUid(b.children ?? [], id) ?? removeByUid(b.elseChildren ?? [], id);
      if (hit) return hit;
    }
    return null;
  };
  const updateTeleop = (mutate: (root: ScratchBlock[]) => void) => {
    const root = structuredClone(teleop);
    mutate(root);
    setScratch({ ...scratch, teleop: root });
  };
  const addBlock = (target: "auto" | "teleop", kind: string, atPath?: string) => {
    if (totalBlocks >= 48) return;
    if (target === "auto") {
      setScratch({ ...scratch, auto: [...scratch.auto, makeBlock(kind)].slice(0, 12) });
      return;
    }
    const def = SCRATCH_DEFS[kind];
    updateTeleop((root) => {
      if (def?.trigger || def?.group) { // 帽子/駕駛模式：新的一條程式
        root.push(makeBlock(kind));
        setInsertAt(null);
        return;
      }
      const list = ((atPath ?? insertAt) && findList(root, (atPath ?? insertAt)!))
        || [...root].reverse().find((b) => SCRATCH_DEFS[b.kind]?.trigger)?.children
        || null;
      if (list) list.push(makeBlock(kind));
      else root.push(makeBlock("joystickEvent"), );
      if (!list) root[root.length - 1].children!.push(makeBlock(kind));
    });
  };
  const moveBlock = (target: "auto" | "teleop", id: string, dir: -1 | 1) => {
    if (target === "auto") {
      const list = [...scratch.auto];
      const i = list.findIndex((b) => b.uid === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      setScratch({ ...scratch, auto: list });
      return;
    }
    updateTeleop((root) => {
      const swapIn = (list: ScratchBlock[]): boolean => {
        const i = list.findIndex((b) => b.uid === id);
        if (i >= 0) {
          const j = i + dir;
          if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]];
          return true;
        }
        return list.some((b) => swapIn(b.children ?? []) || swapIn(b.elseChildren ?? []));
      };
      swapIn(root);
    });
  };
  const removeBlock = (target: "auto" | "teleop", id: string) => {
    if (target === "auto") setScratch({ ...scratch, auto: scratch.auto.filter((b) => b.uid !== id) });
    else updateTeleop((root) => { removeByUid(root, id); });
  };
  const dropOn = (target: "auto" | "teleop", path = "root") => {
    const d = dragRef.current; dragRef.current = null; setHover(null);
    if (!d) return;
    if (d.source === "palette" && d.kind && SCRATCH_DEFS[d.kind]?.target === target) {
      if (target === "teleop" && path !== "root") setInsertAt(path);
      addBlock(target, d.kind, path !== "root" ? path : undefined);
    } else if (d.source === "teleop" && d.uid && target === "teleop") {
      updateTeleop((root) => {
        const block = removeByUid(root, d.uid!);
        if (!block) return;
        const list = findList(root, path) ?? root;
        list.push(block);
      });
    }
  };
  const blockClass = (kind: string) =>
    SCRATCH_CATEGORIES.find((c) => c.id === SCRATCH_DEFS[kind]?.cat)?.color ?? "bg-slate-500 text-white";

  const blockRow = (target: "auto" | "teleop", b: ScratchBlock, label: string, hat = false) => (
    <div draggable
      onDragStart={(e) => { e.stopPropagation(); dragRef.current = { source: target, uid: b.uid }; }}
      className={`relative flex cursor-grab items-center gap-1 px-4 py-2.5 font-black shadow active:cursor-grabbing ${blockClass(b.kind)} ${hat ? "rounded-t-[1.3rem] rounded-b-xl" : "rounded-xl"}`}>
      <span className="flex-1">{label}</span>
      <button type="button" aria-label={L(lang, "上移積木", "Move block up")}
        className="min-h-11 min-w-11 rounded-full bg-black/20 font-black"
        onClick={(e) => { e.stopPropagation(); moveBlock(target, b.uid, -1); }}>↑</button>
      <button type="button" aria-label={L(lang, "下移積木", "Move block down")}
        className="min-h-11 min-w-11 rounded-full bg-black/20 font-black"
        onClick={(e) => { e.stopPropagation(); moveBlock(target, b.uid, 1); }}>↓</button>
      <button type="button" aria-label={L(lang, "移除積木", "Remove block")}
        className="min-h-11 min-w-11 rounded-full bg-black/20 font-black"
        onClick={(e) => { e.stopPropagation(); removeBlock(target, b.uid); }}>✕</button>
    </div>
  );

  // 分支容器（帽子裡面 / 如果的「那麼」/「否則」）：可點選為插入點、可拖放
  const container = (path: string, list: ScratchBlock[], emptyHint: string) => (
    <div
      // 鍵盤可達（2026-12-17）：分支區原僅滑鼠/觸控可點選插入點；
      // Tab 聚焦後 Enter/空白選取，滑鼠與拖放行為不變。內含積木
      // 按鈕，故不用 role="button"（巢狀互動），以 group 標示範圍。
      role="group"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget || e.repeat) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault(); e.stopPropagation(); setInsertAt(path);
        }
      }}
      onClick={(e) => { e.stopPropagation(); setInsertAt(path); }}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setHover(path); }}
      onDragLeave={() => setHover(null)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); dropOn("teleop", path); }}
      className={`grid min-h-14 gap-1.5 rounded-xl border-2 border-dashed p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${insertAt === path
        ? "border-sky-500 bg-sky-500/15" : hover === path ? "border-blue-500 bg-blue-500/10" : "border-slate-300/70 dark:border-slate-600"}`}
      aria-label={L(lang, "積木分支區，點一下選為加入位置", "Block branch area — tap to choose where new blocks go")}>
      {list.length === 0 && (
        <p className="py-2 text-center text-sm font-bold text-muted-foreground">{emptyHint}</p>)}
      {list.map((b) => renderTeleopBlock(b))}
      {insertAt === path && (
        <p className="text-center text-sm font-black text-sky-700 dark:text-sky-300">
          ＋ {L(lang, "點左邊積木，就加到這裡", "Tap a block on the left to add it here")}</p>)}
    </div>
  );

  const renderTeleopBlock = (b: ScratchBlock): ReactNode => {
    const def = SCRATCH_DEFS[b.kind];
    const label = L(lang, def?.label[0] ?? b.kind, def?.label[1] ?? b.kind);
    if (def?.trigger) {
      return (
        <div key={b.uid} className="grid gap-1.5 rounded-2xl bg-white/60 p-2 shadow-sm dark:bg-slate-900/60">
          {blockRow("teleop", b, `⚡ ${label}`, true)}
          <div className="ml-4 border-l-4 border-amber-400 pl-2">
            {container(`${b.uid}:children`, b.children ?? [],
              L(lang, "點這裡，再點左邊積木加進這條程式（可以放「如果」分支！）",
                "Tap here, then tap blocks to add to this script (try an If branch!)"))}
          </div>
        </div>
      );
    }
    if (def?.ifBlock) {
      return (
        <div key={b.uid} className="grid gap-1.5">
          {blockRow("teleop", b, `🔀 ${label}`)}
          <div className="ml-4 grid gap-1.5 border-l-4 border-orange-400 pl-2">
            <span className="text-sm font-black text-orange-700 dark:text-orange-300">
              {L(lang, "那麼就做：", "then do:")}</span>
            {container(`${b.uid}:children`, b.children ?? [],
              L(lang, "條件成立時做的動作放這裡", "Actions when the condition is true"))}
            <span className="text-sm font-black text-orange-700 dark:text-orange-300">
              {L(lang, "否則就做：", "else do:")}</span>
            {container(`${b.uid}:elseChildren`, b.elseChildren ?? [],
              L(lang, "條件不成立時做的動作放這裡（可留空）", "Actions when false (can stay empty)"))}
          </div>
          <div className={`rounded-b-xl px-4 py-1.5 text-sm font-black ${blockClass(b.kind)}`}>
            {L(lang, "結束如果", "End if")}</div>
        </div>
      );
    }
    return <div key={b.uid}>{blockRow("teleop", b, `↳ ${label}`)}</div>;
  };

  const checklist: [string, boolean][] = [
    [L(lang, `自動動作 ${autoCount}/${AUTO_STEPS_REQUIRED}`, `Auto actions ${autoCount}/${AUTO_STEPS_REQUIRED}`),
      autoCount === AUTO_STEPS_REQUIRED],
    [L(lang, "搖桿→移動+旋轉", "Joystick→move+rotate"), logic.joystick],
    [L(lang, "按鈕 A→轉向 Hub+射球", "Button A→aim+shoot"), logic.buttonA],
    [L(lang, "傳回邏輯", "Pass logic"), logic.pass],
    [L(lang, "爬塔邏輯", "Climb logic"), logic.climb],
    [L(lang, "駕駛模式", "Drive mode"), logic.drive],
  ];
  const selectedCat = SCRATCH_CATEGORIES.find((c) => c.id === category) ?? SCRATCH_CATEGORIES[0];
  const scriptCount = teleop.filter((b) => SCRATCH_DEFS[b.kind]?.trigger).length;
  let ifCount = 0; walkBlocks(teleop, (b) => { if (SCRATCH_DEFS[b.kind]?.ifBlock) ifCount++; });
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-card pb-14 pt-12 min-[700px]:pt-14">
      {/* Scratch 任務列精簡：進度＋下一個未完成項，不擠滿整列 */}
      <div className="flex items-center gap-2 bg-sky-500 py-1 pl-3 pr-[11.5rem] text-white min-[700px]:pr-[13rem]">
        <span className="hidden shrink-0 text-sm font-black min-[560px]:inline">🧩 Scratch</span>
        <span className="shrink-0 rounded-full bg-white/25 px-2 py-0.5 text-xs font-black" role="status">
          {checklist.filter(([, ok]) => ok).length}/{checklist.length}</span>
        {checklist.every(([, ok]) => ok)
          ? <span className="truncate rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-black">✅ {L(lang, "程式完成", "Program complete")}</span>
          : <span className="min-w-0 truncate rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-black text-slate-950">
              ⬜ {checklist.find(([, ok]) => !ok)?.[0]}</span>}
        <span className="ml-auto hidden shrink-0 text-xs font-black min-[900px]:inline">{L(lang, `${scriptCount} 條程式、${ifCount} 個如果`,
            `${scriptCount} script(s), ${ifCount} if(s)`)}</span>
      </div>
      {/* Scratch 式三欄：分類軌 / 積木盤 / 程式區 */}
      <div className="grid min-h-0 flex-1 overflow-hidden grid-rows-[auto_auto_minmax(0,1fr)] min-[700px]:grid-cols-[64px_190px_minmax(0,1fr)] min-[700px]:grid-rows-none">
        <div className="flex min-h-0 gap-1 overflow-x-auto border-b bg-slate-100 p-1.5 dark:bg-slate-800 min-[700px]:flex-col min-[700px]:justify-start min-[700px]:overflow-y-auto min-[700px]:overflow-x-hidden min-[700px]:border-b-0 min-[700px]:border-r"
          role="radiogroup" onKeyDown={radioGroupKeyDown}
          aria-label={L(lang, "Scratch 積木分類", "Scratch block categories")}>
          {SCRATCH_CATEGORIES.map((cat, i) => (
            <button key={cat.id} type="button" onClick={() => setCategory(cat.id)}
              role="radio" aria-checked={category === cat.id}
              tabIndex={radioTabIndex(i, SCRATCH_CATEGORIES.findIndex((c) => c.id === category))}
              className={`flex min-h-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[11px] font-black leading-tight min-[700px]:w-full ${category === cat.id
                ? "bg-white shadow ring-2 ring-sky-500 dark:bg-slate-950" : "hover:bg-white/70 dark:hover:bg-slate-900"}`}>
              <span className={`h-4 w-4 rounded-full ${cat.color}`} aria-hidden />
              {L(lang, cat.name[0], cat.name[1])}
            </button>
          ))}
        </div>
        <div className="max-h-24 min-h-0 overflow-y-auto border-b bg-slate-50 p-2 dark:bg-slate-900 min-[700px]:max-h-none min-[700px]:border-b-0 min-[700px]:border-r"
          aria-label={L(lang, "積木盤", "Block palette")}>
          <p className="mb-2 text-sm font-black">
            <span className={`rounded-full px-3 py-1 ${selectedCat.color}`}>
              {L(lang, selectedCat.name[0], selectedCat.name[1])}</span></p>
          <div className="flex flex-wrap gap-2 min-[700px]:flex-col min-[700px]:items-start">
            {Object.entries(SCRATCH_DEFS)
              .filter(([, def]) => def.cat === selectedCat.id && !def.hidden)
              .map(([kind, def]) => (
              <button key={kind} type="button" draggable
                onDragStart={() => { dragRef.current = { source: "palette", kind }; }}
                onClick={() => addBlock(def.target, kind)}
                title={L(lang, def.target === "auto" ? "加到自動程式"
                  : def.trigger ? "新增一條程式" : "加到選好的程式/分支",
                  def.target === "auto" ? "Add to autonomous"
                  : def.trigger ? "Start a new script" : "Add to the chosen script/branch")}
                className={`min-h-11 cursor-grab px-4 py-2 text-left font-black shadow transition hover:scale-[1.03] active:cursor-grabbing ${selectedCat.color} ${def.trigger ? "rounded-t-[1.3rem] rounded-b-xl" : "rounded-xl"}`}>
                {def.trigger ? "⚡ " : def.ifBlock ? "🔀 " : def.target === "auto" ? "🤖 " : "↳ "}{L(lang, def.label[0], def.label[1])}
              </button>
            ))}
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto bg-[radial-gradient(circle,#cbd5e1_1.2px,transparent_1.2px)] bg-[length:22px_22px] p-2.5 pb-16 dark:bg-[radial-gradient(circle,#334155_1.2px,transparent_1.2px)]"
          aria-label={L(lang, "Scratch 程式區", "Scratch script area")}>
          {/* 自動程式（一條） */}
          <div className="shrink-0 rounded-2xl border-2 border-dashed bg-white/70 p-2.5 dark:bg-slate-900/70"
            aria-label={L(lang, "🏁 當自動開始", "🏁 When autonomous starts")}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); dropOn("auto"); }}>
            <div className="relative inline-block rounded-t-[1.6rem] rounded-b-xl bg-amber-500 px-5 py-2.5 font-black text-slate-950 shadow">
              {L(lang, "🏁 當自動開始", "🏁 When autonomous starts")}
            </div>
            <div className="mt-3 grid gap-1.5">
              {scratch.auto.length === 0 && (
                <p className="py-4 text-center font-bold text-muted-foreground">
                  {L(lang, "還沒有積木，從「動作」分類把 🤖 積木拖進來拼滿 4 個動作！",
                    "No blocks yet — drag 🤖 blocks from Motion, 4 actions total!")}</p>)}
              {scratch.auto.map((b) => (
                <div key={b.uid}>{blockRow("auto", b,
                  `🤖 ${L(lang, SCRATCH_DEFS[b.kind]?.label[0] ?? b.kind, SCRATCH_DEFS[b.kind]?.label[1] ?? b.kind)}`)}</div>
              ))}
            </div>
          </div>
          {/* 遙控多條程式 */}
          <div className="grid shrink-0 gap-3"
            aria-label={L(lang, "🕹️ 遙控程式（可以很多條）", "🕹️ Teleop scripts (many allowed)")}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); dropOn("teleop"); }}>
            <p className="font-black">🕹️ {L(lang, "遙控程式（可以很多條，每頂帽子一條）",
              "Teleop scripts (as many as you want — one hat each)")}</p>
            {teleop.length === 0 && (
              <p className="rounded-2xl border-2 border-dashed bg-white/70 py-8 text-center font-bold text-muted-foreground dark:bg-slate-900/70">
                {L(lang, "先從「事件」分類放一頂 ⚡ 帽子開始第一條程式，例如「當使用搖桿時」，再往裡面加動作和「如果」分支！",
                  "Start your first script with an ⚡ hat from Events, e.g. “When joystick is used”, then add actions and If branches inside!")}</p>)}
            {teleop.map((b) => renderTeleopBlock(b))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- 主流程：組裝 → 方塊程式 → 比賽（全年齡、簡單好懂） ---------- */
const GAME_SAVE_KEY = "frc7526:robot-game:v1";
interface GameSave { build: PartialBuild; program: Program; step: 0 | 1 | 2; introSeen: boolean;
  mode: GameMode | null; workshop: WorkshopMap; mounted: PartKey[]; scratch: ScratchProgram; paint: RobotPaint }
function loadGameSave(): GameSave | null {
  try {
    const raw = localStorage.getItem(GAME_SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<GameSave>;
    const build = { ...EMPTY_BUILD };
    for (const part of PARTS) {
      const v = d.build?.[part.key];
      if (typeof v === "string" && part.options.some((o) => o.id === v)) build[part.key] = v;
    }
    const auto = Array.isArray(d.program?.auto)
      ? d.program.auto.filter((x): x is AutoBlock => AUTO_BLOCKS.some((b) => b.id === x)).slice(0, AUTO_STEPS_REQUIRED) : [];
    const program: Program = { auto, autoAim: !!d.program?.autoAim, rapid: !!d.program?.rapid, autoClimb: !!d.program?.autoClimb };
    const scoreOrNull = (v: unknown) =>
      typeof v === "number" && v >= 0 && v <= 100 ? v : null;
    const workshop: WorkshopMap = { ...EMPTY_WORKSHOP };
    for (const part of WORKSHOP_PARTS) {
      const w = (d as { workshop?: WorkshopMap }).workshop?.[part.key];
      workshop[part.key] = { cut: scoreOrNull(w?.cut), assemble: scoreOrNull(w?.assemble),
        screw: scoreOrNull(w?.screw) };
    }
    const mounted = Array.isArray((d as { mounted?: unknown }).mounted)
      ? ((d as { mounted: unknown[] }).mounted.filter((k): k is PartKey =>
          WORKSHOP_PARTS.some((part) => part.key === k))) : [];
    const cleanBlocks = (list: unknown, target: "auto" | "teleop", depth = 0): ScratchBlock[] =>
      Array.isArray(list) && depth < 6 ? list.filter((b): b is ScratchBlock =>
        !!b && typeof (b as ScratchBlock).kind === "string" &&
        SCRATCH_DEFS[(b as ScratchBlock).kind]?.target === target)
        .map((b, i) => ({ uid: typeof b.uid === "string" ? b.uid : `saved-${target}-${depth}-${i}`, kind: b.kind,
          ...(Array.isArray(b.children) ? { children: cleanBlocks(b.children, target, depth + 1) } : {}),
          ...(Array.isArray(b.elseChildren) ? { elseChildren: cleanBlocks(b.elseChildren, target, depth + 1) } : {}) }))
        .slice(0, 48) : [];
    const scratch: ScratchProgram = {
      auto: cleanBlocks((d as { scratch?: ScratchProgram }).scratch?.auto, "auto"),
      // 舊版扁平程式自動轉成多分支樹狀，進度不遺失
      teleop: normalizeTeleop(cleanBlocks((d as { scratch?: ScratchProgram }).scratch?.teleop, "teleop")),
    };
    const hasProgress = Object.values(build).some((v) => v !== null) || auto.length > 0;
    const mode: GameMode | null = d.mode === "advanced" ? "advanced"
      : d.mode === "simple" || hasProgress ? "simple" : null;
    const paintRaw = (d as { paint?: Partial<RobotPaint> }).paint;
    const paintColor = (v: unknown) =>
      typeof v === "string" && PAINT_COLORS.some((c) => c.id === v) ? v : null;
    const paint: RobotPaint = {
      body: paintColor(paintRaw?.body), accent: paintColor(paintRaw?.accent),
      pattern: typeof paintRaw?.pattern === "string" && PAINT_PATTERNS.some((x) => x.id === paintRaw.pattern)
        ? paintRaw.pattern : null,
      number: typeof paintRaw?.number === "string" && /^\d{0,5}$/.test(paintRaw.number) ? paintRaw.number : "",
      skipped: !!paintRaw?.skipped,
    };
    const buildReady = mode === "advanced"
      ? isWorkshopComplete(workshop) && mounted.length === WORKSHOP_PARTS.length && isPaintComplete(paint)
      : isBuildComplete(build);
    const programReady = mode === "advanced"
      ? isScratchComplete(scratch)
      : auto.length === AUTO_STEPS_REQUIRED;
    let step = (d.step === 1 || d.step === 2 ? d.step : 0) as 0 | 1 | 2;
    if (step === 2 && !(buildReady && programReady)) step = buildReady ? 1 : 0;
    if (step === 1 && !buildReady) step = 0;
    return { build, program, step, introSeen: !!d.introSeen, mode, workshop, mounted, scratch, paint };
  } catch { return null; }
}

export default function RobotGame({ lang }: { lang: Lang }) {
  const [saved, setSaved] = useState(loadGameSave);
  const [step, setStep] = useState<0 | 1 | 2>(saved?.step ?? 0);
  const [portrait, setPortrait] = useState(false);
  const [landscapeTipClosed, setLandscapeTipClosed] = useState(false);
  useEffect(() => {
    const check = () => setPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 820);
    check();
    window.addEventListener("resize", check);
    window.addEventListener("orientationchange", check);
    return () => { window.removeEventListener("resize", check); window.removeEventListener("orientationchange", check); };
  }, []);
  // 所有選擇一開始都未選，由玩家自己選（沒有預設）
  const [build, setBuild] = useState<PartialBuild>(saved?.build ?? EMPTY_BUILD);
  const [program, setProgram] = useState<Program>(saved?.program ?? EMPTY_PROGRAM);
  // 模式由玩家自己選（無預設）；進階部件固定、加工與 Scratch 積木全部自己做
  // 進入遊戲先選模式（簡單/進階同層級、無預設、不自動恢復上次模式；進度仍保留）
  const [mode, setMode] = useState<GameMode | null>(null);
  const chooseMode = (m: GameMode) => {
    setMode(m);
    if (saved?.mode !== m) setStep(0);
  };
  const [workshop, setWorkshop] = useState<WorkshopMap>(saved?.workshop ?? EMPTY_WORKSHOP);
  const [mounted, setMounted] = useState<PartKey[]>(saved?.mounted ?? []);
  const [scratch, setScratch] = useState<ScratchProgram>(saved?.scratch ?? EMPTY_SCRATCH);
  const [paint, setPaint] = useState<RobotPaint>(saved?.paint ?? EMPTY_PAINT);
  // 刪除遊戲紀錄：分項（簡單/進階）或全部，刪除前確認，刪後回到選模式
  const [showDeleteRecords, setShowDeleteRecords] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<"simple" | "advanced" | "all" | null>(null);
  const [deleteNote, setDeleteNote] = useState("");
  // toast 一律自動消失（3 秒），也可點掉，不殘留擋畫面
  useEffect(() => {
    if (!deleteNote) return;
    const t = setTimeout(() => setDeleteNote(""), 3000);
    return () => clearTimeout(t);
  }, [deleteNote]);
  const hasSimpleRecord = Object.values(build).some((v) => v !== null)
    || program.auto.length > 0 || program.autoAim || program.rapid || program.autoClimb;
  const hasAdvancedRecord = WORKSHOP_PARTS.some((part) =>
      workshop[part.key].cut !== null || workshop[part.key].assemble !== null || workshop[part.key].screw !== null)
    || mounted.length > 0 || scratch.auto.length > 0 || scratch.teleop.length > 0
    || !!paint.body || !!paint.accent || !!paint.pattern || !!paint.number || paint.skipped;
  const hasAnyRecord = hasSimpleRecord || hasAdvancedRecord || step !== 0;
  const deleteRecords = (kind: "simple" | "advanced" | "all") => {
    if (kind === "simple" || kind === "all") { setBuild({ ...EMPTY_BUILD }); setProgram({ ...EMPTY_PROGRAM, auto: [] }); }
    if (kind === "advanced" || kind === "all") {
      setWorkshop(structuredClone(EMPTY_WORKSHOP)); setMounted([]); setScratch({ auto: [], teleop: [] });
      setPaint({ ...EMPTY_PAINT }); // 車身彩繪紀錄一併刪除
    }
    if (kind === "all") {
            try { localStorage.removeItem(GAME_SAVE_KEY); } catch { /* 隱私模式略過 */ }
      setSaved(null);
    } else if (saved) {
      setSaved({ ...saved,
        ...(kind === "simple" ? { build: { ...EMPTY_BUILD }, program: { ...EMPTY_PROGRAM, auto: [] } } : {}),
        ...(kind === "advanced" ? { workshop: structuredClone(EMPTY_WORKSHOP), mounted: [], scratch: { auto: [], teleop: [] }, paint: { ...EMPTY_PAINT } } : {}),
      });
    }
    // 刪掉目前模式的紀錄（或全部）就乾淨回到選模式；比賽進行中也會離開比賽、清掉本場成績/成就顯示
    if (kind === "all" || mode === kind) { setMode(null); setStep(0); }
    setConfirmDelete(null); setShowDeleteRecords(false);
    setDeleteNote(kind === "all"
      ? L(lang, "🗑️ 全部遊戲紀錄已刪除，回到最開始選模式。", "🗑️ All game records deleted — back to choosing a mode.")
      : kind === "simple"
        ? L(lang, "🗑️ 簡單模式紀錄已刪除（進階紀錄保留）。", "🗑️ Simple mode records deleted (advanced records kept).")
        : L(lang, "🗑️ 進階模式紀錄已刪除（加工、彩繪、Scratch 都清掉，簡單紀錄保留）。", "🗑️ Advanced records deleted (machining, paint, Scratch cleared; simple records kept)."));
  };
  // 狀態保存：重載/回來不從頭（組裝/程式/步驟/簡介看過）
  useEffect(() => {
    try {
      const empty = !hasAnyRecord && mode === null;
      if (empty) localStorage.removeItem(GAME_SAVE_KEY); // 全部刪完不留空紀錄
      else localStorage.setItem(GAME_SAVE_KEY, JSON.stringify(
        { build, program, step, introSeen: true, mode: mode ?? saved?.mode ?? null, workshop, mounted, scratch, paint } satisfies GameSave));
    } catch { /* 隱私模式等存不了就略過 */ }
  }, [build, program, step, mode, workshop, mounted, scratch, paint, hasAnyRecord, saved?.mode]);
  // 遊戲進行中（已開始選/比賽中）禁止 chunk 自動重載中斷遊戲
  const gameStarted = mode !== null || step === 2 || program.auto.length > 0 || Object.values(build).some((v) => v !== null);
  // 離開遊戲（路由切換/關頁）停音樂與音效；回來第一次點擊再依設定啟動
  useEffect(() => {
    const stop = () => gameAudio.stop();
    window.addEventListener("pagehide", stop);
    return () => { window.removeEventListener("pagehide", stop); gameAudio.stop(); };
  }, []);
  useEffect(() => {
    setGameActive(gameStarted);
    return () => setGameActive(false);
  }, [gameStarted]);
  const partsDone = isBuildComplete(build);
  const workshopDone = isWorkshopComplete(workshop);
  const buildDone = mode === "advanced"
    ? workshopDone && mounted.length === WORKSHOP_PARTS.length && isPaintComplete(paint)
    : partsDone;
  const quality = mode === "advanced" ? averageQuality(workshop) : null;
  const missingNames = mode === "advanced"
    ? [...WORKSHOP_PARTS.filter((part) => partQuality(workshop[part.key]) === null)
        .map((part) => L(lang, `${part.name[0]}加工`, `${part.name[1]} machining`)),
       ...(workshopDone && mounted.length < WORKSHOP_PARTS.length
        ? [L(lang, "組裝成一台車", "final assembly")] : []),
       ...(workshopDone && mounted.length === WORKSHOP_PARTS.length && !isPaintComplete(paint)
        ? [L(lang, "車身彩繪（或略過）", "body paint (or skip)")] : [])].join("、")
    : missingParts(build).map((part) => L(lang, part.title[0], part.title[1])).join("、");
  const programDone = mode === "advanced"
    ? isScratchComplete(scratch)
    : program.auto.length === AUTO_STEPS_REQUIRED;
  // 進階固定車：大吸球+自動砲塔+高吊掛；預覽只顯示已裝上車的部件
  const previewBuild: PartialBuild = mode === "advanced" ? {
    chassis: mounted.includes("chassis") ? ADVANCED_BUILD.chassis : null,
    intake: mounted.includes("intake") ? ADVANCED_BUILD.intake : null,
    shooter: mounted.includes("shooter") ? ADVANCED_BUILD.shooter : null,
    climber: mounted.includes("climber") ? ADVANCED_BUILD.climber : null,
  } : build;
  const effectiveBuild = (mode === "advanced" ? ADVANCED_BUILD : build) as BuildChoice;
  const effectiveProgram: Program = mode === "advanced"
    ? { auto: scratchAutoSequence(scratch), autoAim: true, rapid: false, autoClimb: false }
    : program;
  const stats = mode === "advanced"
    ? (buildDone ? buildStats(ADVANCED_BUILD) : null)
    : (partsDone ? buildStats(build) : null);
  const pickRandom = <T,>(arr: readonly T[]) => arr[Math.floor(Math.random() * arr.length)];
  const randomBuild = () => {
    setBuild(Object.fromEntries(
      PARTS.map((part) => [part.key, pickRandom(part.options).id])) as PartialBuild);
  };
  const randomProgram = () => {
    const ids = AUTO_BLOCKS.map((b) => b.id).sort(() => Math.random() - 0.5).slice(0, AUTO_STEPS_REQUIRED);
    setProgram({ auto: ids, autoAim: Math.random() < 0.5, rapid: Math.random() < 0.5, autoClimb: Math.random() < 0.5 });
  };
  const steps = mode === "advanced" ? [
    L(lang, "🏭 加工做部件", "🏭 Machine parts"),
    L(lang, "🧩 Scratch 積木程式", "🧩 Scratch program"),
    L(lang, "🏟️ 三打三比賽", "🏟️ 3v3 Match"),
  ] : [
    L(lang, "🔧 組裝機器人", "🔧 Build"),
    L(lang, "🧩 拼方塊程式", "🧩 Block code"),
    L(lang, "🏟️ 三打三比賽", "🏟️ 3v3 Match"),
  ];
  const statBars: [string, number | null][] = [
    [L(lang, "速度", "Speed"), stats ? stats.speed / 7 : null],
    [L(lang, "撿球量", "Capacity"), stats ? stats.capacity / 8 : null],
    [L(lang, "射球準度", "Accuracy"), stats ? stats.accuracy : null],
    [L(lang, "爬塔分數", "Climb"), stats ? stats.climbPts / 30 : null],
  ];
  const guideText = mode === null
    ? L(lang, "選一種玩法開始", "Pick a mode to start")
    : step === 0
      ? mode === "advanced"
        ? !workshopDone ? L(lang, "加工四個部件", "Machine 4 parts")
          : mounted.length < WORKSHOP_PARTS.length ? L(lang, "拖部件到車上", "Drag parts onto robot")
          : !buildDone ? L(lang, "選彩繪，或略過", "Pick paint, or skip")
          : L(lang, "按下一步拼程式", "Next: build your program")
        : !buildDone ? L(lang, "點選四種部件", "Pick all 4 part types")
        : L(lang, "按下一步拼程式", "Next: build your program")
      : step === 1
        ? !programDone
          ? mode === "advanced" ? L(lang, "點積木，把程式拼滿", "Tap blocks to complete the program")
            : L(lang, `點積木選滿 ${AUTO_STEPS_REQUIRED} 步`, `Tap blocks — pick ${AUTO_STEPS_REQUIRED} steps`)
          : L(lang, "上場比賽！", "Play the match!")
        : L(lang, "撿黃球 → 按 A 射進亮 Hub", "Grab Fuel → A shoots the lit Hub");
  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-background"
      onPointerDownCapture={(e) => {
        gameAudio.unlock();
        if ((e.target as HTMLElement).closest("button")) gameAudio.click();
      }}
      onTouchEndCapture={() => gameAudio.unlock()}
      onClickCapture={() => gameAudio.unlock()}>
      {/* HUD 分區：頂部中央一步提示；右上音效/音樂/刪除小圖示（GamePage 角落圖示下方） */}
      <div className="pointer-events-none absolute inset-x-0 top-2 z-40 flex items-start justify-center px-[6.25rem] [&_button]:pointer-events-auto [&_input]:pointer-events-auto">
        <div className="min-w-0 max-w-full"><GuideHint text={guideText} /></div>
      </div>
      <div className="absolute right-2 top-[3.75rem] z-40 flex items-center gap-1.5 [&_button]:pointer-events-auto">
        <AudioControls lang={lang} />
        <button type="button" onClick={() => setShowHelp(true)}
          aria-label={L(lang, "玩法教學", "How to play")} title={L(lang, "玩法教學", "How to play")}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-base font-black text-white shadow backdrop-blur hover:bg-blue-500">
          ❓</button>
        <button type="button" onClick={() => { setShowDeleteRecords((v) => !v); setConfirmDelete(null); setDeleteNote(""); }}
          aria-expanded={showDeleteRecords}
          aria-label={L(lang, "刪除遊戲紀錄", "Delete game records")}
          title={L(lang, "刪除遊戲紀錄", "Delete game records")}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/55 text-base shadow backdrop-blur hover:bg-red-950/80">
          🗑️</button>
      </div>
      {showHelp && <HelpOverlay lang={lang} onClose={() => setShowHelp(false)} />}
      {portrait && !landscapeTipClosed && (
        <button type="button" onClick={() => setLandscapeTipClosed(true)}
          className="absolute left-1/2 top-14 z-40 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-amber-500 px-4 py-2 text-sm font-black text-slate-950 shadow-lg" role="status">
          📱 {L(lang, "建議橫螢幕遊玩，畫面更大（點我關閉）", "Landscape recommended for a bigger view (tap to close)")}
        </button>)}
      {deleteNote && <button type="button" onClick={() => setDeleteNote("")}
        className="absolute left-1/2 top-16 z-50 w-max max-w-[92vw] -translate-x-1/2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-black text-white shadow-lg" role="status">
        {deleteNote} ✕</button>}
      {showDeleteRecords && (
        <div className="absolute inset-x-3 top-16 z-50 max-h-[70dvh] overflow-y-auto rounded-3xl border-2 border-red-300 bg-card p-4 shadow-2xl dark:border-red-800 sm:inset-x-auto sm:left-1/2 sm:w-[36rem] sm:max-w-[94vw] sm:-translate-x-1/2"
          role="group" aria-label={L(lang, "刪除遊戲紀錄", "Delete game records")}>
          <p className="text-lg font-black">🗑️ {L(lang, "刪除遊戲紀錄", "Delete game records")}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {L(lang, "刪了不能復原。", "This cannot be undone.")}</p>
          {confirmDelete === null ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-3" onKeyDown={buttonGroupFocusKeyDown}>
              <button type="button" data-arrow-nav disabled={!hasSimpleRecord} onClick={() => setConfirmDelete("simple")}
                className="min-h-14 rounded-2xl border-2 px-4 text-left font-black hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45">
                😊 {L(lang, "刪簡單模式紀錄", "Delete simple records")}
                <span className="block text-sm font-bold text-muted-foreground">
                  {hasSimpleRecord ? L(lang, "組裝選擇＋方塊程式", "Build picks + block program") : L(lang, "目前沒有紀錄", "No records yet")}</span>
              </button>
              <button type="button" data-arrow-nav disabled={!hasAdvancedRecord} onClick={() => setConfirmDelete("advanced")}
                className="min-h-14 rounded-2xl border-2 px-4 text-left font-black hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45">
                🏭 {L(lang, "刪進階模式紀錄", "Delete advanced records")}
                <span className="block text-sm font-bold text-muted-foreground">
                  {hasAdvancedRecord ? L(lang, "加工進度＋車身彩繪＋Scratch 程式", "Machining + body paint + Scratch") : L(lang, "目前沒有紀錄", "No records yet")}</span>
              </button>
              <button type="button" data-arrow-nav disabled={!hasAnyRecord} onClick={() => setConfirmDelete("all")}
                className="min-h-14 rounded-2xl border-2 border-red-400 px-4 text-left font-black text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 dark:text-red-300 dark:hover:bg-red-950">
                🗑️ {L(lang, "全部刪除", "Delete everything")}
                <span className="block text-sm font-bold text-muted-foreground">
                  {hasAnyRecord ? L(lang, "兩種模式＋簡介紀錄，回到選模式", "Both modes + intro, back to mode select") : L(lang, "目前沒有紀錄", "No records yet")}</span>
              </button>
            </div>
          ) : (
            <div className="mt-3 rounded-2xl bg-red-500/10 px-4 py-3" role="alert">
              <p className="font-black text-red-800 dark:text-red-200">
                {confirmDelete === "all"
                  ? L(lang, "確定要刪除全部遊戲紀錄嗎？刪了不能復原，會回到選模式重新開始。",
                      "Delete ALL game records? This cannot be undone and returns you to mode select.")
                  : confirmDelete === "simple"
                    ? L(lang, "確定要刪除簡單模式紀錄嗎？組裝和程式都會清空，不能復原。",
                        "Delete simple mode records? Build and program will be cleared. This cannot be undone.")
                    : L(lang, "確定要刪除進階模式紀錄嗎？加工進度、車身彩繪和 Scratch 程式都會清空，不能復原。",
                        "Delete advanced mode records? Machining, body paint, and Scratch will be cleared. This cannot be undone.")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => deleteRecords(confirmDelete)}
                  className="min-h-12 rounded-full bg-red-600 px-6 font-black text-white hover:bg-red-500">
                  🗑️ {L(lang, "確定刪除", "Yes, delete")}</button>
                <button type="button" onClick={() => setConfirmDelete(null)}
                  className="min-h-12 rounded-full border px-6 font-black hover:bg-muted">
                  {L(lang, "取消", "Cancel")}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {mode === null && (
        <div className="grid min-h-0 flex-1 content-center gap-3 overflow-y-auto px-3 pb-16 pt-20 sm:grid-cols-2 sm:px-6" role="group" onKeyDown={buttonGroupFocusKeyDown}
          aria-label={L(lang, "選擇玩法模式", "Choose a game mode")}>
          <div className="rounded-3xl border bg-card p-4 text-center sm:col-span-2">
            <p className="text-lg font-black sm:text-xl">🏟️ {L(lang, "做一台機器人，上場三打三！", "Build a robot, play 3v3!")}</p>
            <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm font-black sm:text-base" aria-label={L(lang, "玩法：撿球、射進亮起的 Hub、爬塔得分", "Goal: pick up Fuel, shoot into the lit Hub, climb")}>
              <span>🟡 {L(lang, "撿球", "Pick up Fuel")}</span><span aria-hidden>→</span>
              <span>🎯 {L(lang, "射進亮起的 Hub", "Shoot the lit Hub")}</span><span aria-hidden>→</span>
              <span>🧗 {L(lang, "爬塔得分", "Climb for points")}</span>
            </p>
          </div>
          <button type="button" data-arrow-nav onClick={() => chooseMode("simple")}
            className="rounded-3xl border-2 border-dashed bg-card p-5 text-left transition hover:scale-[1.02] hover:border-blue-600">
            <span className="text-4xl" aria-hidden>😊</span>
            <span className="mt-2 block text-2xl font-black">{L(lang, "簡單模式", "Simple mode")}</span>
            <span className="mt-1 block text-muted-foreground">{L(lang, "選部件、拼程式，馬上上場（約 2 分鐘）", "Pick parts, snap blocks, play (~2 min)")}</span>
            <span className="mt-2 inline-block rounded-full bg-emerald-600 px-3 py-1 text-xs font-black text-white">⭐ {L(lang, "第一次玩選這個", "First time? Start here")}</span>
          </button>
          <button type="button" data-arrow-nav onClick={() => chooseMode("advanced")}
            className="rounded-3xl border-2 border-dashed bg-card p-5 text-left transition hover:scale-[1.02] hover:border-violet-600">
            <span className="text-4xl" aria-hidden>🏭</span>
            <span className="mt-2 block text-2xl font-black">{L(lang, "進階模式", "Advanced mode")}</span>
            <span className="mt-1 block text-muted-foreground">{L(lang, "自己加工、組裝、寫 Scratch（約 8 分鐘）", "Machine, assemble, code with Scratch (~8 min)")}</span>
          </button>
        </div>
      )}
      {mode !== null && (<>
      {/* 底部中央：階段進度小圓點＋當前階段名；左下換模式小鈕 */}
      <button type="button" onClick={() => setMode(null)}
        className="absolute bottom-2 left-2 z-40 flex min-h-9 items-center rounded-full bg-slate-950/55 px-2.5 text-xs font-black text-white shadow backdrop-blur hover:bg-slate-950/80">
        {mode === "advanced" ? "🏭" : "😊"}<span className="ml-1 hidden min-[640px]:inline">{L(lang, "換模式", "Switch mode")}</span></button>
      <ol className="absolute bottom-2 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-950/55 px-3 py-1.5 shadow backdrop-blur" aria-label={L(lang, "遊戲步驟", "Game steps")} onKeyDown={buttonGroupFocusKeyDown}>
        {steps.map((st, i) => {
          const locked = (i === 1 && !buildDone) || (i === 2 && !(buildDone && programDone));
          return (
          <li key={st} className="flex items-center gap-1.5">
            <button type="button" data-arrow-nav disabled={locked} onClick={() => setStep(i as 0 | 1 | 2)}
              aria-current={step === i ? "step" : undefined}
              aria-label={`${i + 1}. ${st}`}
              title={locked ? L(lang, "先選完前面的步驟", "Finish the earlier steps first") : st}
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black transition disabled:cursor-not-allowed disabled:opacity-40 ${step === i
                ? "bg-blue-500 text-white ring-2 ring-white/70" : "bg-white/25 text-white hover:bg-white/40"}`}>
              {locked ? "🔒" : i + 1}</button>
            {step === i && <span className="hidden whitespace-nowrap text-xs font-black text-white min-[560px]:inline">{st}</span>}
          </li>
          );
        })}
      </ol>

      {step === 0 && (
        <div className="relative grid min-h-0 flex-1 overflow-hidden lg:grid-cols-2">
          <div className="min-h-0 overflow-y-auto max-lg:hidden">
            <BuildPreview build={previewBuild} lang={lang} paint={mode === "advanced" ? paint : null} />
            <p className="mt-2 text-center text-sm font-bold text-muted-foreground">
              👆 {L(lang, "拖拉可以旋轉看你的機器人", "Drag to spin your robot")}</p>
            <div className="mt-3 grid gap-2 rounded-3xl border bg-card p-4">
              {statBars.map(([name, v]) => (
                <div key={name} className="flex items-center gap-3 text-sm font-bold">
                  <span className="w-20 shrink-0">{name}</span>
                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                    {v !== null && <span className="block h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                      style={{ width: `${Math.round(Math.min(1, v) * 100)}%` }} />}</span>
                  {v === null && <span className="text-muted-foreground">？</span>}
                </div>
              ))}
              {!buildDone && <p className="text-sm font-bold text-amber-700 dark:text-amber-300">
                {mode === "advanced"
                  ? L(lang, `加工完四個部件並組裝成車才看得到性能，還差：${missingNames}`,
                      `Machine all four parts and assemble the robot to see performance — still missing: ${missingNames}`)
                  : L(lang, `選完所有部件才看得到性能，還差：${missingNames}`, `Pick every part to see performance — still missing: ${missingNames}`)}</p>}
              {mode === "advanced" && quality !== null && (
                <p className="text-sm font-black text-emerald-700 dark:text-emerald-300">
                  🏭 {L(lang, `加工品質 ${quality} 分，性能已依品質增減`, `Machining quality ${quality} — performance adjusted`)}</p>)}
            </div>
          </div>
          {mode === "advanced" ? (
            <div className="relative flex min-h-0 flex-col overflow-hidden">
              <WorkshopPanel lang={lang} workshop={workshop} setWorkshop={setWorkshop}
                mounted={mounted} setMounted={setMounted} paint={paint} setPaint={setPaint} />
              {quality !== null && buildDone && <p className="absolute bottom-12 left-2 z-40 w-max max-w-[70vw] rounded-full bg-emerald-600/95 px-3 py-1.5 text-xs font-black text-white shadow-lg" role="status">
                {L(lang, `🏭 平均品質 ${quality} 分`, `🏭 Avg quality ${quality}`)}</p>}
              {buildDone && (
                <button type="button" onClick={() => setStep(1)}
                  className="absolute bottom-12 right-2 z-40 min-h-11 animate-pulse rounded-full bg-blue-600 px-5 font-black text-white shadow-lg hover:bg-blue-500">
                  {L(lang, "下一步：Scratch 🧩", "Next: Scratch 🧩")}</button>)}
            </div>
          ) : (
          <div className="grid min-h-0 content-start gap-2 overflow-y-auto px-3 pb-16 pt-[6.25rem] sm:grid-cols-2">
            {PARTS.map((part) => (
              <fieldset key={part.key} className={`rounded-3xl border-2 bg-card p-4 ${build[part.key] === null
                ? `border-dashed border-amber-500 ${missingParts(build)[0]?.key === part.key ? "ring-4 ring-amber-400/70" : ""}` : "border-emerald-600"}`}>
                <legend className="px-2 text-lg font-black">{L(lang, part.title[0], part.title[1])}{" "}
                  <span className={`rounded-full px-2.5 py-0.5 align-middle text-xs font-black ${build[part.key] === null
                    ? "bg-amber-500 text-slate-950" : "bg-emerald-600 text-white"}`}>
                    {build[part.key] === null ? L(lang, "未選", "Not picked") : L(lang, "✅ 已選", "✅ Picked")}</span>
                </legend>
                <div className="flex flex-wrap gap-2" role="radiogroup"
                  aria-label={L(lang, part.title[0], part.title[1])} onKeyDown={radioGroupKeyDown}>
                  {part.options.map((opt, i) => (
                    <button key={opt.id} type="button" role="radio" aria-checked={build[part.key] === opt.id}
                      tabIndex={radioTabIndex(i, part.options.findIndex((o) => o.id === build[part.key]))}
                      onClick={() => setBuild({ ...build, [part.key]: build[part.key] === opt.id ? null : opt.id })}
                      className={`min-h-14 flex-1 rounded-2xl border-2 px-3 py-2 text-left transition ${build[part.key] === opt.id
                        ? "border-blue-600 bg-blue-600/10 shadow" : "border-dashed hover:bg-muted"}`}>
                      <span className="block font-black">{build[part.key] === opt.id ? "✅ " : "⬜ "}{L(lang, opt.name[0], opt.name[1])}</span>
                      <span className="block text-sm text-muted-foreground">{L(lang, opt.desc[0], opt.desc[1])}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            {!buildDone && <p className="rounded-2xl bg-amber-500/15 px-4 py-3 font-black text-amber-800 dark:text-amber-200" role="status">
              {L(lang, `還差：${missingNames}，選完才能下一步喔！`, `Still missing: ${missingNames} — pick them to continue!`)}</p>}
            <div className="sticky bottom-12 z-30 grid gap-2 rounded-3xl bg-background/90 p-2 shadow-lg backdrop-blur sm:col-span-2 sm:grid-cols-2">
              <button type="button" onClick={randomBuild}
                className="min-h-12 rounded-full border-2 border-dashed bg-card px-6 font-black hover:bg-muted">
                🎲 {L(lang, "隨機幫我選部件", "Pick parts for me at random")}</button>
              <button type="button" disabled={!buildDone} onClick={() => setStep(1)}
                className={`min-h-14 rounded-full px-6 text-lg font-black text-white shadow-lg ${buildDone
                  ? "animate-pulse bg-blue-600 hover:bg-blue-500" : "cursor-not-allowed bg-slate-400"}`}>
                {buildDone ? L(lang, "組好了！下一步：拼程式 🧩", "Built! Next: block code 🧩")
                  : `🔒 ${L(lang, `還差 ${missingParts(build).length} 種部件`, `${missingParts(build).length} part type(s) left`)}`}</button>
            </div>
          </div>
          )}
        </div>
      )}

      {step === 1 && (mode === "advanced" ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <ScratchEditor lang={lang} scratch={scratch} setScratch={setScratch} />
          {!programDone && <p className="sr-only" role="status">
            {L(lang, "還沒拼完：自動要拼滿 4 個動作，遙控的射球、傳球、爬塔、駕駛積木也要全部拼好才能上場喔！",
              "Not done yet: auto needs 4 actions, and teleop shooting/passing/climbing/drive blocks must all be built!")}</p>}
          {programDone && <p className="sr-only" role="status">
            {L(lang, "🧩 Scratch 程式拼好了！自動和遙控操作都會照你的積木執行。",
              "🧩 Scratch program complete! Auto and teleop will run exactly as your blocks say.")}</p>}
          <button type="button" disabled={!programDone} onClick={() => setStep(2)}
            className={`absolute bottom-12 right-2 z-40 min-h-11 max-w-[48vw] truncate rounded-full px-4 text-sm font-black text-white shadow-lg ${programDone
              ? "animate-pulse bg-blue-600 hover:bg-blue-500" : "cursor-not-allowed bg-slate-400"}`}>
            {programDone ? L(lang, "上場比賽 🏟️", "Play the match 🏟️") : `🔒 ${L(lang, "程式還沒拼好", "Program not ready")}`}</button>
          <button type="button" onClick={() => setStep(0)}
            className="absolute bottom-12 left-2 z-40 min-h-11 max-w-[42vw] truncate rounded-full bg-slate-950/60 px-4 text-sm font-black text-white shadow backdrop-blur">
            {L(lang, "← 加工坊", "← Workshop")}</button>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto px-3 pb-16 pt-[6.25rem] lg:grid-cols-2">
          <div className="rounded-3xl border bg-card p-4">
            <h2 className="text-lg font-black">🤖 {L(lang, "自動階段程式（比賽一開始，機器人自己動）", "Autonomous program (robot drives itself first)")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {L(lang, `點下面的積木加進程式，要選滿 ${AUTO_STEPS_REQUIRED} 個步驟（可以重複選同一項）。順序就是機器人做的順序！目前 ${program.auto.length}/${AUTO_STEPS_REQUIRED}`,
                `Tap blocks to build your program — pick ${AUTO_STEPS_REQUIRED} steps (repeats allowed). The robot follows your order! Now ${program.auto.length}/${AUTO_STEPS_REQUIRED}`)}</p>
            <div className="mt-4 grid min-h-36 content-start gap-2 rounded-2xl border-2 border-dashed bg-muted/40 p-3"
              aria-label={L(lang, "你的自動程式", "Your autonomous program")}>
              <p className="font-mono text-sm font-bold text-muted-foreground">▶ {L(lang, "比賽開始時…", "When the match starts…")}</p>
              {program.auto.length === 0 && (
                <p className="py-4 text-center font-bold text-muted-foreground">
                  {L(lang, "還沒有積木，點下面加一塊吧！", "No blocks yet — tap one below!")}</p>)}
              {program.auto.map((id, i) => {
                const def = AUTO_BLOCKS.find((b) => b.id === id)!;
                return (
                  <div key={`${id}-${i}`} className={`flex items-center gap-2 rounded-2xl px-4 py-3 font-black text-white shadow ${def.color}`}
                    style={{ marginLeft: `${i * 14}px` }}>
                    <span className="flex-1">{i + 1}. {L(lang, def.name[0], def.name[1])}</span>
                    <button type="button" aria-label={L(lang, "上移積木", "Move block up")} disabled={i === 0}
                      className="min-h-11 min-w-11 rounded-full bg-white/25 disabled:opacity-40"
                      onClick={() => { const a = [...program.auto]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setProgram({ ...program, auto: a }); }}>↑</button>
                    <button type="button" aria-label={L(lang, "移除積木", "Remove block")}
                      className="min-h-11 min-w-11 rounded-full bg-white/25"
                      onClick={() => setProgram({ ...program, auto: program.auto.filter((_, j) => j !== i) })}>✕</button>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {AUTO_BLOCKS.map((def) => (
                <button key={def.id} type="button" disabled={program.auto.length >= AUTO_STEPS_REQUIRED}
                  onClick={() => setProgram({ ...program, auto: [...program.auto, def.id] })}
                  className={`min-h-12 rounded-2xl px-4 font-black text-white shadow transition hover:scale-105 disabled:opacity-40 ${program.auto.length === 0 ? "animate-pulse ring-4 ring-amber-400/70" : ""} ${def.color}`}>
                  ＋ {L(lang, def.name[0], def.name[1])}</button>
              ))}
            </div>
          </div>
          <div className="grid content-start gap-4">
            <div className="rounded-3xl border bg-card p-5">
              <h2 className="text-lg font-black">🕹️ {L(lang, "遙控小幫手（你開車時程式幫你）", "Driver helpers (code helps while you drive)")}</h2>
              <div className="mt-3 grid gap-2">
                {([
                  ["autoAim", "🎯 自動瞄準", "🎯 Auto-aim", "射球更準", "Shots are more accurate"],
                  ["rapid", "⚡ 連射模式", "⚡ Rapid fire", "射球速度變快", "Shoot faster"],
                  ["autoClimb", "🧗 自動爬塔提醒", "🧗 Climb helper", "最後 10 秒提醒你爬塔", "Reminds you to climb at the end"],
                ] as const).map(([key, zh, en, dzh, den]) => (
                  <button key={key} type="button" aria-pressed={program[key]}
                    onClick={() => setProgram({ ...program, [key]: !program[key] })}
                    className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 text-left transition ${program[key]
                      ? "border-emerald-600 bg-emerald-600/10" : "hover:bg-muted"}`}>
                    <span className="text-2xl" aria-hidden>{program[key] ? "✅" : "⬜"}</span>
                    <span><span className="block font-black">{L(lang, zh, en)}</span>
                      <span className="block text-sm text-muted-foreground">{L(lang, dzh, den)}</span></span>
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border bg-card p-5 text-sm leading-relaxed">
              <p className="font-black">💡 {L(lang, "小提示", "Tip")}</p>
              <p className="mt-1 text-muted-foreground">
                {L(lang, "例如：中場撿球 → 回場射球 → 去 Depot 撿球 → 回場吊掛。程式寫得好，自動階段就能先得分，隊友也會為你歡呼！",
                  "Try: midfield pickup → return & shoot → Depot pickup → return & climb. A good program scores before you even touch the controls!")}</p>
            </div>
            {!programDone && <p className="rounded-2xl bg-amber-500/15 px-4 py-3 font-black text-amber-800 dark:text-amber-200" role="status">
              {L(lang, `還差 ${AUTO_STEPS_REQUIRED - program.auto.length} 個自動步驟（要選滿 ${AUTO_STEPS_REQUIRED} 個），小幫手可開可不開，選滿才能上場喔！`,
                `Still need ${AUTO_STEPS_REQUIRED - program.auto.length} more autonomous step(s) — pick ${AUTO_STEPS_REQUIRED} to play (helpers are optional)!`)}</p>}
            <button type="button" onClick={randomProgram}
              className="min-h-12 rounded-full border-2 border-dashed px-6 font-black hover:bg-muted">
              🎲 {L(lang, "隨機幫我拼程式", "Build my program at random")}</button>
            <button type="button" disabled={!programDone} onClick={() => setStep(2)}
              className={`min-h-14 rounded-full px-6 text-lg font-black text-white shadow-lg ${programDone
                ? "animate-pulse bg-blue-600 hover:bg-blue-500" : "cursor-not-allowed bg-slate-400"}`}>
              {programDone ? L(lang, "程式拼好了！上場比賽 🏟️", "Program ready! Play the match 🏟️")
                : `🔒 ${L(lang, `還差 ${AUTO_STEPS_REQUIRED - program.auto.length} 塊積木`, `${AUTO_STEPS_REQUIRED - program.auto.length} block(s) left`)}`}</button>
            <button type="button" onClick={() => setStep(0)}
              className="min-h-12 rounded-full border font-black">
              {L(lang, "← 回去改機器人", "← Back to building")}</button>
          </div>
        </div>
      ))}

      {step === 2 && buildDone && (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <MatchGame build={effectiveBuild} program={effectiveProgram} lang={lang} onExit={() => setStep(0)}
            advanced={mode === "advanced" ? deriveAdvanced(scratch) : null}
            logicRules={mode === "advanced" ? deriveLogicRules(scratch) : []} buildQuality={quality}
            paint={mode === "advanced" ? paint : null} />
          <p className="absolute bottom-12 left-1/2 z-30 hidden max-w-[60vw] -translate-x-1/2 truncate text-[10px] text-white/70 min-[640px]:block">
            {L(lang, "2026 REBUILT 簡化版：Fuel 進亮起的 Hub +1，爬塔 10/20/30。", "2026 REBUILT (simplified): Fuel in lit Hub +1, climb 10/20/30.")}
            {" "}<a href="https://www.firstinspires.org/about/press-room/first-robotics-competition-launches-2026-season-rebuilt-presented-by-haas"
              target="_blank" rel="noopener noreferrer" className="font-black text-blue-800 underline dark:text-sky-300">
              {L(lang, "官方規則 ↗", "Official rules ↗")}<NewWindowHint en={lang === "en"} /></a>
          </p>
        </div>
      )}
      </>)}
    </div>
  );
}
