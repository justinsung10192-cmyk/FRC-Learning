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

安裝精靈寫入 `config.json` 後會自動收緊它的檔案權限（ACL）：只有目前使用者（選 SYSTEM 啟動時再加 SYSTEM）可讀寫，移除 Everyone/Users 等同機其他帳號的讀取權；收緊失敗會跳黃字警告但不中斷安裝，請依「十四、資安」手動補做。

之後這台電腦**登入 Windows 後**就會自動啟動伺服器（排程 AtLogOn；若安裝時選了 SYSTEM 則開機即啟動；若排程註冊被群組原則擋下，精靈會建桌面手動啟動捷徑，登入後點一下）。狀態頁只能在這台電腦本機看，外面看不到；遠端維護請用 Tailscale + SSH 轉發（見「十二」）。若狀態頁顯示「**佇列模式：判題/寄信正常，影片上傳停用**」，代表 tunnel 被校園網路擋下但核心功能正常，見「十一」。

---

## 二、SmartScreen / 防毒攔截怎麼辦

安裝包沒有付費程式碼簽章，Windows 可能跳警告，這是正常現象：

- **SmartScreen「Windows 已保護您的電腦」**：點「其他資訊」→「仍要執行」。
- **PowerShell 執行原則擋下**（紅字說無法載入指令碼）：在 PowerShell 輸入
  `Set-ExecutionPolicy -Scope Process Bypass` 後再跑 `.\install.ps1`（只影響這個視窗）。
- **防毒軟體攔截 cloudflared.exe 或 node.exe**：排除清單請**最小化**——防毒支援以程序/檔案排除時，只排除 `runtime\cloudflared.exe`、`runtime\node\node.exe`（轉檔被擋再加 `runtime\ffmpeg.exe`），不要一開始就排除整個安裝資料夾；真的只能排除資料夾時，範圍也只限安裝資料夾（預設 `%USERPROFILE%\FRC7526Server`），不要排除整個使用者目錄或磁碟，理由見「十四、資安」。cloudflared 是 Cloudflare 官方的 tunnel 程式，node.exe 是官方 Node.js，都是安裝包內附的正版檔案。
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
| `frc-learning-api.frcteam7526.workers.dev`（或自訂網域後的 Worker 網址） | heartbeat / 領工作 / 回結果 |
| Cloudflare tunnel（cloudflared 連 `region1/region2.v2.argotunnel.com` UDP/TCP 7844、`*.trycloudflare.com`） | 檔案服務對外 |
| `smtp.gmail.com:587` | 寄信（沒開寄信或改用寄信 API 可不通） |
| `api.brevo.com` / `api.resend.com`（443） | HTTPS 寄信 API 備援（有設定 mailApi 才需要） |
| Tailscale 協調/DERP relay（443，選配） | 遠端維護管理通道（沒裝 Tailscale 可不通） |
| `drive.google.com` | 檔案從 Drive 遷移時下載 |

排查順序：

1. 狀態頁 heartbeat 失敗、log 出現 poll 失敗：先在瀏覽器開 `https://frc-learning-api.frcteam7526.workers.dev` 看能不能連（能開任何回應都算通）。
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

## 八、更新（已安裝的那台怎麼更新：覆蓋檔案，不要重裝）

結論：**已安裝且運作中的電腦，更新一律用「覆蓋檔案」路線（新版資料夾跑 `update.ps1`），不要重跑 `install.ps1` 重裝。**覆蓋只換程式，`config.json`（含密鑰）、上傳檔案資料、logs、備份全部原地保留，Cloudflare 那邊什麼都不用改；重裝則會依精靈回答**重寫整份 config.json**（快速安裝會把 Gmail、網域/tunnel token、Discord webhook 等沒問到的欄位清回預設值），只適合換電腦、安裝損壞或想改啟動身分（目前使用者 ↔ SYSTEM）時用，而且重裝前務必先備份 config。

### 標準更新步驟（覆蓋檔案，約 2 分鐘）

