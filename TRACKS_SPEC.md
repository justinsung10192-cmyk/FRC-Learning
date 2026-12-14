# 繪圖組（Fusion）與加工組主線契約規格（2026-12-14）

同站三條主線：程式（現有）/ 繪圖 fusion / 加工 machining。
驗收方式明示：概念模擬（瀏覽器互動判定）/ 幾何驗證（STL 解析）/ 幹部簽核（上傳+核准）。
真 Fusion 無法在瀏覽器跑，不假裝；加工安全第一課必過（測驗全對）才能進下一課。

## 資料模型（D1 migration additive）
- track_progress(profile_id, track, lesson_id, status, attempts, metrics, updated_at,
  PK(profile_id,track,lesson_id))；status: passed/attempted
- signoff_submissions(id, profile_id, track, lesson_id, content, file_url, file_name,
  status pending/approved/rejected, reviewer_id, comment, created_at, reviewed_at)
- 排行榜/徽章/證書/管理總覽涵蓋三主線（features 既有邏輯擴充）。

## API（Worker，requireCaller；簽核審核 requireModerator）
- GET /api/tracks/progress -> 自己三主線進度
- PUT /api/tracks/progress {track, lessonId, passed, metrics} 記錄嘗試（passed 不倒退）
- POST /api/tracks/signoff {track, lessonId, content, fileUrl?, fileName?} 提交待簽核
  （同課已有 pending 則更新該筆）；通知幹部（Web Push + Discord 公告頻道彙總，沿用既有管道，失敗不擋提交）
- GET /api/tracks/signoff/mine -> 自己提交紀錄
- GET /api/admin/signoffs?status=pending -> 待簽核清單（moderator）
- POST /api/admin/signoffs/:id/review {decision: approved|rejected, comment}
  核准同時寫 track_progress passed；通知學員（推播，失敗不擋）
- GET /api/admin/tracks-overview -> 全班三主線進度（moderator）
- lessonId 白名單：fusion-* 與 machining-* 前綴 + 長度限制（內容檔定義後同步清單於 worker）。

## 課程內容形狀（src/data/fusion-course.ts、machining-course.ts）
export interface TrackLesson { id, number, title, summary, content: string[],
  task: string, acceptance: "quiz"|"sim"|"geometry"|"signoff",
  quiz?: {question, options[], answer, explanation}[],
  checklist?: string[], simId?: string,
  geometrySpec?: {name, bboxMm:[x,y,z], bboxTolMm, volumeMm3?, volumeTolPct, note} }
- 繪圖約 10 課：介面草圖、約束尺寸、拉伸旋轉掃掠、軸與輪、支架、齒輪概念、
  組裝干涉、工程圖、輸出 DXF/STEP、FRC 設計規範。
- 加工約 10 課：安全（必過全對）、量測、 手工具、鑽孔攻牙、切割、車床、銑床、
  材料、依圖加工、品質檢查。
- 查證 Fusion 現行功能與加工安全/參數公開資料；隊內設備不確定處標示依隊內調整。

## 模擬器（src/components/track-sims/，瀏覽器端，有目標與通過判定）
- caliper：游標卡尺拖動量測讀值判定；micrometer：千分尺讀數
- drill-tap：選鑽頭/絲攻與轉速進給計算判定（公式查證）
- safety-hazard：場景找危險點；material-tool：材料刀具配對
- sketch-constraint：2D 草圖約束/尺寸驅動概念；extrude-preview：拉伸/旋轉 3D 預覽（Canvas）
- assembly-interference：組裝干涉概念互動
每個 sim 元件 props {onPass(metrics)}，通過回呼記錄進度。

## STL 幾何驗證（src/lib/stl-check.ts）
瀏覽器解析 STL（binary/ascii）：包絡尺寸、體積、三角面數；對 geometrySpec 容差判定，
回 {passed, checks:[{name,passed,detail}]}。誠實標示判定範圍（不判孔位精確位置/特徵）。
伺服器模式幾何驗證列未來選項，介面以簽核備援。

## 前端路由
- /learn 三主線入口；/learn/fusion、/learn/machining 課表；/learn/:track/:lessonId 課程頁
  （內容、任務、驗收區依 acceptance 呈現：quiz/sim/geometry 上傳 STL/signoff 提交表單+檔案上傳走既有 Drive 上傳元件）
- 管理後台：待簽核清單（核准/退回+評語）、三主線總覽
- 排行榜/徽章/證書涵蓋新主線（證書依主線）
