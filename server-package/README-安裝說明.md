# FRC 7526 校內伺服器安裝說明

這台程式裝在校內一台 Windows 電腦上，負責網站的判題、機器人行為模擬、檔案上傳下載與寄信。網站本身在 Cloudflare，兩邊靠一把密鑰互相確認身分。不需要 Docker、不需要另外安裝 Node 或 Java（安裝包已內附）。

需求：一台 Windows 10/11 電腦、能連上網路（只需要「連出去」，不用開任何 port、不用固定 IP）、約 1.5GB 硬碟空間（內含 Node/JDK/cloudflared/ffmpeg，另加檔案配額）。**免管理員安裝**：預設裝到使用者目錄 `%USERPROFILE%\FRC7526Server`，排程工作以目前使用者登入時啟動。學校網路限制多，**先跑預檢再安裝**（見下方步驟 0 與「十一、學校網路限制與預檢」）；不能 100% 保證在每間學校都能通，取決於校方政策。

省心自動化（裝完基本不用管）：快速安裝只問必要項、自動產生密鑰（一次性設定碼）、自動偵測最大磁碟建議儲存路徑、自動註冊登入啟動、watchdog 每 5 分鐘健康檢查掛了重啟、每週自動備份、影片上傳後背景自動轉 720p 串流版+縮圖、可選 Discord 健康異常通知與更新檢查。

---

## 一、安裝步驟（約 10 分鐘）

0. **先跑網路預檢**：雙擊解壓資料夾裡的 **`precheck.cmd`**（免安裝、免管理員），逐項看通過/失敗/降級，報告會寫到 `precheck-report.txt`。有失敗先看降級說明；需要申請放行時，把報告貼給資訊組（範本見「十一」）。
1. 把 `FRC7526-Server-Windows.zip` 解壓到任意資料夾（例如桌面）。
2. 打開解壓後的資料夾，對 **`install.ps1`** 按右鍵 →「以 PowerShell 執行」。
   - 若選單沒有這個選項：先打開 PowerShell，輸入 `powershell -ExecutionPolicy Bypass -File .\install.ps1`。
   - **不需要系統管理員**。精靈安裝前會自動再跑一次預檢並顯示結果；只有在管理員身分執行時，最後才會多問要不要改 SYSTEM/開機啟動（預設否）。
3. 精靈先問**快速安裝**（預設是）：只問必要項，網域/Gmail/Tailscale 先跳過、儲存路徑自動用最大磁碟建議，之後都可改 config.json。選否才是完整設定。照精靈問題回答，不確定的直接按 Enter 用預設值：
   - 安裝路徑：預設 `%USERPROFILE%\FRC7526Server`（使用者目錄，免管理員）。
   - **自有網域**：還沒買網域就直接按 Enter 跳過（用免費 quick tunnel，網址會變但網站自動登記，不影響使用）。已買網域則填入，精靈會引導 named tunnel（固定網址 `https://server.<你的網域>`）。
   - **Gmail 寄信**：可跳過（快速安裝自動跳過）。跳過只是不能寄驗證信，判題/模擬/檔案都正常。之後想開，改 `config.json` 即可（見下方「Gmail 應用程式密碼」）。
   - **Discord webhook**：可跳過。填了之後健康異常（heartbeat/tunnel 中斷、轉檔失敗、watchdog 重啟）會推播到 Discord 頻道。建立方式：Discord 伺服器設定 → 整合 → Webhook → 新增，複製 URL 貼上；URL 等同密鑰，不要外流。
   - 儲存路徑與配額：精靈自動偵測各固定磁碟剩餘空間並建議路徑（最大磁碟；系統碟最大時用安裝資料夾 `data`），配額建議為剩餘空間一半、上限 10GB。
   - **Tailscale 管理通道（選配）**：預設跳過。想遠端維護或用 Funnel 備援才選是（見「十二」）；請用隊伍帳號登入，勿綁個人帳號。
4. 安裝完成畫面會顯示**一次性設定碼**（64 個英數字，自動複製到剪貼簿）。這是最後一步要用的，先不要關視窗；貼到 Cloudflare 後不要再外流。
5. **把密鑰貼到 Cloudflare**（讓網站認得這台伺服器）：
   1. 登入 Cloudflare 後台 → 左側「Workers & Pages」。
   2. 點 `frc-learning-api` → 上方「Settings」→「Variables and Secrets」。
   3. 新增一個 **Secret**（不是一般 Variable）：名稱填 `SCHOOL_SERVER_SECRET`，值貼上剛才那串密鑰。
   4. 儲存，並重新部署 Worker（後台會提示，或在 Deployments 頁按重新部署）。