1. 用**平常跑伺服器的同一個 Windows 帳號**登入（排程以哪個帳號啟動，就用哪個帳號更新；用別的帳號更新會讓 config.json 權限收緊到錯誤帳號，伺服器可能讀不到設定）。
2. 下載新版 zip，解壓到**另一個**資料夾（例如桌面 `FRC7526-Server-new`），**不要**直接解壓蓋到安裝目錄（預設 `%USERPROFILE%\FRC7526Server`），也不要把新版的 `config.example.json` 改名蓋掉現有 `config.json`。
3. 在新版資料夾執行 `update.ps1`：右鍵 →「以 PowerShell 執行」，或 `powershell -ExecutionPolicy Bypass -File .\update.ps1`。它會依序：重新收緊 `config.json` 權限（ACL，見「十四」）→ 自動備份 config+檔案清單到 `backups\` → 暫停 watchdog → 停機 → 覆蓋 `app`/`runtime`/`scripts`/`docs`/`discord-bot` 與 README 等程式檔（bot 的 `.env` 設定保留）→ 重啟並健康檢查 → Discord 機器人未設定時引導填寫、註冊自動啟動並啟動。安裝路徑不是預設值時，精靈會問路徑；不想被問可加 `-Yes`（用預設路徑）或 `-InstallPath <路徑>`。
4. 看到「更新完成，版本 x.x.x，健康檢查通過」後，開狀態頁 `http://127.0.0.1:8787/` 確認：版本號是新版、heartbeat 成功、tunnel 網址有出現。判題/寄信在更新停機的幾十秒內會排隊，恢復後自動消化，不會遺失。
5. 確認正常後，桌面上的新版解壓資料夾可以刪掉；`backups\` 裡更新前的備份 zip 先留著（內含密鑰，不要外傳），確認新版穩定幾天後再依保留份數自動清理。

### 覆蓋更新保留什麼、換掉什麼

| 項目 | 覆蓋更新（update.ps1） | 重跑 install.ps1 重裝 |
|---|---|---|
| `config.json`（密鑰、SMTP、tunnel token 等） | **原封不動保留**，並重新收緊 ACL | **整份重寫**：只問沿用舊密鑰與否，其他欄位依精靈回答/預設值，沒填的會被清掉 |
| 上傳檔案（`storageDir`，預設安裝目錄 `data\`，或別顆磁碟的資料夾） | 保留，不碰 | 保留（除非精靈選了別的儲存路徑，舊檔案不會自動搬過去） |
| `logs\`、`backups\`、排程工作（主程式/watchdog/每週備份） | 保留 | logs/backups 保留；排程重新註冊（可改啟動身分） |
| 程式（`app`/`runtime`/`scripts`/`docs`/`discord-bot`、README） | 覆蓋為新版（bot `.env` 與待重傳錄音保留） | 覆蓋為新版 |
| Cloudflare 的 `SCHOOL_SERVER_SECRET` | 不用改（密鑰沒變） | 沿用舊密鑰就不用改；產生新密鑰就必須重貼並重新部署 Worker |

### 什麼情況才重裝、重裝前先做什麼

- 換電腦、安裝目錄損壞到 update.ps1 跑不起來、或要改啟動身分（目前使用者 ↔ SYSTEM）時，才重跑 `install.ps1`。
- 重裝前先跑 `backup.ps1`（或手動複製 `config.json` 到安全位置）；重裝時精靈問「沿用舊密鑰」選是，裝完再把備份的 `config.json` 蓋回去（蓋回去後依「十四」的手動指令重新收緊 ACL，因為複製可能帶回舊權限），重啟後確認狀態頁 heartbeat 成功。
- 更新失敗要回退：用更新前 `backups\` 的 zip 還原 config（見「七」），程式則用舊版 zip 解壓到別的資料夾跑 `update.ps1` 蓋回去；資料（`data\`/storageDir）不要刪。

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

1. TCP 443：frc-learning-api.frcteam7526.workers.dev（教學網站 Worker，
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

---

## 十四、資安：威脅模型、已防護與學校網路隔離建議

先說結論：這台電腦的設計前提是**校內網路不可信、學員程式碼不可信、經 tunnel 進來的網際網路請求不可信**。它不開任何入站 port、只主動連出；真正要守住的是 `config.json` 裡的一把密鑰（`secret`，以及同檔的 Gmail 應用程式密碼、寄信 API 金鑰、tunnel token、Discord webhook）和上傳的檔案。以下先講威脅模型與已做防護，再給學校網路與主機層面的建議，最後誠實列出殘餘風險——防護不是零風險，知道邊界才知道要補什麼。

### 威脅模型（假設誰會攻擊、想拿什麼）

| 來源 | 想拿/想做什麼 | 主要防線 |
|---|---|---|
| 網際網路陌生人（經 Cloudflare Tunnel 的檔案服務網址） | 未授權下載/上傳/刪除檔案、灌爆磁碟與頻寬 | 檔案 token 簽章+效期+綁定檔案與操作、配額、rate limit |
| 學員提交的判題/模擬程式碼（本質是執行陌生程式） | 讀 config/密鑰、連校內網路、執行外部程式、挖礦/無窮迴圈耗資源 | 靜態掃描+import 白名單、JVM policy 沙箱（預設拒絕）、清空環境變數、逾時/記憶體/輸出上限 |
| 校內網路同網段的其他電腦 | 掃描這台電腦的 port、SMB/RDP 入侵、橫向移動 | 只監聽 127.0.0.1、不開入站；建議獨立 VLAN/訪客網段（見下） |
| 同一台電腦的其他 Windows 帳號（共用電腦、學弟妹借用） | 直接讀 `config.json`、備份 zip、上傳檔案 | config.json ACL 收緊（僅目前使用者/SYSTEM）；專用低權限帳號 |
| 密鑰外洩（截圖、貼到聊天/公開 repo、備份 zip 外流） | 冒充這台伺服器向 Worker 領工作/回假結果、偽造任意檔案 token | 密鑰保管規範+外洩輪換程序（見下） |
| 假更新包/供應鏈（來路不明的 zip、被竄改的 runtime） | 在這台電腦執行任意程式 | 只從隊伍確認的來源下載更新；安裝包未簽章的殘餘風險見下 |
| 勒索軟體/實體接觸（電腦被搬走、硬碟被拆） | 加密或竊取檔案與密鑰 | 離線備份、BitLocker、實體上鎖（學校政策配合） |

### 已防護（程式與安裝程式目前就有的）

- **Outbound only**：伺服器只監聽 `127.0.0.1`（本機），不綁校內網段 IP、不需要開防火牆入站、不需固定 IP 或 port forwarding。對外連線全部由這台主動發起：HTTPS 到 Worker 領工作/回結果、cloudflared tunnel 連出供檔案服務、SMTP/寄信 API 連出寄信。狀態頁也只限本機，且會檢查代理標頭，經 tunnel 進來的請求看不到狀態頁。
- **Worker 通訊 HMAC 簽章**：heartbeat/領工作/回結果的每個請求都帶時間戳與 `HMAC-SHA256(secret, 時間戳 + "." + 內容)` 簽章，網站端驗章不過就拒絕；密鑰本身不在網路上傳輸。本機時間差超過 5 分鐘簽章會失敗（順便防重放），所以要開自動校時。
- **檔案 token**：上傳/下載/刪除都要帶網站核發的 token，token 內容（檔案 ID、允許的操作、效期）經同一把密鑰 HMAC 簽章；改檔案 ID、把下載 token 拿去上傳、或 token 過期都會被拒。CORS 只允許網站網域跨域呼叫（CORS 是瀏覽器層限制，不取代 token 驗證）。
- **判題/模擬沙箱**：學員 Java 程式先過靜態掃描（擋網路/檔案/反射/外部程式等 API 與非白名單 import，含 unicode escape 還原），執行時再套 JVM SecurityManager policy——預設拒絕一切，只允許讀自己編譯產物的暫存目錄與少數唯讀系統屬性；子程序清空環境變數（讀不到伺服器環境）、有逾時殺程序樹、記憶體與輸出上限、暫存目錄用完刪除。行為模擬同樣在 harness 的 SecurityManager 隔離下執行。影片轉檔的 ffmpeg 限制 protocol 白名單（僅 file/pipe），惡意影片容器不能讓它去連網路或讀其他協定。
- **配額與 rate limit**：上傳總量有 `quotaBytes` 配額上限，檔案服務有每分鐘請求上限，避免被灌爆磁碟（頻寬被打滿的可用性風險仍在，見殘餘風險）。
- **config.json ACL 收緊**：`install.ps1` 寫入 config 後、`update.ps1` 更新時，都會自動用 `icacls` 停用繼承、只授目前使用者讀寫（排程以 SYSTEM 啟動時再加 SYSTEM 讀寫），並移除 Everyone / Authenticated Users / Users / Administrators 的允許權限；失敗只跳黃字警告、不中斷安裝/更新，但要手動補做（指令見下）。這樣即使安裝在共用電腦或非使用者目錄，同機其他一般帳號也讀不到密鑰。
- **log 不記密鑰**：`logs\` 只記運作事件，不記錄密鑰與信件內容；更新檢查只提示新版、不自動下載執行，避免供應鏈被劫持時自動中招。

### 手動收緊/檢查 config.json 權限（警告出現時，或已安裝的舊版補做）

用跑伺服器的帳號開 PowerShell，執行（把路徑換成實際安裝路徑；排程以 SYSTEM 啟動時，`icacls` 那行再加 `/grant:r "*S-1-5-18:(R,W)"`）：

```powershell
$cfg = "$env:USERPROFILE\FRC7526Server\config.json"
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls $cfg /inheritance:r /grant:r "*${sid}:(R,W)" /remove:g "*S-1-1-0" "*S-1-5-11" "*S-1-5-32-545" "*S-1-5-32-544"
icacls $cfg
```

檢查輸出：應該只剩目前使用者（和 SYSTEM，如適用）有 `(R,W)`，不應出現 `Everyone`、`BUILTIN\Users`、`NT AUTHORITY\Authenticated Users`。注意兩件事：(1) 有些編輯器存檔是「寫新檔再取代」，會讓 config.json 換成繼承資料夾權限的新檔——**每次手改 config 後，順手重跑一次上面的指令**；(2) 備份 zip（`backups\`）與上傳檔案資料夾（`storageDir`，尤其放在別顆磁碟根目錄如 `D:\FRC7526Data` 時）**不會**被自動收緊，建議比照辦理：對資料夾用 `icacls <資料夾> /inheritance:r /grant:r "*${sid}:(OI)(CI)F" /remove:g "*S-1-1-0" "*S-1-5-11" "*S-1-5-32-545" "*S-1-5-32-544"`（SYSTEM 啟動再加 `"*S-1-5-18:(OI)(CI)F"`），先確認該資料夾沒有要跟其他帳號共用再執行。

### 學校網路隔離建議（給資訊組的最小需求）

1. **獨立網段**：這台電腦放獨立 VLAN 或訪客/隔離網段，與教室/辦公室電腦互不可達（client isolation），它被入侵時也跳不進校內其他系統；它本身不需要連任何校內伺服器。
2. **防火牆只允許出站、預設拒絕**：入站全部拒絕（不需要任何入站規則，更不要做 port forwarding 或開 UPnP）。出站以白名單放行：TCP 443 到 Worker 網域與 Cloudflare（heartbeat/領工作/寄信 API 都走 443）；檔案服務需要 cloudflared 的 TCP/UDP 7844 到 `region1/region2.v2.argotunnel.com`；寄信用 SMTP 時加 TCP 587 到 `smtp.gmail.com`（改用寄信 API 就免）；DNS/NTP 只到學校指定伺服器。若學校政策只能放行 443，判題/寄信（改走寄信 API）仍可運作，檔案服務會降級為佇列模式（影片上傳停用），這是可接受的取捨，先跟資訊組講好。
3. **關閉不必要的本機服務**：不要開 SMB 檔案分享、RDP、WinRM 對校內網段（遠端維護用 Tailscale+SSH，見「十二」，且只允許隊伍帳號）；Windows 防火牆維持開啟，跳出入站詢問一律選封鎖/取消。
4. **專用低權限帳號**：用一個專門跑伺服器的一般使用者帳號（非管理員、強且唯一的密碼、不拿來日常上網/寫作業、不與個人帳號共用密碼），安裝、更新、排程都用這個帳號；離開座位鎖定螢幕、開啟自動鎖定。不要用 SYSTEM 啟動當預設——目前使用者啟動的權限邊界小得多，SYSTEM 只在「開機未登入就要跑」且資訊組同意時用。
5. **防毒排除最小化**：即時保護保持開啟；排除只給必要的程序/檔案（`runtime\cloudflared.exe`、`runtime\node\node.exe`，必要時 `runtime\ffmpeg.exe`），不要排除整個磁碟/使用者目錄；真的只能排除資料夾時只限安裝資料夾，並記錄在案、交接時一併交代。
6. **定期更新**：Windows Update 與防毒定義保持自動更新，挑非上課時段重開機（重開後登入專用帳號確認狀態頁 heartbeat 恢復）；本程式的 runtime（Node/JDK/cloudflared/ffmpeg）隨新版安裝包更新，用 `update.ps1` 覆蓋，不要自己亂換版本。每月瞄一次狀態頁與 `logs\` 有無異常（大量失敗請求、未知 tunnel 網址變更）。
7. **實體與磁碟**：電腦放可上鎖的空間、機殼/螢幕上鎖；能開 BitLocker 就開（硬碟被拆走也讀不到密鑰與檔案），復原金鑰交資訊組/隊伍保管，不要貼在機身上。

### 學校無法做網路隔離時：主機防火牆隔離腳本（替代方案）

若資訊組無法提供獨立 VLAN/訪客網段，可用安裝包附的 `firewall-isolation.ps1` 在這台電腦本機做隔離，效果接近但不等於真正的網段隔離（規則只管伺服器程序，管不到其他程式與系統服務；能做 VLAN 時仍優先 VLAN）。

用法（以系統管理員身分開 PowerShell，在安裝資料夾執行）：

```powershell
.\firewall-isolation.ps1 -WhatIf          # 只看將套用的規則，不執行
.\firewall-isolation.ps1                  # 顯示規則清單，確認後套用
.\firewall-isolation.ps1 -AllowMail587    # 寄信走 Gmail SMTP 時加開 587
.\firewall-isolation.ps1 -Remove          # 還原：移除全部 FRC7526- 規則
```

腳本做的事：規則只綁伺服器程序（`runtime` 內的 node/cloudflared/ffmpeg 與 JDK java），不改 Windows 防火牆系統預設、不影響其他程式；伺服器程序入站全擋（狀態頁 127.0.0.1 不受影響）；出站不得連向私有網段 10/8、172.16/12、192.168/16 與 IPv6 ULA，但自動偵測保留預設閘道與 DNS 伺服器避免斷網（偵測不到或特殊網路可用 `-Gateway`/`-DnsServer` 手動指定）；出站連接埠只允許 DNS 53 與 HTTPS 443（cloudflared 另允許 tunnel 7844，`-AllowMail587` 再開寄信 587）。所有規則名稱以 `FRC7526-` 開頭，重跑會先清舊規則再重建。

注意：本腳本**不封鎖遠端桌面（RDP）/WinRM** 等系統服務，平常靠 RDP 維護這台電腦不會被弄斷；要不要關 RDP 依上方第 3 點與資訊組政策決定。套用後立刻確認狀態頁 heartbeat 與檔案上傳/下載正常；網路異常就執行 `-Remove` 還原。解除安裝（`uninstall.ps1`）不會自動移除防火牆規則，退役這台電腦前請先跑 `-Remove`。

### secret 保管與外洩處置

- 保管：密鑰只存在三個地方——這台的 `config.json`、Cloudflare 的 Secret、隊伍密碼管理器（交接用）。不要貼到聊天、截圖、公開 repo、雲端文件；一次性設定碼貼到 Cloudflare 後清掉剪貼簿。備份 zip 內含整份 config，等同密鑰本體，存放位置與權限比照 config，不要上傳公開空間。
- 懷疑外洩（config/備份 zip/截圖流出、電腦被陌生人登入過）就**整組輪換**，不要只換一把：`secret`、Gmail 應用程式密碼、寄信 API 金鑰、tunnel token、Discord webhook 都在同一份 config 裡，流出就是一起流出。
- 輪換 `secret` 步驟：(1) 停伺服器（`stop.ps1`）；(2) 產生新密鑰（PowerShell：`$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | ForEach-Object { $_.ToString('x2') }) -join ''`）；(3) 把新密鑰寫入 `config.json` 的 `secret`，並重跑上面 ACL 指令；(4) 到 Cloudflare 把 `SCHOOL_SERVER_SECRET` 改成同一串並重新部署 Worker；(5) 啟動伺服器，確認狀態頁 heartbeat 成功。舊的檔案 token 會因換鑰全部失效，網站會重新核發，使用者重新整理頁面即可。其他金鑰（Gmail/寄信 API/tunnel/Discord）到各自後台撤銷舊的、建立新的、更新 config 後重啟。
- 輪換後回頭查：`logs\` 與 Cloudflare 後台有無異常時間的 heartbeat/部署紀錄，並通知隊伍幹部與資訊組；若電腦本身可能被入侵，先隔離網路、請資訊組協助檢查，不要只換鑰就當沒事。

### 殘餘風險（誠實說明，防護的邊界）

- **沙箱不是虛擬機**：判題隔離靠 JVM SecurityManager policy 與靜態掃描（SecurityManager 在新版 JDK 已被標記棄用，未來升級 JDK 要重新驗證隔離方式），不是容器/AppContainer/VM 等級的隔離。沙箱若被繞過，學員程式能以「跑伺服器的帳號」權限存取該帳號能讀的一切——所以專用低權限帳號、config ACL、獨立網段是必要的第二道防線，這台電腦上不要放與教學無關的個人檔案。
- **同帳號即全失守**：伺服器與專用帳號同權限；該帳號被登入、密碼外洩或電腦在登入狀態被操作，ACL 擋不住。管理員與 SYSTEM 本來就能讀所有檔案（ACL 只擋一般帳號），實體接觸與硬碟拆卸靠 BitLocker 與上鎖，不靠 ACL。
- **備份與資料未加密**：備份 zip、上傳檔案都是明文；`backups\` 與 `storageDir` 的權限不會自動收緊（見手動指令），放錯位置（共用資料夾、公開雲端）等同密鑰與檔案外洩。
- **一把密鑰多用途**：同一把 `secret` 同時用於 Worker 簽章與檔案 token，外洩影響面大；輪換會讓既有檔案 token 失效。下載 token 放在網址參數時，可能留在瀏覽器紀錄或被轉貼，效期內拿到連結的人就能下載該檔——敏感檔案不要只靠 token 保密。
- **可用性與頻寬**：tunnel 網址公開後，陌生人即使拿不到檔案，也能消耗學校上行頻寬與請求額度；rate limit 對經 tunnel 進來的請求辨識度有限。學校停電/斷網/強制關機期間服務就中斷，判題寄信會排隊、影片無法上傳，這是校內自架的先天取捨。
- **未簽章與供應鏈**：安裝包沒有付費程式碼簽章，SmartScreen/防毒警告是常態，更新 zip 也沒有簽章驗證——只從隊伍確認的來源下載，不要執行別人傳來的「新版」；防毒排除範圍越大，這個風險越大，所以排除要最小化。
- **資料責任**：上傳的影片/檔案存在學校電腦上，保留期限、誰能看、畢業交接與刪除，屬於隊伍與學校的資料管理責任，程式不會自動幫你決定。



## 十五、會議錄音（Meeting AI）

### Discord 機器人（隨安裝包一起安裝，開機自動啟動）

公告推播與會議錄音的 Discord 機器人已打包進安裝包（`discord-bot\`，含 Windows 版
node_modules，免另外 `npm install`），與伺服器跑在同一台校內電腦：

- **自動啟動**：排程工作 `FRC7526DiscordBot` 與主程式同一啟動身分（SYSTEM 開機啟動或
  目前使用者登入啟動），掛掉每分鐘自動重啟；watchdog 每 5 分鐘也會檢查 bot 狀態回報，
  逾時自動拉起。`stop.ps1` 會一併停止 bot，`start.cmd` 會一併啟動。
- **首次設定**：安裝精靈會問要不要設定；更新時若尚未設定也會引導填寫。需要四項：
  bot token、`BOT_SECRET`（與 Cloudflare Worker 相同）、公告頻道 ID、伺服器 ID
  （選填預設語音頻道 ID）。取得方式見 `discord-bot\docs\meeting-ai-discord-setup.md`。
  之後補設或改設定：`powershell -ExecutionPolicy Bypass -File .\scripts\discord-bot.ps1 -Action Setup`
  （已填欄位按 Enter 保留）。token 只存在這台的 `discord-bot\.env`（ACL 已收緊），
  不在安裝包裡、不要外流。
- **看狀態**：狀態頁 `http://127.0.0.1:8787/` 有「Discord 機器人」列（在線/離線/未設定）；
  或 `scripts\discord-bot.ps1 -Action Status`。log 在 `logs\discord-bot.log`。
