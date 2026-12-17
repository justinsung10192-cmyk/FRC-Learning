# FRC Team 7526 官方網站＋隊務與教學平台（整併版）

官方網站與教學/隊務平台同網域（https://frc-learning.pages.dev）：
`/` 為公開官方首頁（未登入可看，單頁錨點 #about 關於我們 / #teams 組別介紹 /
#seasons 賽季歷程 / #sponsors 贊助我們 / #join 加入我們 /
#platform 隊員平台入口；官網不設營隊區塊）；`/game` 為公開、免登入的
2026 REBUILT 機器人遊戲獨立介面；`/legal` 為法律文件頁，進入網站時
會彈窗顯示、按同意關閉；`/account` 為登入/註冊（`/login`、`/register`
轉址至此）。教學（/learn 六主線、/ai AI 除錯）、隊務
（/dashboard /attendance …）一律登入且帳號啟用後才能進（前端
ProtectedRoute＋後端 API token 驗證）。管理後台分層：`/admin`
（帳號管理）限 admin；`/admin/teaching`、`/admin/tracks`、
`/admin/site-content`、`/admin/course-content`、
`/admin/public-profiles` 幹部（officer）亦可進，個別分頁（如賽季、
帳號、環境設定、操作審計、資料匯出）再限管理員，後端同步驗證。
舊 `/oj`、`/oj/:problemId` 已移除，一律轉址 `/learn`（歷史紀錄保留）。
公開頁只放公開事實（Welcome to Team、雄中+雄女聯隊、2018 成立/
rookie 2019、IG @kskgfrc_7526），個資/內部資料不上公開頁，
模擬賽/off-season 成績明確標示、非 FIRST 官方獎項。
官網驗收：`npm run build && node scripts/test-official-site.mjs`（含本機 mock 守衛實測）。

FRC 教學網站（A）× 7526s-online-home（B）整併後的單一網站。
風格與架構底子用 B（React + Vite + TypeScript + Tailwind + shadcn/ui），
後端一律 Cloudflare（Workers + D1）；校內 Windows 伺服器
（檔案儲存/寄信/判題/行為模擬）網站端整合已部署（2026-12-17），
預設關閉、伺服器上線自動啟用、離線自動降級，見「注意」一節。
整併計畫見 `MERGE_PLAN.md`（歷史文件，內容為整併當時狀態，
與現況不符時以本 README、`docs/` 與程式碼為準）。

## 教學現況（2026-12-17）

- 六主線同層級：程式、Fusion 繪圖、加工（僅原理，不含機具操作）、
  配電與氣動、比賽實務、公關行政，入口在 `/learn` 與各主線頁
  （/learn/fusion、/learn/machining、/learn/electrical、
  /learn/competition、/learn/outreach）。
- 程式主線（2026 版，WPILib 2026、2020 Infinite Recharge 主題）：
  6 階段 24 堂，intake、indexer、shooter（固定砲塔基礎、旋轉砲塔
  進階）、router 控制盤轉盤、climber 吊掛、Limelight 視覺辨識皆由
  學員實作；課程內判題與行為驗收（容差內行為正確即通過），只有
  答對才寫入通過紀錄，後段可積木式匯出（勾選各部件通過版本組裝
  完整 WPILib 專案下載，含 CAN 衝突檢查）。
- 選擇題題庫共 570 題：每次抽 5 題、答對 4 題通過；安全必過課
  抽 6 題須全對；答錯不公布答案，重試換新題。
- 2026/2027 雙版本：課程內容與引擎設定存 D1，幹部在
  `/admin/course-content` 以草稿/預覽/發布/回復管理，AI 助理只產
  草稿建議、人工核准；2027 為 alpha 標示版，幹部切換啟用版本，
  學員只看到啟用的一種（目前 2026），切換不重置進度、課程 ID 不變。
- 官網 CMS 在 `/admin/site-content`：區塊樹＋即時預覽、33 個細分區、
  取消編輯、刪除至「可用資源區」可再加回；AI 助理只產草稿，
  人工發布。AI 金鑰各幹部自備（AI 除錯支援 Groq、Grok/xAI 等，
  金鑰存瀏覽器綁帳號）。
- 使用者導覽見 `docs/網站導覽說明.md`，雙版本架構見
  `docs/課程雙版本架構.md`，權限見 `docs/權限矩陣.md`。

## 本機開發

```bash
npm install --legacy-peer-deps  # React 19 與 next-themes 0.3 的 peer 衝突，npm 需此旗標（B 原用 pnpm）
npm run dev        # http://localhost:8080，/api 代理到本機 wrangler dev :8787
npm run typecheck  # tsc --noEmit
npm run build      # tsc --noEmit -p tsconfig.app.json && vite build
```

`.env.example`：`VITE_API_BASE` 留空走 Vite proxy；部署時再設 Worker 網址。

## 帳號

加入金鑰註冊 + 密碼登入（PBKDF2-HMAC-SHA256，100,000 iterations
加鹽——Cloudflare Workers 上限即 100k，超過會拋錯），opaque session
token（DB 只存 hash，30 天，登出撤銷），前端存 localStorage
`frc.token`，請求帶 `Authorization: Bearer`。第一個註冊的帳號免金鑰
自動成為初始管理者；其餘新註冊須輸入正確團隊加入金鑰，建帳號即
直接核准啟用（取代舊的手動核准流程）。既有待啟用
（pending/rejected）帳號以原密碼＋加入金鑰重新註冊即可啟用；
未啟用帳號存取其他 API 回 403。加入金鑰由管理者在後台查看/更換，
錯誤嘗試有限流鎖定（金鑰值不寫入文件或程式碼）。
`profiles.role` 為 `admin | student`；B 的 `officer` 改用
`team_members.team_role='officer'` 表示，
`canModerate = role==='admin' || teamRole==='officer'`。
管理員授權碼（`app_settings.admin_code`）兌換保留，僅能為本人兌換。
登入失敗 5 次起鎖定遞增。

