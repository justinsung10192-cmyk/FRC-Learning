// 2026 REBUILT 機器人試開遊戲（官網公開、免登入）
// 主題查證：2026 FRC「REBUILT presented by Haas」，考古/重建過去主題；
// 機器人收集黃色泡棉球 Fuel 射入 Hub 得分，Hub 輪流啟動，終局爬 Tower。
// 本遊戲為試玩簡化版：比賽時間縮短、三打三、計分依公開規則概念（Fuel 1 分、爬塔分級）。
import { useEffect, useRef, useState, type ReactNode } from "react";
import { setGameActive } from "@/lib/chunk-recovery";
import * as THREE from "three";

type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);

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
function makeRobot(build: PartialBuild, teamColor: number, label?: string) {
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
  // 車身骨架：與側板/前板留間距，不互相穿入
  g.add(box(0.72, 0.5, 0.72, 0xd6c9a8, 0, 0.64, -0.04));
  g.add(box(0.76, 0.3, 0.06, teamColor, 0, 0.64, 0.36));
  g.add(box(0.06, 0.36, 0.62, teamColor, -0.41, 0.64, -0.04));
  g.add(box(0.06, 0.36, 0.62, teamColor, 0.41, 0.64, -0.04));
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
  const plate = box(0.48, 0.24, 0.04, 0xf8fafc, 0, 0.64, -0.43); g.add(plate);
  if (label) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 80;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "rgba(2,6,23,0.78)"; ctx.beginPath(); ctx.roundRect(28, 8, 200, 56, 16); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 34px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, 128, 50);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: true }));
    sp.scale.set(1.35, 0.42, 1); sp.position.y = 2.18; g.add(sp);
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
function BuildPreview({ build, lang }: { build: PartialBuild; lang: Lang }) {
  const ref = useRef<HTMLDivElement>(null);
  const holderRef = useRef<{ scene: THREE.Scene; robot: THREE.Group | null } | null>(null);
  const buildRef = useRef(build);
  buildRef.current = build;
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
    const robot = makeRobot(buildRef.current, 0x2563eb, "7526");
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
    const robot = makeRobot(build, 0x2563eb, "7526");
    holder.scene.add(robot);
    holder.robot = robot;
  }, [build]);
  return <div ref={ref} className="h-64 w-full overflow-hidden rounded-3xl bg-gradient-to-b from-sky-200 to-amber-100 dark:from-slate-900 dark:to-slate-800 sm:h-80"
    role="img" aria-label={L(lang, "你的機器人 3D 預覽，可拖拉旋轉", "3D preview of your robot, drag to rotate")} />;
}

/* ---------- 比賽（三打三） ---------- */
interface Hud { blue: number; red: number; time: number; phase: string; cargo: number; cap: number;
  active: string; msg: string[]; done: boolean; playerScored: number; climbed: boolean;
  transitionLeft: number; descending: boolean }
const MATCH = { auto: 8, transition: 3, shift: 8, shifts: 4, end: 12 };
const MATCH_TOTAL = MATCH.auto + MATCH.transition + MATCH.shift * MATCH.shifts + MATCH.end;
function MatchGame({ build, program, lang, onExit, advanced = null, logicRules = [], buildQuality = null }: {
  build: BuildChoice; program: Program; lang: Lang; onExit: () => void;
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
      const g = makeRobot(b, team === 0 ? 0x2563eb : 0xdc2626, names[i]);
      g.position.set(x, 0, z); scene.add(g);
      return { g, team, player: i === 0, heading: team === 0 ? Math.PI / 2 : -Math.PI / 2,
        cargo: 2, stats: buildStats(b), build: b, cool: 0, skill: 0.72 + Math.random() * 0.26,
        climbState: 0, climbAwarded: false, everClimbed: false, name: names[i], scored: 0, stuck: 0 };
    });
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
        // 機器人互相推擠（容錯、不卡死；切換暫停期間不推擠）
        if (phase !== "transition") for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
          const a = bots[i].g.position, b = bots[j].g.position;
          const d = a.distanceTo(b);
          if (d < 1.45 && d > 0.01) {
            const push = b.clone().sub(a).normalize().multiplyScalar((1.45 - d) / 2);
            a.sub(push); b.add(push);
          }
        }
        if (phase !== "transition") for (const bot of bots) resolveCollisions(bot);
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
              if (shooter?.player) say("🎯 你射進了！+1 分，太準了！", "🎯 You scored! +1, great shot!");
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
      camera.position.lerp(new THREE.Vector3(p.x * 0.35, 10.5, 10.5 + p.z * 0.25), 0.04);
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
    <div ref={wrapRef} className="overflow-hidden rounded-3xl bg-slate-950 text-white">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm font-bold sm:px-4">
        <span className="rounded-full bg-blue-600 px-3 py-1">🔵 {L(lang, "藍隊", "Blue")} {hud.blue}</span>
        <span className="rounded-full bg-red-600 px-3 py-1">🔴 {L(lang, "紅隊", "Red")} {hud.red}</span>
        <span className="rounded-full bg-white/15 px-3 py-1">
          {hud.phase === "auto" ? L(lang, "🤖 自動", "🤖 Auto")
            : hud.phase === "transition" ? L(lang, "⏸️ 切換手動", "⏸️ Switching to manual")
            : hud.phase === "teleop" ? L(lang, "🏎️ 遙控", "🏎️ Teleop") : L(lang, "🏁 結束", "🏁 Done")} {hud.time}s</span>
        <span className="rounded-full bg-amber-500 px-3 py-1 text-slate-950">🟡 Fuel {hud.cargo}/{hud.cap}</span>
        <span className="rounded-full bg-white/15 px-3 py-1">
          {hud.active === "both" ? L(lang, "⚡ Hub 全亮", "⚡ Both Hubs") : hud.active === "blue" ? L(lang, "🔵 藍 Hub 亮", "🔵 Blue Hub") : L(lang, "🔴 紅 Hub 亮", "🔴 Red Hub")}</span>
        <span className="ml-auto flex flex-wrap gap-2">
          <label className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1">
            <span aria-hidden>🎨</span>
            <select aria-label={L(lang, "畫質", "Quality")} value={quality}
              onChange={(e) => setQuality(e.target.value as Quality)}
              className="min-h-11 bg-transparent font-bold text-white [&>option]:text-slate-900">
              <option value="smooth">{L(lang, "流暢", "Smooth")}</option>
              <option value="balanced">{L(lang, "平衡", "Balanced")}</option>
              <option value="pretty">{L(lang, "精緻", "Pretty")}</option>
            </select></label>
          <button type="button" onClick={toggleFullscreen}
            className="min-h-11 rounded-full bg-white/15 px-4 font-bold hover:bg-white/25">
            ⛶ {L(lang, "全螢幕", "Fullscreen")}</button>
          <button type="button" onClick={onExit}
            className="min-h-11 rounded-full bg-white/15 px-4 font-bold hover:bg-white/25">
            {L(lang, "離開比賽", "Exit")}</button>
        </span>
      </div>
      {fsNote && <p className="px-4 pb-2 text-sm text-amber-200" role="status">{fsNote}</p>}
      <div className="relative">
        <div ref={canvasRef} className="h-[62dvh] min-h-80 w-full sm:h-[68dvh]" role="img"
          aria-label={L(lang, "三打三機器人比賽 3D 畫面", "3v3 robot match 3D view")} />
        <div className={`pointer-events-none absolute left-3 top-3 max-w-[70%] space-y-1 ${hud.phase === "transition" ? "hidden" : ""}`} aria-live="polite">
          {hud.msg.map((m, i) => (
            <p key={`${m}-${i}`} className={`rounded-2xl px-3 py-1.5 text-sm font-bold shadow ${i === 0 ? "bg-slate-950/85 text-amber-200" : "bg-slate-950/55 text-white/85"}`}>{m}</p>
          ))}
        </div>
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
              <h3 className="mt-2 text-2xl font-black">
                {hud.blue > hud.red ? L(lang, "藍隊獲勝！", "Blue wins!")
                  : hud.blue === hud.red ? L(lang, "平手！", "It's a tie!")
                  : L(lang, "紅隊獲勝，你們拚得很精彩！", "Red wins — what a fight!")}</h3>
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
        <div className="absolute bottom-3 left-3 h-28 w-28 touch-none rounded-full border-2 border-white/40 bg-slate-950/45"
          {...joyHandlers} role="application"
          aria-label={L(lang, "虛擬搖桿：拖動駕駛機器人", "Virtual joystick: drag to drive")}>
          <div className="absolute left-1/2 top-1/2 flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-xl shadow-lg"
            style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
              transition: knob.x === 0 && knob.y === 0 ? "transform 120ms" : "none" }} aria-hidden>🕹️</div>
        </div>
        <div className="absolute bottom-3 left-36 flex gap-2">
          <button type="button" className="h-14 w-14 touch-none rounded-full bg-slate-800/85 text-2xl font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "逆時針旋轉底盤", "Rotate chassis counter-clockwise")}
            onPointerDown={() => { joyRef.current.rotate = 1; }}
            onPointerUp={() => { joyRef.current.rotate = 0; }}
            onPointerLeave={() => { joyRef.current.rotate = 0; }}>↺</button>
          <button type="button" className="h-14 w-14 touch-none rounded-full bg-slate-800/85 text-2xl font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "順時針旋轉底盤", "Rotate chassis clockwise")}
            onPointerDown={() => { joyRef.current.rotate = -1; }}
            onPointerUp={() => { joyRef.current.rotate = 0; }}
            onPointerLeave={() => { joyRef.current.rotate = 0; }}>↻</button>
        </div>
        <div className="absolute bottom-3 right-3 flex flex-col gap-2">
          <button type="button" className="h-16 w-16 touch-none rounded-full bg-amber-500 text-lg font-black text-slate-950 shadow-lg active:scale-95"
            aria-label={L(lang, "按鈕 A 射球（按住連射）", "Button A shoot (hold)")}
            onPointerDown={() => { joyRef.current.shoot = true; }}
            onPointerUp={() => { joyRef.current.shoot = false; }}
            onPointerLeave={() => { joyRef.current.shoot = false; }}>A 🏀</button>
          <button type="button" className="h-14 w-20 touch-none rounded-full bg-sky-600 text-xs font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "按鈕 B 射回聯盟區（按住連傳）", "Button B pass back to alliance zone (hold)")}
            onPointerDown={() => { joyRef.current.pass = true; }}
            onPointerUp={() => { joyRef.current.pass = false; }}
            onPointerLeave={() => { joyRef.current.pass = false; }}>B 📤 {L(lang, "傳回", "Pass")}</button>
          <button type="button" className="h-14 w-20 touch-none rounded-full bg-violet-600 text-xs font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "按鈕 X 爬塔", "Button X climb")}
            onPointerDown={() => { joyRef.current.climb = true; }}
            onPointerUp={() => { joyRef.current.climb = false; }}
            onPointerLeave={() => { joyRef.current.climb = false; }}>X 🧗 {L(lang, "爬塔", "Climb")}</button>
        </div>
      </div>
      <p className="px-4 py-2.5 text-center text-sm text-slate-200">
        {L(lang, "🛞 四輪全向底盤：⌨️ WASD／方向鍵水平移動 ・ Q/E 旋轉 ・ J/空白=A 射球 ・ K/F=B 傳回 ・ L/C=X 爬塔　｜　📱 左搖桿移動、↺↻ 旋轉、右邊 A/B/X 按鈕。中場有遮擋射不到 Hub 時，把球射回聯盟區給隊友！",
          "🛞 Four-wheel omni chassis: ⌨️ WASD/arrows move · Q/E rotate · J/Space=A shoot · K/F=B pass · L/C=X climb | 📱 Joystick moves, ↺↻ rotates, A/B/X buttons on the right. Blocked in midfield? Pass Fuel back!")}
      </p>
    </div>
  );
}