- **手動啟停**：`scripts\discord-bot.ps1 -Action Start|Stop|Restart`。
- **防火牆隔離**：若有套用 `firewall-isolation.ps1`，語音需 UDP 50000-65535 出站，
  腳本預設放行（不用錄音可加 `-NoDiscordVoice` 關閉）；舊規則請重跑腳本更新。
- **驗證**：設定完成後在 Discord 文字頻道打 `/meeting status`，有回應即在線且指令已註冊。

Discord bot 錄的會議經網站 Worker 上傳到本機檔案區（`storageDir\files\<fileId>`，與其他上傳檔案相同），
會議中繼資料另外登記在 `storageDir\meetings\<meetingId>\meta.json`（標題、起訖、時長、參與者、
完整錄音與轉錄分段的 `srv:` 引用、保存期限）。分段由 bot 端用其內附 ffmpeg 切好（預設每 10 分鐘一段、
16kHz mono MP3）再逐段上傳，本機不需額外轉檔；本機內附 ffmpeg 仍只用於影片轉檔。

- **config**（`config.json` 的 `meeting`，範例見 `config.example.json`，改完重啟生效）：
  `retentionDays` 保存天數（預設 30，屆期自動刪完整錄音＋分段＋meta）、
  `segmentMinutes` 分段分鐘（預設 10，僅供狀態顯示/與 bot 設定一致）、
  `sweepIntervalHours` 保存期限掃除間隔（預設 24；啟動時也會掃一次）。
- **Worker 派工**（經既有 poll 佇列，HMAC 簽章同其他 job）：`meeting-register`（登記 meta）、
  `meeting-delete`（手動刪除，連音檔一併刪）、`meeting-sweep`（立即掃除到期會議）。
  heartbeat capabilities 會回報 `meetings: true`。
- **刪除**：幹部在 Discord 用 `/meeting delete` 或網站後台刪除 → Worker 派 `meeting-delete`；
  保存期限到期由本機自動掃除。兩者都實際刪檔案並回報刪除清單，不假裝。
- **離線行為**：本機離線/tunnel 中斷時 bot 上傳會失敗並把錄音保留在 bot 本機 `pending-meetings/`，
  恢復後幹部用 `/meeting retry` 重傳；本機不需要（也無法）主動去拿。
- **備份注意**：`meetings\` 與 `files\` 都在 `storageDir` 內，備份/ACL 建議比照第十四節；
  錄音含隊員發言，保存期限與刪除屬於隊伍資料管理責任。