Email 驗證碼目前預設停用：註冊不需驗證碼，忘記密碼由管理者重設。
程式碼保留驗證碼路徑（6 位數、10 分鐘、單次使用、錯 5 次失效，
寄碼間隔 60 秒、每日上限 10 次，含舊帳號更新與重設密碼用途），
僅在寄信設定完成時啟用——校內伺服器寄信在線（自動啟用，見「注意」）、
或設定外部寄信 API（Brevo/Resend 的 `*_API_KEY` + `EMAIL_FROM`
secret）、或 `EMAIL_CODE_ENABLED="true"` 時；停用時相關 API 回
403 `code_disabled`。啟用後管理者仍可在「帳號管理 →
待驗證帳號驗證碼」查看待驗證碼作為備援（碼以 AES-GCM 加密儲存、
key 由既有 secret 衍生，查看記錄存取）。

## API

唯一出口是 `src/lib/api.ts`（`apiGet`／`apiPost`／`apiPut`／
`apiDelete`），一律送 `Authorization: Bearer <token>`；401 導向登入頁。
除 `/api/auth/*`、公開端點（`/api/public/site-content`、
`/api/public/members`）、bot-secret 路徑（`/api/push/send`、
`/api/bot-ingest`）、推播公鑰與校內伺服器佇列路徑外，所有 API
都需有效 token 且帳號已啟用。

## 隊務補齊（2026-12-14，migration 0011）

- 站內公告（/announcements）：幹部/管理員發佈、置頂、下架（永久刪除限
  管理員），學員可讀已發佈公告，未登入不可讀。發佈時可勾選同步 Discord
  公告頻道與 Web Push；不勾選只進成員訊息匣。Discord 頻道新訊息會推播
  並進訊息匣，但不自動變成站內公告。
- 站內通知中心（/notifications）：簽核提交/結果、作業批改/回饋、作業
  截止提醒、公告、推播、Discord 公告、角色/安全變更同步進訊息匣，
  未讀數顯示於頂欄鈴鐺與側欄；只能讀自己的通知。
- 個人資料與密碼（/account）：改姓名、學號、頭像；自助改密碼需驗舊
  密碼，改後其他裝置 session 失效。Email 不可自改。
- 操作審計（教學管理 → 操作審計，僅管理員）：刪帳號、改角色、加入金鑰
  查看/變更、簽核、公告、推播、匯出等關鍵操作留紀錄（保留 2 年），
  不記錄密碼、金鑰或密鑰內容。
- 資料匯出（教學管理 → 資料匯出，僅管理員）：JSON 全量或 CSV 單表；
  不含密碼 hash/salt、session、驗證碼、推播金鑰、加入金鑰與授權碼。
- 集會紀錄範本：新增/編輯集會時可一鍵帶入例會/設計檢討/賽後檢討骨架。
- 權限總覽見 `docs/權限矩陣.md`（與後台分頁共用
  `src/lib/permission-matrix.ts`）。

## 注意

- 正式站部署在 Cloudflare Pages + Worker + D1；部署 Worker 時保留
  既有 bindings/secrets/cron，部署後做線上驗證。架構改動不得影響
  既有學員資料：資料庫只新增表/欄位、課程 ID 不變，搬移前備份、
  搬移後核對筆數。
- 校內 Windows 伺服器（2026-12-17 網站端整合已部署）：安裝包由
  校內電腦安裝後，以 HMAC 簽章主動 heartbeat/long-poll 領工作
  （檔案儲存、Gmail SMTP 寄信、判題、行為模擬），檔案經
  cloudflared tunnel 直連。預設關閉（未設定 `SCHOOL_SERVER_SECRET`
  時全部功能維持現況）；伺服器上線（90 秒內有 heartbeat）自動
  啟用，離線自動降級：判題退回免費 Judge0、模擬退回瀏覽器、
  驗證碼自動關閉、上傳明確顯示不可用。Google Drive 上傳路徑已
  移除、既有 Drive 檔案 0 個（程式仍保留舊 `drive_file_id` 欄位
  名與舊連結 fallback，未清欄位以免動資料）。真機安裝、真登入
  流程與伺服器實際上線狀態未實機驗證。
- 全站程式碼不得出現該字樣（`.source-b` 參考目錄與既有計畫文件除外）。
- Realtime 已改為每 10 秒輪詢＋手動重新整理按鈕（白板、集思廣益）。
- GitHub 作業預覽沿用無 token 公開 API（60/hr 上限）。
- 課程內判題：題庫與隱藏測資在 Worker 模組（`worker/src/` 下的
  lesson/robot/oj 題庫與 `judge0-pool.js` 等），部署 Worker 時必須
  連同所有 import 模組一起上傳（main_module=index.js），只上傳
  index.js 會因 import 失敗整站 API 掛掉。判題走 Judge0 分流層：
  未設定金鑰時用公開端點 ce.judge0.com；設定 Worker secret
  `JUDGE0_KEYS`（JSON 陣列）或 `JUDGE0_KEY_1..N` 後多帳號輪流
  分派、保守限速、失敗冷卻換組、全域排隊（免費額度，不購買）。
  設定方式見 `docs/Judge0多帳號分流.md`；幹部可看
  `GET /api/oj/judge-health` 健康狀態（不含金鑰；此為後端 API
  路徑，與已移除的 `/oj` 前端頁面不同）。
