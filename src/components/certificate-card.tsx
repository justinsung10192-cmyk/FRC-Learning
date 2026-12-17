// 課程完成證書（2026-12-14）：24 課全完成才產生，Canvas 繪製 1080×1350
// （直式分享圖規格），可下載 PNG 或用系統分享；未完成顯示進度與還差幾課。
// 程式主線資格由後端 /api/certificate 判定（robot_code 通過紀錄）。
// 繪圖/加工主線證書（同日擴充）：後端證書端點只涵蓋程式主線，主線證書改依
// /api/tracks/progress 的後端通過紀錄判定全課完成（前端不自行認定通過，
// 只彙總後端紀錄），姓名取登入 profile。
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { fetchCertificate, type CertificateData } from "@/lib/features-api";
import {
  fetchCertificateStatuses,
  regenerateCertificateShare,
  setCertificateShare,
  type CertificateStatus,
  type LearningTrack,
} from "@/lib/learning-plus-api";
import { copyText } from "@/lib/clipboard";
import { buildCertificatePdf } from "@/lib/certificate-pdf";
export { buildCertificatePdf };
import { useProfile } from "@/context/ProfileContext";
import { getTrackLessons } from "@/lib/track-courses";
import {
  TRACK_META,
  fetchMyTracksProgress,
  passedLessonIds,
  trackCompletion,
  type TrackId,
} from "@/lib/tracks-api";

export const CERT_WIDTH = 1080;
export const CERT_HEIGHT = 1350;

export interface CertificateLines {
  /** 主線完成敘述，例如「完成繪圖主線全部 10 課」。 */
  headline: string;
  sublineZh: string;
  sublineEn: string;
}

export const PROGRAMMING_CERT_LINES: CertificateLines = {
  headline: "完成實戰主線全部 24 課",
  sublineZh: "組裝一台打 2020 Infinite Recharge 的機器人程式",
  sublineEn: "Completed all 24 lessons of the Robot Build Course",
};

