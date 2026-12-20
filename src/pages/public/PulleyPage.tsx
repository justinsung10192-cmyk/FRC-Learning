// 皮帶輪生成器（/pulley，公開、免登入）
// 填參數即時 3D 預覽，一鍵下載 STL / STEP 直接匯入 Fusion 或切片列印，
// 不用裝外掛。齒形規格與 Fusion 版 PulleyGenerator 相同（lib/pulley.ts）。
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  BELT_PROFILES,
  DEFAULT_PULLEY,
  buildPulleyTriangles,
  pulleyDims,
  pulleyFileName,
  trianglesToSTEP,
  trianglesToSTL,
  validatePulley,
  type BoreType,
  type FlangeMode,
  type PulleyParams,
} from "@/lib/pulley";

type Lang = "zh" | "en";
const L = (lang: Lang, zh: string, en: string) => (lang === "zh" ? zh : en);

function initialLang(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (q === "en" || q === "zh") return q;
    const saved = localStorage.getItem("frc.siteLang");
    if (saved === "en" || saved === "zh") return saved;
    return navigator.language?.toLowerCase().startsWith("zh") ? "zh" : "en";
  } catch {
    return "zh";
  }
}

function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function PulleyPage() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [params, setParams] = useState<PulleyParams>(DEFAULT_PULLEY);
  const [glFailed, setGlFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    mesh: THREE.Mesh | null;
  } | null>(null);

  const dims = useMemo(() => pulleyDims(params), [params]);
  const errors = useMemo(() => validatePulley(params), [params]);
  const set = <K extends keyof PulleyParams>(key: K, value: PulleyParams[K]) =>
    setParams((p) => ({ ...p, [key]: value }));

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hant-TW" : "en";
    document.title =
      lang === "zh"
        ? "皮帶輪生成器 | FRC Team 7526"
        : "Pulley Generator | FRC Team 7526";
    return () => {
      document.documentElement.lang = "zh-Hant-TW";
    };
  }, [lang]);

  // three 場景（只建一次）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      setGlFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
    camera.position.set(55, 38, 70);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(60, 80, 40);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x88aaff, 0.9);
    fill.position.set(-70, -30, -50);
    scene.add(fill);
    sceneRef.current = { renderer, scene, camera, controls, mesh: null };

    const resize = () => {
      const w = canvas.clientWidth || 320;
      const h = canvas.clientHeight || 320;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      controls.update();
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  // 參數變更 -> 重建網格（錯誤時保留上一顆）
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx || errors.length) return;
    const timer = setTimeout(() => {
      try {
        const tris = buildPulleyTriangles(params);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(tris, 3));
        geo.translate(0, 0, -dims.totalLength / 2);
        geo.computeVertexNormals();
        const mat = new THREE.MeshStandardMaterial({
          color: 0x7fb2e5,
          metalness: 0.35,
          roughness: 0.45,
          flatShading: true,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2.6;
        if (ctx.mesh) {
          ctx.scene.remove(ctx.mesh);
          ctx.mesh.geometry.dispose();
          (ctx.mesh.material as THREE.Material).dispose();
        }
        ctx.scene.add(mesh);
        ctx.mesh = mesh;
        const r = Math.max(dims.outsideDia, dims.totalLength) * 1.9;
        const dir = ctx.camera.position.clone().sub(ctx.controls.target).normalize();
        ctx.camera.position.copy(dir.multiplyScalar(r));
        ctx.controls.target.set(0, 0, 0);
      } catch {
        /* 參數異常時保留舊預覽，錯誤訊息已顯示 */
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [params, dims, errors]);

  const numField = (
    labelZh: string, labelEn: string,
    key: keyof PulleyParams, step = 0.5, min?: number,
  ) => (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-300">
        {L(lang, labelZh, labelEn)}
      </span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={params[key] as number}
        onChange={(e) => set(key, Number(e.target.value) as never)}
        className="min-h-11 w-full rounded-lg border border-white/15 bg-white/5 px-3 text-white outline-none focus:border-sky-400"
      />
    </label>
  );

  const selectField = (
    labelZh: string, labelEn: string,
    value: string,
    options: Array<[string, string]>,
    onChange: (v: string) => void,
  ) => (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-300">
        {L(lang, labelZh, labelEn)}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded-lg border border-white/15 bg-slate-900 px-3 text-white outline-none focus:border-sky-400"
      >
        {options.map(([v, label]) => (
          <option key={v} value={v}>{label}</option>
        ))}
      </select>
    </label>
  );

  const onDownload = (kind: "stl" | "step") => {
    if (errors.length) return;
    const tris = buildPulleyTriangles(params);
    if (kind === "stl") {
      download(
        trianglesToSTL(tris, pulleyFileName(params, "stl")) as BlobPart,
        pulleyFileName(params, "stl"),
        "model/stl",
      );
    } else {
      download(
        trianglesToSTEP(tris, pulleyFileName(params, "").replace(/\.$/, "")),
        pulleyFileName(params, "step"),
        "application/step",
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Link to="/" className="text-sm font-bold text-sky-300 hover:text-sky-200">
          ← FRC Team 7526
        </Link>
        <button
          type="button"
          onClick={() => {
            const next = lang === "zh" ? "en" : "zh";
            setLang(next);
            try { localStorage.setItem("frc.siteLang", next); } catch { /* ignore */ }
          }}
          className="min-h-11 rounded-full border border-white/20 px-4 text-sm font-bold"
        >
          {lang === "zh" ? "EN" : "中文"}
        </button>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16">
        <h1 className="text-3xl font-black">
          {L(lang, "皮帶輪生成器", "Pulley Generator")}
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          {L(
            lang,
            "填參數，下載 STL / STEP，直接匯入 Fusion 或切片列印。不用裝外掛。",
            "Set parameters, download STL / STEP, import into Fusion or slice for printing. No add-in needed.",
          )}
        </p>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-white/10 bg-white/5 p-3">
            {glFailed && (
              <p className="rounded-xl bg-slate-900 px-4 py-10 text-center text-sm text-slate-300">
                {L(lang, "這台裝置無法顯示 3D 預覽，下載功能照常可用。", "3D preview is unavailable on this device; downloads still work.")}
              </p>
            )}
            <canvas
              ref={canvasRef}
              className="h-[320px] w-full touch-none rounded-xl bg-slate-900 sm:h-[420px]"
              aria-label={L(lang, "皮帶輪 3D 預覽，可拖曳旋轉", "Pulley 3D preview, drag to rotate")}
            />
            <dl className="grid grid-cols-2 gap-2 px-1 py-3 text-sm sm:grid-cols-4">
              {[
                [L(lang, "節距圓 PD", "Pitch dia"), dims.pitchDia],
                [L(lang, "齒頂 OD", "Outside dia"), dims.outsideDia],
                [L(lang, "齒根", "Root dia"), dims.rootDia],
                [L(lang, "總長", "Total length"), dims.totalLength],
              ].map(([label, v]) => (
                <div key={label as string}>
                  <dt className="text-xs text-slate-400">{label}</dt>
                  <dd className="font-black tabular-nums">
                    {(v as number).toFixed(2)} mm
                  </dd>
                </div>
              ))}
            </dl>
            {errors.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-200" role="alert">
                {errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            <div className="flex gap-3 px-1 pb-2 pt-3">
              <button
                type="button"
                disabled={errors.length > 0}
                onClick={() => onDownload("stl")}
                className="min-h-12 flex-1 rounded-xl bg-sky-600 px-4 font-black text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {L(lang, "下載 STL", "Download STL")}
              </button>
              <button
                type="button"
                disabled={errors.length > 0}
                onClick={() => onDownload("step")}
                className="min-h-12 flex-1 rounded-xl border border-sky-400/60 px-4 font-black text-sky-200 hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {L(lang, "下載 STEP", "Download STEP")}
              </button>
            </div>
            <p className="px-1 pb-1 text-xs text-slate-400">
              {L(
                lang,
                "STEP 為平面 B-rep 實體，Fusion 可直接匯入；STL 適合列印。齒形為標準近似，量產前請與實物皮帶試配。",
                "STEP is a planar B-rep solid Fusion can import directly; STL suits printing. Tooth form is a standard approximation — test-fit with your belt before production.",
              )}
            </p>
          </section>

          <section className="grid grid-cols-2 content-start gap-3">
            {selectField(
              "皮帶類型", "Belt profile", params.profile,
              Object.keys(BELT_PROFILES).map((k) => [k, k] as [string, string]),
              (v) => set("profile", v),
            )}
            {numField("齒數", "Teeth", "teeth", 1, 8)}
            {numField(
              `皮帶寬（常用 ${BELT_PROFILES[params.profile].widths}）`,
              "Belt width", "beltWidth", 0.5, 1,
            )}
            {selectField(
              "孔型", "Bore type", params.boreType,
              [
                ["hex", L(lang, "六角孔", "Hex bore")],
                ["round", L(lang, "圓孔", "Round bore")],
              ],
              (v) => set("boreType", v as BoreType),
            )}
            {params.boreType === "hex" ? (
              <>
                {selectField(
                  "六角快速選項", "Hex quick size", String(params.bore),
                  [
                    ["12.7", '1/2"（12.7 mm）'],
                    ["9.525", '3/8"（9.525 mm）'],
                    ["6.35", '1/4"（6.35 mm）'],
                    ...([12.7, 9.525, 6.35].includes(params.bore)
                      ? []
                      : [[String(params.bore), L(lang, "自訂（下方輸入）", "Custom (below)")] as [string, string]]),
                  ],
                  (v) => set("bore", Number(v)),
                )}
                {numField("六角對邊距離", "Hex across flats", "bore", 0.1, 1)}
              </>
            ) : (
              numField("中心孔徑", "Bore dia", "bore", 0.5, 1)
            )}
            {numField("輪轂外徑（0=無）", "Hub dia (0=none)", "hubDia", 0.5, 0)}
            {numField("輪轂總長", "Hub length", "hubLength", 0.5, 0)}
            {selectField(
              "擋邊", "Flanges", params.flanges,
              [
                ["none", L(lang, "無", "None")],
                ["one", L(lang, "單邊", "One side")],
                ["both", L(lang, "雙邊", "Both sides")],
              ],
              (v) => set("flanges", v as FlangeMode),
            )}
            {numField("擋邊外徑增量", "Flange dia +", "flangeExtra", 0.5, 0)}
            {numField("擋邊厚", "Flange thickness", "flangeThickness", 0.5, 0)}
            {numField("齒面額外寬", "Face extra", "faceExtra", 0.5, 0)}
            {params.boreType === "round" && (<>
            <label className="flex min-h-11 items-center gap-2 self-end rounded-lg border border-white/15 bg-white/5 px-3">
              <input
                type="checkbox"
                checked={params.keyway}
                onChange={(e) => set("keyway", e.target.checked)}
                className="h-5 w-5 accent-sky-500"
              />
              <span className="text-sm font-bold">{L(lang, "鍵槽", "Keyway")}</span>
            </label>
            {numField("鍵槽寬", "Keyway width", "keywayWidth", 0.5, 0)}
            </>)}
            {numField("齒形間隙（列印調校）", "Clearance", "clearance", 0.05, 0)}
          </section>
        </div>
      </main>
    </div>
  );
}
