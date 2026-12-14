# FRC 站壓力測試報告（2026-12-14）

方法：`node scripts/stress-local.mjs`（node:sqlite mock D1 直接呼叫 Worker
handler；Judge0/sim 以 stub；sim server 以假 java 實跑）。本機無
wrangler/Java。正式環境只做公開 GET 輕量驗證，未建帳號、未寫資料。
注意：本機單執行緒，併發 p50/p95 含排隊，跨 isolate 的正式環境不會
這樣排；看 seqP50（未載入延遲）、q/req（D1 往返數）、cpu/req
（本機 JS+sqlite 合計，正式 Worker CPU 較低，sqlite 部分在 D1 端）。
`QUERY_DELAY_MS=3` 為每條 D1 語句 3ms 往返的模型值（估算，非實測 D1）。

種資料/生：robot 20 課、track 24 課、OJ 200 次、出席 80 次、
隊務/課程繳交各 10。規模 30/100/300 人。

## 修復前（delay=3ms 模型，seqP50 ms）

| 端點 | 30人 | 100人 | q/req(100人) | 備註 |
|---|---|---|---|---|
| auth/me、courses、robot-code、tracks/progress | 7–10 | 7–10 | 2–3 | 健康 |
| oj/problems | 11.5 | 12.7 | 3 | 全表 GROUP BY oj_submissions |
| leaderboard | 33.8 | 47.6 | 7 | 6 條循序查詢、全表聚合 |
| team/members | 292.5 | 955.5 | 302 | **N+1：1+3N 條查詢** |
| admin/robot-overview | 18.8 | 43.8 | 4 | 全表 robot_code+oj 聚合 |
| admin/tracks-overview | 19.5 | 27.9 | 5 | 全表 robot+track |
| admin/attendance-report | 17.4 | 33.0 | 3 | 日期範圍全表掃描+排序，拉回全部 log |
| submissions(全表) | 11.7 | 16.9 | 2 | 無 LIMIT，100人 payload 620KB |
| team/submissions(全表) | 93.1 | 293.2 | 2 | **parseJsonText 對 null 丟例外**，每列 2 次 |
| PUT robot-code | 10.0 | 9.8 | 3 | 健康 |
| login | 41.1 | 41.1 | 5 | PBKDF2 100k，本機 CPU ~27ms/次 |

原始延遲（delay=0）300 人：leaderboard seq 72ms、robot-overview 67ms、
attendance-report 121ms、team/submissions 1103ms（cpu 966ms/req）、
members 902 q/req。全部端點錯誤率 0（5xx=0）。

混合課堂負載（me/robot-code/tracks/leaderboard/oj-problems/PUT 輪替）：
delay=3、100 人、c=30：p50 131.6 p95 303.4 rps 191.8；
c=100：p50 398.5 p95 933.5。瓶頸是 leaderboard 全表聚合佔用單執行緒。

## 判題/模擬佇列

- OJ 20 人同時送出（Judge0 stub 800ms/測資）：20×8=**160 個 Judge0
  請求同時在飛**（Worker 無全域併發上限、每測資獨立編譯），全 200，
  p50 816ms。Judge0 免費服務被打爆時無退避/佇列。
- 同人 5 併發：1×200 + 4×429（間隔 claim 已由並行修改原子化，驗證通過）。
- Judge0 回 500：全 502、不寫送出紀錄；但間隔槽已消耗，10 秒內不能重送。
- Judge0 掛住：30.0 秒 abort → 502（期間 8 個請求掛著）。
- sim/run 未設定（正式現況）：立即 fallback。20 人同時 → 20 個請求
  直達 sim server（Worker 無上限）；真 server（MAX_CONCURRENT=4、
  無排隊）burst 20：4×200 + 16×429 立即拒絕，Worker 轉 fallback。
  逾時 504 後名額釋放。同人 5 併發：1 通過 4 rate_limited。

## 前端

- 首載：index.html+main JS 466KB（gzip 144KB）+CSS 71KB（gzip 13KB）
  ≈ gzip 159KB；路由 lazy 切分良好（LessonPage+robot-course 另 ~82KB
  gzip、track-sims+tracks-api ~81KB gzip）。全站 assets 1.5MB/gzip 490KB。
