// Judge0 自備金鑰設定＋申請教學：判題頁（題庫/題目/課程判題）共用。
// 金鑰只存瀏覽器 localStorage；未設定走站方判題，設定後額度獨立、
// 較不排隊。教學步驟照 RapidAPI 實際畫面寫，學員照做即可完成。
import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { getJudgeKey, setJudgeKey } from "@/lib/judge-key";

export const RAPIDAPI_JUDGE0_URL = "https://rapidapi.com/judge0-official/api/judge0-ce";
export const RAPIDAPI_JUDGE0_PRICING_URL =
  "https://rapidapi.com/judge0-official/api/judge0-ce/pricing";

function JudgeKeyTutorial() {
  return (
    <details className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900">
      <summary className="min-h-11 cursor-pointer font-medium">
        還沒有金鑰？點這裡看申請教學（約 3 分鐘）
      </summary>
      <ol className="mt-2 list-decimal space-y-2 pl-5 leading-relaxed">
        <li>
          開啟官方頁面{" "}
          <a
            href={RAPIDAPI_JUDGE0_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 underline"
          >
            RapidAPI 上的 Judge0 CE
          </a>
          ，點右上角 <strong>Sign Up</strong> 註冊（可用 Google 或 GitHub 帳號登入），
          已有帳號就點 <strong>Log In</strong>。
        </li>
        <li>
          回到 Judge0 CE 頁面，點上方 <strong>Pricing</strong> 分頁，找到{" "}
          <strong>Basic</strong> 方案，點 <strong>Subscribe</strong> 訂閱。
          <span className="font-medium text-amber-700 dark:text-amber-400">
            不保證完全免費：訂閱前先確認價格顯示為 $0；若畫面要求付費或綁信用卡，先停下來問老師，不要輸入卡號。
          </span>
        </li>
        <li>
          訂閱完成後點上方 <strong>Endpoints</strong> 分頁，右側{" "}
          <strong>Header Parameters</strong> 區塊裡的{" "}
          <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">X-RapidAPI-Key</code>{" "}
          就是你的金鑰（一長串英數字），點複製圖示複製它。
        </li>
        <li>回到本頁，把金鑰貼到下方欄位，按「儲存到瀏覽器」就完成了。</li>
      </ol>
      <div className="mt-3 space-y-1 text-muted-foreground">
        <p>
          免費額度：約每天 50 次判題（以 RapidAPI 訂閱頁顯示為準，不保證完全免費，
          訂閱前確認 $0、要綁卡先停下來問老師）。
          一題有多組測資、每組測資算一次，所以一天大約可完整送出 5–6 次；
          答錯會在第一組失敗就早停、不再跑其餘測資，編譯錯誤也只判一組，
          都能省下額度。
        </p>
        <p>
          額度用完不用擔心：送出時會提示，你可以改用站方判題繼續練習，
          明天額度會重置。金鑰等同你的帳號密碼，不要貼給別人或公開在群組。
        </p>
      </div>
    </details>
  );
}

export function JudgeKeySettings() {
  const [hasKey, setHasKey] = useState(false);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setHasKey(Boolean(getJudgeKey()));
  }, []);

  const save = () => {
    const k = input.trim();
    if (!k) {
      setNotice("請先貼上你的 RapidAPI 金鑰。");
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{15,255}$/.test(k)) {
      setNotice("這串看起來不像 RapidAPI 金鑰（應為一長串英數字、沒有空白），請重新複製。");
      return;
    }
    setJudgeKey(k);
    setInput("");
    setHasKey(true);
    setNotice("已儲存。之後送出判題會用你自己的金鑰（額度獨立、較不排隊）。");
  };

  const clear = () => {
    setJudgeKey("");
    setInput("");
    setHasKey(false);
    setNotice("已清除金鑰，之後改用站方判題。");
  };

  return (
    <section
      id="judge-key-settings"
      aria-label="Judge0 自備金鑰設定"
      className="space-y-3 rounded-2xl border p-4"
    >
      <h2 className="flex items-center gap-2 font-bold">
        <KeyRound aria-hidden="true" className="h-4 w-4" />
        判題金鑰（選填，用自己的額度）
      </h2>
      <p className="text-sm text-muted-foreground">
        {hasKey
          ? "目前使用你自己的 Judge0 金鑰判題，額度獨立、較不排隊。金鑰只存在你的瀏覽器，不會存進網站伺服器。"
          : "目前使用站方判題（全班共用額度，尖峰可能排隊）。填入你自己的 Judge0 金鑰後，額度獨立、較不排隊；金鑰只存在你的瀏覽器，不會存進網站伺服器。"}
      </p>
      <JudgeKeyTutorial />
      <label className="block text-sm font-medium">
        RapidAPI Judge0 金鑰（只存瀏覽器）
        <input
          type="password"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={hasKey ? "已設定（再貼一次可更換）" : "貼上 X-RapidAPI-Key"}
          autoComplete="off"
          className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={save}
          className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          儲存到瀏覽器
        </button>
        <button
          type="button"
          onClick={clear}
          disabled={!hasKey}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          清除金鑰
        </button>
        <span className="text-sm text-muted-foreground">
          {hasKey ? "已設定自備金鑰。" : "尚未設定（用站方判題）。"}
        </span>
      </div>
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
    </section>
  );
}

/** 金鑰失效/額度用完時的提示：可改用站方判題重送，或去更換金鑰。 */
export function JudgeKeyErrorNotice({
  message,
  onFallback,
  judging,
}: {
  message: string;
  onFallback: () => void;
  judging: boolean;
}) {
  return (
    <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
      <p>{message}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onFallback}
          disabled={judging}
          className="min-h-11 rounded-xl bg-amber-600 px-4 py-2 font-medium text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          改用站方判題重送
        </button>
        <a
          href="#judge-key-settings"
          className="inline-flex min-h-11 items-center rounded-xl border px-4 py-2 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          前往更換金鑰
        </a>
      </div>
    </div>
  );
}