6. 回到安裝視窗，按 Enter 開啟**狀態頁** `http://127.0.0.1:8787/`，確認：
   - 「Tunnel 網址」有出現 `https://....trycloudflare.com`（或你的固定網址）。
   - 「最近 heartbeat」顯示成功。
   - 看到這兩項就代表網站已經連上這台伺服器，安裝完成。

之後這台電腦**登入 Windows 後**就會自動啟動伺服器（排程 AtLogOn；若安裝時選了 SYSTEM 則開機即啟動；若排程註冊被群組原則擋下，精靈會建桌面手動啟動捷徑，登入後點一下）。狀態頁只能在這台電腦本機看，外面看不到；遠端維護請用 Tailscale + SSH 轉發（見「十二」）。若狀態頁顯示「**佇列模式：判題/寄信正常，影片上傳停用**」，代表 tunnel 被校園網路擋下但核心功能正常，見「十一」。

---

## 二、SmartScreen / 防毒攔截怎麼辦

安裝包沒有付費程式碼簽章，Windows 可能跳警告，這是正常現象：

- **SmartScreen「Windows 已保護您的電腦」**：點「其他資訊」→「仍要執行」。
- **PowerShell 執行原則擋下**（紅字說無法載入指令碼）：在 PowerShell 輸入
  `Set-ExecutionPolicy -Scope Process Bypass` 後再跑 `.\install.ps1`（只影響這個視窗）。
- **防毒軟體攔截 cloudflared.exe 或 node.exe**：把安裝資料夾（預設 `%USERPROFILE%\FRC7526Server`）加入防毒的排除清單。cloudflared 是 Cloudflare 官方的 tunnel 程式，node.exe 是官方 Node.js，都是安裝包內附的正版檔案。
- **Windows 防火牆跳出詢問**：伺服器只監聽本機 127.0.0.1、對外靠 tunnel 連出，原則上不需要允許任何入站連線；跳出詢問時選「取消」或「封鎖」都不影響運作。

---

## 三、Gmail 應用程式密碼申請（寄信功能）

寄信不能用 Gmail 登入密碼，要用「應用程式密碼」：

1. 該 Google 帳號必須先開啟**兩步驟驗證**（Google 帳戶 → 安全性）。
2. 到 <https://myaccount.google.com/apppasswords>，建立一組應用程式密碼（名稱隨意，例如 `FRC7526Server`）。
3. Google 會顯示 16 碼密碼，複製下來（只顯示一次）。
4. 安裝時填入，或事後編輯 `%USERPROFILE%\FRC7526Server\config.json` 的 `smtp.user`（Gmail 帳號）、`smtp.pass`（16 碼，不用空格）、`smtp.from`（寄件者，通常同帳號）。
5. 改完 config 後重啟：`stop.ps1` 再 `Start-ScheduledTask -TaskName FRC7526Server`（或重開機）。狀態頁「寄信功能」變成「已設定」即成功。

注意：一般 Gmail 帳號每天寄信上限約 500 封，驗證信量大時要留意。

### SMTP 被擋時：HTTPS 寄信 API 備援（mailApi）

學校常擋 SMTP 587。config.json 的 `mailApi` 可填 Brevo 或 Resend 的 API 金鑰，寄信改走 HTTPS 443；SMTP 與 mailApi 都設定時，SMTP 失敗會自動改走 API，只設定 mailApi 也可寄信。預設空值＝關閉。

```json
"mailApi": {
  "provider": "brevo",
  "apiKey": "（在 Brevo/Resend 後台建立的 API 金鑰，不要外流）",
  "from": "noreply@你的網域",
  "baseUrl": ""
}
```

`provider` 填 `brevo` 或 `resend`；`from` 必須是已在該服務驗證過的寄件網域/地址（SPF/DKIM 見下方）；`baseUrl` 平常留空（用官方 API 網址），僅供測試或經核准的代理覆寫。改完重啟，狀態頁「寄信功能」會顯示走 SMTP、HTTPS API 或兩者。

### 用自有網域寄件（例如 noreply@你的網域）

