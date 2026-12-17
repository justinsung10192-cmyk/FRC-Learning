import { useEffect, useState, type ReactNode } from "react";
import { apiPost } from "@/lib/api";
import { NewWindowHint } from "@/components/external-link";

// 校內伺服器檔案參照（srv:<fileId>）需向後端換時效簽名連結才能開啟；
// 舊 Drive 連結/id 唯讀保留（待遷移），直接開原連結。
export function isServerFileRef(value: string | null | undefined): boolean {
  return !!value && value.startsWith("srv:");
}

export async function signFileRef(fileRef: string, fileName?: string): Promise<string> {
  const data = await apiPost<{ url: string }>("/api/files/sign", { fileRef, fileName });
  return data.url;
}

/** 圖片預覽：srv: 參照自動換簽名連結；舊連結直接顯示。 */
export function ServerFileImage({
  fileRef,
  alt,
  className,
  eager = false,
}: {
  fileRef: string;
  alt: string;
  className?: string;
  /** 使用者主動開啟的放大檢視用 eager/high；列表縮圖維持 lazy。 */
  eager?: boolean;
}) {
  const [src, setSrc] = useState<string | undefined>(() =>
    isServerFileRef(fileRef)
      ? undefined
      : /^https?:\/\//.test(fileRef)
        ? fileRef
        : `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileRef)}&sz=w800`,
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isServerFileRef(fileRef)) return;
    let alive = true;
    signFileRef(fileRef)
      .then((url) => { if (alive) setSrc(url); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [fileRef]);
  // 佔位/失敗狀態沿用呼叫端的尺寸 class，避免簽名等待期間版面塌陷跳動（CLS）。
  if (failed) {
    return (
      <span className={`flex items-center justify-center bg-muted p-2 text-center text-xs text-muted-foreground ${className || ""}`}>
        校內伺服器離線，圖片暫時無法顯示
      </span>
    );
  }
  if (!src) return <span className={`block bg-muted ${className || ""}`} role="img" aria-label="圖片載入中" />;
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      {...(eager ? { fetchPriority: "high" as const } : {})}
      decoding="async"
      className={className}
    />
  );
}

/** 檔案連結：srv: 參照點擊時換簽名連結開啟；舊連結直接開。 */
export function ServerFileLink({
  fileRef,
  fileName,
  className,
  children,
}: {
  fileRef: string;
  fileName?: string | null;
  className?: string;
  children?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  if (!isServerFileRef(fileRef)) {
    const href = /^https?:\/\//.test(fileRef)
      ? fileRef
      : `https://drive.google.com/file/d/${encodeURIComponent(fileRef)}/view`;
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {children || fileName || fileRef}<NewWindowHint />
      </a>
    );
  }
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setError(null);
          signFileRef(fileRef, fileName || undefined)
            .then((url) => window.open(url, "_blank", "noopener,noreferrer"))
            .catch(() => setError("校內伺服器目前離線，檔案暫時無法開啟，請稍後再試。"));
        }}
      >
        {children || fileName || "開啟檔案"}<NewWindowHint />
      </button>
      {error && <span role="alert" className="block text-xs text-destructive">{error}</span>}
    </>
  );
}
