// 編輯草稿自動保存：未送出的程式存 localStorage，重新整理/換頁回來可還原。
// key 帶 profileId 區分使用者（未登入用 anon），避免共用電腦串到別人的草稿。

const PREFIX = "frc.draft.";

export function draftKey(scope: string, profileId: string | null | undefined): string {
  return PREFIX + (profileId || "anon") + "." + scope;
}

export function loadDraft(scope: string, profileId: string | null | undefined): string | null {
  try {
    return localStorage.getItem(draftKey(scope, profileId));
  } catch {
    return null;
  }
}

export function saveDraft(
  scope: string,
  profileId: string | null | undefined,
  code: string,
): void {
  try {
    localStorage.setItem(draftKey(scope, profileId), code);
  } catch {
    // localStorage 滿或不可用時靜默略過，不擋編輯。
  }
}

export function clearDraft(scope: string, profileId: string | null | undefined): void {
  try {
    localStorage.removeItem(draftKey(scope, profileId));
  } catch {
    // 同上。
  }
}
