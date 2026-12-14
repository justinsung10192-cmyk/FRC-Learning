// AI 除錯（對照 A 的 view-ai）：使用者自備 OpenAI 相容端點／Key／模型，
// 只存瀏覽器 localStorage（key 名沿用 A 的 `frc.ai`），直接從瀏覽器 fetch 使用者自己的端點；
// Key 絕不送後端、不進資料庫。
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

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
    const cfg = loadAiConfig();
    if (!cfg.key || !cfg.endpoint) {
      setAnswer("請先設定 API Key 與端點（上方欄位），再送出除錯請求。");
      return;
    }
    setThinking(true);
    setAnswer("思考中…");
    try {
      const res = await fetch(cfg.endpoint, {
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
      if (!res.ok) throw new Error("API 回應 " + res.status);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      setAnswer(data.choices?.[0]?.message?.content || "沒有收到回應，請檢查端點與 Key 是否正確。");
    } catch (err) {
      setAnswer("請求失敗：" + (err instanceof Error ? err.message : "未知錯誤") + "。請檢查 API 端點、Key 與網路連線。");
    } finally {
      setThinking(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold">AI 除錯</h1>
        <p className="text-sm text-muted-foreground">用你自己的 OpenAI 相容 API Key 與端點來除錯。Key 只存在你的瀏覽器 localStorage，不會上傳或存進資料庫。</p>
      </div>

      <section className="space-y-3 rounded-2xl border p-4">
        <label className="block text-sm font-medium">
          API 端點（OpenAI 相容）
          <input type="url" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="例如：https://api.openai.com/v1/chat/completions" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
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
          <input type="text" value={model} onChange={(e) => setModel(e.target.value)} placeholder="例如：gpt-4o-mini" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={save} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white">
            儲存到瀏覽器
          </button>
          <button onClick={clear} className="rounded-xl border px-4 py-2 text-sm">
            清除已存 Key
          </button>
          <span className="text-sm text-muted-foreground">{hasKey ? "已設定 API Key（只存在你的瀏覽器）。" : "尚未設定 API Key。"}</span>
        </div>
        {notice && <p className="text-sm text-muted-foreground">{notice}</p>}
        {!hasKey && (
          <div className="rounded-xl bg-amber-50 p-3 text-sm">
            還沒有設定 API Key：請先向你使用的 AI 服務商申請一個 OpenAI 相容的 API Key，填入上方欄位後按「儲存到瀏覽器」，就能開始除錯。沒有 Key 也能正常上課、寫程式、做測驗。
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border p-4">
        <label className="block text-sm font-medium">
          要除錯的程式碼
          <textarea value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} placeholder="貼上你的 Java 程式碼…" rows={8} className="mt-1 w-full rounded-lg border p-3 font-mono text-sm font-normal" />
        </label>
        <label className="block text-sm font-medium">
          問題描述
          <textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="例如：飛輪轉速一直上不去，應該怎麼檢查？" rows={3} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal" />
        </label>
        <button onClick={ask} disabled={thinking} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {thinking ? "思考中…" : "送出除錯請求"}
        </button>
        {answer && <div className="whitespace-pre-wrap rounded-xl bg-slate-100 p-3 text-sm">{answer}</div>}
      </section>
    </div>
  );
}
