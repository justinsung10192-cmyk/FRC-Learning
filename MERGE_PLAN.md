# 整併計畫：FRC 教學網站 × 7526s-online-home → 一個網站

使用者已定方向：風格與架構底子用 7526home（React + Vite + TS + Tailwind + shadcn/ui）；後端一律 Cloudflare（Workers + D1），**絕對不用 Supabase**；網域用 https://frc-learning.pages.dev；帳號沿用教學網站的免密碼帳號（姓名+Email，第一個帳號是管理者）。

來源：
- A 教學網站：`~/workspace/frc-learning/`（盤點見 `.notes-a-inventory.md`）
- B 7526home：`~/workspace/frc-7526-merged/.source-b/`（唯讀參考，盤點見 `SOURCE-B-INVENTORY.md`；HEAD `1a3524c6`；119 檔、920K、約 12,393 行）
- 整併成果目錄：`~/workspace/frc-7526-merged/`（本機建置，不推 GitHub、不部署、不碰正式 D1）

---

## 1. 路由清單（React Router，全部功能頁皆需登入；帳號頁公開）

| 路由 | 頁面 | 來源 |
|---|---|---|
| `/account`（`/login`、`/register` 導向此頁） | 帳號：姓名+Email 建立／登入，免密碼 | A（B 的 Login/Register/ForgotPassword/ResetPassword 全部移除，沒有密碼就沒有忘記密碼） |
| `/` | 首頁儀表板：快捷入口（簽到、課程、集會、集思廣益、作業、白板、學習）、統計卡片、近期集會 | B Index（修掉「我的」卻查全站的 bug，改查本人計數） |
| `/learn` | 課程總覽：5 階段、20 堂課、個人完成率 | A |
| `/learn/:lessonId` | 單課：教學內容、細節區塊、逐行範例說明、動手寫程式＋檢查、實作題、模擬、測驗、標記完成 | A |
| `/learn/assignments` | 課程作業：管理者出題（對應課程）、學員繳交、批改 | A（作業本體；B 的隊伍作業是另一套，見下） |
| `/ai` | AI 除錯：使用者自備 OpenAI 相容 endpoint/key/model，只存 localStorage | A |
| `/attendance` | 簽到：簽到／簽退、代簽、flag、統計 | B |
| `/courses` | 課程檔案：列表、上傳（經 Worker 轉 Google Drive）、刪除 | B（上傳需 Google OAuth secrets，見 §6） |
| `/meetings` | 集會：列表、新增／編輯／刪除、會議紀錄 markdown、action items | B |
| `/whiteboards` | 白板：列表、協作便利貼（scene_data JSON）、公開／私人 | B（Realtime 改輪詢，見 §6） |
| `/brainstorming` | 集思廣益：提案、投票 toggle、留言、討論串、狀態管理 | B（Realtime 改輪詢） |
| `/assignments` | 隊伍作業：出題（GitHub／圖片／文字繳交選項）、繳交、幹部回饋 | B（與課程作業分開，避免兩套作業打架） |
| `/admin` | 帳號管理：使用者列表＋計數、角色指派、停用／刪除帳號、授權碼升管理者 | B AdminAccounts（改接 Worker；ban 對應「停用」） |
| `/admin/teaching` | 教學管理：全班進度總覽、出作業、批改、環境設定 | A admin |

角色：`profiles.role` 維持 `admin | student`（A 的 D1 CHECK 約束不可改）；B 的 `officer` 用新表 `team_members.team_role='officer'` 表示。`canModerate = role==='admin' || team_role==='officer'`。`member` 不用另外存（預設即隊員）。

## 2. D1 資料表

`migrations/0001_init.sql` = 原樣複製 A 的 6 張表＋種子設定（不動）。
`migrations/0002_team.sql` = 只新增表（遵守「只能擴充新表」），如下：