`smtp.from` 可以填自有網域地址，但必須先證明你有權用這個網域寄信，否則會被收件方擋下或進垃圾信。兩條路線：

**路線 A：Gmail 代寄（沿用 Gmail SMTP）**

1. Gmail 網頁版 → 設定 →「帳戶和匯入」→「以這個地址寄送郵件」→ 新增你的網域地址（例如 `noreply@你的網域`）。
2. Gmail 會寄一封驗證信到該地址（需先在網域 DNS 設定能收信，或用 Cloudflare Email Routing 轉寄到你的信箱），點驗證連結完成。
3. 完成後 `smtp.from` 填該地址即可；實際寄送仍走 Gmail。

**路線 B：專用寄信服務（例如 Brevo，免費額度通常夠用）**

1. 在 Brevo 後台新增寄件網域，照它給的值在 Cloudflare DNS 加驗證記錄（見下）。
2. 把 `config.json` 的 `smtp` 改成 Brevo 給的 host/port/帳號/金鑰，`from` 填網域地址。

**DNS 記錄範例**（在 Cloudflare DNS 新增，值以寄信服務後台給的為準）：

| 類型 | 名稱 | 內容範例 | 用途 |
|---|---|---|---|
| TXT | `@` | `v=spf1 include:_spf.google.com ~all`（Gmail）或 Brevo 給的 include | SPF：宣告哪些伺服器可代寄 |
| TXT/CNAME | 服務指定的 selector | 服務後台給的 DKIM 公鑰或 CNAME | DKIM：信件簽章 |
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:你的信箱` | DMARC：先用 p=none 觀察，確認無誤再改 quarantine/reject |

原則：SPF 一個網域只能有一筆（多個服務要合併在同一筆 include）；DKIM 每個服務各一筆 selector；DMARC 先 `p=none` 收報告，確認合法信都通過後再收緊。

---

## 四、校內網路擋 outbound 時排查

這台伺服器需要連出去的目標（全部是 HTTPS/443，除寄信外）：

| 目標 | 用途 |
|---|---|
| `frc-learning-api.justinsung1019-2.workers.dev`（或自訂網域後的 Worker 網址） | heartbeat / 領工作 / 回結果 |
| Cloudflare tunnel（cloudflared 連 `region1/region2.v2.argotunnel.com` UDP/TCP 7844、`*.trycloudflare.com`） | 檔案服務對外 |
| `smtp.gmail.com:587` | 寄信（沒開寄信或改用寄信 API 可不通） |
| `api.brevo.com` / `api.resend.com`（443） | HTTPS 寄信 API 備援（有設定 mailApi 才需要） |
| Tailscale 協調/DERP relay（443，選配） | 遠端維護管理通道（沒裝 Tailscale 可不通） |
| `drive.google.com` | 檔案從 Drive 遷移時下載 |

排查順序：

1. 狀態頁 heartbeat 失敗、log 出現 poll 失敗：先在瀏覽器開 `https://frc-learning-api.justinsung1019-2.workers.dev` 看能不能連（能開任何回應都算通）。
2. Tunnel 網址一直出不來、狀態頁顯示佇列模式：多半是學校防火牆擋 cloudflared 的 7844。程式預設 `tunnel.protocol: "auto"`：先 QUIC（UDP 7844），連續失敗自動改 `--protocol http2`（TCP）；TCP 7844 也不通時就走佇列模式（判題/寄信正常、影片上傳停用），heartbeat 照常送 `tunnelUrl=null`。請學校網管放行這台電腦對外 TCP/UDP 7844 與 443；或改用有線網路測試是否為 Wi-Fi 政策問題；也可評估 Tailscale Funnel 備援（見「十二」）。
3. 寄信失敗但其他正常：587 被擋很常見。請網管放行 `smtp.gmail.com:587`，或設定 `mailApi`（Brevo/Resend，走 HTTPS 443，見「三」），SMTP 失敗會自動改走 API。
4. 學校網路若需要 proxy 才能上網：預檢會偵測代理跡象。目前程式（Node/cloudflared）預設直連、不自動走系統 proxy，SSL 檢查代理也可能讓 TLS 失敗；請網管給這台電腦直連（NAT）放行並排除 SSL 檢查，或換一台能直連的電腦/網路。

---

## 五、常見錯誤表