/* ---------- 玩法說明影片（真正的影片檔，開始前播放，可跳過/重播） ---------- */
function IntroMovie({ lang, onClose, videoSrc = "/videos/robot-game-intro.mp4",
  videoPoster = "/videos/robot-game-intro-poster.jpg", videoSubtitle = "" }:
  { lang: Lang; onClose: () => void; videoSrc?: string; videoPoster?: string; videoSubtitle?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  return (
    <div className="mb-5 flex justify-center" role="dialog"
      aria-label={L(lang, "玩法說明影片", "How-to-play video")}>
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl bg-slate-950 text-white shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3">
          <h3 className="font-black">🎬 {L(lang, "玩法簡介影片（約 45 秒）", "How to play (about 45s)")}</h3>
          <span className="rounded-full bg-amber-500 px-3 py-1 text-xs font-black text-slate-950">
            📱 {L(lang, "建議橫螢幕遊玩", "Landscape recommended")}</span>
        </div>
        <video ref={videoRef} className="aspect-video w-full bg-black" controls playsInline
          autoPlay muted={muted} preload="metadata"
          poster={videoPoster}
          src={videoSrc}
          aria-label={L(lang, "機器人遊戲玩法說明影片：組裝、方塊程式、三打三比賽", "Robot game how-to video: build, block code, 3v3 match")}>
          {videoSubtitle && <track kind="subtitles" src={videoSubtitle} srcLang="zh-Hant"
            label={L(lang, "中文字幕", "Chinese subtitles")} default />}
        </video>
        <div className="flex flex-wrap items-center justify-center gap-2 p-4">
          <button type="button" onClick={() => { const v = videoRef.current; if (v) { v.currentTime = 0; void v.play(); } }}
            className="min-h-12 rounded-full bg-white/15 px-4 font-black hover:bg-white/25">
            🔁 {L(lang, "重播", "Replay")}</button>
          <button type="button" onClick={() => setMuted(!muted)} aria-pressed={!muted}
            className="min-h-12 rounded-full bg-white/15 px-4 font-black hover:bg-white/25">
            {muted ? "🔇 " + L(lang, "開聲音", "Unmute") : "🔊 " + L(lang, "靜音", "Mute")}</button>
          <button type="button" onClick={onClose}
            className="min-h-12 rounded-full bg-amber-500 px-6 font-black text-slate-950 shadow hover:bg-amber-400">
            {L(lang, "跳過，開始玩 ▶", "Skip & play ▶")}</button>
        </div>
      </div>
    </div>
  );
}


/* ---------- 進階加工 1：依部件使用不同機具切削 ---------- */
const CUT_CONFIG: Record<PartKey, {
  tool: string; machine: [string, string]; instruction: [string, string]; tolerance: number;
  targetY: (x: number) => number;
}> = {
  chassis: { tool: "⚡", machine: ["雷射切割機", "laser cutter"], tolerance: 2.8,
    instruction: ["沿著直角折線切車架板，轉角要俐落", "Follow the right-angle frame outline with crisp corners"],
    targetY: (x) => x < 0.28 ? 34 : x < 0.52 ? 34 + (x - 0.28) / 0.24 * 34
      : x < 0.76 ? 68 : 68 - (x - 0.76) / 0.24 * 34 },
  intake: { tool: "🪚", machine: ["帶鋸機", "bandsaw"], tolerance: 2.2,
    instruction: ["沿著弧線慢慢推，做出大吸球支架", "Push slowly along the curve for the intake arms"],
    targetY: (x) => 50 + 17 * Math.sin(x * Math.PI * 1.35) },
  shooter: { tool: "🌀", machine: ["CNC 銑床", "CNC mill"], tolerance: 3.1,
    instruction: ["沿著圓形路徑銑出砲塔旋轉座，圓要順", "Mill the round turret base in one smooth circle path"],
    targetY: (x) => 50 + 25 * Math.sin(x * Math.PI * 2) },
  climber: { tool: "📐", machine: ["斜切鋸", "miter saw"], tolerance: 2.5,
    instruction: ["沿著斜線切高吊桿，角度不能歪", "Cut the tall mast on the diagonal — keep the angle true"],
    targetY: (x) => 28 + x * 46 },
};
function CutGame({ lang, partKey, partName, value, onDone }: {
  lang: Lang; partKey: PartKey; partName: string; value: number | null; onDone: (score: number) => void;
}) {
  const config = CUT_CONFIG[partKey];
  const boxRef = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0.08);
  const [y, setY] = useState(() => config.targetY(0.08));
  const [points, setPoints] = useState<{ x: number; y: number }[]>([]);
  const [cutting, setCutting] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const devRef = useRef({ sum: 0, n: 0, maxX: 0.08, finished: false });
  const targetY = config.targetY;
  const reset = () => {
    devRef.current = { sum: 0, n: 0, maxX: 0.08, finished: false };
    setX(0.08); setY(config.targetY(0.08)); setPoints([]); setScore(null); setCutting(false);
  };
  const advance = (nx: number, ny: number) => {
    const d = devRef.current;
    if (d.finished) return;
    const cy = Math.min(92, Math.max(8, ny));
    setY(cy);
    if (nx > d.maxX) {
      d.sum += Math.abs(cy - targetY(nx)); d.n++;
      if (nx - d.maxX > 0.012) setPoints((p) => [...p, { x: nx, y: cy }]);
      d.maxX = nx; setX(nx);
      if (nx >= 0.97) {
        d.finished = true; setCutting(false);
        const avg = d.n ? d.sum / d.n : 30;
        const s = Math.max(35, Math.min(100, Math.round(100 - avg * config.tolerance)));
        setScore(s); onDone(s);
      }
    }
  };
  const fromPointer = (e: React.PointerEvent) => {
    const r = boxRef.current?.getBoundingClientRect(); if (!r) return;
    advance((e.clientX - r.left) / r.width, ((e.clientY - r.top) / r.height) * 100);
  };
  const targetPath = Array.from({ length: 41 }, (_, i) => {
    const px = i / 40; return `${px * 100},${targetY(px)}`;
  }).join(" ");
  return (
    <div>
      <p className="text-sm font-bold text-muted-foreground">
        🥽 {L(lang, `戴上護目鏡！使用${config.machine[0]}加工${partName}：${config.instruction[0]}。按住工具沿虛線往右推，越貼線品質越高。`,
          `Goggles on! Use the ${config.machine[1]} for the ${partName}: ${config.instruction[1]}. Hold the tool and push right along the dashed line.`)}</p>
      <div ref={boxRef} className="relative mt-2 h-52 touch-none select-none overflow-hidden rounded-3xl border-4 border-slate-400 bg-gradient-to-br from-slate-200 via-slate-100 to-slate-300 dark:from-slate-700 dark:via-slate-600 dark:to-slate-800"
        role="application" aria-label={L(lang, `${config.machine[0]}：拖著工具沿虛線加工`, `${config.machine[1]}: drag the tool along the dashed line`)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setCutting(true); fromPointer(e); }}
        onPointerMove={(e) => { if (e.buttons) fromPointer(e); }}
        onPointerUp={() => setCutting(false)} onPointerCancel={() => setCutting(false)}>
        <span className="absolute left-3 top-2 rounded-full bg-slate-950/70 px-3 py-1 text-xs font-black text-white">
          {config.tool} {partName} · {L(lang, config.machine[0], config.machine[1])}</span>
        <span className="absolute right-3 top-2 rounded-full bg-slate-950/70 px-3 py-1 text-xs font-black text-amber-300">
          {Math.round(Math.min(1, x) * 100)}%</span>
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline points={targetPath} fill="none" stroke="#2563eb" strokeWidth="0.7" strokeDasharray="2.4 1.8" />
          {points.length > 1 && (
            <polyline points={points.map((p) => `${p.x * 100},${p.y}`).join(" ")}
              fill="none" stroke="#f59e0b" strokeWidth="1.1" />)}
        </svg>
        {cutting && <span className="absolute text-lg" aria-hidden
          style={{ left: `calc(${x * 100}% + 14px)`, top: `calc(${y}% - 26px)` }}>✨💥</span>}
        <button type="button" aria-label={L(lang, "加工工具：拖動切割，或用方向鍵", "Machining tool: drag to cut, or use arrow keys")}
          className="absolute flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border-4 border-amber-500 bg-white text-3xl shadow-xl active:cursor-grabbing"
          style={{ left: `${x * 100}%`, top: `${y}%` }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") { e.preventDefault(); advance(x + 0.03, y); }
            if (e.key === "ArrowUp") { e.preventDefault(); advance(x, y - 4); }
            if (e.key === "ArrowDown") { e.preventDefault(); advance(x, y + 4); }
          }}>{config.tool}</button>
        <span className="absolute bottom-2 left-3 text-xs font-black text-slate-600 dark:text-slate-200">
          {L(lang, "◀ 從左邊開始，推到右邊 ▶", "◀ Start left, push to the right ▶")}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {(score !== null || value !== null) && (
          <span className="font-black" role="status">
            {L(lang, `切割品質 ${score ?? value} 分`, `Cut quality ${score ?? value}`)}
            {(score ?? value ?? 0) >= 85 ? " 🎯" : (score ?? value ?? 0) >= 60 ? " 👍" : L(lang, "（可以重切更好）", " (recut for better)")}</span>)}
        <button type="button" onClick={reset}
          className="min-h-11 rounded-full border px-4 font-black hover:bg-muted">
          🔁 {L(lang, "重新切一塊", "Cut a fresh plate")}</button>
      </div>
    </div>
  );
}