| 新表 | 欄位（對照 B 的表） |
|---|---|
| `team_members` | profile_id PK FK profiles(id), student_id TEXT, avatar_url TEXT, team_role TEXT CHECK ('officer'), updated_at |
| `account_status` | profile_id PK FK profiles(id), disabled INTEGER 0/1, updated_at |
| `attendance_logs` | id PK, profile_id FK, check_in_at, check_out_at NULL, duration_minutes NULL, note TEXT '', is_flagged 0/1, created_at（B 的 related_id 前端從未用，不建） |
| `meetings` | id PK, title, meeting_date, category, attendees TEXT（JSON 陣列）, content_markdown TEXT '', action_items TEXT（JSON）, created_by FK, created_at |
| `whiteboards` | id PK, title, board_type, event_tag, owner_id FK, scene_data TEXT（JSON）, is_public_view 0/1, created_at, updated_at（B 無 created_at，新增無害） |
| `ideas` | id PK, title, status TEXT DEFAULT 'open', tags TEXT（JSON）, blocks TEXT（JSON）, author_id FK, upvotes_count INTEGER DEFAULT 0, created_at |
| `idea_votes` | idea_id, profile_id，PK (idea_id, profile_id) |
| `idea_comments` | id PK, idea_id FK, profile_id FK, content, created_at |
| `discussion_threads` | id PK, title, content, author_id FK, author_name, created_at |
| `discussion_comments` | id PK, thread_id FK, profile_id FK, author_name, content, created_at |
| `courses` | id PK, title, description, category, drive_file_id, file_name, file_type, file_size, duration_minutes NULL, created_by FK, created_at |
| `team_assignments` | id PK, title, description, due_date, allow_github 0/1, allow_image 0/1, allow_text 0/1, created_by FK, created_at（B 的 assignments；A 的 assignments 表保留給課程作業，不 ALTER、不合併） |
| `team_submissions` | id PK, assignment_id FK team_assignments, profile_id FK, github_url, github_branch, github_meta TEXT（JSON）, drive_images TEXT（JSON）, text_content, officer_feedback, submitted_at |
| `push_subscriptions` | profile_id, endpoint，PK (profile_id, endpoint), p256dh, auth, created_at |
| `app_settings` | key PK, value TEXT, updated_at（放 github_repo、admin_code 等合併版設定；A 的 settings 表只留原本 5 項教學設定） |

索引：attendance(profile_id)、meetings(meeting_date)、ideas(author_id)、idea_votes(idea_id)、whiteboards(owner_id)、team_submissions(assignment_id)、courses(created_at)。

## 3. Worker 新增端點（接在 A 的 worker 後面，同一支 `worker/src/index.js`，同一套驗證與錯誤格式）

沿用 A 的慣例：`X-Profile-Id` 表頭識別呼叫者（可被偽造，僅供小班內部使用）；管理者操作檢查 `profiles.role='admin'`；幹部操作檢查 admin 或 `team_members.team_role='officer'`；全部寫入端點驗證型別／長度；不存在的 id 回 404；錯誤為通用中文訊息。