| 現象 | 可能原因與處理 |
|---|---|
| install.ps1 紅字「無法載入，因為這個系統上已停用指令碼執行」 | 執行原則擋下。先跑 `Set-ExecutionPolicy -Scope Process Bypass` 再執行安裝。 |
| 狀態頁打不開（127.0.0.1:8787 無回應） | 伺服器沒啟動。看安裝資料夾 `logs\` 最新 log；或手動跑 `start.cmd` 看錯誤訊息。常見是 config.json 格式錯誤（逗號/引號）。 |
| heartbeat 失敗 HTTP 401 | 密鑰不一致：Cloudflare 的 `SCHOOL_SERVER_SECRET` 與 config.json 的 `secret` 不同。重新貼上同一串並重新部署 Worker。 |
| heartbeat 成功但網站說伺服器離線 | 網站判定時間差，或 Worker 沒重新部署。等 1 分鐘再看；確認 Secret 是加在 `frc-learning-api` 而非 Pages 專案。 |
| Tunnel 網址空白 / 佇列模式 | cloudflared 被防毒攔截或網路擋 7844。判題/寄信仍正常、影片上傳停用。把安裝資料夾加防毒排除；跑 precheck 看 TCP/UDP 7844 結果；見「十一」申請放行。 |
| 判題一直失敗、log 說找不到 javac/java | `runtime\jdk` 不完整（解壓被中斷或防毒隔離）。重新解壓安裝包，跑 `update.ps1` 覆蓋。 |
| 檔案上傳失敗 507 | 儲存配額滿了。清掉不需要的檔案，或改 config.json 的 `quotaBytes` 加大後重啟。 |
| 寄信失敗 | 應用程式密碼錯誤（用了登入密碼）、兩步驟驗證沒開、587 被擋、或 mailApi 金鑰/寄件網域未驗證。跑 precheck 看 587；587 被擋改設定 mailApi（見「三」）。 |
| 重開機後沒自動啟動 | 預設是登入後啟動（AtLogOn），還沒登入當然沒啟動。工作排程器搜尋 `FRC7526Server` 檢查；排程被群組原則擋下時用桌面「FRC7526Server-手動啟動」捷徑；想開機未登入就啟動，需管理員身分重跑 install.ps1 並選 SYSTEM。 |
| heartbeat 失敗 / 簽章錯誤且時間差很大 | 本機時間與伺服器差超過 5 分鐘會讓 HMAC 失敗。跑 precheck 看「系統時間偏差」，開啟自動校時或請資訊組放行 NTP。 |
| 狀態頁寄信功能顯示未設定 | smtp 沒填完整（user/pass/from 缺一）。補齊 config 後重啟。 |
| 影片一直播原檔、沒有 720p 串流版 | 轉檔還在排隊/進行中（狀態頁看進度）、轉檔失敗（看最近錯誤）、或 `transcode.enabled=false`。串流版未就緒時網站播原檔是正常降級；ffmpeg 被防毒攔截時把安裝資料夾加排除。 |
| 伺服器停不掉、自己重啟 | watchdog 每 5 分鐘健康檢查拉起來的。請用 `stop.ps1` 停止（會暫停 watchdog），不要只殺程序。 |
| Discord 沒收到異常通知 | `discordWebhookUrl` 未填或格式不正確（需 discord.com/api/webhooks/ 開頭）、或同類事件 30 分鐘節流中。狀態頁可看通知是否已設定。 |

---

## 六、日常操作

- **看狀態**：本機開 `http://127.0.0.1:8787/`。
- **停止**：執行 `stop.ps1`。
- **啟動**：`Start-ScheduledTask -TaskName FRC7526Server`，或手動前景跑 `start.cmd`（關視窗即停）。
- **log**：安裝資料夾 `logs\` 每日一個檔案（不記錄密鑰與信件內容）。
- **改設定**：編輯 `config.json` 後重啟生效。`config.example.json` 有每個欄位的範例；欄位說明：
  - `secret`：與 Cloudflare `SCHOOL_SERVER_SECRET` 相同的密鑰。
  - `workerUrl`：網站 Worker 網址（換自訂網域後改這裡，見切換清單）。
  - `domain`：自有網域（沒有就空字串）；填了之後檔案服務 CORS 自動允許該網域。
  - `port`：本機埠，預設 8787。
  - `storageDir` / `quotaBytes`：檔案存放位置與配額。
  - `smtp`：寄信設定；`from` 可用自有網域（需先完成代寄驗證/SPF/DKIM）。
  - `mailApi`：HTTPS 寄信 API 備援（`provider` brevo/resend、`apiKey`、`from`、`baseUrl` 留空）；預設空＝關閉，SMTP 失敗時自動改走 API。
  - `storageDir`：留空＝安裝資料夾下的 `data`。
  - `tunnel.mode`：`quick`（免費、網址會變）/ `named`（固定網址、需 token）/ `funnel`（Tailscale Funnel 備援）/ `off`（關閉對外檔案服務）。
  - `tunnel.protocol`：`auto`（先 QUIC、連續失敗自動改 http2，預設）/ `quic` / `http2`。
  - `transcode`：影片轉檔 `{enabled: true, maxHeight: 720, ffmpegPath: ""}`；關閉改 `enabled: false`。
  - `discordWebhookUrl`：健康異常 Discord 通知（選填，空＝關閉）。
  - `updateCheckUrl`：更新檢查來源（選填，空＝關閉）；回 JSON `{"version":"1.1.0","url":"下載連結","notes":"..."}` 或純文字版本號。只提示、不自動下載執行。

### 影片轉檔與播放（720p 串流版 + 縮圖）

影片上傳完成後，背景佇列（併發 1、低優先權、判題忙碌時先等）用內附 ffmpeg 產生 `stream.mp4`（720p 上限、約 2.5 Mbps、H.264+AAC）與 `thumb.jpg` 縮圖，原檔保留。網站播放預設帶 `?variant=stream`、poster 帶 `?variant=thumb`（同一簽名 token）：**串流版還沒轉好時 `variant=stream` 回原檔**（不會 404，轉好自動生效），`variant=thumb` 無縮圖回 404。狀態頁可看轉檔佇列與進度（解析 ffmpeg `time=`）；啟動時會掃描既有影片補排缺的串流版。轉檔產物計入儲存配額。關閉轉檔：config `transcode.enabled: false` 後重啟（播放就一直用原檔，頻寬需求見「十三」）。

### 省心自動化：watchdog / 自動備份 / 通知 / 更新檢查

- **watchdog**：排程工作 `FRC7526Watchdog` 每 5 分鐘檢查 `/health`，無回應自動重啟伺服器，救不回來推 Discord（有設定時，最多每小時一次）。手動 `stop.ps1` 會暫停 watchdog（不會把你停掉的伺服器拉起來），`start.cmd` 啟動時自動恢復。
- **每週自動備份**：排程工作 `FRC7526Backup` 週日 03:00 備份 config+檔案清單到安裝資料夾 `backups\`，保留最近 8 份。備份內含密鑰，請妥善保管；檔案本體不在自動備份內（要連本體手動跑 `backup.ps1 -IncludeData`）。
- **Discord 健康異常通知**：config `discordWebhookUrl`（精靈可填）；heartbeat/tunnel 中斷與恢復、轉檔失敗、有新版、watchdog 重啟會推播，同類事件 30 分鐘節流。
- **自動更新檢查**：config `updateCheckUrl`（選填、預設關，因為還沒有官方版本來源）；設定後每 6 小時檢查，狀態頁顯示新版提示，更新仍由人下載新版 zip 跑 `update.ps1` 一鍵完成（不自動下載執行，避免供應鏈風險）。
- **狀態頁一目了然**：最上方摘要在線狀態、工作佇列、儲存用量、轉檔進度、最近錯誤，往下是詳細表格與 log。
  - `tunnel.publicUrl`：named 模式的固定網址，例如 `https://server.你的網域`。

