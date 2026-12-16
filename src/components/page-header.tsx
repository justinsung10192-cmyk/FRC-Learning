import type { ReactNode } from "react";
import { AlertTriangle, Search } from "lucide-react";

// 隊務頁共用頁首與列表狀態元件（2026-12-15 內部系統優化）：
// 統一空狀態（下一步指引）、載入錯誤（可重試，不假裝空清單）、
// 搜尋欄與大列表漸進顯示，避免各頁各自實作、文案與無障礙不一致。

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{title}</h1>
        {description && (
          <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

/** 載入失敗：明確告知不是空資料，並給重試按鈕（觸控目標 ≥44px）。 */
export function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/50 p-4"
    >
      <p className="flex min-w-0 items-start gap-2 text-sm text-destructive">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>載入失敗：{message.replace(/[。．.]+$/, "")}。這不是「沒有資料」，請檢查網路後重試。</span>
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 shrink-0 rounded-xl border px-4 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        重新載入
      </button>
    </div>
  );
}

/** 載入狀態：role=status + aria-busy + sr-only 說明，骨架屏本身 aria-hidden。 */
export function LoadingState({
  label,
  className = "space-y-3",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** 空狀態：標題 + 下一步指引 + 可選動作。 */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed p-10 text-center">
      <p className="font-semibold">{title}</p>
      {hint && <p className="max-w-md text-sm text-muted-foreground">{hint}</p>}
      {action}
    </div>
  );
}

/** 一致的搜尋欄：有 label（sr-only）、清除按鈕、Esc 清除。 */
export function SearchField({
  id,
  value,
  onChange,
  placeholder,
  label,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-xs">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        id={id}
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) onChange("");
          // 即時篩選已完成搜尋，Enter 只收鍵盤露出結果（並擋表單誤送出）
          if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
        }}
        placeholder={placeholder}
        className="min-h-11 w-full rounded-xl border bg-background py-2 pl-9 pr-12 text-base md:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {value && (
        <button
          type="button"
          aria-label="清除搜尋"
          onClick={() => onChange("")}
          className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          ×
        </button>
      )}
    </div>
  );
}

/** 大列表漸進顯示：顯示目前筆數，點按再載入下一批（純前端）。 */
export function ShowMore({
  shown,
  total,
  onMore,
  unit = "筆",
}: {
  shown: number;
  total: number;
  onMore: () => void;
  unit?: string;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
      <span className="text-xs text-muted-foreground" aria-live="polite">
        已顯示 {Math.min(shown, total)} / {total} {unit}
      </span>
      {shown < total && (
        <button
          type="button"
          aria-label={`顯示更多${unit}`}
          onClick={onMore}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          顯示更多
        </button>
      )}
    </div>
  );
}

/**
 * 搜尋文字正規化：NFKC 把全形英數/全形空白轉半形（中文輸入法常打出
 * 「ＷＰＩＬｉｂ」「７５２６」），再轉小寫、壓縮連續空白。
 * 與課程搜尋（teaching.ts normalizeSearch）行為一致，避免各頁搜尋體驗不同。
 */
export function normalizeSearchText(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * 關鍵字比對：查詢以空白拆成多個關鍵字，每個關鍵字都要在任一欄位出現
 * （AND，可跨欄位，如「王小明 gmail」同時比對姓名與信箱）。
 * 空查詢一律通過；單一關鍵字行為與舊版子字串比對相同（僅多全形等價）。
 */
export function matchesQuery(query: string, fields: Array<string | null | undefined>): boolean {
  const tokens = normalizeSearchText(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return true;
  const haystacks = fields.map((f) => normalizeSearchText(f ?? ""));
  return tokens.every((token) => haystacks.some((h) => h.includes(token)));
}
