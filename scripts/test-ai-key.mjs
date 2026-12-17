// AI 金鑰輸入測試：各供應商格式皆可輸入/儲存，不以單一格式擋人。
// 用法：node scripts/test-ai-key.mjs
import { readFileSync } from "node:fs";
import { normalizeAiKey, isAcceptableAiKey, detectAiProvider } from "../src/lib/ai-key.ts";

let passed = 0, failed = 0;
const check = (name, ok) => { if (ok) passed++; else { failed++; console.log("FAIL", name); } };

const fakes = {
  openai: "sk-proj-FAKEfakeFAKEfake1234567890",
  gemini: "AIzaSyFAKEfakeFAKEfake1234567890ab",
  groq: "gsk_FAKEfakeFAKEfake1234567890abcd",
  openrouter: "sk-or-v1-FAKEfakeFAKEfake1234567890",
  deepseek: "sk-FAKEfakeFAKEfake1234567890abcd",
  claude: "sk-ant-api03-FAKEfakeFAKEfake1234567890",
  xai: "xai-FAKEfakeFAKEfake1234567890abcd",
  custom: "my-custom-token_ABC.123-xyz",
};
for (const [name, key] of Object.entries(fakes)) {
  check(`${name} 假金鑰可接受`, isAcceptableAiKey(key));
  check(`${name} 正規化不變形`, normalizeAiKey(key) === key);
}
check("Bearer 前綴去除", normalizeAiKey("Bearer gsk_abc12345") === "gsk_abc12345");
check("包覆引號去除", normalizeAiKey('"AIzaSyabc12345"') === "AIzaSyabc12345");
check("換行空白去除", normalizeAiKey("sk-or-\n v1-abc 12345") === "sk-or-v1-abc12345");
check("空值不接受", !isAcceptableAiKey("  "));
check("辨識 groq", detectAiProvider(fakes.groq) === "groq");
check("辨識 xai/Grok", detectAiProvider(fakes.xai) === "xai");
check("辨識 gemini", detectAiProvider(fakes.gemini) === "gemini");
check("辨識 openrouter", detectAiProvider(fakes.openrouter) === "openrouter");
check("辨識 claude", detectAiProvider(fakes.claude) === "claude");
check("sk- 不亂猜供應商", detectAiProvider(fakes.openai) === null);

const aiDebug = readFileSync(new URL("../src/pages/AiDebug.tsx", import.meta.url), "utf8");
check("AI 除錯留空保留已存金鑰", aiDebug.includes("留空保留原金鑰") && aiDebug.includes("loadAiConfig(profileId).key"));
check("AI 除錯含六家預設", ["groq", "xai", "gemini", "openrouter", "openai", "deepseek", "claude"]
  .every((id) => aiDebug.includes(`id: "${id}"`)));
check("AI 除錯貼上自動套用", aiDebug.includes("detectAiProvider"));

const admin = readFileSync(new URL("../src/pages/admin/SiteContentAdmin.tsx", import.meta.url), "utf8");
check("幹部設定含 Groq", admin.includes('"groq"') || admin.includes("key: \"groq\""));
check("幹部設定貼上自動切換", admin.includes("detectAiProvider") && admin.includes("自動切換供應商"));
check("幹部設定正規化送出", admin.includes("normalizeAiKey(aiKey)"));

const worker = readFileSync(new URL("../worker/src/index.js", import.meta.url), "utf8");
check("Worker 含 groq 供應商與端點", worker.includes('groq: { label: "Groq') && worker.includes("api.x.ai/v1") && worker.includes("api.groq.com/openai/v1"));
check("Worker 不再以 300 字/空白擋金鑰", !worker.includes("newKey.length > 300"));
check("Worker 金鑰上限放寬 2000", worker.includes("newKey.length > 2000"));

console.log(`test-ai-key: ${passed}/${passed + failed}`);
process.exit(failed ? 1 : 0);