## 七、備份與還原

- **備份**：執行 `backup.ps1`，輸入目的地資料夾，會產生 zip（config.json + 檔案清單）。加 `-IncludeData` 連檔案本體一起備份：
  `.\backup.ps1 -Destination D:\備份 -IncludeData`
  zip 內含密鑰，存放在安全位置。
- **還原**：在新電腦跑 install.ps1 安裝（精靈問沿用密鑰時先隨意，裝完再把備份 zip 裡的 `config.json` 蓋回去）；若備份含檔案本體，把 zip 內的 `files\` 內容複製到 `storageDir\files\`；重啟伺服器。Cloudflare 那邊的密鑰不用改。

## 八、更新

1. 下載新版 zip，解壓到**另一個**資料夾（不要直接蓋安裝目錄）。
2. 在新版資料夾執行 `update.ps1`（一鍵更新：自動備份、暫停 watchdog、停機、覆蓋程式保留 config/data/logs、重啟並健康檢查）。不想被問路徑可加 `-Yes`：`powershell -ExecutionPolicy Bypass -File .\update.ps1 -Yes`。
3. 狀態頁確認版本號與 heartbeat 正常。若有設定 `updateCheckUrl`，狀態頁會主動提示新版。

## 九、解除安裝

執行 `uninstall.ps1`：會移除排程工作（主程式/watchdog/每週備份）與程式，並問要不要保留檔案與 config.json（保留的話重裝可沿用）。Cloudflare 的 `SCHOOL_SERVER_SECRET` 可保留不刪。

## 十、升級 named tunnel（買網域後）

還沒買網域時用 quick tunnel 就好。買好網域後，照 `docs\自訂網域切換清單.md` 做：建立 named tunnel 取得 token，把 config.json 的 `tunnel.mode` 改 `named`、填 `tunnel.token` 與 `tunnel.publicUrl`（例如 `https://server.你的網域`）、`domain` 填你的網域，重啟即可，檔案服務網址從此固定。