/* ---------- 進階加工 2：依部件特性用不同方式組裝 ---------- */
const ASSEMBLE_LAYOUTS: Record<PartKey, {
  slots: { x: number; y: number }[]; start: { x: number; y: number }[];
  icon: string; instruction: [string, string];
}> = {
  chassis: { icon: "🛞",
    slots: [{ x: 22, y: 24 }, { x: 78, y: 24 }, { x: 22, y: 58 }, { x: 78, y: 58 }],
    start: [{ x: 14, y: 88 }, { x: 38, y: 88 }, { x: 62, y: 88 }, { x: 86, y: 88 }],
    instruction: ["把四個全向輪裝到車架四角，之後才能水平移動加旋轉", "Mount the four omni wheels at the frame corners for strafing plus rotation"] },
  intake: { icon: "🌀",
    slots: [{ x: 18, y: 42 }, { x: 50, y: 42 }, { x: 82, y: 42 }],
    start: [{ x: 20, y: 86 }, { x: 50, y: 86 }, { x: 80, y: 86 }],
    instruction: ["先放左右支架，再把大滾輪橫串進中間", "Place both arms, then thread the big roller across the middle"] },
  shooter: { icon: "🎯",
    slots: [{ x: 50, y: 58 }, { x: 50, y: 28 }, { x: 78, y: 30 }],
    start: [{ x: 20, y: 86 }, { x: 50, y: 86 }, { x: 80, y: 86 }],
    instruction: ["旋轉底座在下、飛輪在上、瞄準鏡頭朝前", "Rotating base below, flywheel above, camera facing forward"] },
  climber: { icon: "🪢",
    slots: [{ x: 30, y: 38 }, { x: 50, y: 62 }, { x: 70, y: 38 }],
    start: [{ x: 20, y: 88 }, { x: 50, y: 88 }, { x: 80, y: 88 }],
    instruction: ["兩支高吊桿直立，絞盤放中間下方穿繩", "Stand both tall masts upright with the winch centered below"] },
};
const PIECE_COLORS = ["bg-sky-500", "bg-amber-500", "bg-emerald-500", "bg-violet-500"];
function AssembleGame({ lang, part, value, onDone }: {
  lang: Lang; part: (typeof WORKSHOP_PARTS)[number]; value: number | null;
  onDone: (score: number) => void;
}) {
  const layout = ASSEMBLE_LAYOUTS[part.key];
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(layout.start);
  const [placed, setPlaced] = useState(() => part.pieces.map(() => false));
  const [mistakes, setMistakes] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const dragRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const doneRef = useRef(false);
  const reset = () => {
    setPos(layout.start); setPlaced(part.pieces.map(() => false));
    setMistakes(0); setSelected(null); setScore(null); doneRef.current = false;
  };
  const place = (i: number, nextPlaced: boolean[], nextMistakes: number) => {
    setPos((p) => p.map((v, j) => (j === i ? layout.slots[i] : v)));
    setPlaced(nextPlaced); setSelected(null);
    if (nextPlaced.every(Boolean) && !doneRef.current) {
      doneRef.current = true;
      const s = Math.max(40, 100 - nextMistakes * 12);
      setScore(s); onDone(s);
    }
  };
  const tryDrop = (i: number) => {
    const p = pos[i], slot = layout.slots[i];
    if (Math.hypot(p.x - slot.x, (p.y - slot.y) * 0.7) < 15) {
      place(i, placed.map((v, j) => v || j === i), mistakes);
    } else {
      setMistakes((m) => m + 1);
      setPos((pp) => pp.map((v, j) => (j === i ? layout.start[i] : v)));
    }
  };
  const fromPointer = (e: React.PointerEvent) => {
    const i = dragRef.current; if (i === null) return;
    const r = boxRef.current?.getBoundingClientRect(); if (!r) return;
    const nx = Math.min(92, Math.max(8, ((e.clientX - r.left) / r.width) * 100));
    const ny = Math.min(92, Math.max(10, ((e.clientY - r.top) / r.height) * 100));
    setPos((p) => p.map((v, j) => (j === i ? { x: nx, y: ny } : v)));
  };
  return (
    <div>
      <p className="text-sm font-bold text-muted-foreground">
        {layout.icon} {L(lang, `${layout.instruction[0]}。把零件拖進對應的虛線框，也可以先點零件、再點虛線框。放錯位置會彈回來喔！`,
          `${layout.instruction[1]}. Drag pieces into their dashed outlines, or tap a piece then its outline. Wrong spots bounce back!`)}</p>
      <div ref={boxRef} className="relative mt-2 h-72 select-none overflow-hidden rounded-3xl border-4 border-slate-400 bg-gradient-to-b from-amber-100 to-amber-200 dark:from-slate-800 dark:to-slate-900"
        role="application" aria-label={L(lang, "組裝零件工作台", "Assembly workbench")}
        onPointerMove={(e) => { if (e.buttons) fromPointer(e); }}
        onPointerUp={() => {
          if (dragRef.current !== null) {
            const i = dragRef.current, start = dragStartRef.current;
            // 只是點選零件（幾乎沒拖動）不算放錯，留給點虛線框組裝
            if (!start || Math.hypot(pos[i].x - start.x, pos[i].y - start.y) > 4) tryDrop(i);
            dragRef.current = null; dragStartRef.current = null;
          }
        }}
        onPointerCancel={() => { dragRef.current = null; }}>
        <span className="absolute left-3 top-2 rounded-full bg-slate-950/70 px-3 py-1 text-xs font-black text-white">
          {part.emoji} {L(lang, part.name[0], part.name[1])}</span>
        {layout.slots.map((slot, i) => (
          <button key={i} type="button" disabled={placed[i]}
            aria-label={L(lang, `${part.pieces[i][0]}的組裝位置`, `Slot for ${part.pieces[i][1]}`)}
            className={`absolute flex h-16 w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border-[3px] border-dashed px-2 text-center text-sm font-black ${placed[i]
              ? "border-emerald-600 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
              : "border-slate-500 bg-white/40 text-slate-600 dark:text-slate-300"}`}
            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
            onClick={() => {
              if (selected === null || placed[i]) return;
              if (selected === i) place(i, placed.map((v, j) => v || j === i), mistakes);
              else setMistakes((m) => m + 1);
            }}>
            {placed[i] ? `✅ ${L(lang, part.pieces[i][0], part.pieces[i][1])}` : L(lang, part.pieces[i][0], part.pieces[i][1])}
          </button>
        ))}
        {part.pieces.map((piece, i) => !placed[i] && (
          <button key={i} type="button"
            aria-label={L(lang, `零件：${piece[0]}，拖到虛線框`, `Piece: ${piece[1]}, drag to its outline`)}
            aria-pressed={selected === i}
            className={`absolute flex h-14 w-24 -translate-x-1/2 -translate-y-1/2 touch-none cursor-grab items-center justify-center rounded-2xl px-2 text-center text-sm font-black text-white shadow-lg active:cursor-grabbing ${PIECE_COLORS[i]} ${selected === i ? "ring-4 ring-slate-950/60" : ""}`}
            style={{ left: `${pos[i].x}%`, top: `${pos[i].y}%`, zIndex: dragRef.current === i ? 5 : 2 }}
            onPointerDown={(e) => { dragRef.current = i; dragStartRef.current = pos[i]; setSelected(i); e.currentTarget.setPointerCapture(e.pointerId); }}
            onClick={() => setSelected(i)}>
            {layout.icon} {L(lang, piece[0], piece[1])}
          </button>
        ))}
        <span className="absolute bottom-1 left-3 text-xs font-black text-slate-600 dark:text-slate-300">
          {L(lang, "零件區（從這裡拖上去）", "Parts tray — drag up from here")}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {(score !== null || value !== null) && (
          <span className="font-black" role="status">
            {L(lang, `組裝品質 ${score ?? value} 分`, `Assembly quality ${score ?? value}`)}
            {(score ?? value ?? 0) >= 85 ? " 🎯" : (score ?? value ?? 0) >= 60 ? " 👍" : L(lang, "（可以重組更好）", " (rebuild for better)")}</span>)}
        {mistakes > 0 && score === null && (
          <span className="text-sm font-bold text-muted-foreground">
            {L(lang, `放錯 ${mistakes} 次，慢慢來沒關係`, `${mistakes} miss(es) — take your time`)}</span>)}
        <button type="button" onClick={reset}
          className="min-h-11 rounded-full border px-4 font-black hover:bg-muted">
          🔁 {L(lang, "拆掉重組", "Take apart & rebuild")}</button>
      </div>
    </div>
  );
}

