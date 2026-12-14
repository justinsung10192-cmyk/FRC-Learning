// 課程完成證書（2026-12-14）：20 課全完成才產生，Canvas 繪製 1080×1350
// （直式分享圖規格），可下載 PNG 或用系統分享；未完成顯示進度與還差幾課。
// 資格由後端 /api/certificate 判定（robot_code 通過紀錄），前端不自行認定。
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { fetchCertificate, type CertificateData } from "@/lib/features-api";

export const CERT_WIDTH = 1080;
export const CERT_HEIGHT = 1350;

/** 在 canvas 上繪製證書（花俏但正式：深藍底、漸層框、徽章圓、姓名大字）。 */
export function drawCertificate(
  canvas: HTMLCanvasElement, name: string, completedDateLabel: string,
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
  ctx.fillText("完成實戰主線全部 20 課", W / 2, 1020);
  ctx.font = "400 34px 'Noto Sans TC', sans-serif";
  ctx.fillStyle = "#bfdbfe";
  ctx.fillText("組裝一台打 2020 Infinite Recharge 的機器人程式", W / 2, 1080);
  ctx.fillText("Completed all 20 lessons of the Robot Build Course", W / 2, 1135);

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

export function CertificateCard() {
  const [data, setData] = useState<CertificateData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchCertificate()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err: Error) => { if (!cancelled) setError(err.message || "讀取證書狀態失敗。"); });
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
    URL.revokeObjectURL(url);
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
          text: "我完成了 FRC 7526 實戰主線全部 20 課！",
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
      <h2 className="text-lg font-bold">🏆 課程完成證書</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">證書狀態載入中…</p>}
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
          <Link to="/learn" className="inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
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
            <button onClick={download} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              下載 PNG
            </button>
            <button onClick={share} className="rounded-xl border px-4 py-2 text-sm font-medium">
              分享證書
            </button>
          </div>
          {notice && <p className="text-sm text-muted-foreground">{notice}</p>}
        </>
      )}
    </section>
  );
}