---

## 十一、學校網路限制與預檢

先說結論：**先跑預檢（`precheck.cmd`）再安裝**。預檢免安裝、免管理員，逐項報告通過/失敗/降級並寫 `precheck-report.txt`。多數限制都有降級模式，但**不能 100% 保證**在每間學校都能完整運作，取決於校方政策；Worker 的 HTTPS 443 若被擋，判題/寄信派工也無法運作，這項沒有降級，只能申請放行或換網路。

### 可能被擋清單與解法

| 限制 | 症狀 | 解法/降級 |
|---|---|---|
| 代理 / SSL 檢查 | HTTPS 連線失敗或憑證錯誤、預檢「代理跡象」警告 | 本程式直連不走系統 proxy；請資訊組給這台電腦直連放行，並把 Worker 網域、`*.trycloudflare.com`、`*.argotunnel.com`、寄信 API 網域排除 SSL 檢查 |
| 封鎖 tunnel 網域 / 7844 | tunnel 網址出不來、狀態頁佇列模式 | QUIC（UDP 7844）被擋會自動改 http2（TCP 7844）；TCP 也不通就走佇列模式（判題/寄信正常、影片上傳停用），或申請放行 7844，或用 Tailscale Funnel 備援 |
| 封鎖 SMTP 587 | 寄信失敗、其他正常 | 設定 `mailApi`（Brevo/Resend，HTTPS 443），SMTP 失敗自動改走 API；或申請放行 `smtp.gmail.com:587` |
| AppLocker / 防毒擋未簽章 exe | node.exe/cloudflared.exe 啟動被擋、檔案被隔離 | 請資訊組把安裝資料夾加入防毒排除，並在 AppLocker 放行安裝路徑下的 node.exe/cloudflared.exe（皆為官方發行程式）；預檢會查 Defender 狀態，查不到會標示未知 |
| 睡眠 / 關機政策 | 電腦睡著或被強制關機時伺服器離線 | 排程已設定電池供電也啟動；請資訊組把這台電腦排除在強制睡眠/關機政策外，或至少上課時段保持喚醒。電腦關機期間判題/寄信會排隊等它開機 |
| 頻寬限制 | 影片上傳/串流慢 | 判題/寄信流量很小，主要是影片。壓縮影片、避開尖峰上傳、調低配額；Funnel 不適合多人看大影片，主力仍用 Cloudflare Tunnel |
| 系統時間不準 | heartbeat 簽章失敗 | 差超過 5 分鐘 HMAC 會失敗；開啟自動校時，或請資訊組放行 NTP（UDP 123） |
| 群組原則擋排程工作 | 安裝時排程註冊失敗 | 精靈會建桌面手動啟動捷徑，登入後點一下；或請資訊組協助註冊排程 |

### 找資訊組申請範本

把 `precheck-report.txt` 附上，照下面範本改（只需對外 outbound，**不開入站 port、不需固定 IP、不需 port forwarding**）：

