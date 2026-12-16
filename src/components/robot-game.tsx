// 2026 REBUILT 機器人試開遊戲（官網公開、免登入）
// 主題查證：2026 FRC「REBUILT presented by Haas」，考古/重建過去主題；
// 機器人收集黃色泡棉球 Fuel 射入 Hub 得分，Hub 輪流啟動，終局爬 Tower。
// 本遊戲為試玩簡化版：比賽時間縮短、三打三、計分依公開規則概念（Fuel 1 分、爬塔分級）。
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);

/* ---------- 簡單組裝：4 類、每類 2–3 個選擇 ---------- */
export interface BuildChoice { chassis: string; intake: string; shooter: string; climber: string }
const PARTS: { key: keyof BuildChoice; title: [string, string]; options: { id: string; name: [string, string]; desc: [string, string] }[] }[] = [
  { key: "chassis", title: ["底盤", "Chassis"], options: [
    { id: "swerve", name: ["靈活底盤", "Agile"], desc: ["轉向快、好操控", "Quick turns, easy drive"] },
    { id: "tank", name: ["穩重底盤", "Sturdy"], desc: ["速度普通、不易被撞偏", "Steady, hard to push"] },
    { id: "light", name: ["輕快底盤", "Light"], desc: ["跑最快、但容易打滑", "Fastest, a bit slippery"] },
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
export const DEFAULT_BUILD: BuildChoice = { chassis: "swerve", intake: "wide", shooter: "turret", climber: "low" };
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
export type AutoBlock = "pickup" | "shoot" | "aim" | "climb";
const AUTO_BLOCKS: { id: AutoBlock; name: [string, string]; desc: [string, string]; color: string }[] = [
  { id: "pickup", name: ["🚗 前進撿球", "🚗 Drive & pick up"], desc: ["自動開去撿 Fuel", "Auto-drive to Fuel"], color: "bg-emerald-600" },
  { id: "aim", name: ["🎯 瞄準 Hub", "🎯 Aim at Hub"], desc: ["轉向對準得分口", "Turn to face the Hub"], color: "bg-sky-600" },
  { id: "shoot", name: ["🏀 射球得分", "🏀 Shoot Fuel"], desc: ["把球射進 Hub", "Shoot into the Hub"], color: "bg-amber-600" },
  { id: "climb", name: ["🧗 爬上低塔", "🧗 Climb tower"], desc: ["自動階段爬塔拿分", "Climb in autonomous"], color: "bg-violet-600" },
];
export interface Program { auto: AutoBlock[]; autoAim: boolean; rapid: boolean; autoClimb: boolean }
export const DEFAULT_PROGRAM: Program = { auto: ["pickup", "aim", "shoot"], autoAim: true, rapid: false, autoClimb: true };

/* ---------- 3D 機器人建模（原創低多邊形） ---------- */
function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25 }));
  m.position.set(x, y, z); m.castShadow = true; return m;
}
function makeRobot(build: BuildChoice, teamColor: number, label?: string) {
  const g = new THREE.Group();
  const dark = 0x1e293b;
  // 底盤 + 保險桿
  g.add(box(0.95, 0.22, 0.95, dark, 0, 0.22, 0));
  g.add(box(1.05, 0.2, 1.05, teamColor, 0, 0.16, 0));
  // 輪子
  for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.16, z); g.add(wheel);
  }
  // 車身骨架（考古遺跡風：石色柱 + 隊色面板）
  g.add(box(0.8, 0.55, 0.8, 0xd6c9a8, 0, 0.62, -0.05));
  g.add(box(0.84, 0.34, 0.1, teamColor, 0, 0.62, 0.38));
  // intake（前方滾輪）
  const wide = build.intake === "wide";
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, wide ? 0.95 : 0.55, 14),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }));
  roller.rotation.z = Math.PI / 2; roller.position.set(0, 0.2, 0.62); roller.name = "roller"; g.add(roller);
  g.add(box(wide ? 1.0 : 0.6, 0.08, 0.3, dark, 0, 0.38, 0.55));
  // shooter
  if (build.shooter === "turret") {
    const turret = new THREE.Group(); turret.name = "turret"; turret.position.set(0, 0.98, -0.05);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.22, 18),
      new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.4, metalness: 0.4 }));
    turret.add(base);
    const barrel = box(0.2, 0.2, 0.55, dark, 0, 0.14, 0.3); barrel.rotation.x = -0.5; turret.add(barrel);
    g.add(turret);
  } else {
    const hood = box(0.45, 0.3, 0.5, teamColor, 0, 1.0, 0.1); hood.rotation.x = -0.45; g.add(hood);
    g.add(box(0.2, 0.18, 0.4, dark, 0, 1.08, 0.32));
  }
  // climber
  if (build.climber !== "none") {
    const h = build.climber === "high" ? 1.5 : 0.95;
    g.add(box(0.09, h, 0.09, 0x94a3b8, -0.3, 0.4 + h / 2, -0.42));
    g.add(box(0.09, h, 0.09, 0x94a3b8, 0.3, 0.4 + h / 2, -0.42));
    g.add(box(0.7, 0.09, 0.09, 0xf59e0b, 0, 0.4 + h, -0.42));
  }
  // 燈條（隊色識別）+ 側板 + 號碼牌 + 車斗球
  g.add(box(0.86, 0.06, 0.86, teamColor, 0, 0.36, 0));
  g.add(box(0.06, 0.4, 0.7, teamColor, -0.44, 0.62, -0.05));
  g.add(box(0.06, 0.4, 0.7, teamColor, 0.44, 0.62, -0.05));
  const plate = box(0.5, 0.26, 0.04, 0xf8fafc, 0, 0.62, -0.47); g.add(plate);
  for (let i = 0; i < 6; i++) {
    const hb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
    hb.position.set(-0.24 + (i % 3) * 0.24, 0.95, -0.28 + Math.floor(i / 3) * 0.26);
    hb.name = `cargo${i}`; hb.visible = false; g.add(hb);
  }
  if (label) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 80;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "rgba(2,6,23,0.75)"; ctx.beginPath(); ctx.roundRect(28, 8, 200, 56, 16); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 34px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, 128, 50);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.scale.set(1.5, 0.47, 1); sp.position.y = 2.05; g.add(sp);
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
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, z); scene.add(m);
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
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.005, 0); scene.add(m);
  };
  zone(4.6, -W / 2 + 2.3, 0x2563eb, 0.16); zone(4.6, W / 2 - 2.3, 0xdc2626, 0.16);
  zone(4.4, 0, 0xf59e0b, 0.07);
  mkLine(0.08, D, -3.6, 0, 0x60a5fa); mkLine(0.08, D, 3.6, 0, 0xf87171);
  // Bump（官方高 16.5cm 障礙）與 Trench 門框：跨區要越過或鑽過
  for (const bx of [-2.8, 2.8]) {
    const bump = box(0.55, 0.17, 3.4, 0x78716c, bx, 0.085, 0); scene.add(bump);
    const stripe = box(0.57, 0.03, 3.4, 0xfacc15, bx, 0.18, 0); scene.add(stripe);
    for (const tz of [-3.1, 3.1]) {
      scene.add(box(0.16, 0.95, 0.16, 0x94a3b8, bx, 0.48, tz - 0.75));
      scene.add(box(0.16, 0.95, 0.16, 0x94a3b8, bx, 0.48, tz + 0.75));
      scene.add(box(0.5, 0.14, 1.7, 0x64748b, bx, 1.0, tz));
    }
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
    dummy.position.set(-W / 2 - 1 + Math.random() * (W + 2), 0.85 + row * 0.55, -D / 2 - 1.1 - row * 0.85);
    dummy.updateMatrix(); crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, new THREE.Color(crowdColors[i % crowdColors.length]));
  }
  scene.add(crowd);
  // 邊牆
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8, transparent: true, opacity: 0.85 });
  for (const [w, d, x, z] of [[W, 0.15, 0, -D / 2], [W, 0.15, 0, D / 2], [0.15, D, -W / 2, 0], [0.15, D, W / 2, 0]] as const) {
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
  rim.rotation.x = Math.PI / 2; rim.position.y = 1.83; rim.name = "rim"; g.add(rim);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.58, 24),
    new THREE.MeshBasicMaterial({ color: 0x111827 }));
  hole.rotation.x = -Math.PI / 2; hole.position.y = 1.81; g.add(hole);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 }));
  beacon.position.y = 2.45; beacon.name = "beacon"; g.add(beacon);
  g.add(box(0.1, 0.55, 0.1, 0x64748b, 0, 2.12, 0));
  return g;
}
function makeTower(color: number) {
  const g = new THREE.Group();
  for (const x of [-0.55, 0.55]) g.add(box(0.14, 2.0, 0.14, 0x94a3b8, x, 1.0, 0));
  for (const [y, c] of [[0.68, 0xfbbf24], [1.14, 0xf59e0b], [1.6, color]] as const)
    g.add(box(1.35, 0.13, 0.16, c, 0, y, 0));
  return g;
}