/** 在 canvas 上繪製證書（花俏但正式：深藍底、漸層框、徽章圓、姓名大字）。 */
export function drawCertificate(
  canvas: HTMLCanvasElement, name: string, completedDateLabel: string,
  lines: CertificateLines = PROGRAMMING_CERT_LINES,
): void {
  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = CERT_WIDTH, H = CERT_HEIGHT;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b1026");
  bg.addColorStop(0.55, "#12245e");
  bg.addColorStop(1, "#2b1160");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 星點裝飾（固定種子式偽隨機，避免每次重繪跳動）
  ctx.fillStyle = "rgba(186,230,253,0.5)";
  let seed = 7526;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 140; i++) {
    ctx.beginPath();
    ctx.arc(rand() * W, rand() * H, rand() * 2 + 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 漸層雙框
  const frame = ctx.createLinearGradient(0, 0, W, H);
  frame.addColorStop(0, "#38bdf8");
  frame.addColorStop(0.5, "#2563eb");
  frame.addColorStop(1, "#a78bfa");
  ctx.strokeStyle = frame;
  ctx.lineWidth = 10;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.lineWidth = 2;
  ctx.strokeRect(78, 78, W - 156, H - 156);

  ctx.textAlign = "center";
  ctx.fillStyle = "#7dd3fc";
  ctx.font = "700 40px 'Noto Sans TC', sans-serif";
  ctx.fillText("FRC TEAM 7526 · WELCOME TO TEAM", W / 2, 210);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 104px 'Noto Sans TC', sans-serif";
  ctx.fillText("完成證書", W / 2, 350);
  ctx.fillStyle = "#bfdbfe";
  ctx.font = "600 38px 'Noto Sans TC', sans-serif";
  ctx.fillText("CERTIFICATE OF COMPLETION", W / 2, 415);

  // 徽章圓
  const badgeGrad = ctx.createLinearGradient(W / 2 - 90, 470, W / 2 + 90, 650);
  badgeGrad.addColorStop(0, "#f59e0b");
  badgeGrad.addColorStop(1, "#facc15");
  ctx.fillStyle = badgeGrad;
  ctx.beginPath();
  ctx.arc(W / 2, 560, 88, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff7ed";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(W / 2, 560, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#713f12";
  ctx.font = "900 64px 'Noto Sans TC', sans-serif";
  ctx.fillText("7526", W / 2, 585);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "500 40px 'Noto Sans TC', sans-serif";
  ctx.fillText("茲證明", W / 2, 760);

  ctx.fillStyle = "#ffffff";
  const displayName = name.trim() || "隊員";
  let nameSize = 110;
  ctx.font = `900 ${nameSize}px 'Noto Sans TC', sans-serif`;
  while (ctx.measureText(displayName).width > W - 260 && nameSize > 48) {
    nameSize -= 8;
    ctx.font = `900 ${nameSize}px 'Noto Sans TC', sans-serif`;
  }
  ctx.fillText(displayName, W / 2, 890);

  ctx.strokeStyle = frame;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, 935);
  ctx.lineTo(W / 2 + 260, 935);
  ctx.stroke();

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "500 42px 'Noto Sans TC', sans-serif";
  ctx.fillText(lines.headline, W / 2, 1020);
  ctx.font = "400 34px 'Noto Sans TC', sans-serif";
  ctx.fillStyle = "#bfdbfe";
  ctx.fillText(lines.sublineZh, W / 2, 1080);
  ctx.fillText(lines.sublineEn, W / 2, 1135);

  ctx.fillStyle = "#7dd3fc";
  ctx.font = "600 36px 'Noto Sans TC', sans-serif";
  ctx.fillText(`完成日期 ${completedDateLabel}`, W / 2, 1230);
}

function dateLabel(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("zh-TW", {
    timeZone: "Asia/Taipei", year: "numeric", month: "long", day: "numeric",
  });
}


async function downloadCanvasPdf(
  canvas: HTMLCanvasElement | null, filename: string,
): Promise<boolean> {
  if (!canvas) return false;
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) return false;
  const jpeg = new Uint8Array(await blob.arrayBuffer());
  const pdf = buildCertificatePdf(jpeg, canvas.width, canvas.height);
  const url = URL.createObjectURL(
    new Blob([pdf.buffer as ArrayBuffer], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// 證書分享狀態快取：排行榜/成就頁同時掛六張證書卡，共用一次請求。
let certStatusCache: Promise<CertificateStatus[]> | null = null;
function fetchCertStatusesCached(): Promise<CertificateStatus[]> {
  if (!certStatusCache) {
    certStatusCache = fetchCertificateStatuses().catch((err) => {
      certStatusCache = null;
      throw err;
    });
  }
  return certStatusCache;
}

/**
 * 證書公開分享連結：預設不公開（僅本人看得到證書）；本人勾選同意後才
 * 開啟公開連結（顯示姓名、主線與完成日期，不含 email/學號），可隨時
 * 關閉或重新產生連結使舊連結失效。
 */
export function CertificateShareControls({ track }: { track: LearningTrack }) {
  const [status, setStatus] = useState<CertificateStatus | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchCertStatusesCached()
      .then((list) => {
        if (!cancelled) setStatus(list.find((c) => c.track === track) || null);
      })
      .catch(() => { /* 分享狀態讀不到不擋證書下載 */ });
    return () => { cancelled = true; };
  }, [track]);

  if (!status?.eligible) return null;
  const shareUrl = status.share.path
    ? `${window.location.origin}${status.share.path}` : "";

  const apply = async (fn: () => Promise<{ isPublic: boolean; path: string }>,
    okNotice: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fn();
      certStatusCache = null;
      setStatus({ ...status, share: { isPublic: r.isPublic, path: r.path } });
      setNotice(okNotice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失敗，請稍後再試。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-dashed p-3">
      <p className="text-sm font-medium">證書分享連結</p>
      {status.share.isPublic ? (
        <>
          <p className="text-xs text-muted-foreground">
            已公開：拿到連結的人可看到你的姓名、完成主線與完成日期（不含 email／學號）。
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              readOnly
              value={shareUrl}
              aria-label="證書公開分享連結"
              className="min-h-11 min-w-0 flex-1 rounded-xl border px-3 py-2 text-base md:text-sm"
              onFocus={(e) => e.target.select()}
            />
            <button type="button" disabled={busy}
              onClick={() => void (async () => {
                const ok = await copyText(shareUrl);
                setNotice(ok ? "分享連結已複製。" : "複製失敗，請長按連結手動複製。");
              })()}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
              複製連結
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy}
              onClick={() => void apply(
                () => setCertificateShare(track, false, false),
                "已關閉公開，連結立即失效。")}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
              關閉公開
            </button>
            <button type="button" disabled={busy}
              onClick={() => void apply(
                () => regenerateCertificateShare(track),
                "已重新產生連結，舊連結失效。")}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
              重新產生連結
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            目前僅本人可見。開啟公開分享後，拿到連結的人可看到你的姓名、完成主線與完成日期（不含 email／學號），可隨時關閉。
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="h-5 w-5 shrink-0"
            />
            我同意公開這張證書的姓名與完成資訊
          </label>
          <button type="button" disabled={busy || !consent}
            onClick={() => void apply(
              () => setCertificateShare(track, true, consent),
              "已開啟公開分享連結。")}
            className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50">
            開啟公開分享連結
          </button>
        </>
      )}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function CertificateCard({ headingLevel = 2 }: { headingLevel?: 2 | 3 } = {}) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const [data, setData] = useState<CertificateData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCertificate()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err: Error) => { if (!cancelled) setError(err.message || "讀取證書狀態失敗，請重新整理頁面再試。"); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (data?.eligible && canvasRef.current) {
      drawCertificate(canvasRef.current, data.name, dateLabel(data.completedAt));
    }
  }, [data]);

  const toBlob = () => new Promise<Blob | null>((resolve) => {
    canvasRef.current?.toBlob(resolve, "image/png");
  });

  const download = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "frc7526-certificate.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("證書 PNG 已下載。");
  };

  const share = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const file = new File([blob], "frc7526-certificate.png", { type: "image/png" });
    const nav = navigator as Navigator & {
      canShare?: (d: { files: File[] }) => boolean;
      share?: (d: { files: File[]; title: string; text: string }) => Promise<void>;
    };
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      try {
        await nav.share({
          files: [file],
          title: "FRC 7526 課程完成證書",
          text: "我完成了 FRC 7526 實戰主線全部 24 課！",
        });
        setNotice("已開啟分享。");
        return;
      } catch { /* 使用者取消分享，不視為錯誤 */ return; }
    }
    await download();
    setNotice("此裝置不支援檔案分享，已改為下載 PNG。");
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <Heading className="text-lg font-bold">🏆 課程完成證書</Heading>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p role="status" aria-busy="true" className="text-sm text-muted-foreground">證書狀態載入中…</p>}
      {data && !data.eligible && (
        <>
          <p className="text-sm text-muted-foreground">
            已完成 {data.completedLessons} / {data.totalLessons} 課，還差 {data.remainingLessons} 課就能產生證書。
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600"
              style={{ width: `${Math.round((data.completedLessons / data.totalLessons) * 100)}%` }}
            />
          </div>
          <Link to="/learn" className="inline-block min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            繼續學習 →
          </Link>
        </>
      )}
      {data?.eligible && (
        <>
          <p className="text-sm text-muted-foreground">
            恭喜完成全部 {data.totalLessons} 課！證書圖 {CERT_WIDTH}×{CERT_HEIGHT}，可下載或分享。
          </p>
          <canvas
            ref={canvasRef}
            width={CERT_WIDTH}
            height={CERT_HEIGHT}
            className="mx-auto w-full max-w-sm rounded-xl border shadow"
            role="img"
            aria-label={`${data.name} 的 FRC 7526 課程完成證書`}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={download} className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              下載 PNG
            </button>
            <button type="button" onClick={share} className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
              分享證書
            </button>
            <button type="button"
              onClick={() => void downloadCanvasPdf(canvasRef.current, "frc7526-certificate.pdf")
                .then((ok) => setNotice(ok ? "證書 PDF 已下載（可列印）。" : "PDF 產生失敗，請改下載 PNG。"))}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
              下載 PDF（列印）
            </button>
          </div>
          {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
          <CertificateShareControls track="programming" />
        </>
      )}
    </section>
  );
}

