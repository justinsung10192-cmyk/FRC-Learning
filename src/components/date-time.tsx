import type { ReactNode } from "react";
import { dateTimeAttr, formatDate } from "@/lib/format";

// 語意日期（2026-12-17 夜間優化）：全站原本只有官網新聞 1 處
// <time dateTime>，其餘公告/作業截止/簽到/會議/通知等日期皆純文字，
// 輔助科技與瀏覽器（翻譯、行事曆擷取、閱讀模式）無機器可讀值。
// 顯示文字與既有 formatDate 完全相同（台北時間），僅多包一層
// <time dateTime=ISO>；值損壞/空值時不輸出 time 元素（無 dateTime
// 的 <time> 內容須為合法日期字串，「—」不合法），退回純文字。
// children 可覆寫顯示文字（如 TeachingAdmin 的 formatDateTime 格式）。
export function DateTime({
  value,
  withTime = false,
  className,
  children,
}: {
  value: string | null | undefined;
  withTime?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const attr = dateTimeAttr(value);
  const text = children ?? formatDate(value, withTime);
  if (!attr) return <>{text}</>;
  return (
    <time dateTime={attr} className={className}>
      {text}
    </time>
  );
}
