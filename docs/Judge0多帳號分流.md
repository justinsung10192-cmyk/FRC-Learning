# Judge0 多帳號分流設定

線上判題（`/oj` 與程式主線階段一）經後端分流層
`worker/src/judge0-pool.js` 送出。未設定任何金鑰時，行為與以前相同：
單一公開端點 `https://ce.judge0.com`、無金鑰。設定多組金鑰後，
每一組測資輪流分派到各組帳號，並以保守速率與排隊平滑尖峰。

> 先講清楚：分流降低單一帳號被限流的機率，但**不保證不被封**。
> 只能用自己合法持有（或隊員同意提供）、且供應商條款允許這樣使用的帳號；
> 若條款禁止以多帳號取得額度，就不要這樣用。請求標頭誠實標示本站
> （`User-Agent: frc-learning-oj/1.0`），不偽造身分、不繞過驗證。
> 長期大量使用仍建議自架 Judge0（見 `server/README.md`）或買正式方案。

## 使用者自備金鑰（優先，2026-12-16）

學員可在判題頁（`/oj` 題庫/題目、課程判題區）填自己的 RapidAPI
Judge0 金鑰：只存瀏覽器 localStorage，送出時經 `X-Judge0-Key` header
傳給 Worker 代打（保護隱藏測資），伺服器不儲存、不寫 log、不回顯。
有自備金鑰時用學員自己的額度判（回應 `judgeSource: "own-key"`）；
未填走下方站方分流池/公開端點。金鑰失效回 `judge_key_invalid`、
額度用完回 `judge_key_quota`，介面提供「改用站方判題重送」與
更換金鑰入口；申請教學（RapidAPI 免費 Basic 方案步驟）內建在
判題頁填寫處。AI 除錯頁（`/ai`）另有 Groq/Gemini/OpenRouter
免費金鑰申請教學與一鍵套用端點/模型。

## 額度怎麼算（很重要）

Judge0 以「submission」計額度，**一組測資就是一次 submission**。
一題通常 8 組測資，學員送出一次最多吃 8 次額度。判題採答錯早停：
第一組非 AC（WA/RE/TLE/CE）即停、不跑其餘測資，Judge0 內部錯誤
也只送到該組為止，答錯時大幅省額度；只有全對才跑完全部測資。
全班 30 人各送一次全對約 240 次 submission。免費額度若為每日
50 次，一組帳號只夠約 5–6 次完整送出；4 組也只有約 200 次/日，
不夠全班整天練習。
規劃組數前先用這個算法估，不要以為一組帳號能撐全班。

## 申請金鑰

任選一種來源，每組帳號各拿一把金鑰：

1. **RapidAPI Judge0 CE**：註冊 RapidAPI → 訂閱 Judge0 CE 方案
   （注意方案價格與每日額度以訂閱頁當下顯示為準，免費方案不一定存在）
   → 複製 `X-RapidAPI-Key`。端點固定
   `https://judge0-ce.p.rapidapi.com`，只填金鑰字串即可。
2. **Judge0 Cloud（judge0.com）**：依其方案取得金鑰後，用物件格式
   指定 `baseUrl` 與金鑰。
3. **自架 Judge0**：物件格式指定自架 HTTPS 網址與 `authToken`
   （值 = `judge0.conf` 的 `AUTHN_TOKEN`），走 `X-Auth-Token` 標頭。
   自架組可以與雲端組混在同一個池裡分流。
4. **公開端點**：物件只給 `baseUrl: "https://ce.judge0.com"` 不給金鑰，
   可當其中一組，但它無額度保證，建議 `weight` 給低一點或只當備援。

## 填入金鑰（Worker secrets）

金鑰只放 Cloudflare Worker secrets，**不要寫進程式碼、Git 或聊天訊息**。

Cloudflare 後台 → Workers → `frc-learning-api` → Settings →
Variables and Secrets → 新增 secret `JUDGE0_KEYS`，值為 JSON 陣列：

```json
[
  { "label": "rapid-1", "apiKey": "第一組金鑰", "dailyLimit": 40 },
  { "label": "rapid-2", "apiKey": "第二組金鑰", "dailyLimit": 40 },
  { "label": "rapid-3", "apiKey": "第三組金鑰", "dailyLimit": 40 },
  { "label": "self-host", "baseUrl": "https://judge.example.com", "authToken": "自架 token" }
]
```

只用 RapidAPI 時也可以簡寫成字串陣列：`["金鑰1", "金鑰2", "金鑰3"]`。
或用編號格式：`JUDGE0_KEY_1`、`JUDGE0_KEY_2`…（可配
`JUDGE0_LABEL_n`、`JUDGE0_BASE_URL_n`、`JUDGE0_HOST_n`）。
最多 10 組；同一把金鑰重複填入只算一組。

