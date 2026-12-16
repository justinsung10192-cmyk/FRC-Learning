// 日期顯示一律台北時間（2026-12-14 修復）：舊版用裝置時區，
// 海外/時區設定錯誤的裝置會看到差一天或差數小時的時間；
// 純日期（YYYY-MM-DD）直接顯示該日，不經 UTC 解析位移。
export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
  if (dateOnly) {
    const [y, m, d] = value.trim().split("-");
    // 形狀對但不是真實曆日（2026-13-01、2026-02-30）不得照樣顯示。
    const probe = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (
      probe.getUTCFullYear() !== Number(y) ||
      probe.getUTCMonth() !== Number(m) - 1 ||
      probe.getUTCDate() !== Number(d)
    ) return "—";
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

// 台北「今天」的 YYYY-MM-DD（offsetDays 可往前/後推）。
// 不可用 new Date().toISOString().slice(0,10)：那是 UTC 日期，
// 台北凌晨 00:00–08:00 會差一天。
export function taipeiToday(offsetDays = 0): string {
  return new Date(Date.now() + 8 * 3600 * 1000 + offsetDays * 86400000)
    .toISOString().slice(0, 10);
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

// <time dateTime> 用的機器可讀值：純日期須為真實曆日才回傳原值；
// 其餘可解析時間正規化為 ISO（含時區）；損壞/空值回 undefined，
// 呼叫端不得輸出無效 dateTime（瀏覽器/輔助科技會誤讀）。
export function dateTimeAttr(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return formatDate(trimmed) === "—" ? undefined : trimmed;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