```text
主旨：申請放行 FRC 教學伺服器對外連線（outbound only）

資訊組老師您好：
我們是 FRC 7526 隊伍（雄中×雄女聯合隊），教學網站的判題、機器人行為模擬、
影片上傳下載與驗證碼寄信，由校內一台 Windows 電腦上的程式負責。
該程式只主動連出（outbound），不開任何入站 port、不需固定 IP，
本機服務只監聽 127.0.0.1。申請放行以下對外連線：

1. TCP 443：frc-learning-api.justinsung1019-2.workers.dev（教學網站 Worker，
   領判題/寄信工作）；api.brevo.com / api.resend.com（寄信 API 備援，二選一）；
   Cloudflare edge（tunnel 備援）。
2. TCP/UDP 7844：region1.v2.argotunnel.com、region2.v2.argotunnel.com
   （Cloudflare Tunnel，供學生上傳/觀看教學影片；UDP 被擋時程式自動改 TCP）。
3. TCP 587：smtp.gmail.com（寄驗證碼信；若改用寄信 API，此項可免）。
4. 另外請協助：上述網域排除 SSL 檢查；安裝資料夾
   （%USERPROFILE%\FRC7526Server）加入防毒/AppLocker 放行；
   這台電腦上課時段不要強制睡眠/關機。

用途：FRC 教學判題/行為模擬、影片上傳下載、驗證碼信。
流量估計（依實際使用，僅供參考）：判題/模擬/寄信每次多為 KB～數十 KB，
heartbeat 流量可忽略；主要流量是影片，例如一支 100MB 影片上傳一次、
30 位學生各看完一次，約 3GB 等級（串流只傳實際看的部分）。
我們會壓縮影片並避開尖峰上傳。

附上預檢報告 precheck-report.txt 供參考，謝謝老師。
（隊伍/班級/聯絡人/電腦位置請自行填寫）
```

流量數字是估計、依課程使用量而定，不要當保證值跟資訊組承諾上限；若學校有頻寬政策，先講好配額與上傳時段。

---

## 十二、選配：Tailscale 管理通道 / Funnel 備援（與 SMB 安全小節）

預設架構不變：**Cloudflare Tunnel 是檔案服務主力**。Tailscale 是選配，不裝不影響判題/寄信/影片。

### Tailscale 管理通道

- 安裝精靈有選配步驟（預設跳過），也可事後自行安裝：到 <https://tailscale.com/download/windows> 安裝（安裝程式可能需管理員，請資訊組協助），執行 `tailscale up` 登入。
- **帳號歸屬：用隊伍帳號，不要綁個人帳號**，畢業交接才不會卡住。管理後台的裝置/ACL 權限也一併交接。
- 用途：遠端維護這台電腦——SSH 登入（需自行啟用 Windows OpenSSH 並限制登入帳號），以及經 SSH 連接埠轉發看狀態頁：`ssh -L 8787:127.0.0.1:8787 <使用者>@<Tailscale IP>` 後開 `http://127.0.0.1:8787/`。狀態頁只綁本機，不直接對 tailnet 或校內網段開放，這是刻意的安全設計。
- 連線方式：只需 outbound；UDP 被擋時走 DERP relay（HTTPS 443），管理可用但較慢。`precheck` 會偵測 Tailscale 是否安裝、`tailscale status` 是否連通、DERP/直連跡象（未安裝標示「選配未啟用」，不算失敗）。

### Tailscale Funnel 備援 tunnel

- config 把 `tunnel.mode` 改成 `"funnel"` 後，程式會執行 `tailscale funnel 8787`，解析 `*.ts.net` 網址登記到 heartbeat，網站照常使用該網址做檔案服務。
- 前置條件：Tailscale 已登入，且管理後台已啟用 HTTPS 憑證與 Funnel 權限（node attributes）。
- 定位是**備援/管理**：Funnel 頻寬與延遲不適合多人同時看大影片。Cloudflare Tunnel 能通時請維持預設；Funnel 是 7844 被擋、又急需檔案服務時的備案。

### 取捨表