- 帳號延伸：GET `/api/team/members`（列表，附 team_role／student_id／disabled）；POST `/api/team/members/:id/role`（admin：設／取消 officer）；POST `/api/team/members/:id/student-id`（本人或 admin：設學號／頭像）；POST `/api/profiles/:id/disable`（admin：停用／啟用，寫 account_status；停用者登入時前端拒絕）；DELETE `/api/profiles/:id`（admin：刪帳號；拒刪最後一位管理者；不刪其歷史資料列，只刪 profiles 列）；POST `/api/admin/redeem`（{profileId, code}：對上 app_settings.admin_code 則升為 admin；code 由管理者在 /admin 設定）
- 簽到：GET `/api/attendance`（?profileId 可選）；POST `/api/attendance`（簽到 {profileId, note?}；同一人未簽退前不可重複簽到）；POST `/api/attendance/:id/checkout`（簽退，算 duration_minutes）；POST `/api/attendance/:id/flag`（幹部：標記／取消標記）
- 集會：GET `/api/meetings`；POST `/api/meetings`；PUT `/api/meetings/:id`；DELETE `/api/meetings/:id`（建立者或幹部）
- 白板：GET `/api/whiteboards`（只回自己的＋公開的）；POST `/api/whiteboards`；PUT `/api/whiteboards/:id`（scene_data 全量更新）；DELETE `/api/whiteboards/:id`（擁有者或幹部）
- 集思廣益：GET `/api/ideas`（附每案投票數與本人是否投過）；POST `/api/ideas`；POST `/api/ideas/:id/vote`（toggle）；POST `/api/ideas/:id/comments`；GET `/api/ideas/:id/comments`；POST `/api/ideas/:id/status`（幹部）；GET `/api/discussions`；POST `/api/discussions`；GET `/api/discussions/:id/comments`；POST `/api/discussions/:id/comments`
- 課程檔案：GET `/api/courses`；POST `/api/courses`（metadata；drive_file_id 可空）；DELETE `/api/courses/:id`（admin／officer）；POST `/api/drive/upload`（multipart，見 §6）；DELETE `/api/drive/:fileId`（admin／officer）
- 隊伍作業：GET `/api/team/assignments`；POST `/api/team/assignments`（幹部）；GET `/api/team/submissions?assignmentId=`；POST `/api/team/submissions`；POST `/api/team/submissions/:id/feedback`（幹部：officer_feedback）
- 推播：GET `/api/push/public-key`（不需驗證）；POST `/api/push/subscriptions`（upsert）；DELETE `/api/push/subscriptions`；POST `/api/push/send`（admin 或 x-bot-secret；WebCrypto VAPID，見 §6）
- 機器人：POST `/api/bot-ingest`（x-bot-secret；收音檔 multipart → Drive 上傳 → courses insert；見 §6）
- 設定：GET `/api/app-settings`；POST `/api/app-settings`（admin；只允許 github_repo、admin_code 兩個 key）

CORS：沿用 A 的允許清單（frc-learning.pages.dev 及其預覽子網域）；本機開發用 Vite proxy `/api` → `http://localhost:8787`（wrangler dev），不靠放寬 CORS。

## 4. Supabase → Cloudflare 對照表

| B 用的 Supabase 功能 | 整併後做法 |
|---|---|
| `@supabase/supabase-js` client（URL＋publishable key 寫死在 `src/integrations/supabase/client.ts`） | 整個目錄刪除；改用 `src/lib/api.ts`（fetch＋`X-Profile-Id`）呼叫 Worker；該檔案（含 URL/key）絕對不要複製進整併版 |
| Supabase Auth（Email+密碼、signUp/signIn/reset/updateUser、onAuthStateChange、getSession） | 刪除；改用 A 的免密碼帳號（姓名+Email，localStorage 存 session；`src/context/ProfileContext.tsx` 取代 AuthContext） |
| `profiles` 表（trigger 從 signUp 建，trigger 不在 repo） | A 的 `profiles` 表＋POST /api/profiles（第一筆 admin）；B 的 student_id／avatar_url／officer 放新表 `team_members` |
| 12 張資料表查詢（`supabase.from(...)`） | 全部改走 Worker 新端點（§3）；D1 新表見 §2 |
| Realtime `postgres_changes`（Brainstorming 5 表、Whiteboards 1 表） | 輪詢：每 10 秒重抓＋手動重新整理按鈕；Durable Objects 即時方案列為未來選項，不做 |
| Storage | B 完全沒用，無需取代 |
| Edge Function `admin-users` | Worker 端點：GET /api/team/members（列表＋計數）、DELETE /api/profiles/:id、POST /api/profiles/:id/disable（ban→停用）、角色指派沿用 A 的 role 端點 |
| Edge Function `drive-file` | Worker POST /api/drive/upload、DELETE /api/drive/:fileId（Drive 上傳需 Google OAuth secrets，見 §6） |
| Edge Function `bot-ingest` | Worker POST /api/bot-ingest（x-bot-secret；見 §6） |
| Edge Function `push` | Worker：GET /api/push/public-key、POST /api/push/send（WebCrypto VAPID；見 §6） |
| RPC `get_github_repo`／`set_github_repo` | `app_settings.github_repo`＋GET/POST /api/app-settings |
| RPC `redeem_admin_code` | POST /api/admin/redeem（對 app_settings.admin_code） |
| Vercel 部署（`vercel.json` SPA rewrite） | 刪除；改 Cloudflare Pages（`vite build` → dist；本機不部署） |
| pnpm | 本機用 npm（環境無 pnpm）；依賴版本照 B 的 package.json |