/* ---------- 組裝 3D 預覽（可拖拉旋轉） ---------- */
function BuildPreview({ build, lang }: { build: BuildChoice; lang: Lang }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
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
    // 旁邊放幾顆 Fuel 增加趣味
    for (const [x, z] of [[1.5, 0.9], [1.75, 0.35], [-1.55, 0.7]] as const) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
      b.position.set(x, 0.19, z); b.castShadow = true; scene.add(b);
    }
    const robot = makeRobot(build, 0x2563eb, "7526");
    scene.add(robot);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    let angle = 0.7, dragging = false, lastX = 0, autoSpin = true;
    const onDown = (e: PointerEvent) => { dragging = true; autoSpin = false; lastX = e.clientX; };
    const onMove = (e: PointerEvent) => { if (dragging) { angle += (e.clientX - lastX) * 0.012; lastX = e.clientX; } };
    const onUp = () => { dragging = false; };
    renderer.domElement.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    renderer.domElement.style.touchAction = "pan-y";
    renderer.domElement.style.cursor = "grab";
    let raf = 0; const clock = new THREE.Clock();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (autoSpin) angle += dt * 0.55;
      robot.rotation.y = angle;
      const roller = robot.getObjectByName("roller"); if (roller) roller.rotation.x += dt * 4;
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
      renderer.domElement.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      renderer.dispose(); el.removeChild(renderer.domElement);
      scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); } });
    };
  }, [build]);
  return <div ref={ref} className="h-64 w-full overflow-hidden rounded-3xl bg-gradient-to-b from-sky-200 to-amber-100 dark:from-slate-900 dark:to-slate-800 sm:h-80"
    role="img" aria-label={L(lang, "你的機器人 3D 預覽，可拖拉旋轉", "3D preview of your robot, drag to rotate")} />;
}

