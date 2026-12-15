// 表單錯誤與欄位的程式化關聯（2026-12-15 持續優化）。
// 原本錯誤只是一段紅字 role="alert"，螢幕閱讀器讀得到訊息、
// 但不知道是哪個欄位出錯（aria-invalid / aria-describedby 全站 0 處）。
// 這裡依既有錯誤文案關鍵字判斷對應欄位 id，不改任何驗證邏輯與文案；
// 判斷不出欄位時回 null：錯誤訊息本身仍有 role="alert" 朗讀，
// 不硬把 aria-invalid 掛到可能無關的欄位上誤導使用者。

/** 登入/註冊表單：錯誤文案 → 欄位 id（對應 Account.tsx 的 Input id）。 */
export function authErrorFieldId(message: string | null): string | null {
  if (!message) return null;
  if (/兩次.*密碼不一致/.test(message)) return "account-password2";
  // 「Email 或密碼不正確」「姓名或 Email 格式不正確」無法確定是哪欄，不硬掛。
  if (/或密碼|或 Email/.test(message)) return null;
  if (/此 Email|Email 格式|信箱/.test(message)) return "account-email";
  if (/金鑰/.test(message)) return "account-team-key";
  if (/姓名/.test(message)) return "account-name";
  if (/密碼/.test(message)) return "account-password";
  return null;
}

/** 變更密碼表單：錯誤文案 → 欄位 id。 */
export function passwordChangeErrorFieldId(message: string | null): string | null {
  if (!message) return null;
  if (/兩次.*不一致/.test(message)) return "account-new-password2";
  if (/新密碼至少|新密碼不可/.test(message)) return "account-new-password";
  if (/目前密碼|舊密碼|密碼錯誤/.test(message)) return "account-current-password";
  if (/新密碼/.test(message)) return "account-new-password";
  return null;
}

/** 學號/頭像表單：錯誤文案 → 欄位 id。 */
export function memberErrorFieldId(message: string | null): string | null {
  if (!message) return null;
  if (/學號/.test(message)) return "account-student-id";
  if (/頭像|avatar|網址|URL/i.test(message)) return "account-avatar-url";
  return null;
}

/**
 * 給欄位的 aria props：只有被判定出錯的欄位才掛
 * aria-invalid=true + aria-describedby=錯誤訊息 id；
 * 無錯誤或非出錯欄位回空物件（不輸出 aria-invalid=false 噪音）。
 */
export function fieldErrorProps(
  message: string | null,
  errorId: string,
  fieldId: string,
  invalidFieldId: string | null,
): { "aria-invalid"?: true; "aria-describedby"?: string } {
  if (!message || invalidFieldId !== fieldId) return {};
  return { "aria-invalid": true, "aria-describedby": errorId };
}

/** 多欄位版 fieldErrorProps：錯誤同時牽涉多欄（如日期區間）時用。 */
export function multiFieldErrorProps(
  message: string | null,
  errorId: string,
  fieldId: string,
  invalidFieldIds: readonly string[],
): { "aria-invalid"?: true; "aria-describedby"?: string } {
  if (!message || !invalidFieldIds.includes(fieldId)) return {};
  return { "aria-invalid": true, "aria-describedby": errorId };
}

/**
 * 出席率報表日期區間：缺哪欄掛哪欄；起始日晚於結束日是兩欄的
 * 關係錯誤，兩欄都掛。欄位 id 對應 AttendanceReport.tsx。
 */
export function attendanceRangeInvalidFieldIds(from: string, to: string): string[] {
  if (!from || !to) {
    return [!from ? "attendance-from" : null, !to ? "attendance-to" : null]
      .filter((id): id is string => id !== null);
  }
  if (from > to) return ["attendance-from", "attendance-to"];
  return [];
}

/**
 * 賽季日曆第一筆不合法的事件（與 AdminExtras 既有驗證順序一致：
 * 逐筆檢查中文標題→開始日→結束日早於開始日）。
 * 只回報位置與出錯欄位 id，錯誤文案仍由元件依既有字串組裝。
 */
export function seasonCalendarFirstInvalid(
  events: readonly { titleZh: string; date: string; endDate: string | null }[],
): { index: number; reason: "title" | "date" | "range"; fieldIds: string[] } | null {
  for (const [i, e] of events.entries()) {
    if (!e.titleZh.trim()) return { index: i, reason: "title", fieldIds: [`season-event-${i}-title-zh`] };
    if (!e.date) return { index: i, reason: "date", fieldIds: [`season-event-${i}-date`] };
    if (e.endDate && e.endDate < e.date) {
      return { index: i, reason: "range", fieldIds: [`season-event-${i}-date`, `season-event-${i}-end-date`] };
    }
  }
  return null;
}

/**
 * 公開個人資料表單：錯誤文案 → 欄位 id 後綴（元件以 useId 前綴組成完整 id）。
 * 儲存失敗等全域錯誤回 null，不硬掛。
 */
export function publicProfileErrorFieldSuffix(message: string | null): string | null {
  if (!message) return null;
  if (/入學年份/.test(message)) return "enrollment-year";
  if (/照片/.test(message)) return "public-photo";
  return null;
}

/**
 * 幹部簽核表單：錯誤文案 → 欄位 id 後綴（元件以 useId 前綴組成完整 id）。
 * 「說明或檔案/連結至少一項」「提交前檢查未完成」牽涉多欄/清單，不硬掛。
 */
export function signoffErrorFieldSuffix(message: string | null): string | null {
  if (!message) return null;
  if (/檔案連結必須是 https/.test(message)) return "link";
  if (/^檔案上傳失敗/.test(message)) return "file";
  return null;
}

/**
 * 幹部代改入學年份（PublicProfilesAdmin 逐列欄位）：回傳錯誤文案或 null。
 * 留空代表清除屆次，合法；文案與原本 toast 完全相同，只是改 inline 顯示。
 */
export function enrollmentYearError(raw: string): string | null {
  const v = raw.trim();
  if (v === "") return null;
  const year = Number(v);
  if (!Number.isInteger(year) || year < 2015 || year > 2035) {
    return "入學年份請填 2015–2035 的整數年份，或留空清除";
  }
  return null;
}