export const TRACK_CERT_LINES: Record<TrackId, (total: number) => CertificateLines> = {
  fusion: (total) => ({
    headline: `完成繪圖主線全部 ${total} 課`,
    sublineZh: "Fusion 草圖、建模、組裝干涉與工程圖輸出",
    sublineEn: "Completed the Fusion CAD Track",
  }),
  machining: (total) => ({
    headline: `完成加工主線全部 ${total} 課`,
    sublineZh: "安全、度量衡、量測工具、材料與成形原理、公差管理（原理）",
    sublineEn: "Completed the Machining Track",
  }),
  electrical: (total) => ({
    headline: `完成配電與氣動主線全部 ${total} 課`,
    sublineZh: "控制系統、電源、CAN、感測器與氣動安全",
    sublineEn: "Completed the Electrical & Pneumatics Track",
  }),
  competition: (total) => ({
    headline: `完成比賽實務主線全部 ${total} 課`,
    sublineZh: "規則、檢錄、Pit、Scouting、策略與聯盟選擇",
    sublineEn: "Completed the Competition Practice Track",
  }),
  outreach: (total) => ({
    headline: `完成公關行政主線全部 ${total} 課`,
    sublineZh: "專案、贊助、媒體、推廣、獎項與活動物流",
    sublineEn: "Completed the Outreach & Administration Track",
  }),
};

