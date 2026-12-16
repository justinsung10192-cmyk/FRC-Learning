# FRC 模擬伺服器部署說明

學員在網站上寫的 Java 程式，由這台伺服器真編譯、真執行 harness 行為模擬後回傳判定。
**沒架這台也沒關係**：網站會自動改走瀏覽器備援模式；架好後在網站端設兩個 secret 就切換成伺服器模式，學員端不用改任何東西。

架構：`網站 Worker → (HTTPS + X-Sim-Secret) → Caddy 反向代理 → sim-server 容器 (Node) → harness.jar (Java 21)`

## 先講安全（重要）

學員程式會在 sim-server **容器內**編譯執行。這是設計如此，但要清楚邊界：

- 容器以非 root（uid 10001）跑、唯讀檔案系統、`/tmp` 為 tmpfs、drop 全部 capabilities、
  `no-new-privileges`，compose 已設 `mem_limit: 1g`、`cpus: 1.5`、`pids_limit: 128`，
  且只接 Docker internal 網路（學員程式無法對外連線/SSRF；入站走 127.0.0.1 port 給 Caddy）。
- 服務本身有：secret 驗證（timing-safe 比對）、lessonId 白名單（15 課）、code 上限 30000 字元、
  子程序 20 秒逾時強制砍除、JVM `-Xmx160m`、輸出上限、同時最多 4 個並發（超過回 429）；
  harness 另擋反射/檔案/網路 API 與 harness 內部類別（防竄改模擬狀態）。
- **但容器不是虛擬機**：核心漏洞理論上可逃逸。建議這台主機**專門跑這個服務**，
  不要同時放個人檔案、其他網站或重要資料；主機層級再開防火牆，只放行 80/443（與 SSH）。
- secret 產生：`openssl rand -hex 32`。secret 只放主機的 `.env` 與網站端 secret，
  不要 commit 進 git、不要貼在聊天或文件裡。外洩就換一組（兩邊同步改）即可。
- log 不會記錄 secret 與學員程式碼。

## 三種主機選擇

| 方案 | 費用 | 適合 | 注意 |
|---|---|---|---|
| VPS（推薦） | 約每月 5–10 美元 | 最省事、固定 IP、24 小時在線 | 選 2GB RAM 以上、Ubuntu 24.04/22.04；地區選日本/新加坡延遲較低 |
| Oracle Cloud Always Free | 免費 | 預算零 | ARM（Ampere）映像相容性見下；免費額度申請常被拒/回收，要有備案 |
| 家中電腦 | 電費 | 先試用、課堂內網 | 需通道（見下）；電腦關機 = 伺服器模式停用（網站自動備援，不會壞） |

### Oracle Cloud Always Free 注意事項

- Always Free 的 Ampere A1 是 **ARM64**。本專案映像（node:22、eclipse-temurin:21）都有 arm64 版，
  在 ARM 主機上 `docker compose build` 會自動拉 arm64 映像，一般可直接跑。
- **Judge0 官方映像只有 x86_64**，ARM 上跑不了（或需模擬、極慢）。ARM 主機就只跑 sim-server，
  Judge0 備援維持用雲端服務。
- 免費實例可能因閒置被回收；網站有備援模式，所以回收只是退回瀏覽器模式，不影響上課。

### 家中電腦 + 通道注意事項

- 家用網路通常沒有固定 IP、且可能在 CGNAT 後面，**不要**直接把 port 對外開。
- 用通道把本機 8080 暴露成 HTTPS 網址，例如 Cloudflare Tunnel（免費）或 Tailscale Funnel。
  通道網址就是網站端要填的 `SIM_SERVER_URL`。
- 電腦睡眠/關機時網站自動退回備援模式；上課前先確認電腦開著、Docker 在跑。
- Windows/Mac 裝 Docker Desktop 即可；但學員程式在容器內執行，仍建議不要在放重要資料的
  個人電腦上長期對外提供服務。

## 安裝與啟動（VPS / Linux）

```bash
# 1. 安裝 Docker（Ubuntu/Debian 官方腳本；或照 docs.docker.com 裝）
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # 重新登入後生效

# 2. 取得專案，進 server 目錄
git clone <專案 repo> && cd <專案>/server

# 3. 設定 secret（.env 不要 commit）
echo "SIM_SERVER_SECRET=$(openssl rand -hex 32)" > .env
chmod 600 .env
cat .env   # 記下這組值，網站端要填同一組

# 4. 建置並啟動（第一次會編譯 harness，約幾分鐘）
docker compose up -d --build

# 5. 健康檢查
curl http://127.0.0.1:8080/health
# 預期：{"ok":true,"mode":"server"}

# 6. 試跑一課（把 secret 換成 .env 裡的值）
curl -X POST http://127.0.0.1:8080/api/sim/run \
  -H 'content-type: application/json' \
  -H "X-Sim-Secret: <你的 secret>" \
  -d '{"lessonId":"wpilib-1","code":"package frc.robot.subsystems; public class DriveSubsystem {}"}'
```

compose 預設只綁 `127.0.0.1:8080`，外面連不進來，必須經過下面的 HTTPS 反向代理
（或通道）。這是刻意的：secret 不能走明文 HTTP。

## HTTPS 反向代理（Caddy 範例）

