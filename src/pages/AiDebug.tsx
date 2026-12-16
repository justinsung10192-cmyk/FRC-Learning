// AI 除錯（對照 A 的 view-ai）：使用者自備 OpenAI 相容端點／Key／模型，
// 只存瀏覽器 localStorage（key 名沿用 A 的 `frc.ai`），直接從瀏覽器 fetch 使用者自己的端點；
// Key 絕不送後端、不進資料庫。
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "@/components/page-header";
import { SUBMIT_SHORTCUT_HINT, submitShortcutHandler } from "@/lib/submit-shortcut";

const LS_AI = "frc.ai";

interface AiConfig {
  endpoint: string;
  key: string;
  model: string;
}

function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(LS_AI);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiConfig>;
      return { endpoint: parsed.endpoint || "", key: parsed.key || "", model: parsed.model || "gpt-4o-mini" };
    }
  } catch {
    // 讀不到就用預設。
  }
  return { endpoint: "", key: "", model: "gpt-4o-mini" };
}

export default function AiDebug() {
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

  useEffect(() => {
    const cfg = loadAiConfig();
    setEndpoint(cfg.endpoint);
    setModel(cfg.model);
    setHasKey(Boolean(cfg.key));
    // 從判題/課程頁帶題目上下文進來時預填問題與程式。
    const q = searchParams.get("q");
    const c = searchParams.get("code");
    if (q) setQuestion(q);
    if (c) setCode(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = () => {
    const ep = endpoint.trim();
    const k = keyInput.trim();
    const m = model.trim() || "gpt-4o-mini";
    if (!ep || !k) {
      setNotice("請填寫 API 端點與 API Key。");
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
    localStorage.setItem(LS_AI, JSON.stringify({ endpoint: ep, key: k, model: m }));
    setKeyInput("");
    setHasKey(true);
    setNotice("已儲存到瀏覽器（Key 只存在你的瀏覽器）。");
  };

  const clear = () => {
    localStorage.removeItem(LS_AI);
    setKeyInput("");
    setHasKey(false);
    setNotice("已清除已存 Key。");
  };

  const ask = async () => {
    if (thinking) return;
    const cfg = loadAiConfig();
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
          <input type="url" name="ai-endpoint" autoComplete="off" inputMode="url" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="例如：https://api.openai.com/v1/chat/completions" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
        </label>
        <label className="block text-sm font-medium">
          API Key（只存瀏覽器）
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder={hasKey ? "已設定（再貼一次可更換）" : "貼上你的 API Key"}
            autoComplete="off"
            className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal"
          />
        </label>
        <label className="block text-sm font-medium">
          模型名稱
          <input type="text" name="ai-model" autoComplete="off" value={model} onChange={(e) => setModel(e.target.value)} placeholder="例如：gpt-4o-mini" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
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

      <section className="space-y-3 rounded-2xl border p-4">
        <label className="block text-sm font-medium">
          要除錯的程式碼
          <textarea value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={submitShortcutHandler(() => void ask())} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="貼上你的 Java 程式碼…" rows={8} className="mt-1 w-full rounded-lg border p-3 font-mono text-sm font-normal" />
        </label>
        <label className="block text-sm font-medium">
          問題描述
          <textarea value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={submitShortcutHandler(() => void ask())} placeholder="例如：飛輪轉速一直上不去，應該怎麼檢查？" rows={3} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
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