/* ---------- 比賽（三打三） ---------- */
interface Hud { blue: number; red: number; time: number; phase: string; cargo: number; cap: number;
  active: string; msg: string[]; done: boolean; playerScored: number; climbed: boolean }
const MATCH = { auto: 8, transition: 3, shift: 8, shifts: 4, end: 12 };
const MATCH_TOTAL = MATCH.auto + MATCH.transition + MATCH.shift * MATCH.shifts + MATCH.end;
function MatchGame({ build, program, lang, onExit }: {
  build: BuildChoice; program: Program; lang: Lang; onExit: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ x: 0, y: 0, shoot: false, climb: false });
  const [hud, setHud] = useState<Hud>({ blue: 0, red: 0, time: MATCH.auto, phase: "auto", cargo: 0,
    cap: buildStats(build).capacity, active: "both", msg: [], done: false, playerScored: 0, climbed: false });
  const [fsNote, setFsNote] = useState("");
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
      else if (el.requestFullscreen) await el.requestFullscreen();
      else setFsNote(L(lang, "這台裝置不支援全螢幕按鈕：把手機橫過來玩，或用瀏覽器選單「加入主畫面」後開啟，畫面會更大。",
        "Fullscreen button isn't supported here — rotate your phone sideways, or add this page to your home screen for a bigger view."));
    } catch {
      setFsNote(L(lang, "全螢幕被瀏覽器擋住了：把手機橫過來玩，畫面一樣大！",
        "Fullscreen was blocked — rotate your phone sideways for a bigger view!"));
    }
  };

  useEffect(() => {
    const el = canvasRef.current; if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87b5d6);
    scene.fog = new THREE.Fog(0x87b5d6, 24, 42);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x475569, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(8, 14, 6); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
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

    const aiBuilds: BuildChoice[] = [
      { chassis: "tank", intake: "wide", shooter: "fixed", climber: "low" },
      { chassis: "light", intake: "narrow", shooter: "turret", climber: "high" },
      { chassis: "swerve", intake: "wide", shooter: "turret", climber: "low" },
      { chassis: "tank", intake: "narrow", shooter: "fixed", climber: "high" },
      { chassis: "light", intake: "wide", shooter: "fixed", climber: "none" },
    ];
    interface Bot { g: THREE.Group; team: 0 | 1; player: boolean; heading: number; cargo: number;
      stats: ReturnType<typeof buildStats>; build: BuildChoice; cool: number; skill: number;
      climbState: number; climbAwarded: boolean; name: string; scored: number; stuck: number }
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
        climbState: 0, climbAwarded: false, name: names[i], scored: 0, stuck: 0 };
    });
    // Fuel 球
    interface Ball { m: THREE.Mesh; state: "idle" | "fly" | "gone"; vel: THREE.Vector3; team: number; respawn: number }
    const balls: Ball[] = [];
    const ballGeo = new THREE.SphereGeometry(0.19, 14, 10);
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
    const scatter = (m: THREE.Mesh) => {
      m.position.set((Math.random() - 0.5) * 5.5, 0.19, (Math.random() - 0.5) * (D - 1.6));
    };
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(ballGeo, ballMat); m.castShadow = true; scatter(m); scene.add(m);
      balls.push({ m, state: "idle", vel: new THREE.Vector3(), team: -1, respawn: 0 });
    }
    // 得分特效粒子
    interface Particle { m: THREE.Mesh; vel: THREE.Vector3; life: number }
    const particles: Particle[] = [];
    const burst = (pos: THREE.Vector3, color: number) => {
      for (let i = 0; i < (qualityRef.current === "smooth" ? 6 : qualityRef.current === "pretty" ? 18 : 12); i++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6),
          new THREE.MeshBasicMaterial({ color }));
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
      const sp = bot.stats.speed * speedMul * Math.max(0.25, Math.cos(diff));
      bot.g.position.x += Math.sin(bot.heading) * sp * dt;
      bot.g.position.z += Math.cos(bot.heading) * sp * dt;
      return dist;
    };
    const shoot = (bot: Bot) => {
      if (bot.cargo <= 0 || bot.cool > 0) return;
      const hub = hubs[bot.team];
      const dist = bot.g.position.distanceTo(hub);
      if (dist > bot.stats.range + 1.5) return;
      const ball = balls.find((b) => b.state === "gone") || balls.find((b) => b.state === "idle");
      if (!ball) return;
      bot.cargo--; bot.cool = bot.stats.fireRate * (program.rapid && bot.player ? 0.6 : 1);
      const aimBonus = bot.player && program.autoAim ? 0.08 : 0;
      const hit = Math.random() < bot.stats.accuracy * bot.skill + aimBonus - Math.max(0, dist - 5) * 0.03;
      const tx = hub.x + (hit ? 0 : (Math.random() - 0.5) * 2.4);
      const tz = hub.z + (hit ? 0 : (Math.random() - 0.5) * 2.4);
      ball.state = "fly"; ball.team = bot.team;
      ball.m.visible = true;
      ball.m.position.set(bot.g.position.x, 1.25, bot.g.position.z);
      const flight = Math.max(0.55, dist / 7);
      ball.vel.set((tx - ball.m.position.x) / flight, (1.9 - 1.25) / flight + 4.9 * flight,
        (tz - ball.m.position.z) / flight);
      (ball as Ball & { shooter?: Bot }).shooter = bot;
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
      if (block === "pickup") {
        const b = nearestBall(bot);
        if (b) driveToward(bot, b.m.position.x, b.m.position.z, dt);
        if (autoTimer > 2.6 || bot.cargo >= bot.stats.capacity) done();
      } else if (block === "aim") {
        const hub = hubs[0];
        bot.heading = Math.atan2(hub.x - bot.g.position.x, hub.z - bot.g.position.z);
        if (autoTimer > 0.7) done();
      } else if (block === "shoot") {
        shoot(bot);
        if ((bot.cargo <= 0 && autoTimer > 0.8) || autoTimer > 2.4) done();
      } else if (block === "climb") {
        if (driveToward(bot, towers[0].x, towers[0].z + 0.9, dt) < 0.7 && bot.build.climber !== "none")
          bot.climbState = 1;
        if (autoTimer > 3) done();
      }
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      const rawDt = clock.getDelta();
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
        const phase = t < MATCH.auto ? "auto" : t < MATCH_TOTAL ? "teleop" : "done";
        if (phase !== prevPhase) {
          if (phase === "teleop") {
            firstShiftBlue = blue <= red;
            say("遙控階段！換你開車了，WASD 或搖桿衝吧 🏎️", "Teleop! You drive now — WASD or joystick 🏎️");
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
          bot.cool = Math.max(0, bot.cool - dt);
          if (bot.climbState === 1) {
            bot.g.position.y = Math.min(bot.stats.climbH, bot.g.position.y + dt * 0.55);
            if (bot.g.position.y >= bot.stats.climbH && !bot.climbAwarded) {
              bot.climbAwarded = true; bot.climbState = 2;
              const pts = elapsed < MATCH.auto ? 15 : bot.stats.climbPts;
              if (bot.team === 0) blue += pts; else red += pts;
              burst(bot.g.position.clone().add(new THREE.Vector3(0, 1.6, 0)), bot.team === 0 ? 0x60a5fa : 0xf87171);
              say(`🧗 ${bot.name} 爬塔成功 +${pts} 分！`, `🧗 ${bot.name} climbed +${pts}!`);
            }
          } else if (bot.player && phase === "auto") playerAuto(dt);
          else if (bot.player && phase === "teleop") {
            const k = keysRef.current, j = joyRef.current;
            const fwd = (k.has("w") || k.has("arrowup") ? 1 : 0) - (k.has("s") || k.has("arrowdown") ? 1 : 0) - j.y;
            const turn = (k.has("a") || k.has("arrowleft") ? 1 : 0) - (k.has("d") || k.has("arrowright") ? 1 : 0) - j.x;
            bot.heading += turn * bot.stats.turn * dt;
            const sp = bot.stats.speed * THREE.MathUtils.clamp(fwd, -1, 1);
            bot.g.position.x += Math.sin(bot.heading) * sp * dt;
            bot.g.position.z += Math.cos(bot.heading) * sp * dt;
            if (k.has(" ") || j.shoot) shoot(bot);
            const timeLeft = MATCH_TOTAL - t;
            if ((k.has("c") || j.climb || (program.autoClimb && timeLeft < 10)) &&
              bot.build.climber !== "none" &&
              bot.g.position.distanceTo(towers[0]) < 1.6) bot.climbState = 1;
            if (program.autoClimb && timeLeft < 10 && timeLeft > 9.8)
              say("🧗 最後 10 秒！開到藍色塔旁按 C 爬塔，或讓程式自動爬！", "🧗 Last 10s! Drive to the blue tower and press C!");
          } else if (phase !== "done") aiControl(bot, dt, t, phase);
          // 邊界與障礙
          bot.g.position.x = THREE.MathUtils.clamp(bot.g.position.x, -W / 2 + 0.7, W / 2 - 0.7);
          bot.g.position.z = THREE.MathUtils.clamp(bot.g.position.z, -D / 2 + 0.7, D / 2 - 0.7);
          for (const hub of hubs) {
            const d = bot.g.position.distanceTo(hub);
            if (d < 1.45 && d > 0.01) {
              const push = hub.clone().sub(bot.g.position).normalize().multiplyScalar(-(1.45 - d));
              bot.g.position.add(push);
            }
          }
          bot.g.rotation.y = bot.heading;
          for (let ci = 0; ci < 6; ci++) {
            const cb = bot.g.getObjectByName(`cargo${ci}`);
            if (cb) cb.visible = bot.cargo > ci;
          }
          const roller = bot.g.getObjectByName("roller");
          if (roller) roller.rotation.x += dt * 6;
          const turret = bot.g.getObjectByName("turret");
          if (turret) {
            const hub = hubs[bot.team];
            const want = Math.atan2(hub.x - bot.g.position.x, hub.z - bot.g.position.z) - bot.heading;
            turret.rotation.y += (want - turret.rotation.y) * Math.min(1, dt * 5);
          }
          // 撿球
          if (bot.climbState === 0) for (const b of balls) {
            if (b.state === "idle" && bot.cargo < bot.stats.capacity &&
              bot.g.position.distanceTo(b.m.position) < bot.stats.pickupR) {
              b.state = "gone"; b.m.visible = false; b.respawn = 6 + Math.random() * 5; bot.cargo++;
              if (bot.player && bot.cargo >= bot.stats.capacity)
                say("🎒 車上裝滿 Fuel 了！去 Hub 射球吧！", "🎒 Full of Fuel! Head to the Hub!");
            }
          }
        }
        // 機器人互相推擠（容錯、不卡死）
        for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
          const a = bots[i].g.position, b = bots[j].g.position;
          const d = a.distanceTo(b);
          if (d < 1.05 && d > 0.01) {
            const push = b.clone().sub(a).normalize().multiplyScalar((1.05 - d) / 2);
            a.sub(push); b.add(push);
          }
        }
        // 飛行中的球
        for (const b of balls) {
          if (b.state === "gone") {
            b.respawn -= dt;
            if (b.respawn <= 0) { scatter(b.m); b.state = "idle"; b.m.visible = true; }
            continue;
          }
          if (b.state !== "fly") continue;
          b.vel.y -= 9.8 * dt;
          b.m.position.addScaledVector(b.vel, dt);
          const hub = hubs[b.team];
          const dxz = Math.hypot(b.m.position.x - hub.x, b.m.position.z - hub.z);
          if (b.vel.y < 0 && b.m.position.y < 2.05 && b.m.position.y > 1.55 && dxz < 0.62) {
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
            b.state = "gone"; b.m.visible = false; b.respawn = 4 + Math.random() * 4;
          } else if (b.m.position.y <= 0.19) {
            b.m.position.y = 0.19; b.state = "idle";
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
            time: Math.max(0, Math.ceil((phase === "auto" ? MATCH.auto : MATCH_TOTAL) - t)),
            cargo: bots[0].cargo, cap: bots[0].stats.capacity, active, msg: [...msgs],
            done: finished, playerScored: bots[0].scored, climbed: bots[0].climbAwarded });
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
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
      renderer.dispose(); el.removeChild(renderer.domElement);
      scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const joyHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      const r = e.currentTarget.getBoundingClientRect();
      joyRef.current.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      joyRef.current.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!e.buttons) return;
      const r = e.currentTarget.getBoundingClientRect();
      joyRef.current.x = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
      joyRef.current.y = THREE.MathUtils.clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
    },
    onPointerUp: () => { joyRef.current.x = 0; joyRef.current.y = 0; },
    onPointerCancel: () => { joyRef.current.x = 0; joyRef.current.y = 0; },
  };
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
          {hud.phase === "auto" ? L(lang, "🤖 自動", "🤖 Auto") : hud.phase === "teleop" ? L(lang, "🏎️ 遙控", "🏎️ Teleop") : L(lang, "🏁 結束", "🏁 Done")} {hud.time}s</span>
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
        <div ref={canvasRef} className="h-[52vh] min-h-80 w-full sm:h-[58vh]" role="img"
          aria-label={L(lang, "三打三機器人比賽 3D 畫面", "3v3 robot match 3D view")} />
        <div className="pointer-events-none absolute left-3 top-3 max-w-[70%] space-y-1" aria-live="polite">
          {hud.msg.map((m, i) => (
            <p key={`${m}-${i}`} className={`rounded-2xl px-3 py-1.5 text-sm font-bold shadow ${i === 0 ? "bg-slate-950/85 text-amber-200" : "bg-slate-950/55 text-white/85"}`}>{m}</p>
          ))}
        </div>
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
          <div className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-xl" aria-hidden>🕹️</div>
        </div>
        <div className="absolute bottom-3 right-3 flex flex-col gap-2">
          <button type="button" className="h-16 w-16 touch-none rounded-full bg-amber-500 text-2xl font-black text-slate-950 shadow-lg active:scale-95"
            aria-label={L(lang, "射球（按住連射）", "Shoot (hold)")}
            onPointerDown={() => { joyRef.current.shoot = true; }}
            onPointerUp={() => { joyRef.current.shoot = false; }}
            onPointerLeave={() => { joyRef.current.shoot = false; }}>🏀</button>
          <button type="button" className="h-14 w-16 touch-none rounded-full bg-violet-600 text-sm font-black text-white shadow-lg active:scale-95"
            aria-label={L(lang, "爬塔", "Climb")}
            onPointerDown={() => { joyRef.current.climb = true; }}
            onPointerUp={() => { joyRef.current.climb = false; }}
            onPointerLeave={() => { joyRef.current.climb = false; }}>🧗 {L(lang, "爬塔", "Climb")}</button>
        </div>
      </div>
      <p className="px-4 py-2.5 text-center text-sm text-slate-200">
        {L(lang, "⌨️ WASD／方向鍵開車 ・ 空白鍵射球 ・ C 爬塔　｜　📱 左邊搖桿開車、右邊按鈕射球。撿黃球 → Hub 亮時射進去得分！",
          "⌨️ WASD/arrows to drive · Space to shoot · C to climb | 📱 Joystick + buttons. Pick up yellow Fuel, shoot when your Hub lights up!")}
      </p>
    </div>
  );
}

