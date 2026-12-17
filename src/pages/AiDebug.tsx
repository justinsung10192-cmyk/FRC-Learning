// AI 除錯（對照 A 的 view-ai）：使用者自備 OpenAI 相容端點／Key／模型，
// 只存瀏覽器 localStorage（key 綁帳號 `frc.ai.<profileId>`，比照程式草稿，
// 共用電腦換人登入不會用到前一人的 Key），直接從瀏覽器 fetch 使用者自己的端點；
// Key 絕不送後端、不進資料庫。
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { NewWindowHint } from "@/components/external-link";
import { PageHeader } from "@/components/page-header";
import { SUBMIT_SHORTCUT_HINT, submitShortcutHandler } from "@/lib/submit-shortcut";
import { detectAiProvider, isAcceptableAiKey, normalizeAiKey } from "@/lib/ai-key";
import { useProfile } from "@/context/ProfileContext";
import { CodeEditor } from "@/components/code-editor";

const LS_AI_LEGACY = "frc.ai";
const aiStorageKey = (profileId: string | null | undefined) =>
  `frc.ai.${profileId || "anon"}`;

interface AiConfig {
  endpoint: string;
  key: string;
  model: string;
}

function loadAiConfig(profileId: string | null | undefined): AiConfig {
  try {
    const raw = localStorage.getItem(aiStorageKey(profileId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiConfig>;
      // 本機資料可能被手改或舊版格式污染：非字串欄位一律視為未設定，
      // 避免後續 .trim() 對非字串拋錯。
      return {
        endpoint: typeof parsed.endpoint === "string" ? parsed.endpoint : "",
        key: typeof parsed.key === "string" ? parsed.key : "",
        model: typeof parsed.model === "string" && parsed.model ? parsed.model : "gpt-4o-mini",
      };
    }
  } catch {
    // 讀不到就用預設。
  }
  return { endpoint: "", key: "", model: "gpt-4o-mini" };
}

// 免費供應商預設：點按鈕自動填端點與模型，學員只要貼金鑰。
const AI_PRESETS = [
  {
    id: "groq",
    name: "Groq（推薦，免費免綁卡）",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    model: "openai/gpt-oss-120b",
    keyUrl: "https://console.groq.com/keys",
    quota: "免費方案：每分鐘約 30 次、每天約 1,000 次（依模型而異），免綁信用卡。",
    steps: [
      "開啟 console.groq.com，用 Email 或 Google 帳號註冊/登入。",
      "左側選單點 API Keys，再點 Create API Key，隨意命名（例如 frc-debug）。",
      "金鑰只會顯示一次（gsk_ 開頭），立刻複製。",
      "回本頁點「套用 Groq 設定」，貼上金鑰，按「儲存到瀏覽器」。",
    ],
  },
  {
    id: "gemini",
    name: "Google Gemini（免費免綁卡）",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    model: "gemini-2.5-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    quota: "免費層級：Flash 系列模型免費使用，有每分鐘/每日次數上限，免綁信用卡。注意 Google 條款要求使用者滿 18 歲，未滿請改用 Groq/OpenRouter 或請家長、老師協助。",
    steps: [
      "開啟 aistudio.google.com/apikey，用 Google 帳號登入並同意條款。",
      "點 Create API key（第一次使用會自動建立專案與金鑰）。",
      "複製產生的金鑰。",
      "回本頁點「套用 Gemini 設定」，貼上金鑰，按「儲存到瀏覽器」。若送出時說模型不可用，到 AI Studio 查看目前可用模型名稱，改填模型欄位。",
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter（免費模型）",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    model: "openrouter/free",
    keyUrl: "https://openrouter.ai/keys",
    quota: "免費模型：每分鐘約 20 次、每天約 50 次，免綁卡；模型用 openrouter/free 會自動選當日免費模型。",
    steps: [
      "開啟 openrouter.ai，註冊/登入帳號。",
      "到 Keys 頁（openrouter.ai/keys），點 Create Key，隨意命名。",
      "複製金鑰（sk-or- 開頭，只顯示一次）。",
      "回本頁點「套用 OpenRouter 設定」，貼上金鑰，按「儲存到瀏覽器」。",
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    endpoint: "https://api.openai.com/v1/chat/completions",
    model: "gpt-4o-mini",
    keyUrl: "https://platform.openai.com/api-keys",
    quota: "需付費或儲值，額度以官方為準。",
    steps: ["開啟 platform.openai.com/api-keys 登入。", "點 Create new secret key 並複製（sk- 開頭）。", "回本頁點「套用 OpenAI 設定」，貼上金鑰儲存。"],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    endpoint: "https://api.deepseek.com/chat/completions",
    model: "deepseek-chat",
    keyUrl: "https://platform.deepseek.com/api_keys",
    quota: "需付費或儲值，額度以官方為準。",
    steps: ["開啟 platform.deepseek.com 登入。", "在 API Keys 建立並複製金鑰（sk- 開頭）。", "回本頁點「套用 DeepSeek 設定」，貼上金鑰儲存。"],
  },
  {
    id: "claude",
    name: "Claude（Anthropic）",
    endpoint: "https://api.anthropic.com/v1/chat/completions",
    model: "claude-sonnet-4-5",
    keyUrl: "https://console.anthropic.com/settings/keys",
    quota: "需付費或儲值，額度以官方為準。",
    steps: ["開啟 console.anthropic.com 登入。", "在 API Keys 建立並複製金鑰（sk-ant- 開頭）。", "回本頁點「套用 Claude 設定」，貼上金鑰儲存。"],
  },
  {
    id: "xai",
    name: "Grok（xAI）",
    endpoint: "https://api.x.ai/v1/chat/completions",
    model: "grok-4",
    keyUrl: "https://console.x.ai",
    quota: "需付費或儲值，額度以官方為準。注意：Grok（xAI，xai- 開頭）與 Groq（gsk_ 開頭）是不同公司，不要混淆。",
    steps: ["開啟 console.x.ai 登入。", "在 API Keys 建立並複製金鑰（xai- 開頭）。", "回本頁點「套用 Grok 設定」，貼上金鑰儲存。"],
  },
];

function AiKeyTutorial({ onPreset }: { onPreset: (endpoint: string, model: string, name: string) => void }) {
  return (
    <section aria-label="AI API 金鑰申請教學" className="space-y-3 rounded-2xl border p-4">
      <h2 className="font-bold">還沒有 API Key？免費申請教學（約 3 分鐘）</h2>
      <p className="text-sm text-muted-foreground">
        以下三家都有免費額度、免綁信用卡，額度以各供應商官方頁面為準。
        申請好金鑰後點「套用設定」，端點與模型會自動填好，你只要貼上金鑰儲存。
        金鑰只存在你的瀏覽器，不要分享給別人。
      </p>
      {AI_PRESETS.map((preset) => (
        <details key={preset.id} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium">{preset.name}</summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 leading-relaxed">
            {preset.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-2 text-muted-foreground">{preset.quota}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={preset.keyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-xl border px-4 py-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              前往官方申請頁<NewWindowHint />
            </a>
            <button
              type="button"
              onClick={() => onPreset(preset.endpoint, preset.model, preset.name)}
              className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              套用{preset.name.split("（")[0]}設定
            </button>
          </div>
        </details>
      ))}
      <p className="text-sm text-muted-foreground">
        各家金鑰格式都可直接貼上：OpenAI/DeepSeek（sk-）、Gemini（AIza）、
        Groq（gsk_）、Grok/xAI（xai-，與 Groq 是不同公司）、OpenRouter（sk-or-）、Claude（sk-ant-），或自訂
        OpenAI 相容端點的任意格式。貼上已知格式金鑰會自動套用對應端點與模型。
      </p>
    </section>
  );
}

export default function AiDebug() {
  const { profile } = useProfile();
  const profileId = profile?.id ?? null;
  const [searchParams] = useSearchParams();
  const [endpoint, setEndpoint] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [hasKey, setHasKey] = useState(false);
  const [code, setCode] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [thinking, setThinking] = useState(false);
  const [notice, setNotice] = useState("");
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    // 舊版未綁帳號的設定無法確認屬於目前登入者（共用電腦可能是前一人
    // 的 Key），不沿用、直接清除，請重新貼上一次。
    try {
      if (localStorage.getItem(LS_AI_LEGACY)) {
        localStorage.removeItem(LS_AI_LEGACY);
        setNotice("偵測到舊版未綁帳號的 AI 設定，已清除（避免共用電腦用到別人的 Key），請重新貼上你的金鑰儲存。");
      }
    } catch { /* 儲存不可用就略過 */ }
    const cfg = loadAiConfig(profileId);
    setEndpoint(cfg.endpoint);
    setModel(cfg.model);
    setHasKey(Boolean(cfg.key));
    // 從判題/課程頁帶題目上下文進來時預填問題與程式。
    const q = searchParams.get("q");
    const c = searchParams.get("code");
    if (q) setQuestion(q);
    if (c) setCode(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  const save = () => {
    const ep = endpoint.trim();
    // 金鑰欄留空時保留已存金鑰（換供應商/端點/模型不必重貼）；
    // 有輸入則正規化（去引號/Bearer/空白），不以單一供應商格式擋人。
    const existing = loadAiConfig(profileId).key;
    const k = keyInput.trim() ? normalizeAiKey(keyInput) : existing;
    const m = model.trim() || "gpt-4o-mini";
    if (!ep || !k) {
      setNotice("請填寫 API 端點與 API Key（各家格式皆可：sk-、AIza、gsk_、xai-、sk-or-、sk-ant- 或自訂格式）。");
      return;
    }
    if (keyInput.trim() && !isAcceptableAiKey(keyInput)) {
      setNotice("API Key 看起來不完整，請確認已完整複製整把金鑰再貼上。");
      return;
    }
    try {
      const u = new URL(ep);
      if (u.protocol !== "https:" && u.hostname !== "localhost") {
        setNotice("API 端點請使用 https:// 開頭的網址，避免 Key 在傳輸中被竊聽。");
        return;
      }
    } catch {
      setNotice("API 端點格式不正確，請填完整的 https:// 網址（例如 https://api.openai.com/v1/chat/completions）。");
      return;
    }
    try {
      localStorage.setItem(aiStorageKey(profileId), JSON.stringify({ endpoint: ep, key: k, model: m }));
    } catch {
      // 無痕模式/儲存空間不足時 setItem 會拋錯：明講失敗、保留輸入供重試，
      // 不要假裝已儲存（重新整理後 Key 會消失）。
      setNotice("儲存失敗：瀏覽器拒絕本機儲存（可能是無痕模式或空間不足）。請改用一般視窗再試，輸入內容還保留著。");
      return;
    }
    setKeyInput("");
    setHasKey(true);
    setNotice("已儲存到瀏覽器（Key 只存在你的瀏覽器）。");
  };

  const clear = () => {
    try {
      localStorage.removeItem(aiStorageKey(profileId));
      localStorage.removeItem(LS_AI_LEGACY);
    } catch {
      // 本機儲存不可用時也照常更新畫面狀態。
    }
    setKeyInput("");
    setHasKey(false);
    setNotice("已清除已存 Key。");
  };

  const ask = async () => {
    if (thinking) return;
    const cfg = loadAiConfig(profileId);
    if (!cfg.key || !cfg.endpoint) {
      setAnswer("請先設定 API Key 與端點（上方欄位），再送出除錯請求。");
      return;
    }
    if (!code.trim() && !question.trim()) {
      setAnswer("請先貼上要除錯的程式碼，或寫下問題描述，再送出。");
      return;
    }
    setThinking(true);
    setAnswer("思考中…（最長等 60 秒）");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const res = await fetch(cfg.endpoint, {
        signal: controller.signal,
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + cfg.key },
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            {
              role: "system",
              content: "你是一位 FRC 機器人程式教學助教，專長 Java 與 WPILib 2026。請用繁體中文回答，指出程式的問題與修正方向，不要一次給出完整答案，先引導學員自己思考。",
            },
            { role: "user", content: "問題：" + question + "\n程式碼：\n" + code },
          ],
        }),
      });
      if (!res.ok) {
        const hint = res.status === 401 || res.status === 403
          ? "Key 可能不正確或沒有權限，請檢查 Key 後再試"
          : res.status === 404
            ? "端點或模型名稱可能不正確，請檢查後再試"
            : res.status === 429
              ? "請求太頻繁或額度用完，請稍後再試或檢查服務商額度"
              : res.status >= 500
                ? "AI 服務商暫時異常，請稍後再試"
                : "請檢查端點、模型與 Key 後再試";
        throw new Error("AI 服務回應異常（狀態碼 " + res.status + "）：" + hint + "。");
      }
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      setAnswer(data.choices?.[0]?.message?.content || "沒有收到回應，請檢查端點與 Key 是否正確。");
    } catch (err) {
      setAnswer(err instanceof DOMException && err.name === "AbortError"
        ? "請求逾時（超過 60 秒）。請檢查端點是否正確、模型是否可用，或稍後再試；程式碼與問題都還保留著。"
        : "請求失敗：" + (err instanceof Error ? err.message : "未知錯誤") + "。請檢查 API 端點、Key 與網路連線。");
    } finally {
      window.clearTimeout(timer);
      setThinking(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="AI 除錯"
        description="用你自己的 OpenAI 相容 API Key 與端點來除錯。Key 只存在你的瀏覽器 localStorage，不會上傳或存進資料庫。" />

      <section className="space-y-3 rounded-2xl border p-4">
        <label className="block text-sm font-medium">
          API 端點（OpenAI 相容）
          <input type="url" name="ai-endpoint" autoComplete="off" inputMode="url" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="例如：https://api.openai.com/v1/chat/completions" className="mt-1 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
        </label>
        <label className="block text-sm font-medium">
          API Key（只存瀏覽器）
          <span className="mt-1 flex gap-2">
            <input
              type={showKey ? "text" : "password"}
              name="ai-api-key"
              value={keyInput}
              onChange={(e) => {
                const v = e.target.value;
                setKeyInput(v);
                const detected = detectAiProvider(v);
                const preset = detected ? AI_PRESETS.find((x) => x.id === detected) : undefined;
                if (preset && endpoint !== preset.endpoint) {
                  setEndpoint(preset.endpoint);
                  setModel(preset.model);
                  setNotice(`偵測到 ${preset.name.split("（")[0]} 金鑰，已自動套用對應端點與模型，確認後按「儲存到瀏覽器」。`);
                }
              }}
              placeholder={hasKey ? "已設定（留空保留原金鑰，貼新金鑰可更換）" : "貼上你的 API Key（sk-／AIza／gsk_／xai-／sk-or-／sk-ant- 皆可）"}
              autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
              className="w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal"
            />
            <button type="button" onClick={() => setShowKey((v) => !v)} aria-pressed={showKey}
              className="min-h-11 shrink-0 rounded-lg border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {showKey ? "隱藏" : "顯示"}
            </button>
          </span>
        </label>
        <label className="block text-sm font-medium">
          模型名稱
          <input type="text" name="ai-model" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={model} onChange={(e) => setModel(e.target.value)} placeholder="例如：gpt-4o-mini" className="mt-1 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={save} className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
            儲存到瀏覽器
          </button>
          <button type="button" onClick={clear} disabled={!hasKey} className="min-h-11 rounded-xl border px-4 py-2 text-sm disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            清除已存 Key
          </button>
          <span className="text-sm text-muted-foreground">{hasKey ? "已設定 API Key（只存在你的瀏覽器）。" : "尚未設定 API Key。"}</span>
        </div>
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {!hasKey && (
          <div className="rounded-xl bg-amber-50 p-3 text-sm">
            還沒有設定 API Key：請先向你使用的 AI 服務商申請一個 OpenAI 相容的 API Key，填入上方欄位後按「儲存到瀏覽器」，就能開始除錯。沒有 Key 也能正常上課、寫程式、做測驗。
          </div>
        )}
      </section>

      <AiKeyTutorial
        onPreset={(ep, m, name) => {
          setEndpoint(ep);
          setModel(m);
          setNotice(`已套用${name}的端點與模型，貼上你的 API Key 後按「儲存到瀏覽器」。`);
        }}
      />

      <section className="space-y-3 rounded-2xl border p-4">
        <label className="block text-sm font-medium">
          要除錯的程式碼
          <CodeEditor value={code} onChange={setCode} onSubmit={() => void ask()} placeholder="貼上你的 Java 程式碼…" rows={8} label="要除錯的程式碼" className="mt-1 w-full rounded-lg border p-3 font-mono text-base md:text-sm font-normal" />
        </label>
        <label className="block text-sm font-medium">
          問題描述
          <textarea value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={submitShortcutHandler(() => void ask())} placeholder="例如：飛輪轉速一直上不去，應該怎麼檢查？" rows={3} className="mt-1 w-full rounded-lg border px-3 py-2 text-base md:text-sm font-normal" />
        </label>
        <button type="button" onClick={ask} disabled={thinking} className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          {thinking ? "思考中…（最長 60 秒）" : "送出除錯請求"}
        </button>
        <span className="ml-2 text-xs text-muted-foreground">在程式碼或問題框內 {SUBMIT_SHORTCUT_HINT}。</span>
        {answer && <div role="status" aria-live="polite" className="whitespace-pre-wrap rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-900">{answer}</div>}
      </section>
    </div>
  );
}