- 正式站 hashed assets 目前 `Cache-Control: max-age=0, must-revalidate`
  （public/_headers 已有 immutable 規則但尚未部署生效，部署後改善）。
- 大列表：排行榜 300 人 payload 121KB、列字串組裝 proxy 1.1ms/render；
  tracks-overview 300 人 248KB。無虛擬化/分頁，300 人量級可接受，
  1000 人（payload ~400KB+、總覽格子 2 萬）需分頁/虛擬化。

## 正式環境輕量驗證

公開 GET（首頁、/api/health、/api/season-calendar、/api/auth/status）：
單發全 200；curl 10 併發 ×20 全 200。延遲被沙箱出口主導
（CF-RAY MIA、單發 ~0.4s），不代表台灣使用者，未再加壓。

## 已修（未部署）

1. `worker/src/index.js` parseJsonText null/空字串快路徑
   （team/submissions 300 人 seq 1103→21ms）。
2. team/members N+1 → 3 條 GROUP BY（100 人 302→5 q/req，
   seq 956→11ms；300 人 902→5）。
3. leaderboard/robot-overview/tracks-overview/attendance-report/
   oj/problems 獨立查詢 Promise.all 平行化。
4. leaderboard + OJ 全班統計 30 秒 isolate 快取（OJ 送出成功失效；
   排行榜 q/req 7→1、100 人 seq 48→4ms、混合負載 rps ~5x）。
   代價：跨 isolate 最多 30 秒舊資料。
5. `migrations/0010_perf_indexes.sql` covering indexes
   （EXPLAIN 由 SCAN+TEMP B-TREE 轉 SEARCH/COVERING INDEX）。
6. 新增 `scripts/stress-local.mjs` 可重跑（`--scales`、`QUERY_DELAY_MS`、
   `--only=oj,sim`、`SKIP_MIGRATIONS=0010` 測修復前）。

修復後 delay=3、100 人混合 c=30：p50 25.5 p95 47.1 rps 1058.9
（修復前 131.6/303.4/191.8）；300 人原始混合 c=30 rps 35→523。
既有測試：test-features 60、test-worker-local 233、test-tracks-api 62、
test-robot-api 31、test-oj 40，全通過。

## Cloudflare 免費額度風險（估算）

額度（查證 2026-12 公開文件）：Worker 100k req/日、CPU 10ms/次、
D1 讀 5M 列/日、寫 100k 列/日、5GB。

- Worker 請求：cron 每分鐘 1,440/日 + 課堂用量估 3–10k/日，約 5–10%。
  風險：白板/腦力激盪頁 10 秒輪詢，30 個分頁開整天 = 259k/日爆額；
  建議分頁不可見時停輪詢或拉長間隔。
- D1 讀：修復前排行榜每次掃 ~9k 列（30 人學期量）、oj/problems ~6k 列；
  30 人各開 5 次/日 ≈ 2.25M（45%）。快取後大幅下降，估 <0.2M/日。
  300 人量級未快取單次排行榜掃 ~90k 列，55 次即爆 5M——快取必要。
- D1 寫：估 3k/日（3%）。OJ 每送出寫 2 列（auth_rate+submission）。
- CPU 10ms/次：login PBKDF2 本機 ~27ms CPU，名義超限但正式站可運作，
  推測 crypto 計費/寬限不同，建議看 dashboard CPU p99 確認；
  其餘端點 JS 處理列數在 30 人量級遠低於 10ms，總覽/報表在
  300 人量級（回傳 6.6k–13.8k 列給 Worker 組裝）可能逼近。

## 建議（未做）

- OJ 全域併發上限/佇列與 Judge0 退避；或一題一次編譯多測資
  （需自架 Judge0/harness，server/ 包已備）。
- 全表列表（submissions/team-submissions/ideas 等）加分頁或 LIMIT
  上限（會改變管理端行為，需產品決定）。
- 輪詢頁 visibility 停用；attendance-report 改 SQL 聚合。
- 部署順序：先套 0010 migration 再部署 Worker（快取/平行化不依賴
  新索引，順序可換；0010 皆 IF NOT EXISTS）。
