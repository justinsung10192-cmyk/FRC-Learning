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
      .then((data) => {
        if (cancelled) return;
        if (data.content) applyCourseContent(data.content);
        setActiveEngineConfig(data.engineConfig);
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
