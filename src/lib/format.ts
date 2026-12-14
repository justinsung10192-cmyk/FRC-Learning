// 日期顯示一律台北時間（2026-12-14 修復）：舊版用裝置時區，
// 海外/時區設定錯誤的裝置會看到差一天或差數小時的時間；
// 純日期（YYYY-MM-DD）直接顯示該日，不經 UTC 解析位移。
export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
  if (dateOnly) {
    const [y, m, d] = value.trim().split("-");
    return `${y}/${m}/${d}`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const options: Intl.DateTimeFormatOptions = withTime
    ? {
        timeZone: "Asia/Taipei",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false,
      }
    : { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" };
  return new Intl.DateTimeFormat("zh-TW", options).format(d);
}

export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes || minutes < 0 || !Number.isFinite(minutes)) return "—";
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} 分鐘`;
  if (m === 0) return `${h} 小時`;
  return `${h} 小時 ${m} 分`;
}
