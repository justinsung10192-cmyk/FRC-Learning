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