/* ---------- 進階加工 3：依部件鎖固/校準（目標區與手感都不同） ---------- */
const SCREW_CONFIG: Record<PartKey, {
  positions: { x: number; y: number }[]; target: [number, number]; duration: number;
  tool: string; action: [string, string]; gauge: [string, string]; warning: [string, string];
}> = {
  chassis: { positions: [{ x: 22, y: 28 }, { x: 78, y: 28 }, { x: 22, y: 72 }, { x: 78, y: 72 }],
    target: [62, 80], duration: 1400, tool: "🔧",
    action: ["鎖輪組螺絲", "bolt wheel modules"], gauge: ["輪組鎖緊力道", "wheel bolt torque"],
    warning: ["太鬆輪子會晃、太緊軸承會卡", "Too loose wobbles; too tight binds the bearings"] },
  intake: { positions: [{ x: 24, y: 50 }, { x: 50, y: 50 }, { x: 76, y: 50 }],
    target: [55, 72], duration: 1900, tool: "🎚️",
    action: ["調皮帶張力", "tune belt tension"], gauge: ["皮帶張力", "belt tension"],
    warning: ["太鬆皮帶打滑、太緊滾輪轉不動", "Too loose slips; too tight stalls the roller"] },
  shooter: { positions: [{ x: 30, y: 30 }, { x: 70, y: 30 }, { x: 30, y: 72 }, { x: 70, y: 72 }],
    target: [76, 90], duration: 1200, tool: "⚖️",
    action: ["鎖馬達校飛輪平衡", "bolt motor & balance flywheel"], gauge: ["飛輪平衡力道", "flywheel balance"],
    warning: ["力道不均飛輪會震、射球會歪", "Uneven force vibrates and skews shots"] },
  climber: { positions: [{ x: 30, y: 34 }, { x: 50, y: 66 }, { x: 70, y: 34 }],
    target: [80, 94], duration: 2100, tool: "🧗",
    action: ["拉緊繩索鎖棘輪", "tension rope & lock ratchet"], gauge: ["繩索張力", "rope tension"],
    warning: ["太鬆吊不起來、太緊繩索會受傷", "Too loose cannot lift; too tight damages rope"] },
};
function ScrewGame({ lang, partKey, partName, value, onDone }: {
  lang: Lang; partKey: PartKey; partName: string; value: number | null; onDone: (score: number) => void;
}) {
  const config = SCREW_CONFIG[partKey];
  const [scores, setScores] = useState<(number | null)[]>(() => config.positions.map(() => null));
  const [gauge, setGauge] = useState(0);
  const [holding, setHolding] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [score, setScore] = useState<number | null>(null);
  const rafRef = useRef(0);
  const gaugeRef = useRef(0);
  const doneRef = useRef(false);
  const active = scores.findIndex((s) => s === null);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);
  const reset = () => {
    cancelAnimationFrame(rafRef.current);
    setScores(config.positions.map(() => null)); setGauge(0); gaugeRef.current = 0;
    setHolding(false); setRotation(0); setScore(null); doneRef.current = false;
  };
  const release = () => {
    if (!holding) return;
    cancelAnimationFrame(rafRef.current);
    setHolding(false);
    const g = gaugeRef.current;
    const [lo, hi] = config.target;
    const s = g >= lo && g <= hi ? 100
      : g < lo ? Math.round(40 + (g / lo) * 45)
      : Math.max(25, Math.round(100 - (g - hi) * 5));
    const next = scores.map((v, i) => (i === active ? s : v));
    setScores(next); setGauge(0); gaugeRef.current = 0;
    if (next.every((v) => v !== null) && !doneRef.current) {
      doneRef.current = true;
      const avg = Math.round(next.reduce((a, b) => a + (b ?? 0), 0) / next.length);
      setScore(avg); onDone(avg);
    }
  };
  const hold = () => {
    if (holding || active < 0) return;
    setHolding(true);
    const t0 = performance.now();
    const tick = (now: number) => {
      const g = Math.min(100, ((now - t0) / config.duration) * 100);
      gaugeRef.current = g; setGauge(g); setRotation(g * 7.2);
      if (g >= 100) { release(); return; }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };
  return (
    <div>
      <p className="text-sm font-bold text-muted-foreground">
        {config.tool} {L(lang, `${partName}最後校準：${config.action[0]}。按住工具看${config.gauge[0]}表，在綠色區放開。${config.warning[0]}！`,
          `Final ${partName} calibration: ${config.action[1]}. Hold the tool, watch the ${config.gauge[1]} gauge, release in the green. ${config.warning[1]}!`)}</p>
      <div className="relative mt-2 h-64 select-none overflow-hidden rounded-3xl border-4 border-slate-400 bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-700 dark:to-slate-800"
        role="img" aria-label={L(lang, `${partName}${config.action[0]}工作台`, `${partName} ${config.action[1]} workbench`)}>
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-slate-950/70 px-4 py-2 font-black text-white">
          {partName}</span>
        {config.positions.map((p, i) => (
          <span key={i} className={`absolute flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4 text-3xl font-black shadow ${scores[i] !== null
            ? scores[i]! >= 85 ? "border-emerald-600 bg-emerald-100 text-emerald-800"
              : "border-amber-500 bg-amber-100 text-amber-800"
            : i === active ? "border-blue-600 bg-white text-slate-700 ring-4 ring-blue-400/50"
              : "border-slate-400 bg-slate-100 text-slate-400"}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-hidden>
            <span style={{ transform: `rotate(${i === active ? rotation : scores[i] !== null ? 320 : 0}deg)` }}>✚</span>
            {scores[i] !== null && <span className="absolute -bottom-2 rounded-full bg-slate-950 px-2 text-xs font-black text-white">{scores[i]}</span>}
          </span>
        ))}
        {active >= 0 && (
          <span className="absolute text-4xl" aria-hidden
            style={{ left: `calc(${config.positions[active].x}% + 18px)`,
              top: `calc(${config.positions[active].y}% - ${holding ? 44 : 58}px)`, transition: "top 120ms" }}>{config.tool}</span>)}
      </div>
      <div className="relative mt-3 h-8 overflow-hidden rounded-full bg-gradient-to-r from-red-300 via-amber-200 to-red-400"
        role="img" aria-label={L(lang, `${config.gauge[0]}表，綠色區最剛好`, `${config.gauge[1]} gauge — green zone is just right`)}>
        <div className="absolute inset-y-0 bg-emerald-500/80" style={{ left: `${config.target[0]}%`, width: `${config.target[1] - config.target[0]}%` }} aria-hidden />
        <span className="absolute inset-y-0 flex items-center justify-center text-xs font-black text-white" style={{ left: `${config.target[0]}%`, width: `${config.target[1] - config.target[0]}%` }}>
          {L(lang, "剛好", "Just right")}</span>
        <div className="absolute inset-y-0 w-1.5 bg-slate-950" style={{ left: `calc(${gauge}% - 3px)` }} aria-hidden />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={active < 0}
          className="min-h-14 touch-none select-none rounded-full bg-blue-600 px-6 font-black text-white shadow hover:bg-blue-500 disabled:opacity-45"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold(); }}
          onPointerUp={release} onPointerCancel={release}
          onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); hold(); } }}
          onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") release(); }}>
          {config.tool} {active < 0 ? L(lang, "全部校準完成！", "Calibration complete!")
            : holding ? L(lang, "校準中…到綠區放開！", "Calibrating… release in the green!")
            : L(lang, `按住${config.action[0]}（第 ${active + 1}/${config.positions.length} 處）`,
                `Hold to ${config.action[1]} (${active + 1}/${config.positions.length})`)}</button>
        {(score !== null || value !== null) && (
          <span className="font-black" role="status">
            {L(lang, `校準品質 ${score ?? value} 分`, `Calibration quality ${score ?? value}`)}
            {(score ?? value ?? 0) >= 85 ? " 🎯" : (score ?? value ?? 0) >= 60 ? " 👍" : L(lang, "（可以重鎖更好）", " (redo for better)")}</span>)}
        <button type="button" onClick={reset}
          className="min-h-11 rounded-full border px-4 font-black hover:bg-muted">
          🔁 {L(lang, "全部重校準", "Redo calibration")}</button>
      </div>
    </div>
  );
}

/* ---------- 進階加工總覽：四部件依序加工 → 逐件組裝成一台車 ---------- */
function WorkshopPanel({ lang, workshop, setWorkshop, mounted, setMounted }: {
  lang: Lang; workshop: WorkshopMap; setWorkshop: (w: WorkshopMap) => void;
  mounted: PartKey[]; setMounted: (m: PartKey[]) => void;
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
  return (
    <div className="grid content-start gap-4">
      <div className="rounded-3xl border bg-card p-4">
        <h3 className="font-black">🏭 {L(lang, "加工坊：不選部件，全部自己做！", "Workshop: no picking — make everything yourself!")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {L(lang, "固定做四輪全向底盤、大吸球、自動砲塔和高吊掛。每個部件的機具與流程都不同：雷射切車架、帶鋸切支架、CNC 銑砲塔、斜切吊桿，再用不同方式組裝與校準。做完四個再組裝成一台車，品質真的影響比賽性能！",
            "You build the four-wheel omni chassis, big intake, auto turret, and high climber. Every part uses different machines and steps: laser-cut frame, bandsaw arms, CNC turret, angled masts, then different assembly and calibration. Quality really affects match performance!")}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={L(lang, "選擇要加工的部件", "Pick a part to machine")}>
        {WORKSHOP_PARTS.map((x) => {
          const q = partQuality(workshop[x.key]);
          const doneStages = WORKSHOP_STAGES.filter((s) => workshop[x.key][s.id] !== null).length;
          return (
            <button key={x.key} type="button" role="tab" aria-selected={activeKey === x.key}
              onClick={() => setSel({ part: x.key, stage: WORKSHOP_STAGES.find((s) => workshop[x.key][s.id] === null)?.id ?? "screw" })}
              className={`min-h-12 rounded-full px-4 font-black ${activeKey === x.key
                ? "bg-blue-600 text-white shadow" : "border bg-card hover:bg-muted"}`}>
              {q !== null ? "✅ " : doneStages > 0 ? `🔧 ${doneStages}/3 ` : "⬜ "}
              {x.emoji} {L(lang, x.name[0], x.name[1])}{q !== null ? ` ${q}` : ""}</button>
          );
        })}
      </div>
      <fieldset className="rounded-3xl border-2 bg-card p-4">
        <legend className="px-2 text-lg font-black">
          {part.emoji} {L(lang, `加工${part.name[0]}`, `Machine the ${part.name[1]}`)}
          {quality !== null && <span className="ml-2 rounded-full bg-emerald-600 px-2.5 py-0.5 align-middle text-xs font-black text-white">
            {L(lang, `品質 ${quality}`, `Quality ${quality}`)} {qualityLabel(quality, lang)}</span>}
        </legend>
        <ol className="mb-4 flex flex-wrap gap-2" aria-label={L(lang, "加工步驟", "Machining steps")}>
          {WORKSHOP_STAGES.map((s, i) => {
            const locked = i > 0 && work[WORKSHOP_STAGES[i - 1].id] === null;
            return (
              <li key={s.id}>
                <button type="button" disabled={locked}
                  onClick={() => setSel({ part: activeKey, stage: s.id })}
                  aria-current={stage === s.id ? "step" : undefined}
                  className={`min-h-11 rounded-full px-3.5 font-black disabled:cursor-not-allowed disabled:opacity-45 ${stage === s.id
                    ? "bg-violet-600 text-white shadow" : "border hover:bg-muted"}`}>
                  {locked ? "🔒 " : work[s.id] !== null ? `✅ ${work[s.id]} ` : ""}{i + 1}. {L(lang, part.stages[i][0], part.stages[i][1])}</button>
              </li>
            );
          })}
        </ol>
        {stage === "cut" && (
          <CutGame key={`${activeKey}-cut`} lang={lang} partKey={activeKey} partName={L(lang, part.name[0], part.name[1])}
            value={work.cut} onDone={onStageDone} />)}
        {stage === "assemble" && (
          <AssembleGame key={`${activeKey}-assemble`} lang={lang} part={part}
            value={work.assemble} onDone={onStageDone} />)}
        {stage === "screw" && (
          <ScrewGame key={`${activeKey}-screw`} lang={lang} partKey={activeKey} partName={L(lang, part.name[0], part.name[1])}
            value={work.screw} onDone={onStageDone} />)}
      </fieldset>
      <div className={`rounded-3xl border-2 p-4 ${allDone ? "border-emerald-600 bg-emerald-500/10" : "border-dashed bg-card"}`}>
        <h3 className="font-black">🚗 {L(lang, "最後組裝：把四個部件裝成一台車", "Final assembly: mount all four parts into one robot")}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {allDone
            ? L(lang, "四個部件都加工好了！點下面的部件，一件一件裝上車，左邊 3D 預覽會長出你的機器人。",
                "All four parts are machined! Tap each part to mount it — watch your robot appear in the 3D preview.")
            : L(lang, "先把四個部件全部加工完（每個部件流程都不同），才能組裝成一台車喔！",
                "Finish machining all four parts (each with its own process) before final assembly!")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {WORKSHOP_PARTS.map((x) => {
            const isMounted = mounted.includes(x.key);
            return (
              <button key={x.key} type="button" disabled={!allDone} aria-pressed={isMounted}
                onClick={() => setMounted(isMounted ? mounted.filter((k) => k !== x.key) : [...mounted, x.key])}
                className={`min-h-12 rounded-full px-4 font-black disabled:cursor-not-allowed disabled:opacity-45 ${isMounted
                  ? "bg-emerald-600 text-white shadow" : "border-2 border-dashed bg-card hover:bg-muted"}`}>
                {isMounted ? "✅ " : "⬜ "}{x.emoji} {L(lang, `裝上${x.name[0]}`, `Mount ${x.name[1]}`)}</button>
            );
          })}
        </div>
        {mounted.length === WORKSHOP_PARTS.length && (
          <p className="mt-3 font-black text-emerald-800 dark:text-emerald-200" role="status">
            🎉 {L(lang, "組裝完成！這台車全部是你親手加工出來的！", "Assembly complete — you machined this whole robot yourself!")}</p>)}
      </div>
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
        className="min-h-9 min-w-9 rounded-full bg-black/20 font-black"
        onClick={(e) => { e.stopPropagation(); moveBlock(target, b.uid, -1); }}>↑</button>
      <button type="button" aria-label={L(lang, "下移積木", "Move block down")}
        className="min-h-9 min-w-9 rounded-full bg-black/20 font-black"
        onClick={(e) => { e.stopPropagation(); moveBlock(target, b.uid, 1); }}>↓</button>
      <button type="button" aria-label={L(lang, "移除積木", "Remove block")}
        className="min-h-9 min-w-9 rounded-full bg-black/20 font-black"
        onClick={(e) => { e.stopPropagation(); removeBlock(target, b.uid); }}>✕</button>
    </div>
  );

  // 分支容器（帽子裡面 / 如果的「那麼」/「否則」）：可點選為插入點、可拖放
  const container = (path: string, list: ScratchBlock[], emptyHint: string) => (
    <div
      onClick={(e) => { e.stopPropagation(); setInsertAt(path); }}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setHover(path); }}
      onDragLeave={() => setHover(null)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); dropOn("teleop", path); }}
      className={`grid min-h-14 gap-1.5 rounded-xl border-2 border-dashed p-2 transition ${insertAt === path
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
    <div className="overflow-hidden rounded-3xl border-2 bg-card shadow">
      {/* Scratch 式頂欄 */}
      <div className="flex flex-wrap items-center gap-3 bg-sky-500 px-4 py-3 text-white">
        <span className="text-xl font-black">🧩 Scratch</span>
        <span className="font-black">{L(lang, "積木程式：所有操作都由你拼", "Blocks: program every operation")}</span>
        <span className="ml-auto rounded-full bg-white/20 px-3 py-1 text-sm font-black">
          {L(lang, `目前 ${scriptCount} 條程式、${ifCount} 個如果分支`,
            `${scriptCount} script(s), ${ifCount} if-branch(es)`)}</span>
      </div>
      <div className="border-b p-4">
        <p className="text-sm text-muted-foreground">
          {L(lang, "像 Scratch 一樣可以寫很多條程式：每頂 ⚡ 事件帽子就是一條獨立程式，可以同時有很多條（搖桿一條、按鈕 A 一條、按鈕 B 一條…）。「如果…那麼…否則…」積木可以包住動作，一條程式裡放好幾個如果分支也可以。點一條程式或分支的裡面選好位置，再點左邊積木就加進去；也可以直接拖拉。",
            "Like Scratch, you can write many scripts: each ⚡ event hat is its own script, and many can run at once (joystick, button A, button B…). “If…then…else…” blocks wrap actions, and one script can hold several if-branches. Tap inside a script or branch to choose where new blocks go, then tap blocks on the left — or drag them.")}</p>
        <div className="mt-3 flex flex-wrap gap-2" role="status">
          {checklist.map(([name, ok]) => (
            <span key={name} className={`rounded-full px-3 py-1 text-sm font-black ${ok
              ? "bg-emerald-600 text-white" : "bg-amber-500 text-slate-950"}`}>
              {ok ? "✅ " : "⬜ "}{name}</span>
          ))}
        </div>
      </div>
      {/* Scratch 式三欄：分類軌 / 積木盤 / 程式區 */}
      <div className="grid lg:grid-cols-[92px_250px_minmax(0,1fr)]">
        <div className="flex gap-1 overflow-x-auto border-b bg-slate-100 p-2 dark:bg-slate-800 lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r"
          aria-label={L(lang, "Scratch 積木分類", "Scratch block categories")}>
          {SCRATCH_CATEGORIES.map((cat) => (
            <button key={cat.id} type="button" onClick={() => setCategory(cat.id)}
              aria-pressed={category === cat.id}
              className={`flex min-h-14 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-xs font-black lg:w-full ${category === cat.id
                ? "bg-white shadow ring-2 ring-sky-500 dark:bg-slate-950" : "hover:bg-white/70 dark:hover:bg-slate-900"}`}>
              <span className={`h-6 w-6 rounded-full ${cat.color}`} aria-hidden />
              {L(lang, cat.name[0], cat.name[1])}
            </button>
          ))}
        </div>
        <div className="border-b bg-slate-50 p-3 dark:bg-slate-900 lg:border-b-0 lg:border-r"
          aria-label={L(lang, "積木盤", "Block palette")}>
          <p className="mb-3 font-black">
            <span className={`rounded-full px-3 py-1 ${selectedCat.color}`}>
              {L(lang, selectedCat.name[0], selectedCat.name[1])}</span></p>
          <div className="flex flex-wrap gap-2 lg:flex-col lg:items-start">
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
          <p className="mt-4 text-sm font-bold text-muted-foreground">
            💡 {L(lang, "⚡ 帽子＝新的一條程式，可以放很多頂。🔀 如果積木包住「那麼/否則」兩個分支。🤖 自動積木拼滿 4 個動作。",
              "⚡ hats start new scripts — use as many as you like. 🔀 If blocks hold then/else branches. 🤖 auto needs 4 actions.")}</p>
        </div>
        <div className="grid content-start gap-4 bg-[radial-gradient(circle,#cbd5e1_1.2px,transparent_1.2px)] bg-[length:22px_22px] p-3 dark:bg-[radial-gradient(circle,#334155_1.2px,transparent_1.2px)]"
          aria-label={L(lang, "Scratch 程式區", "Scratch script area")}>
          {/* 自動程式（一條） */}
          <div className="min-h-40 rounded-2xl border-2 border-dashed bg-white/70 p-3 dark:bg-slate-900/70"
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
          <div className="grid gap-3"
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
  mode: GameMode | null; workshop: WorkshopMap; mounted: PartKey[]; scratch: ScratchProgram }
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
    const buildReady = mode === "advanced"
      ? isWorkshopComplete(workshop) && mounted.length === WORKSHOP_PARTS.length
      : isBuildComplete(build);
    const programReady = mode === "advanced"
      ? isScratchComplete(scratch)
      : auto.length === AUTO_STEPS_REQUIRED;
    let step = (d.step === 1 || d.step === 2 ? d.step : 0) as 0 | 1 | 2;
    if (step === 2 && !(buildReady && programReady)) step = buildReady ? 1 : 0;
    if (step === 1 && !buildReady) step = 0;
    return { build, program, step, introSeen: !!d.introSeen, mode, workshop, mounted, scratch };
  } catch { return null; }
}

export default function RobotGame({ lang, videoSrc, videoPoster, videoSubtitle }: {
  lang: Lang; videoSrc?: string; videoPoster?: string; videoSubtitle?: string;
}) {
  const [saved, setSaved] = useState(loadGameSave);
  const [step, setStep] = useState<0 | 1 | 2>(saved?.step ?? 0);
  const [introSeen, setIntroSeen] = useState(!!saved?.introSeen);
  const [showIntro, setShowIntro] = useState(false); // 先選模式，選完才播玩法簡介影片（可跳過，看過不再自動播）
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
    if (!introSeen) setShowIntro(true);
  };
  const [workshop, setWorkshop] = useState<WorkshopMap>(saved?.workshop ?? EMPTY_WORKSHOP);
  const [mounted, setMounted] = useState<PartKey[]>(saved?.mounted ?? []);
  const [scratch, setScratch] = useState<ScratchProgram>(saved?.scratch ?? EMPTY_SCRATCH);
  // 刪除遊戲紀錄：分項（簡單/進階）或全部，刪除前確認，刪後回到選模式
  const [showDeleteRecords, setShowDeleteRecords] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<"simple" | "advanced" | "all" | null>(null);
  const [deleteNote, setDeleteNote] = useState("");
  const hasSimpleRecord = Object.values(build).some((v) => v !== null)
    || program.auto.length > 0 || program.autoAim || program.rapid || program.autoClimb;
  const hasAdvancedRecord = WORKSHOP_PARTS.some((part) =>
      workshop[part.key].cut !== null || workshop[part.key].assemble !== null || workshop[part.key].screw !== null)
    || mounted.length > 0 || scratch.auto.length > 0 || scratch.teleop.length > 0;
  const hasAnyRecord = hasSimpleRecord || hasAdvancedRecord || introSeen || step !== 0;
  const deleteRecords = (kind: "simple" | "advanced" | "all") => {
    if (kind === "simple" || kind === "all") { setBuild({ ...EMPTY_BUILD }); setProgram({ ...EMPTY_PROGRAM, auto: [] }); }
    if (kind === "advanced" || kind === "all") {
      setWorkshop(structuredClone(EMPTY_WORKSHOP)); setMounted([]); setScratch({ auto: [], teleop: [] });
    }
    if (kind === "all") {
      setIntroSeen(false); setShowIntro(false);
      try { localStorage.removeItem(GAME_SAVE_KEY); } catch { /* 隱私模式略過 */ }
      setSaved(null);
    } else if (saved) {
      setSaved({ ...saved,
        ...(kind === "simple" ? { build: { ...EMPTY_BUILD }, program: { ...EMPTY_PROGRAM, auto: [] } } : {}),
        ...(kind === "advanced" ? { workshop: structuredClone(EMPTY_WORKSHOP), mounted: [], scratch: { auto: [], teleop: [] } } : {}),
      });
    }
    // 刪掉目前模式的紀錄（或全部）就乾淨回到選模式；比賽進行中也會離開比賽、清掉本場成績/成就顯示
    if (kind === "all" || mode === kind) { setMode(null); setStep(0); }
    setConfirmDelete(null); setShowDeleteRecords(false);
    setDeleteNote(kind === "all"
      ? L(lang, "🗑️ 全部遊戲紀錄已刪除，回到最開始選模式。", "🗑️ All game records deleted — back to choosing a mode.")
      : kind === "simple"
        ? L(lang, "🗑️ 簡單模式紀錄已刪除（進階紀錄保留）。", "🗑️ Simple mode records deleted (advanced records kept).")
        : L(lang, "🗑️ 進階模式紀錄已刪除（簡單紀錄保留）。", "🗑️ Advanced mode records deleted (simple records kept)."));
  };
  // 狀態保存：重載/回來不從頭（組裝/程式/步驟/簡介看過）
  useEffect(() => {
    try {
      const empty = !hasAnyRecord && mode === null;
      if (empty) localStorage.removeItem(GAME_SAVE_KEY); // 全部刪完不留空紀錄
      else localStorage.setItem(GAME_SAVE_KEY, JSON.stringify(
        { build, program, step, introSeen, mode: mode ?? saved?.mode ?? null, workshop, mounted, scratch } satisfies GameSave));
    } catch { /* 隱私模式等存不了就略過 */ }
  }, [build, program, step, introSeen, mode, workshop, mounted, scratch, hasAnyRecord, saved?.mode]);
  // 遊戲進行中（已開始選/比賽中）禁止 chunk 自動重載中斷遊戲
  const gameStarted = mode !== null || step === 2 || program.auto.length > 0 || Object.values(build).some((v) => v !== null);
  useEffect(() => {
    setGameActive(gameStarted);
    return () => setGameActive(false);
  }, [gameStarted]);
  const partsDone = isBuildComplete(build);
  const workshopDone = isWorkshopComplete(workshop);
  const buildDone = mode === "advanced"
    ? workshopDone && mounted.length === WORKSHOP_PARTS.length
    : partsDone;
  const quality = mode === "advanced" ? averageQuality(workshop) : null;
  const missingNames = mode === "advanced"
    ? [...WORKSHOP_PARTS.filter((part) => partQuality(workshop[part.key]) === null)
        .map((part) => L(lang, `${part.name[0]}加工`, `${part.name[1]} machining`)),
       ...(workshopDone && mounted.length < WORKSHOP_PARTS.length
        ? [L(lang, "組裝成一台車", "final assembly")] : [])].join("、")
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
  return (
    <div>
      {mode !== null && showIntro && <IntroMovie lang={lang}
        onClose={() => { setShowIntro(false); setIntroSeen(true); }}
        videoSrc={videoSrc} videoPoster={videoPoster} videoSubtitle={videoSubtitle} />}
      <p className="mb-3 flex flex-wrap items-center gap-2 text-sm font-black">
        <span className="rounded-full bg-amber-500 px-3 py-1 text-slate-950">📱 {L(lang, "建議橫螢幕遊玩", "Landscape recommended")}</span>
        <span className="font-bold text-muted-foreground">{L(lang, "手機橫過來畫面更大、搖桿更好操作", "Turn your phone sideways for a bigger view and easier joystick")}</span>
        <button type="button" onClick={() => { setShowDeleteRecords((v) => !v); setConfirmDelete(null); setDeleteNote(""); }}
          aria-expanded={showDeleteRecords}
          className="ml-auto min-h-11 rounded-full border-2 border-red-300 px-4 font-black text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950">
          🗑️ {L(lang, "刪除遊戲紀錄", "Delete game records")}</button>
      </p>
      {deleteNote && <p className="mb-3 rounded-2xl bg-emerald-500/15 px-4 py-3 font-black text-emerald-800 dark:text-emerald-200" role="status">{deleteNote}</p>}
      {showDeleteRecords && (
        <div className="mb-4 rounded-3xl border-2 border-red-300 bg-card p-4 dark:border-red-800"
          role="group" aria-label={L(lang, "刪除遊戲紀錄", "Delete game records")}>
          <p className="text-lg font-black">🗑️ {L(lang, "刪除遊戲紀錄", "Delete game records")}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {L(lang, "紀錄只存在這台裝置的瀏覽器裡。可以只刪一個模式，或全部刪掉重新開始；比賽成績與成就只顯示在本場，刪紀錄也會離開比賽清掉。刪了不能復原。",
              "Records live only in this browser. Delete one mode or everything and start over; match results/achievements are shown for the current match only, and deleting also leaves the match. This cannot be undone.")}</p>
          {confirmDelete === null ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <button type="button" disabled={!hasSimpleRecord} onClick={() => setConfirmDelete("simple")}
                className="min-h-14 rounded-2xl border-2 px-4 text-left font-black hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45">
                😊 {L(lang, "刪簡單模式紀錄", "Delete simple records")}
                <span className="block text-sm font-bold text-muted-foreground">
                  {hasSimpleRecord ? L(lang, "組裝選擇＋方塊程式", "Build picks + block program") : L(lang, "目前沒有紀錄", "No records yet")}</span>
              </button>
              <button type="button" disabled={!hasAdvancedRecord} onClick={() => setConfirmDelete("advanced")}
                className="min-h-14 rounded-2xl border-2 px-4 text-left font-black hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45">
                🏭 {L(lang, "刪進階模式紀錄", "Delete advanced records")}
                <span className="block text-sm font-bold text-muted-foreground">
                  {hasAdvancedRecord ? L(lang, "加工進度＋Scratch 程式", "Machining progress + Scratch program") : L(lang, "目前沒有紀錄", "No records yet")}</span>
              </button>
              <button type="button" disabled={!hasAnyRecord} onClick={() => setConfirmDelete("all")}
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
                    : L(lang, "確定要刪除進階模式紀錄嗎？加工進度和 Scratch 程式都會清空，不能復原。",
                        "Delete advanced mode records? Machining and Scratch program will be cleared. This cannot be undone.")}</p>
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
      {portrait && !landscapeTipClosed && (
        <div className="mb-3 flex items-center gap-3 rounded-2xl bg-amber-500/15 px-4 py-3 font-black text-amber-800 dark:text-amber-200" role="status">
          <span className="text-2xl" aria-hidden>🔄📱</span>
          <span className="flex-1">{L(lang, "建議橫螢幕遊玩：把手機橫過來，畫面更大更好玩！", "Landscape recommended: rotate your phone for a bigger, better game!")}</span>
          <button type="button" onClick={() => setLandscapeTipClosed(true)}
            className="min-h-11 rounded-full bg-amber-500 px-4 font-black text-slate-950">
            {L(lang, "知道了", "Got it")}</button>
        </div>
      )}

      {mode === null && (
        <div className="grid gap-4 sm:grid-cols-2" role="group"
          aria-label={L(lang, "選擇玩法模式", "Choose a game mode")}>
          <button type="button" onClick={() => chooseMode("simple")}
            className="rounded-3xl border-2 border-dashed bg-card p-6 text-left transition hover:scale-[1.02] hover:border-blue-600">
            <span className="text-4xl" aria-hidden>😊</span>
            <span className="mt-2 block text-2xl font-black">{L(lang, "簡單模式", "Simple mode")}</span>
            <span className="mt-1 block leading-relaxed text-muted-foreground">
              {L(lang, "選部件組裝、拼自動程式，幾分鐘就上場。小孩大人都適合！",
                "Pick parts, snap auto blocks, play in minutes. Great for everyone!")}</span>
          </button>
          <button type="button" onClick={() => chooseMode("advanced")}
            className="rounded-3xl border-2 border-dashed bg-card p-6 text-left transition hover:scale-[1.02] hover:border-violet-600">
            <span className="text-4xl" aria-hidden>🏭</span>
            <span className="mt-2 block text-2xl font-black">{L(lang, "進階模式", "Advanced mode")}</span>
            <span className="mt-1 block leading-relaxed text-muted-foreground">
              {L(lang, "不選部件，全部自己加工：切板材、組裝、鎖螺絲，做出大吸球、自動砲塔、高吊掛，再用 Scratch 積木寫所有操作。像真的 FRC 隊員一樣！",
                "No picking parts — machine everything: cut plates, assemble, drive screws to build the big intake, auto turret, and high climber, then program it all with Scratch blocks!")}</span>
          </button>
          <p className="text-center font-bold text-muted-foreground sm:col-span-2">
            {L(lang, "兩種模式同層級，選一個開始（沒有預設，之後也能換）",
              "Both modes are equal — pick one to start (nothing pre-selected, switch anytime)")}</p>
        </div>
      )}
      {mode !== null && (<>
      <ol className="flex flex-wrap gap-2" aria-label={L(lang, "遊戲步驟", "Game steps")}>
        {steps.map((s, i) => {
          const locked = (i === 1 && !buildDone) || (i === 2 && !(buildDone && programDone));
          return (
          <li key={s}>
            <button type="button" disabled={locked} onClick={() => setStep(i as 0 | 1 | 2)}
              aria-current={step === i ? "step" : undefined}
              title={locked ? L(lang, "先選完前面的步驟", "Finish the earlier steps first") : undefined}
              className={`min-h-12 rounded-full px-4 font-black transition disabled:cursor-not-allowed disabled:opacity-45 ${step === i
                ? "bg-blue-600 text-white shadow-lg" : "border bg-card hover:bg-muted"}`}>
              {locked ? "🔒 " : ""}{i + 1}. {s}</button>
          </li>
          );
        })}
        <li className="ml-auto flex gap-2">
          <button type="button" onClick={() => setMode(null)}
            className="min-h-12 rounded-full border px-4 font-black hover:bg-muted">
            {mode === "advanced" ? "🏭 " : "😊 "}{L(lang, "換模式", "Switch mode")}</button>
          <button type="button" onClick={() => setShowIntro(true)}
            className="min-h-12 rounded-full border px-4 font-black hover:bg-muted">
            🎬 {L(lang, "玩法簡介", "How to play")}</button>
        </li>
      </ol>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {L(lang, "2026 賽季主題「REBUILT」：當考古學家重建過去——開機器人撿黃色 Fuel 球、射進亮起來的 Hub 得分，最後爬上高塔！組裝和程式都由你自己選、沒有預設答案，各花幾分鐘就好，慢慢玩也沒關係。",
          "2026 season “REBUILT”: be an archaeologist rebuilding the past — drive your robot, pick up yellow Fuel, shoot into the lit Hub, and climb the tower! Every choice is yours — nothing is pre-selected. Building and coding take just a few minutes.")}
      </p>

      {step === 0 && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <BuildPreview build={previewBuild} lang={lang} />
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
            <div className="grid content-start gap-4">
              <WorkshopPanel lang={lang} workshop={workshop} setWorkshop={setWorkshop}
                mounted={mounted} setMounted={setMounted} />
              {!buildDone && <p className="rounded-2xl bg-amber-500/15 px-4 py-3 font-black text-amber-800 dark:text-amber-200" role="status">
                {L(lang, `還差：${missingNames}，全部做完才能下一步喔！`, `Still missing: ${missingNames} — finish to continue!`)}</p>}
              {quality !== null && buildDone && <p className="rounded-2xl bg-emerald-500/15 px-4 py-3 font-black text-emerald-800 dark:text-emerald-200" role="status">
                {L(lang, `🏭 加工加組裝完成！平均品質 ${quality} 分 ${qualityLabel(quality, lang)}，比賽性能已依品質調整。`,
                  `🏭 Machining + assembly done! Average quality ${quality} ${qualityLabel(quality, lang)} — match performance adjusted.`)}</p>}
              <button type="button" disabled={!buildDone} onClick={() => setStep(1)}
                className="min-h-14 rounded-full bg-blue-600 px-6 text-lg font-black text-white shadow-lg hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45">
                {L(lang, "車做好了！下一步：Scratch 積木程式 🧩", "Robot built! Next: Scratch program 🧩")}</button>
            </div>
          ) : (
          <div className="grid content-start gap-4">
            {PARTS.map((part) => (
              <fieldset key={part.key} className={`rounded-3xl border-2 bg-card p-4 ${build[part.key] === null
                ? "border-dashed border-amber-500" : "border-emerald-600"}`}>
                <legend className="px-2 text-lg font-black">{L(lang, part.title[0], part.title[1])}{" "}
                  <span className={`rounded-full px-2.5 py-0.5 align-middle text-xs font-black ${build[part.key] === null
                    ? "bg-amber-500 text-slate-950" : "bg-emerald-600 text-white"}`}>
                    {build[part.key] === null ? L(lang, "未選", "Not picked") : L(lang, "✅ 已選", "✅ Picked")}</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {part.options.map((opt) => (
                    <button key={opt.id} type="button" aria-pressed={build[part.key] === opt.id}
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
            <button type="button" onClick={randomBuild}
              className="min-h-12 rounded-full border-2 border-dashed px-6 font-black hover:bg-muted">
              🎲 {L(lang, "隨機幫我選部件", "Pick parts for me at random")}</button>
            <button type="button" disabled={!buildDone} onClick={() => setStep(1)}
              className="min-h-14 rounded-full bg-blue-600 px-6 text-lg font-black text-white shadow-lg hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45">
              {L(lang, "組好了！下一步：拼程式 🧩", "Built! Next: block code 🧩")}</button>
          </div>
          )}
        </div>
      )}

      {step === 1 && (mode === "advanced" ? (
        <div className="mt-5 grid gap-4">
          <ScratchEditor lang={lang} scratch={scratch} setScratch={setScratch} />
          {!programDone && <p className="rounded-2xl bg-amber-500/15 px-4 py-3 font-black text-amber-800 dark:text-amber-200" role="status">
            {L(lang, "還沒拼完：自動要拼滿 4 個動作，遙控的射球、傳球、爬塔、駕駛積木也要全部拼好才能上場喔！",
              "Not done yet: auto needs 4 actions, and teleop shooting/passing/climbing/drive blocks must all be built!")}</p>}
          {programDone && <p className="rounded-2xl bg-emerald-500/15 px-4 py-3 font-black text-emerald-800 dark:text-emerald-200" role="status">
            {L(lang, "🧩 Scratch 程式拼好了！自動和遙控操作都會照你的積木執行。",
              "🧩 Scratch program complete! Auto and teleop will run exactly as your blocks say.")}</p>}
          <button type="button" disabled={!programDone} onClick={() => setStep(2)}
            className="min-h-14 rounded-full bg-blue-600 px-6 text-lg font-black text-white shadow-lg hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45">
            {L(lang, "程式拼好了！上場比賽 🏟️", "Program ready! Play the match 🏟️")}</button>
          <button type="button" onClick={() => setStep(0)}
            className="min-h-12 rounded-full border font-black">
            {L(lang, "← 回去加工坊", "← Back to the workshop")}</button>
        </div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border bg-card p-5">
            <h3 className="text-lg font-black">🤖 {L(lang, "自動階段程式（比賽一開始，機器人自己動）", "Autonomous program (robot drives itself first)")}</h3>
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
                  className={`min-h-12 rounded-2xl px-4 font-black text-white shadow transition hover:scale-105 disabled:opacity-40 ${def.color}`}>
                  ＋ {L(lang, def.name[0], def.name[1])}</button>
              ))}
            </div>
          </div>
          <div className="grid content-start gap-4">
            <div className="rounded-3xl border bg-card p-5">
              <h3 className="text-lg font-black">🕹️ {L(lang, "遙控小幫手（你開車時程式幫你）", "Driver helpers (code helps while you drive)")}</h3>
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
              className="min-h-14 rounded-full bg-blue-600 px-6 text-lg font-black text-white shadow-lg hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45">
              {L(lang, "程式拼好了！上場比賽 🏟️", "Program ready! Play the match 🏟️")}</button>
            <button type="button" onClick={() => setStep(0)}
              className="min-h-12 rounded-full border font-black">
              {L(lang, "← 回去改機器人", "← Back to building")}</button>
          </div>
        </div>
      ))}

      {step === 2 && buildDone && (
        <div className="mt-5">
          <MatchGame build={effectiveBuild} program={effectiveProgram} lang={lang} onExit={() => setStep(0)}
            advanced={mode === "advanced" ? deriveAdvanced(scratch) : null}
            logicRules={mode === "advanced" ? deriveLogicRules(scratch) : []} buildQuality={quality} />
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {L(lang, "規則依 2026 官方 REBUILT：場地 54×27 英尺（16.5×8.2 公尺）、三打三、Fuel 射進啟動中的 Hub 得 1 分、Hub 輪流啟動（自動得分較少的一方先亮）、爬 Tower 低/中/高層 10/20/30 分（自動爬低層 15 分）。只有比賽時間等比例縮短（官方自動 20 秒＋轉換 10 秒＋四輪各 25 秒＋終局 30 秒；本遊戲 8＋3＋4×8＋12 秒），場地元件位置為試玩簡化。",
              "Rules follow official 2026 REBUILT: 54×27 ft field, 3v3, Fuel in an active Hub = 1 point, Hubs alternate (lower auto scorer lights first), Tower climb 10/20/30 (auto low climb 15). Only the clock is scaled down (official 20+10+4×25+30s; here 8+3+4×8+12s); element positions are simplified for play.")}
            {" "}
            <a href="https://www.firstinspires.org/about/press-room/first-robotics-competition-launches-2026-season-rebuilt-presented-by-haas"
              target="_blank" rel="noopener noreferrer" className="font-black text-blue-800 underline dark:text-sky-300">
              {L(lang, "FIRST 官方 2026 賽季公布 ↗", "Official FIRST 2026 announcement ↗")}</a>
          </p>
        </div>
      )}
      </>)}
    </div>
  );
}
