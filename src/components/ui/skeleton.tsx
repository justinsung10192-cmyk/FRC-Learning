import { cn } from "@/lib/utils";

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  // 骨架屏是裝飾：預設 aria-hidden，載入訊息由外層 LoadingState 的
  // role="status" 朗讀；單獨使用且有 aria-label 時自己扮演 status。
  const labelled = Boolean(props["aria-label"]);
  return (
    <div
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...(labelled ? { role: "status", "aria-busy": true } : { "aria-hidden": true })}
      {...props}
    />
  );
}

export { Skeleton };
