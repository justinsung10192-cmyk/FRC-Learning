// 權限矩陣的單一資料來源（2026-12-14 權限盤點）。
// 教學管理「權限總覽」分頁直接渲染這份資料；docs/權限矩陣.md 為同一份
// 內容的文件版，scripts/test-permission-matrix.mjs 會核對兩者逐列一致，
// 避免文件與畫面漂移。後端把關在 worker/src/index.js（requireCaller /
// requireModerator / requireAdmin 與各端點的本人檢查），本表以後端為準。
//
// 角色：未登入 / 一般學員 / 幹部（team_members.team_role='officer'）/
// 管理員（profiles.role='admin'）。幹部與管理員合稱 moderator。
// 格值：✓ 可用、— 不可用、其餘為範圍說明（自己/全員/唯讀等）。

export interface PermissionRow {
  group: string;
  feature: string;
  guest: string;
  student: string;
  officer: string;
  admin: string;
  note?: string;
}

export const PERMISSION_MATRIX: PermissionRow[] = [
  // ---- 公開與帳號 ----
  { group: "公開與帳號", feature: "官方網站、賽季日期（讀）", guest: "✓", student: "✓", officer: "✓", admin: "✓" },
  { group: "公開與帳號", feature: "註冊（需加入金鑰；首位註冊者自動管理員）", guest: "✓", student: "—", officer: "—", admin: "—", note: "無代建帳號端點，一律本人註冊" },
  { group: "公開與帳號", feature: "登入／登出／查自己資料", guest: "登入", student: "✓", officer: "✓", admin: "✓" },
  { group: "公開與帳號", feature: "改自己學號與頭像", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "管理員可改他人；幹部不可" },
  { group: "公開與帳號", feature: "改自己姓名（個人資料）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "Email 為登入帳號不可自改，需管理員處理" },
  { group: "公開與帳號", feature: "自助改密碼（驗舊密碼）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "改後其他裝置 session 失效；舊密碼錯誤次數鎖定" },
  { group: "公開與帳號", feature: "輸入管理員授權碼（admin code）升管理員", guest: "—", student: "✓", officer: "✓", admin: "—", note: "需正確授權碼，錯誤次數鎖定" },
  { group: "公開與帳號", feature: "公開個人資料頁設定（本人 opt-in，含入學年份屆次）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "預設不公開；email/學號永不公開" },
  { group: "公開與帳號", feature: "指導老師公開資料管理、下架隊員公開頁、代改隊員入學年份", guest: "—", student: "—", officer: "✓", admin: "✓", note: "代改年份不開啟公開；指導老師無屆次" },
  // ---- 技能主線與判題 ----
  { group: "技能主線與判題", feature: "六條技能主線課程與自己進度", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "進度只能寫自己" },
  { group: "技能主線與判題", feature: "程式課程判題作答與自己紀錄", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  { group: "技能主線與判題", feature: "課程判題參考解", guest: "—", student: "解鎖後", officer: "解鎖後", admin: "解鎖後", note: "失敗滿 5 次或已 AC 才解鎖，本人判定" },
  { group: "技能主線與判題", feature: "全班進度／程式碼明細／判題統計（唯讀）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "不含 email／學號" },
  { group: "技能主線與判題", feature: "提交幹部簽核（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  { group: "技能主線與判題", feature: "簽核審核（核准／退回）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "不可審核自己的提交" },
  { group: "技能主線與判題", feature: "排行榜與徽章（全員姓名與統計）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "不含 email／學號" },
  { group: "技能主線與判題", feature: "完成證書（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  // ---- 作業 ----
  { group: "作業", feature: "課程作業：看作業、繳交（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "不可代繳／覆寫他人繳交" },
  { group: "作業", feature: "課程作業：出作業、看全員繳交、批改", guest: "—", student: "—", officer: "✓", admin: "✓", note: "不可批改自己的繳交" },
  { group: "作業", feature: "隊伍作業：看作業、繳交（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "不可代繳／覆寫他人繳交" },
  { group: "作業", feature: "隊伍作業：發布、看全員繳交、回饋", guest: "—", student: "—", officer: "✓", admin: "✓", note: "不可回饋自己的繳交" },
  // ---- 隊務 ----
  { group: "隊務", feature: "簽到／簽退（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "代簽到／代簽退、看全員簽到、標記異常", guest: "—", student: "—", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "出席率報表", guest: "—", student: "—", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "集會紀錄（讀）", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "集會建立／編輯／刪除", guest: "—", student: "—", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "教材檔案（讀）", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "教材新增／刪除（含校內檔案）", guest: "—", student: "—", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "校內檔案上傳（簽核／繳交附件）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "時效簽名連結；伺服器離線時停用" },
  { group: "隊務", feature: "白板：個人白板（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "他人私人白板不可讀改" },
  { group: "隊務", feature: "白板：共享白板編輯（建立限幹部）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "全隊可編輯內容；改類型/公開設定限幹部" },
  { group: "隊務", feature: "白板刪除", guest: "—", student: "自己的", officer: "自己的", admin: "全部", note: "管理員可刪任何白板（含他人個人，內容遮罩不讀）並留審計" },
  { group: "隊務", feature: "腦力激盪：提案／投票／留言", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "腦力激盪：提案狀態管理", guest: "—", student: "—", officer: "✓", admin: "✓" },
  { group: "隊務", feature: "討論串建立", guest: "—", student: "—", officer: "—", admin: "✓", note: "留言所有登入者可；作者名以後端帳號為準" },
  { group: "隊務", feature: "討論串／提案刪除", guest: "—", student: "自己的提案", officer: "自己的提案", admin: "全部", note: "管理員可刪任何討論串（連同留言）與提案（連同投票留言）並留審計" },
  { group: "隊務", feature: "討論／提案留言刪除", guest: "—", student: "自己的", officer: "自己的", admin: "全部", note: "管理員刪除留審計" },
  { group: "作業", feature: "作業／繳交刪除（兩套）", guest: "—", student: "—", officer: "—", admin: "✓", note: "刪作業連同全部繳交與提醒紀錄，留審計" },
  { group: "隊務", feature: "站內公告（讀已發佈）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "未登入不可讀內部公告" },
  { group: "隊務", feature: "站內公告發佈／編輯／置頂／下架", guest: "—", student: "—", officer: "✓", admin: "✓", note: "發佈可勾選同步 Discord／推播；下架後學員不可見" },
  { group: "隊務", feature: "站內公告永久刪除", guest: "—", student: "—", officer: "—", admin: "✓", note: "幹部請用下架" },
  { group: "隊務", feature: "站內訊息匣（自己的通知）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "簽核結果／作業截止／公告／推播同步；只能讀自己的" },
  // ---- 賽季工具組 ----
  { group: "賽季工具組", feature: "賽季工具：偵查紀錄新增（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "隊內記錄，非官方成績；未登入不可見" },
  { group: "賽季工具組", feature: "賽季工具：偵查紀錄編輯／刪除", guest: "—", student: "自己的", officer: "全部", admin: "全部", note: "幹部刪他人紀錄留審計" },
  { group: "賽季工具組", feature: "賽季工具：偵查統計排名／選聯盟試算", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "純前端推估，非官方成績" },
  { group: "賽季工具組", feature: "賽季工具：賽程表（讀）", guest: "—", student: "✓", officer: "✓", admin: "✓" },
  { group: "賽季工具組", feature: "賽季工具：賽程建立／編輯／刪除", guest: "—", student: "—", officer: "✓", admin: "✓", note: "刪除留審計" },
  { group: "賽季工具組", feature: "賽季工具：對手資料庫查詢", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "成績標示官方／模擬與來源" },
  { group: "賽季工具組", feature: "賽季工具：對手資料建檔／編輯／刪除", guest: "—", student: "—", officer: "✓", admin: "✓", note: "幹部手動建檔，公開資料僅標示來源連結；刪除留審計" },
  { group: "賽季工具組", feature: "賽季工具：檢錄清單打勾／備註", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "簽核完成後鎖定；標準以當季手冊為準" },
  { group: "賽季工具組", feature: "賽季工具：檢錄簽核完成／重置新一輪", guest: "—", student: "—", officer: "✓", admin: "✓", note: "全部打勾才能簽核；留審計" },
  // ---- 學習強化 ----
  { group: "學習強化", feature: "學習強化：錯題本（自己的，含複習/移除）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "測驗答錯自動收集；列表不含正解，複習答對才給詳解" },
  { group: "學習強化", feature: "學習強化：程式碼審查（看自己收到的＋回覆）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "學員只能看自己程式的審查" },
  { group: "學習強化", feature: "學習強化：程式碼審查批改（對學員程式留言）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "不可批改自己的程式；留言通知學員" },
  { group: "學習強化", feature: "學習強化：審查留言編輯／刪除", guest: "—", student: "自己的", officer: "自己的", admin: "全部", note: "管理員刪除留審計" },
  { group: "學習強化", feature: "學習強化：成就徽章進度與六主線證書（自己的）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "證書可下載 PNG/PDF" },
  { group: "學習強化", feature: "學習強化：證書公開分享連結設定", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "預設不公開；本人同意才公開姓名與完成資訊，可關閉/重產連結" },
  { group: "學習強化", feature: "學習強化：公開證書連結（讀）", guest: "本人開啟公開時", student: "✓", officer: "✓", admin: "✓", note: "未公開/已關閉一律 404，不含 email/學號" },
  // ---- 傳承與招募 ----
  { group: "傳承與招募", feature: "傳承與招募：校友牆／歷屆機器人／贊助商公開頁（讀）", guest: "✓", student: "✓", officer: "✓", admin: "✓", note: "校友本人同意才公開；機器人成績標官方／模擬；贊助等級僅感謝呈現" },
  { group: "傳承與招募", feature: "傳承與招募：招募報名表送出", guest: "✓", student: "✓", officer: "✓", admin: "✓", note: "需勾選個資同意；蜜罐＋IP 限流；不建帳號、不寄信，幹部主動聯繫" },
  { group: "傳承與招募", feature: "傳承與招募：官網瀏覽／贊助區塊曝光計數", guest: "✓", student: "✓", officer: "✓", admin: "✓", note: "只存日期與次數，不蒐集個資；每工作階段計一次" },
  { group: "傳承與招募", feature: "傳承與招募：招募報名清單審核（狀態／備註／刪除）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "報名個資僅幹部可見、永不公開；查看與處理留審計" },
  { group: "傳承與招募", feature: "傳承與招募：校友／機器人／贊助商資料編輯與公開開關", guest: "—", student: "—", officer: "✓", admin: "✓", note: "預設不公開；照片/logo 僅 https 連結；刪除留審計" },
  { group: "傳承與招募", feature: "傳承與招募：曝光統計查看與 CSV 匯出", guest: "—", student: "—", officer: "✓", admin: "✓", note: "給贊助商的統計；標示統計方式與僅供參考" },
  // ---- 管理 ----
  { group: "管理", feature: "教學管理頁（總覽／出作業／批改／簽核／權限總覽）", guest: "—", student: "—", officer: "✓", admin: "✓" },
  { group: "管理", feature: "成員名單（姓名／角色／統計）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "幹部看不到 email／學號" },
  { group: "管理", feature: "帳號管理頁（email／學號／停用狀態）", guest: "—", student: "—", officer: "—", admin: "✓" },
  { group: "管理", feature: "改角色（管理員／幹部／學員）", guest: "—", student: "—", officer: "—", admin: "✓", note: "不可降級自己；最後可用管理員受保護" },
  { group: "管理", feature: "停用／恢復帳號", guest: "—", student: "—", officer: "—", admin: "✓", note: "不可停用自己；停用後既有 session 立即失效" },
  { group: "管理", feature: "刪除帳號", guest: "—", student: "—", officer: "—", admin: "✓", note: "不可刪自己；最後可用管理員受保護" },
  { group: "管理", feature: "重設他人密碼", guest: "—", student: "—", officer: "—", admin: "✓", note: "重設後撤銷該帳號所有 session" },
  { group: "管理", feature: "加入金鑰查看／自訂／重新產生", guest: "—", student: "—", officer: "—", admin: "✓" },
  { group: "管理", feature: "管理員授權碼（admin code）設定", guest: "—", student: "—", officer: "—", admin: "✓", note: "讀取一律遮罩，任何人看不到現值" },
  { group: "管理", feature: "待驗證碼查看（寄信未設定時）", guest: "—", student: "—", officer: "—", admin: "✓", note: "驗證碼功能目前停用" },
  { group: "管理", feature: "推播發送（全員）", guest: "—", student: "—", officer: "—", admin: "✓", note: "另有 Discord bot 專用通道（bot secret）" },
  { group: "管理", feature: "推播訂閱（自己的裝置）", guest: "—", student: "✓", officer: "✓", admin: "✓", note: "只能管理自己的訂閱" },
  { group: "管理", feature: "賽季日期編輯（發布到官網）", guest: "—", student: "—", officer: "—", admin: "✓" },
  { group: "管理", feature: "環境設定（WPILib／Java／機器參數）修改", guest: "—", student: "唯讀", officer: "唯讀", admin: "✓" },
  { group: "管理", feature: "GitHub repo 設定", guest: "—", student: "唯讀", officer: "唯讀", admin: "✓" },
  { group: "管理", feature: "操作審計紀錄查詢", guest: "—", student: "—", officer: "—", admin: "✓", note: "刪帳號/改角色/金鑰/簽核/公告/推播/匯出等；不含密碼與金鑰內容" },
  { group: "管理", feature: "資料匯出備份（JSON/CSV）", guest: "—", student: "—", officer: "—", admin: "✓", note: "不含密碼 hash、session、推播金鑰、加入金鑰與授權碼" },
  { group: "管理", feature: "課程內容編輯（草稿／預覽／發布／回復版本，2026/2027）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "學員只看啟用版本；進度對應保留" },
  { group: "管理", feature: "引擎介面設定（草稿／驗證）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "發布前結構＋行為驗證" },
  { group: "管理", feature: "AI 改課程助理（自備金鑰、逐項勾選存草稿）", guest: "—", student: "—", officer: "✓", admin: "✓", note: "AI 不能直接發布；邏輯類需測試全過＋管理員核准" },
  { group: "管理", feature: "引擎設定發布／回復、學員版本切換、課程匯入匯出", guest: "—", student: "—", officer: "—", admin: "✓", note: "邏輯類管理員核准；全部留審計" },
];

export const PERMISSION_NOTES: string[] = [
  "身分以 Bearer session token 為準，後端每次請求查 DB 判定角色：角色變更、幹部指派/取消、停用帳號都即時生效，不需重新登入（停用者下一次請求即被擋，登入也被擋）。",
  "未登入只能看官方網站與賽季日期；其餘 API 一律 401。待啟用（pending/rejected）與舊帳號未設密碼者同樣進不了內部功能。",
  "個資最小揭露：幹部看得到全員姓名、角色、進度、簽到與繳交（教學與隊務需要），但看不到 email 與學號；email／學號僅管理員在帳號管理頁可見。",
  "繳交、進度、簽核提交一律本人寫入；幹部/管理員只能檢視、批改、回饋、審核，且不可批改/回饋/簽核自己的提交。",
  "最後管理者保護以「可用管理員」（已核准、已驗證設密碼、未停用）計數；不可降級、停用或刪除自己，交接由另一位管理員操作。",
  "內容刪除：管理員可刪除任何討論串、討論/提案留言、提案、白板（含他人個人白板，列表內容遮罩不讀）、兩套作業與繳交、公告、集會與教材，刪除前前端確認、操作留審計；作者可刪除自己的提案、留言與白板；幹部維持原權限（集會/教材刪除、公告下架），不另給刪除他人內容的權限。",
  "站內公告為正式紀錄：幹部發佈時可勾選同步 Discord 公告頻道與 Web Push，不勾選只進成員訊息匣；Discord 頻道新訊息會推播並進訊息匣，但不自動變成站內公告。",
  "操作審計紀錄僅管理員可查，保留 2 年；記錄操作者、操作、對象與安全詳情，不記錄密碼、加入金鑰、授權碼或任何密鑰內容。",
  "資料匯出僅管理員，匯出行為本身寫入審計；匯出不含密碼 hash/salt、session、驗證碼、推播訂閱金鑰與 app_settings 敏感值，白板僅匯出中繼資料。",
];
