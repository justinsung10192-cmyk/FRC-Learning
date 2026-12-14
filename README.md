# FRC Team 7526 官方網站＋隊務與程式教學（整併版）

官方網站與教學/隊務平台同網域（https://frc-learning.pages.dev）：
`/` 為公開官方首頁（未登入可看，單頁錨點 #about 關於我們 / #teams 組別介紹 /
#seasons 賽季歷程 / #camp 營隊與推廣 / #sponsors 贊助我們 / #join 加入我們 /
#platform 隊員平台入口）；`/account` 為登入/註冊/申請狀態；教學（/learn /ai /oj）、
隊務（/dashboard /attendance …）一律登入且核准後才能進（前端 ProtectedRoute＋
後端 API token 驗證），管理後台（/admin*）限 admin。公開頁只放公開事實
（Welcome to Team、雄中+雄女聯隊、2018 成立/rookie 2019、IG @kskgfrc_7526），
個資/內部資料不上公開頁，模擬賽/off-season 成績明確標示、非 FIRST 官方獎項。
官網驗收：`npm run build && node scripts/test-official-site.mjs`（含本機 mock 守衛實測）。

FRC 教學網站（A）× 7526s-online-home（B）整併後的單一網站。
風格與架構底子用 B（React + Vite + TypeScript + Tailwind + shadcn/ui），
後端一律 Cloudflare（Workers + D1）。
整併計畫見 `MERGE_PLAN.md`。

## 本機開發

```bash
npm install --legacy-peer-deps  # React 19 與 next-themes 0.3 的 peer 衝突，npm 需此旗標（B 原用 pnpm）
npm run dev        # http://localhost:8080，/api 代理到本機 wrangler dev :8787
npm run typecheck  # tsc --noEmit
npm run build      # vite build
```

`.env.example`：`VITE_API_BASE` 留空走 Vite proxy；部署時再設 Worker 網址。

## 帳號

Email 驗證碼註冊 + 密碼登入（PBKDF2-HMAC-SHA256，210,000 iterations 加鹽），
opaque session token（DB 只存 hash，30 天，登出撤銷），前端存 localStorage
`frc.token`，請求帶 `Authorization: Bearer`。第一個註冊的帳號自動成為初始管理者。
舊免密碼帳號登入時強制走驗證碼更新流程（資料與角色保留），完成前 API 回
403 `upgrade_required`。驗證碼 6 位數、10 分鐘、單次使用、錯 5 次失效，
寄碼間隔 60 秒、每日上限 10 次；登入失敗 5 次起鎖定遞增。
`profiles.role` 為 `admin | student`；B 的 `officer` 改用
`team_members.team_role='officer'` 表示，
`canModerate = role==='admin' || teamRole==='officer'`。
管理員授權碼（`app_settings.admin_code`）兌換保留，僅能為本人兌換。
註冊核准：新註冊驗證完成後 `approval_status=pending`，只能查申請狀態與登出，
其他 API 回 403 `pending_approval`（拒絕為 `approval_rejected`）；管理者/幹部在
帳號管理核准或拒絕，舊帳號與首位管理者預設 `approved`。新申請會推播通知
管理者/幹部並發 Discord 公告（不含 Email），核准/拒絕推播通知申請人。

寄信可插拔：Worker 設定 `RESEND_API_KEY` + `EMAIL_FROM` 兩個 secret 後
自動以 Resend 寄驗證碼（需先買網域並在 Resend 驗證網域）。
未設定時驗證碼照常產生，管理者在「帳號管理 → 待驗證帳號驗證碼」查看後轉交
（碼以 AES-GCM 加密儲存、key 由既有 secret 衍生，查看記錄存取）。
首位管理者更新：尚無已驗證管理者時，舊 admin 帳號可用管理員授權碼
在更新頁取回自己的驗證碼；有管理者完成驗證後此路徑永久停用。

## API

唯一出口是 `src/lib/api.ts`（`apiGet`／`apiPost`／`apiPut`／`apiDelete`／
`apiUpload`），一律送 `Authorization: Bearer <token>`；401 導向登入頁。
除 `/api/auth/*`、bot-secret 路徑（`/api/push/send`、`/api/bot-ingest`）
與推播公鑰外，所有 API 都需有效 token。
Worker 新端點（隊務）清單見 `MERGE_PLAN.md` §3。

## 注意

- 本機建置，不推 GitHub、不部署、不碰正式 D1。
- 全站程式碼不得出現該字樣（`.source-b` 參考目錄與既有計畫文件除外）。
- Realtime 已改為每 10 秒輪詢＋手動重新整理按鈕（白板、集思廣益）。
- GitHub 作業預覽沿用無 token 公開 API（60/hr 上限）。
- Drive 上傳需 Google OAuth secrets（Worker 端未設定時回 503），
  課程列表與 metadata 功能不受影響。
- 線上判題（OJ，/oj）：題庫與隱藏測資在 `worker/src/oj-problems.js`，
  部署 Worker 時必須連同該模組一起上傳（main_module=index.js），
  只上傳 index.js 會因 import 失敗整站 API 掛掉。判題用 Judge0 CE 免費服務。
