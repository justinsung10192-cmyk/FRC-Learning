// 公開證書頁（2026-12-17）：本人同意公開的證書分享連結 /certificate/:token。
// 未公開、連結失效或已關閉公開時只顯示中性訊息，不洩漏姓名等個資。
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CERT_HEIGHT,
  CERT_WIDTH,
  PROGRAMMING_CERT_LINES,
  TRACK_CERT_LINES,
  drawCertificate,
} from "@/components/certificate-card";
import {
  fetchPublicCertificate,
  type PublicCertificate as PublicCert,
} from "@/lib/learning-plus-api";
import type { TrackId } from "@/lib/tracks-api";

export default function PublicCertificate() {
  const { token } = useParams<{ token: string }>();
  const [cert, setCert] = useState<PublicCert | null>(null);
  const [loaded, setLoaded] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    if (!token) { setLoaded(true); return; }
    fetchPublicCertificate(token).then((c) => {
      if (!cancelled) { setCert(c); setLoaded(true); }
    });
    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    if (!cert || !canvasRef.current) return;
    const d = cert.completedAt ? new Date(cert.completedAt) : new Date();
    const label = Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("zh-TW", {
      timeZone: "Asia/Taipei", year: "numeric", month: "long", day: "numeric",
    });
    const lines = cert.track === "programming"
      ? PROGRAMMING_CERT_LINES
      : TRACK_CERT_LINES[cert.track as TrackId](cert.totalLessons);
    drawCertificate(canvasRef.current, cert.name, label, lines);
  }, [cert]);

  const download = () => {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "frc7526-certificate.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col items-center gap-4 p-4">
      <h1 className="text-2xl font-black">FRC Team 7526 完成證書</h1>
      {!loaded && (
        <p role="status" aria-busy="true" className="text-sm text-muted-foreground">
          證書載入中…
        </p>
      )}
      {loaded && !cert && (
        <div className="space-y-3 rounded-2xl border p-4 text-center">
          <p className="text-sm">
            這個證書連結不正確，或證書持有者已關閉公開分享。
          </p>
          <Link to="/"
            className="inline-block min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            前往 FRC 7526 官方網站
          </Link>
        </div>
      )}
      {cert && (
        <>
          <p className="text-center text-sm text-muted-foreground">
            {cert.name} 完成了{cert.trackLabel}全部 {cert.totalLessons} 課。
            本頁由證書持有者本人同意公開。
          </p>
          <canvas
            ref={canvasRef}
            width={CERT_WIDTH}
            height={CERT_HEIGHT}
            className="w-full max-w-md rounded-xl border shadow"
            role="img"
            aria-label={`${cert.name} 的 FRC 7526 ${cert.trackLabel}完成證書`}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={download}
              className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
              下載 PNG
            </button>
            <Link to="/"
              className="inline-block min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">
              FRC 7526 官方網站
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
