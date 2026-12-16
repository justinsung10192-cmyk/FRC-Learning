// 課程內容載入層（2026-12-16 雙版本架構）：登入區掛載時抓啟用版
// （2026/2027）已發布課程內容與引擎設定，覆蓋程式碼種子註冊表後
// 通知子頁重繪。讀取失敗維持種子，不擋課程使用。
import {
  createContext, useContext, useEffect, useState, type ReactNode,
} from "react";
import { apiGet } from "@/lib/api";
import { applyCourseContent } from "@/lib/course-apply";
import type { CourseContent } from "@/lib/course-content";
import { setActiveEngineConfig, type EngineConfig } from "@/lib/engine-config";

export interface CourseState {
  edition: string;
  source: "seed" | "d1";
  loaded: boolean;
  version: number;
}

const CourseContext = createContext<CourseState>({
  edition: "2026", source: "seed", loaded: false, version: 0,
});

export function useCourseState(): CourseState {
  return useContext(CourseContext);
}

interface CourseContentResponse {
  ok: boolean;
  edition: string;
  content: CourseContent | null;
  engineConfig: EngineConfig | null;
  source: "seed" | "d1";
}

export function CourseContentProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CourseState>({
    edition: "2026", source: "seed", loaded: false, version: 0,
  });
  useEffect(() => {
    let cancelled = false;
    apiGet<CourseContentResponse>("/api/course/content")
      .then(async (data) => {
        if (cancelled) return;
        const edition = data.edition === "2027" ? "2027" : "2026";
        if (data.content) {
          applyCourseContent(data.content);
        } else if (edition === "2027") {
          // D1 無發布內容時用 2027 alpha 種子（動態載入，避免登入區
          // 版面一開始就載入全部課程資料；不可誤顯示 2026 課程）。
          const { pristineSeedCourseContent } = await import("@/lib/course-content");
          if (cancelled) return;
          applyCourseContent(pristineSeedCourseContent("2027"));
        }
        setActiveEngineConfig(data.engineConfig, edition);
        setState({
          edition: data.edition || "2026",
          source: data.source || "seed",
          loaded: true,
          version: 1,
        });
      })
      .catch(() => {
        if (!cancelled)
          setState((s) => ({ ...s, loaded: true, version: s.version + 1 }));
      });
    return () => { cancelled = true; };
  }, []);
  return (
    <CourseContext.Provider value={state}>{children}</CourseContext.Provider>
  );
}