/** 繪圖/加工主線完成證書：全課通過（後端 track_progress 紀錄）才產生。 */
export function TrackCertificateCard({ track, headingLevel = 2 }: { track: TrackId; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const { profile } = useProfile();
  const [state, setState] = useState<{
    passed: number;
    total: number;
    complete: boolean;
    completedAt: string | null;
  } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const meta = TRACK_META[track];
  const name = profile?.name?.trim() || "隊員";

  useEffect(() => {
    let cancelled = false;
    fetchMyTracksProgress()
      .then(({ records }) => {
        if (cancelled) return;
        const lessons = getTrackLessons(track);
        const completion = trackCompletion(lessons, passedLessonIds(records, track));
        const lessonIds = new Set(lessons.map((l) => l.id));
        const completedAt = completion.complete
          ? records
              .filter((r) => r.track === track && r.status === "passed" && lessonIds.has(r.lessonId))
              .map((r) => r.updatedAt || "")
              .sort()
              .pop() || null
          : null;
        setState({ ...completion, completedAt });
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message || "讀取證書狀態失敗，請重新整理頁面再試。");
      });
    return () => {
      cancelled = true;
    };
  }, [track]);

  useEffect(() => {
    if (state?.complete && canvasRef.current) {
      drawCertificate(
        canvasRef.current,
        name,
        dateLabel(state.completedAt),
        TRACK_CERT_LINES[track](state.total),
      );
    }
  }, [state, name, track]);

  const download = async () => {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvasRef.current?.toBlob(resolve, "image/png"),
    );
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `frc7526-${track}-certificate.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("證書 PNG 已下載。");
  };

  const share = async () => {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvasRef.current?.toBlob(resolve, "image/png"),
    );
    if (!blob) return;
    const file = new File([blob], `frc7526-${track}-certificate.png`, { type: "image/png" });
    const nav = navigator as Navigator & {
      canShare?: (d: { files: File[] }) => boolean;
      share?: (d: { files: File[]; title: string; text: string }) => Promise<void>;
    };
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      try {
        await nav.share({
          files: [file],
          title: `FRC 7526 ${meta.label}完成證書`,
          text: `我完成了 FRC 7526 ${meta.label}全部課程！`,
        });
        setNotice("已開啟分享。");
        return;
      } catch {
        return; // 使用者取消分享
      }
    }
    await download();
    setNotice("此裝置不支援檔案分享，已改為下載 PNG。");
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4">
      <Heading className="text-lg font-bold">
        {meta.icon} {meta.label}完成證書
      </Heading>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!state && !error && <p role="status" aria-busy="true" className="text-sm text-muted-foreground">證書狀態載入中…</p>}
      {state && !state.complete && (
        <>
          <p className="text-sm text-muted-foreground">
            已完成 {state.passed} / {state.total} 課，還差 {state.total - state.passed} 課就能產生證書。
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-violet-600"
              style={{ width: `${state.total ? Math.round((state.passed / state.total) * 100) : 0}%` }}
            />
          </div>
          <Link
            to={`/learn/${track}`}
            className="inline-block min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
          >
            繼續{meta.shortLabel}主線 →
          </Link>
        </>
      )}
      {state?.complete && (
        <>
          <p className="text-sm text-muted-foreground">
            恭喜完成{meta.label}全部 {state.total} 課！證書圖 {CERT_WIDTH}×{CERT_HEIGHT}，可下載或分享。
          </p>
          <canvas
            ref={canvasRef}
            width={CERT_WIDTH}
            height={CERT_HEIGHT}
            className="mx-auto w-full max-w-sm rounded-xl border shadow"
            role="img"
            aria-label={`${name} 的 FRC 7526 ${meta.label}完成證書`}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void download()}
              className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white"
            >
              下載 PNG
            </button>
            <button
              type="button"
              onClick={() => void share()}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium"
            >
              分享證書
            </button>
            <button
              type="button"
              onClick={() => void downloadCanvasPdf(canvasRef.current, `frc7526-${track}-certificate.pdf`)
                .then((ok) => setNotice(ok ? "證書 PDF 已下載（可列印）。" : "PDF 產生失敗，請改下載 PNG。"))}
              className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium"
            >
              下載 PDF（列印）
            </button>
          </div>
          {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
          <CertificateShareControls track={track} />
        </>
      )}
    </section>
  );
}
