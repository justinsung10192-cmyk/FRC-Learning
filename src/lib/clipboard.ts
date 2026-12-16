// 複製文字到剪貼簿：優先 Clipboard API，失敗或不支援時退回
// 隱藏 textarea + execCommand('copy')（舊 Safari、非安全內容、
// iframe 權限受限時 navigator.clipboard 可能不存在或被拒）。
// 回傳是否成功，讓呼叫端決定成功/失敗提示，不無聲失敗。

type ClipboardEnv = {
  clipboardWrite?: ((text: string) => Promise<void>) | null;
  doc?: Document | null;
};

export async function copyText(text: string, env: ClipboardEnv = {}): Promise<boolean> {
  const write =
    env.clipboardWrite !== undefined
      ? env.clipboardWrite
      : typeof navigator !== "undefined" && navigator.clipboard?.writeText
        ? (t: string) => navigator.clipboard.writeText(t)
        : null;
  if (write) {
    try {
      await write(text);
      return true;
    } catch {
      // 落到 fallback，不要直接放棄
    }
  }
  const doc = env.doc !== undefined ? env.doc : typeof document !== "undefined" ? document : null;
  if (!doc?.body) return false;
  const active = doc.activeElement as HTMLElement | null;
  const ta = doc.createElement("textarea");
  ta.value = text;
  ta.readOnly = true;
  ta.setAttribute("aria-hidden", "true");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.left = "0";
  ta.style.opacity = "0";
  ta.style.pointerEvents = "none";
  doc.body.appendChild(ta);
  try {
    ta.focus({ preventScroll: true });
    ta.select();
    // iOS Safari 需要 setSelectionRange 才會真的選取
    ta.setSelectionRange(0, text.length);
    return doc.execCommand("copy");
  } catch {
    return false;
  } finally {
    ta.remove();
    // 還原原本焦點，避免複製後鍵盤焦點遺失
    if (active && active !== (doc.body as unknown as HTMLElement) && typeof active.focus === "function") {
      active.focus({ preventScroll: true });
    }
  }
}