/* ---------- 主流程：組裝 → 方塊程式 → 比賽（全年齡、簡單好懂） ---------- */
export default function RobotGame({ lang }: { lang: Lang }) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [build, setBuild] = useState<BuildChoice>(DEFAULT_BUILD);
  const [program, setProgram] = useState<Program>(DEFAULT_PROGRAM);
  const stats = buildStats(build);
  const steps = [
    L(lang, "🔧 組裝機器人", "🔧 Build"),
    L(lang, "🧩 拼方塊程式", "🧩 Block code"),
    L(lang, "🏟️ 三打三比賽", "🏟️ 3v3 Match"),
  ];
  const statBars: [string, number][] = [
    [L(lang, "速度", "Speed"), stats.speed / 7],
    [L(lang, "撿球量", "Capacity"), stats.capacity / 8],
    [L(lang, "射球準度", "Accuracy"), stats.accuracy],
    [L(lang, "爬塔分數", "Climb"), stats.climbPts / 30],
  ];
  return (
    <div>
      <ol className="flex flex-wrap gap-2" aria-label={L(lang, "遊戲步驟", "Game steps")}>
        {steps.map((s, i) => (
          <li key={s}>
            <button type="button" onClick={() => setStep(i as 0 | 1 | 2)} aria-current={step === i ? "step" : undefined}
              className={`min-h-12 rounded-full px-4 font-black transition ${step === i
                ? "bg-blue-600 text-white shadow-lg" : "border bg-card hover:bg-muted"}`}>
              {i + 1}. {s}</button>
          </li>
        ))}
        <li className="ml-auto">
          <button type="button" onClick={() => setStep(2)}
            className="min-h-12 rounded-full bg-amber-500 px-4 font-black text-slate-950 shadow hover:bg-amber-400">
            ⚡ {L(lang, "用預設直接開打", "Quick start")}</button>
        </li>
      </ol>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {L(lang, "2026 賽季主題「REBUILT」：當考古學家重建過去——開機器人撿黃色 Fuel 球、射進亮起來的 Hub 得分，最後爬上高塔！組裝和程式各花幾分鐘就好，慢慢玩也沒關係。",
          "2026 season “REBUILT”: be an archaeologist rebuilding the past — drive your robot, pick up yellow Fuel, shoot into the lit Hub, and climb the tower! Building and coding take just a few minutes.")}
      </p>

      {step === 0 && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div>
            <BuildPreview build={build} lang={lang} />
            <p className="mt-2 text-center text-sm font-bold text-muted-foreground">
              👆 {L(lang, "拖拉可以旋轉看你的機器人", "Drag to spin your robot")}</p>
            <div className="mt-3 grid gap-2 rounded-3xl border bg-card p-4">
              {statBars.map(([name, v]) => (
                <div key={name} className="flex items-center gap-3 text-sm font-bold">
                  <span className="w-20 shrink-0">{name}</span>
                  <span className="h-3 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                      style={{ width: `${Math.round(Math.min(1, v) * 100)}%` }} /></span>
                </div>
              ))}
            </div>
          </div>
          <div className="grid content-start gap-4">
            {PARTS.map((part) => (
              <fieldset key={part.key} className="rounded-3xl border bg-card p-4">
                <legend className="px-2 text-lg font-black">{L(lang, part.title[0], part.title[1])}</legend>
                <div className="flex flex-wrap gap-2">
                  {part.options.map((opt) => (
                    <button key={opt.id} type="button" aria-pressed={build[part.key] === opt.id}
                      onClick={() => setBuild({ ...build, [part.key]: opt.id })}
                      className={`min-h-14 flex-1 rounded-2xl border-2 px-3 py-2 text-left transition ${build[part.key] === opt.id
                        ? "border-blue-600 bg-blue-600/10 shadow" : "hover:bg-muted"}`}>
                      <span className="block font-black">{build[part.key] === opt.id ? "✅ " : ""}{L(lang, opt.name[0], opt.name[1])}</span>
                      <span className="block text-sm text-muted-foreground">{L(lang, opt.desc[0], opt.desc[1])}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            <button type="button" onClick={() => setStep(1)}
              className="min-h-14 rounded-full bg-blue-600 px-6 text-lg font-black text-white shadow-lg hover:bg-blue-500">
              {L(lang, "組好了！下一步：拼程式 🧩", "Built! Next: block code 🧩")}</button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="rounded-3xl border bg-card p-5">
            <h3 className="text-lg font-black">🤖 {L(lang, "自動階段程式（比賽一開始，機器人自己動）", "Autonomous program (robot drives itself first)")}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {L(lang, "點下面的積木加進程式，最多 3 塊。順序就是機器人做的順序！",
                "Tap blocks to add them (max 3). The robot follows your order!")}</p>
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
                <button key={def.id} type="button" disabled={program.auto.length >= 3}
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
                {L(lang, "推薦順序：撿球 → 瞄準 → 射球。程式寫得好，自動階段就能先得分，隊友也會為你歡呼！",
                  "Try: pick up → aim → shoot. A good program scores before you even touch the controls!")}</p>
            </div>
            <button type="button" onClick={() => setStep(2)}
              className="min-h-14 rounded-full bg-blue-600 px-6 text-lg font-black text-white shadow-lg hover:bg-blue-500">
              {L(lang, "程式拼好了！上場比賽 🏟️", "Program ready! Play the match 🏟️")}</button>
            <button type="button" onClick={() => setStep(0)}
              className="min-h-12 rounded-full border font-black">
              {L(lang, "← 回去改機器人", "← Back to building")}</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="mt-5">
          <MatchGame build={build} program={program} lang={lang} onExit={() => setStep(0)} />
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
    </div>
  );
}