| 方案 | 定位 | 對外方式 | 頻寬/延遲 | 需要條件 | 預設 |
|---|---|---|---|---|---|
| Cloudflare Tunnel（quick/named） | 檔案上傳/下載/串流主力 | cloudflared outbound UDP/TCP 7844，QUIC 失敗自動 http2 | 最適合多人看影片 | 7844 或 TCP 備援可通；named 需網域+token | 是 |
| 佇列模式（tunnel 不通時） | 降級保底 | 只剩 Worker HTTPS 443 領工作 | 判題/寄信正常，影片上傳停用 | Worker 443 通 | 自動 |
| Tailscale Funnel | tunnel 備援 | `tailscale funnel` outbound，ts.net 網址 | 不適合多人看大影片 | Tailscale 登入+後台啟用 Funnel | 否（選配） |
| Tailscale 管理通道 | 遠端維護（SSH/狀態頁轉發） | outbound；UDP 擋時 DERP relay 443 | 管理足夠，傳大檔慢 | Tailscale 登入（隊伍帳號） | 否（選配） |
| SMB 檔案分享 | 自行唯讀存取檔案（非網站串流） | 只綁 Tailscale 介面，見下節 | 區網等級，但風險最高 | 自行開啟，本包不提供腳本 | 否（預設關閉） |

### 想用 SMB 自行開啟時的安全做法（本包不實作）

SMB 預設關閉，本安裝包**不提供** enable/disable 腳本。網站串流仍走 HTTP Range，不要用 SMB 取代。若你們自行決定開啟（例如隊內唯讀看檔案），至少做到：

- **絕不對校內網段/公網開放 SMB**：防火牆只允許 Tailscale 介面 IP（本機 100.x）接收、只允許 Tailscale 網段（100.64.0.0/10）連入 TCP 445；檢查並關閉既有的「檔案及印表機共用」寬鬆規則，否則等於對校內網段開放。
- **唯讀分享**指定資料夾，不要分享整個安裝目錄，更不要可寫。
- **獨立本機帳號**（非管理員、強密碼、不與其他服務共用），分享與 NTFS 權限都只給該帳號讀取。
- 啟用 SMB 加密、停用 SMB1。
- **勒索風險警告**：可寫的 SMB 分享是勒索軟體最愛的加密目標；唯讀+獨立帳號只能降低、不能消除風險（帳號外洩、權限設定錯誤都可能被利用）。重要檔案另外離線備份，不要只放這台。

---

## 十三、頻寬估算表（給資訊組與自己評估）

學生在校外看影片時，瓶頸是**學校上行頻寬**（影片從校內電腦經 tunnel 送出）；就算學生在校內，經 Cloudflare Tunnel 的流量也會先出校再回來，一樣吃上行。以下為估算，實際受校園網路、tunnel 延遲與同時使用人數影響，請預留餘裕。

### 同時觀看所需校園上行

720p 串流版約 **2.5 Mbps/人**（轉檔上限），原檔以 **20 Mbps/人**假設（手機/相機原檔常見量級，依拍攝設定差異很大）：

| 同時觀看人數 | 720p 串流版（2.5 Mbps/人） | 建議預留（含約 20% overhead） | 原檔（假設 20 Mbps/人） | 建議預留 |
|---|---|---|---|---|
| 1 人 | 2.5 Mbps | 約 3 Mbps | 20 Mbps | 約 24 Mbps |
| 5 人 | 12.5 Mbps | 約 15 Mbps | 100 Mbps | 約 120 Mbps |
| 10 人 | 25 Mbps | 約 30 Mbps | 200 Mbps | 約 240 Mbps |
| 30 人（全班） | 75 Mbps | 約 90 Mbps | 600 Mbps | 約 720 Mbps |

結論：全班同時看影片請務必用 720p 串流版（網站預設 `?variant=stream`）；原檔只適合少數人下載/觀看。判題、寄信、heartbeat 流量相對可忽略。

### 上傳大檔時間估算（校園上行情境）

上傳者在家或校外上傳到校內伺服器時，瓶頸是上傳者上行與學校下行取小者；下表以「有效上行」估算（1 GB ≈ 8000 Mb，實際通常再打 7～9 折）：

| 檔案大小 | 上行 10 Mbps | 上行 50 Mbps | 上行 100 Mbps |
|---|---|---|---|
| 100 MB | 約 80 秒 | 約 16 秒 | 約 8 秒 |
| 500 MB | 約 6.7 分鐘 | 約 80 秒 | 約 40 秒 |
| 1 GB | 約 13 分鐘 | 約 2.7 分鐘 | 約 80 秒 |
| 2 GB | 約 27 分鐘 | 約 5.3 分鐘 | 約 2.7 分鐘 |

上傳支援分段續傳，中斷後從已傳位置接續，不必重頭來。建議：影片先壓縮再上傳、避開上課尖峰、配額與上傳時段先跟資訊組講好。