## 5. 前端移植分工

- 骨架（scaffold）：複製 `.source-b` 的 `src/components/ui/`（49 個 shadcn 元件）、`src/lib/utils.ts`、`tailwind.config.ts`、`postcss.config.js`、`index.html`、`src/main.tsx`、`src/index.css`（注意：B 的 `components.json` css 指向不存在的 `src/index.css`，以實際的 `src/globals.css` 為準）、`vite.config.ts`（加 `/api` proxy → 8787）、`tsconfig*.json`、`.nvmrc`。刪 `vercel.json`、`src/integrations/`、`pnpm-lock.yaml`。
- 風格：shadcn 預設主題（baseColor slate、primary `hsl(221 100% 70%)`、radius 0.5rem、class 暗色模式＋next-themes、lucide 圖示、卡片 `rounded-2xl`）。
- 隊務頁：移植 B 的 `src/pages/`（Attendance、Courses、Meetings、Whiteboards、Brainstorming、Assignments、AdminAccounts、Index）、`src/components/layout/`（AppLayout／AppHeader，導覽加入「學習」）、`src/components/ProtectedRoute.tsx`（改查 ProfileContext）、`src/lib/types.ts`（改為 D1／Worker 回傳形狀）。
- 教學頁（新增）：`src/pages/learn/LearnIndex.tsx`、`/LessonPage.tsx`、`LearnAssignments.tsx`、`AiDebug.tsx`；資料 `src/data/curriculum.ts`（A 的 curriculum.js 轉 TS，內容一字不動；型別寬鬆宣告）；模擬 `src/lib/simulations.ts`（A 的 simulations.js 轉 TS，`createSimulation` 等函式原樣，React 以 ref 掛 canvas）；檢查邏輯 `src/lib/teaching.ts`（stripJavaComments＋regex 檢查、測驗計分）。
- API 層：`src/lib/api.ts` 唯一出口：`apiGet`／`apiPost`／`apiPut`／`apiDelete`，base 取 `import.meta.env.VITE_API_BASE`（未設時預設 `https://frc-learning-api.justinsung1019-2.workers.dev`；本機開發走 vite proxy，相對路徑）。
- 帳號層：`src/context/ProfileContext.tsx`（目前帳號、登入／登出、isAdmin、canModerate、是否停用）；localStorage key 沿用 A 的習慣（`frc.profile`，與 A 的 key 命名一致，見 app.js `LS` 定義）。

## 6. 刻意不做／有阻擋的部分

- **Discord 機器人本體不改**：`discord-bot/` 留在 B 的 repo，不搬進整併版。機器人只呼叫兩個 HTTP 端點（bot-ingest、push），整併後把它的 `SUPABASE_URL` 環境變數改指 Worker 網址即可繼續用；`BOT_SECRET` 沿用。沒有 Supabase 時機器人仍可登入 Discord、錄音混音，只有上傳與推播會失敗（它本身有 try/catch）。
- **Google Drive 上傳需憑證**：B 用 OAuth refresh token（非 service account）換 access token 上傳，所需 secrets（GOOGLE_CLIENT_ID／GOOGLE_CLIENT_SECRET／GOOGLE_REFRESH_TOKEN／GOOGLE_DRIVE_FOLDER_ID）都不在 repo，也沒有提供。Worker 端會實作上傳端點（無 secrets 時回 503 明確訊息），但本機無法實測真正上傳；正式上線前須由使用者提供這組 secrets。課程檔案列表與 metadata 功能不受影響。
- **Web Push 發送需 VAPID 私鑰**：訂閱儲存與 public key 端點會實作；發送端用 WebCrypto 簽 VAPID JWT＋fetch 送出（不用 web-push 套件，因為它依賴 Node http，不適用 Workers）。VAPID_PUBLIC_KEY／VAPID_PRIVATE_KEY／VAPID_SUBJECT 須在部署時以 Worker secrets 設定；本機只驗儲存與 key 端點。
- **Realtime 改輪詢**：見 §4。
- **B 的 GitHub 作業預覽**：沿用無 token 公開 API（60/hr 上限），不改；正式使用量大時再加 token。
- **B 的 Index 統計 bug**：修掉（改查本人計數）。
- **不動正式環境**：不推 GitHub、不部署 Cloudflare、不碰正式 D1、不動 A 正式網站；本機測試用 SQLite／本機 D1 模擬＋wrangler dev --local。

