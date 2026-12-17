// Markdown 課文檢視器（懶載入，含 KaTeX 不進主包）。
import { Suspense, lazy } from "react";

const MarkdownView = lazy(() => import("./markdown-view"));

export function LessonMarkdownView({ source }: { source: string }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">課文載入中…</p>}>
      <MarkdownView source={source} />
    </Suspense>
  );
}