需要一個網域（或子網域）指向這台主機。Caddy 會自動申請 Let's Encrypt 憑證：

```bash
# 安裝 Caddy（照 caddyserver.com 的 Ubuntu 步驟），然後：
sudo tee /etc/caddy/Caddyfile <<'EOF'
sim.example.com {
    reverse_proxy 127.0.0.1:8080
}
EOF
sudo systemctl reload caddy
curl https://sim.example.com/health
```

防火牆只放行 22/80/443（例如 `sudo ufw allow 22,80,443/tcp && sudo ufw enable`）。
8080 不要對外開。

## 網站端切換（設兩個 secret 即完成）

在網站專案（Cloudflare Worker）設定：

```bash
npx wrangler secret put SIM_SERVER_URL      # 例：https://sim.example.com
npx wrangler secret put SIM_SERVER_SECRET   # 與主機 .env 同一組
```

- 兩個都設好且連得上 → 課程驗收走伺服器模式（畫面徽章顯示「伺服器」）。
- 未設定 / 主機關機 / 逾時 → 自動退回瀏覽器備援（徽章顯示「備援」），不用改程式。
- 要停用伺服器模式：刪掉任一 secret 即可（`npx wrangler secret delete SIM_SERVER_URL`）。

## 更新方式

```bash
cd <專案> && git pull
cd server && docker compose up -d --build
curl http://127.0.0.1:8080/health
```

換 secret：改 `.env` 後 `docker compose up -d`，並同步更新網站端 `SIM_SERVER_SECRET`。

## Judge0 自架（選用，判題備援）

`/oj` 判題目前用免費 Judge0 雲端。若要自架備援，compose 已附 profile `judge0`
（官方結構：judge0/judge0:1.13.1 + PostgreSQL 16.2 + Redis 7.2.4）：

```bash
cp judge0.conf.example judge0.conf
# 編輯 judge0.conf：REDIS_PASSWORD、POSTGRES_PASSWORD、AUTHN_TOKEN 全部改成隨機值
# （openssl rand -hex 24），judge0.conf 不要 commit
docker compose --profile judge0 up -d judge0-db judge0-redis
sleep 10
docker compose --profile judge0 up -d
curl http://127.0.0.1:2358/about
```

注意事項：

- **必須改密碼**：範例值等於沒密碼；`AUTHN_TOKEN` 沒設時任何連得到的人都能送程式執行。
- Judge0 server/workers 需要 `privileged: true`（官方設計），且主機需 **cgroup v1**；
  Ubuntu 22.04+ 預設 v2，要改 GRUB（`systemd.unified_cgroup_hierarchy=0`）後重開機。
  這也是建議 Judge0 與 sim-server 分開主機、或至少清楚知道風險的原因。
- Judge0 映像只有 x86_64，ARM 主機（如 Oracle Always Free）跑不了。
- 2358 port 預設只綁本機；對外一樣要走 HTTPS 反向代理。
- 網站端切換：在 Worker secret `JUDGE0_KEYS` 加入一組物件
  `{ "label": "self-host", "baseUrl": "https://<自架網址>", "authToken": "<AUTHN_TOKEN>" }`
  即可與雲端組一起分流（`weight` 可給大一點當主力）；移除該組就切回雲端。
  詳見 `docs/Judge0多帳號分流.md`。

## 環境變數一覽（sim-server）

| 變數 | 預設 | 說明 |
|---|---|---|
| `SIM_SERVER_SECRET` | （必填） | 未設定或 <16 字元，服務拒絕啟動 |
| `PORT` | 8080 | 監聽 port |
| `SIM_MAX_CONCURRENT` | 4 | 同時執行上限，超過回 429 |
| `SIM_TIMEOUT_MS` | 20000 | 單次模擬逾時（毫秒），逾時回 504 |
| `SIM_MAX_CODE_CHARS` | 30000 | code 字元上限，超過回 413 |
| `SIM_JAVA_XMX` | 160m | harness JVM 記憶體上限 |
| `HARNESS_JAR` / `JAVA_BIN` | /app/harness.jar / java | 一般不用改 |

## 故障排除

- `docker compose up` 報 SIM_SERVER_SECRET 未設定 → `.env` 沒建或不在 server 目錄下。
- `/health` 連不上 → `docker compose ps` 看狀態、`docker compose logs sim-server` 看 log；
  服務若因 secret 太短拒絕啟動，log 會明講。
- 網站一直顯示「備援」 → 依序查：主機 health 是否正常、HTTPS 網址瀏覽器開不開、
  網站兩個 secret 是否都設了、secret 兩邊是否一致（401 會退回備援）。
- 回 429 → 同時太多人送出；稍等再試，或調高 `SIM_MAX_CONCURRENT` 並同步調 compose 的
  `mem_limit`/`cpus`（每個並發約需 256MB+ JVM 額外開銷）。
- 回 504 → 學員程式跑太久（常見無窮迴圈），屬正常保護。
- build 失敗說找不到 harness → `server/harness/` 需有原始碼（src/）、build.sh 或預建 harness.jar，
  見 `build-harness.sh` 的三種支援佈局。

## 本機開發測試（不需 Docker）

```bash
node server/test-server.mjs   # 假 harness 驗證 API 行為：secret、白名單、逾時、並發 429 等
```