## 7. 驗證清單

- `npm run build`（tsc＋vite build）通過
- `node scripts/validate.mjs` 18/18（課程資料驗證，import 路徑改指 `src/data/curriculum.ts` 轉出的內容；若腳本需調整，只改 import 路徑與副檔名，不改檢查邏輯）
- `node scripts/test-fixes.mjs` 在適用範圍內通過（後端 SQLite 實測＋worker 本機端到端，含新增的隊務端點測試）
- 全站 grep 無 `supabase`／`SUPABASE` 字樣（`.source-b` 參考目錄除外）
- 本機走通：vite dev 啟動；wrangler dev --local＋本機 D1（0001＋0002 migration）；建立管理者帳號→開一堂課→跑一個模擬→交一份測驗→簽到頁載入→建一場集會→隊伍作業建立與繳交

## 整合修正（2026-12-11，協調者執行）

整合比對發現 9 處前後端不一致，皆已修正並驗證：

1. Brainstorming 投票／留言數改由 GET 回傳的每案 `votedByMe`／`commentsCount` 衍生。
2. app-settings 前端改送平鍵 `{admin_code}`／`{github_repo}`。
3. 提案狀態補 `"open"`（待討論）至型別、標籤、徽章、篩選與選項。
4. Meetings／Whiteboards／Courses／隊務作業／隊務繳交的 POST／PUT 改 camelCase（`meetingDate`、`boardType`、`driveFileId`、`dueDate`、`assignmentId` 等），並移除 Worker 忽略的 `created_by`／`owner_id`。
5. AdminAccounts 設為「社員」時先將管理者降為 student（最後一位管理者會被後端拒絕），再取消幹部身分。
6. Account 頁新增學號／頭像編輯（呼叫 `POST /api/team/members/:id/student-id`）。
7. validate.mjs 禁字檢查改只掃出貨程式碼，並允許「Google Drive」功能名稱；檢查器本身除外（它為檢查必然寫出被禁字樣）。
8. test-fixes.mjs 改寫為整併版：從 `src/lib/teaching.ts` 直接 import（`runChecks` 回傳 `{results, passed, total}`），靜態接線檢查改對 React 來源；test-backend.py 無對應物，由 test-worker-local.mjs 取代。
9. migrations/0002 註解移除「Supabase」字樣（出貨程式碼全站 grep 為 0）。

修正後驗證結果（2026-12-11 本機）：
- `npx tsc --noEmit` 0 錯誤；`npm run build` 通過（2.38s，僅 chunk 體積警告）。
- `node scripts/validate.mjs` 18/18；`node scripts/test-worker-local.mjs` 160/160；`node scripts/test-fixes.mjs` 202/202。
- wrangler dev --local＋本機 D1（0001＋0002 已套用）curl 走通：首帳號建為 admin、settings seed 5 筆、簽到、建集會、測驗進度提交（quizScore 100、completed 1）、提案 status `open`＋投票後 `votedByMe: true`、隊務作業建立與繳交、學號設定、app-settings 平鍵。
- vite preview：首頁／`/learn/java-1`／`/attendance`／`/meetings` 皆 200，標題「FRC 7526 隊務與程式教學」，bundle 含 "Infinite Recharge"。
- 本機伺服器已停止；未推 GitHub、未部署 Cloudflare、未碰正式 D1（本機 D1 在 `.wrangler/state`，正式資料零寫入）。