每組可選欄位：`label`（健康狀態顯示名，勿填帳號 email）、
`baseUrl`、`host`（RapidAPI host，通常不用填）、`authHeader`
（`x-rapidapi-key`／`x-auth-token`／`authorization`）、
`languageId`（預設 91 = Java 17）、`perMinute`、`maxConcurrent`、
`minIntervalMs`、`dailyLimit`、`weight`（1–5，額度大的組給大一點，
輪流時出現較多次）。

`dailyLimit` 是本站自設的每日軟上限（UTC 日期、近似計數），
建議設為方案每日額度的八成（例如免費 50 次/日設 40），
留緩衝給重試與其他用途；到達後該組當日不再被派工。

存好 secret 後重新部署 Worker（或等新版本生效）即啟用，
不需改前端。移除 `JUDGE0_KEYS` 就回到公開端點單組模式。

## 分派與限速策略（預設值）

| 參數 | 預設 | 說明 |
|---|---|---|
| 分派 | 輪流（依 `weight`） | 每組測資換下一組，冷卻/滿載的組自動跳過 |
| 每組速率 | 48 次/分鐘（令牌桶，突發 4） | `JUDGE0_PER_MINUTE` 可調 |
| 每組送出間隔 | ≥750ms + 0–250ms 隨機抖動 | 避免整齊爆量 |
| 每組併發 | 2 | `JUDGE0_MAX_CONCURRENT_PER_ENDPOINT` |
| 全域併發 | 8 | `JUDGE0_GLOBAL_MAX_CONCURRENT` |
| 全域送出間隔 | ≥100ms + 0–150ms 抖動 | 尖峰平滑 |
| 排隊 | 最多等 64 個測資、最久等 30 秒 | 超過回 503「判題排隊較多，請等約 N 秒再送出」 |
| 重試 | 最多 3 次、只換沒試過的組 | 同一組不重打 |
| 學員端限制 | 10 秒送一次、每日 100 次 | 維持不變 |

失敗冷卻（該組暫時不再派工，換其他組）：

- 429 一般限流：至少冷卻 60 秒（有 `Retry-After` 則照它）。
- 429 每日額度用完：冷卻 2 小時。
- 401/403 金鑰失效、404 端點錯誤：冷卻 30 分鐘。
- 5xx／網路／逾時：15 秒起指數退避，上限 5 分鐘。
- Judge0 內部錯誤（status 13/14）：冷卻 10 秒並換組。

全組都在冷卻或排隊太久時，學員看到友善的排隊訊息（503
`judge_busy`，附建議等待秒數），不寫送出紀錄、不計每日次數，
後端不會硬打上游。

注意：冷卻與計數存在 Worker isolate 記憶體，多實例時各算各的
（健康狀態標 `scope: "isolate"`），所以預設速率刻意保守留餘裕。

## 建議組數

- 平常練習（同時送出 ≤5 人）：2–3 組即可。
- 上課全班同時送（約 30 人）：至少 4 組，且每組方案額度要夠；
  免費額度組再多也撐不了整天，認真上課建議自架一組當主力
  （`weight` 給 3–5）＋雲端組分流備援。
- 速率不要調高：被限流通常是額度問題，提高速率只會更快撞牆。

## 看健康狀態

幹部/管理員登入後呼叫（不回金鑰）：

```text
GET https://frc-learning-api.justinsung1019-2.workers.dev/api/oj/judge-health
Authorization: Bearer <登入 token>
```

回傳模式（`public`／`single-key`／`multi`）、佇列長度，以及每組的
`status`（healthy／degraded／cooling／daily-exhausted）、成功/失敗/
被限流次數、冷卻剩餘時間、每日已用近似值。教學管理的
`/api/oj/admin-summary` 回應也附同一份 `judge` 健康狀態。
`configErrors` 非空表示 `JUDGE0_KEYS` 有格式問題（例如 JSON 壞掉時
會退回公開端點），請檢查 secret 內容。

## 疑難排解

- 學員常看到排隊訊息：看健康狀態哪組在冷卻；多半是額度用完，
  加組、提高方案或自架，不要調高速率硬撐。
- 某組一直 `auth` 錯誤：金鑰填錯或方案未訂閱，修正 secret 後重新部署。
- 全部組都正常但判題慢：全班尖峰排隊屬預期行為；可適度提高
  `JUDGE0_GLOBAL_MAX_CONCURRENT`，但每組速率維持保守。
