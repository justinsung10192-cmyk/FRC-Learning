// 線上判題題庫列表：ZeroJudge 式，題目由後端 /api/oj/problems 提供，
// 顯示難度、分類、通過率與自己的狀態（AC／寫過未過／未寫）。
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";
import { apiGet } from "@/lib/api";
import { JudgeKeySettings } from "@/components/judge-key-settings";
import { OJ_LESSON_LINKS } from "@/data/oj-hints";
import { EmptyState, LoadError, PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

export const OJ_CATEGORIES: Record<string, string> = {
  java: "Java 基礎",
  wpilib: "WPILib 與機器人計算",
  command: "Command 與邏輯",
  sensors: "感測器與 PID",
  ir: "2020 Infinite Recharge",
};

interface OjProblemSummary {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  tags: string[];
  submissions: number;
  acSubmissions: number;
  acRate: number | null;
  myStatus: "ac" | "attempted" | "none";
  myTries: number;
}

const DIFFICULTY_CLASS: Record<string, string> = {
  "簡單": "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  "中等": "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  "困難": "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
};

export default function OjIndex() {
  const [problems, setProblems] = useState<OjProblemSummary[] | null>(null);
  const [error, setError] = useState("");
  const [category, setCategory] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError("");
    apiGet<{ problems: OjProblemSummary[] }>("/api/oj/problems")
      .then((data) => { if (!cancelled) setProblems(data.problems); })
      .catch((err: Error) => { if (!cancelled) setError(err.message || "讀取題庫失敗。"); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const filtered = useMemo(() => (problems ?? []).filter((p) =>
    (category === "all" || p.category === category) &&
    (difficulty === "all" || p.difficulty === difficulty)
  ), [problems, category, difficulty]);

  const acCount = (problems ?? []).filter((p) => p.myStatus === "ac").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="線上判題"
        description={problems ? `共 ${problems.length} 題，你已通過 ${acCount} 題。寫 Java 程式讀輸入、印輸出，送出後用多組測資真的編譯執行判 AC／WA。` : "寫 Java 程式讀輸入、印輸出，送出後用多組測資真的編譯執行判 AC／WA。"}
      />
      <JudgeKeySettings />
      <div className="flex flex-wrap gap-3">
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-52" aria-label={`${category === "all" ? "全部分類" : OJ_CATEGORIES[category] ?? category}，依題目分類篩選`}><SelectValue placeholder="全部分類" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部分類</SelectItem>
            {Object.entries(OJ_CATEGORIES).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={difficulty} onValueChange={setDifficulty}>
          <SelectTrigger className="w-36" aria-label={`${difficulty === "all" ? "全部難度" : difficulty}，依題目難度篩選`}><SelectValue placeholder="全部難度" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部難度</SelectItem>
            <SelectItem value="簡單">簡單</SelectItem>
            <SelectItem value="中等">中等</SelectItem>
            <SelectItem value="困難">困難</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {error && <LoadError message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {!problems && !error && (
        <p role="status" aria-busy="true" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> 載入題庫中…
        </p>
      )}

      <div className="space-y-2">
        {filtered.map((p) => (
          <Card key={p.id} className="transition-colors hover:bg-muted/50">
            <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              {p.myStatus === "ac"
                ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                : p.myStatus === "attempted"
                  ? <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
                  : <Circle className="h-5 w-5 shrink-0 text-muted-foreground/50" />}
              <Link to={`/oj/${p.id}`} className="min-w-0 flex-1">
                <span className="mr-2 font-mono text-xs text-muted-foreground">{p.id}</span>
                <span className="font-semibold">{p.title}</span>
              </Link>
              <Badge variant="secondary">{OJ_CATEGORIES[p.category] ?? p.category}</Badge>
              {OJ_LESSON_LINKS[p.id] && (
                <Badge variant="outline">
                  第 {OJ_LESSON_LINKS[p.id].lessonNumber} 課・{OJ_LESSON_LINKS[p.id].timing}
                </Badge>
              )}
              <Badge className={DIFFICULTY_CLASS[p.difficulty] ?? ""} variant="secondary">{p.difficulty}</Badge>
              <span className="text-xs text-muted-foreground">
                {p.acRate == null ? "尚無送出" : `通過率 ${p.acRate}%（${p.acSubmissions}/${p.submissions}）`}
                {p.myTries > 0 && `・你送出 ${p.myTries} 次`}
              </span>
            </CardContent>
          </Card>
        ))}
        {problems && filtered.length === 0 && (
          <EmptyState title="這個篩選條件下沒有題目" hint="換個分類或難度，或把篩選改回「全部」看完整題庫。"
            action={<button type="button" onClick={() => { setCategory("all"); setDifficulty("all"); }}
              className="mt-2 min-h-11 rounded-xl border px-4 py-2 text-sm font-medium">清除篩選</button>} />
        )}
      </div>
    </div>
  );
}
