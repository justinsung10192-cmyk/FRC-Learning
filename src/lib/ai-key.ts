// AI 金鑰輸入共用邏輯（學員 AI 除錯、幹部 AI 設定）。
// 原則：不以單一供應商格式擋人。只做貼上正規化（去引號、Bearer 前綴、
// 空白/換行），驗證寬鬆（非空即可）；金鑰對不對由供應商呼叫時回錯誤再提示。
// 前綴辨識僅用於提示/自動切換供應商，不作為拒絕理由。

export type AiProviderId =
  | "openai" | "gemini" | "groq" | "xai" | "openrouter" | "deepseek" | "claude" | "custom";

/** 貼上正規化：去頭尾空白、包覆引號、Bearer 前綴、內部空白與換行。 */
export function normalizeAiKey(raw: string): string {
  let k = (raw ?? "").trim();
  k = k.replace(/^Bearer\s+/i, "").trim();
  if ((k.startsWith('"') && k.endsWith('"')) || (k.startsWith("'") && k.endsWith("'"))) {
    k = k.slice(1, -1).trim();
  }
  // 從文件/訊息複製常夾帶換行與空白，金鑰本身不會含空白，直接移除。
  return k.replace(/\s+/g, "");
}

/** 寬鬆驗證：正規化後非空即可（長度上限僅防誤貼整篇文章）。 */
export function isAcceptableAiKey(raw: string): boolean {
  const k = normalizeAiKey(raw);
  return k.length >= 4 && k.length <= 2000;
}

/**
 * 依已知前綴辨識供應商（僅提示用）。
 * sk- 同時可能是 OpenAI/DeepSeek，無法區分，回 null 不亂猜。
 */
export function detectAiProvider(raw: string): AiProviderId | null {
  const k = normalizeAiKey(raw);
  if (/^gsk_/.test(k)) return "groq";
  if (/^xai-/.test(k)) return "xai";
  if (/^AIza/.test(k)) return "gemini";
  if (/^sk-or-/.test(k)) return "openrouter";
  if (/^sk-ant-/.test(k)) return "claude";
  return null;
}

export const AI_KEY_FORMAT_HINT: Record<AiProviderId, string> = {
  openai: "sk- 開頭",
  gemini: "AIza 開頭",
  groq: "gsk_ 開頭（Groq，不是 Grok）",
  xai: "xai- 開頭（Grok/xAI，不是 Groq）",
  openrouter: "sk-or- 開頭",
  deepseek: "sk- 開頭",
  claude: "sk-ant- 開頭",
  custom: "依該服務格式，任意格式皆可",
};
