# FRC 7526 Discord 機器人

這個機器人負責兩件事：

1. **公告推播**：公告頻道有新訊息時，自動透過網站後端（Cloudflare Worker）向所有已開啟通知的隊員發送 Web Push 推播。
2. **會議錄音**：在語音頻道使用 `/record-start`、`/record-stop` 斜線指令錄音，混音成 MP3 後上傳到 Google Drive，並自動在網站「課程」區建立一筆錄音紀錄。（Discord 機器人只能錄聲音，無法錄影。）

## 前置需求

- **Node.js 20 或 22 LTS**（到 https://nodejs.org 下載 LTS 版安裝，安裝後在終端機輸入 `node -v` 確認版本；不建議用最新版 Node，語音模組可能還沒有對應的預編譯包，會導致 `npm install` 失敗）
- 一個 Discord 應用程式（機器人），且已邀請進隊伍伺服器
- 網站後端（Cloudflare Worker `frc-learning-api`）已設定 `BOT_SECRET`

## 安裝

在這個資料夾裡開啟終端機（Windows 可在資料夾空白處按右鍵 →「在終端機中開啟」），執行：

```bash
npm install
```

只需要第一次執行，之後不用重跑。

## 設定 .env

1. 把 `.env.example` 複製一份，改名為 `.env`。
2. 用記事本開啟 `.env`，把每一項填好：
   - `DISCORD_TOKEN`：Discord Developer Portal → 你的應用程式 → Bot → Reset Token 取得。
   - `BOT_SECRET`：自己想一組隨機字串，必須和 Cloudflare Worker 後台設定的 `BOT_SECRET` **完全相同**。
   - `ANNOUNCEMENT_CHANNEL_ID`：公告頻道的 ID。先在 Discord 設定 → 進階 → 開啟「開發者模式」，再對公告頻道按右鍵 →「複製頻道 ID」。
   - `DISCORD_GUILD_ID`：對伺服器圖示按右鍵 →「複製伺服器 ID」。
   - `API_BASE_URL`：網站後端網址，預設值不用改。

⚠️ `.env` 裡有密鑰，不要上傳到 GitHub、不要截圖、不要傳給別人。

## 啟動

```bash
npm start
```

看到 `Logged in as ...` 和 `Slash commands registered` 就代表成功上線。停止機器人按 `Ctrl + C`。

**重要：機器人必須保持運行才會在線。** 關掉終端機、電腦休眠或關機，機器人就會離線，公告推播和錄音都會停。要長期使用，請讓它跑在一台一直開著的電腦上。

## 使用方式

- **公告推播**：直接在公告頻道發訊息即可，隊員手機／瀏覽器會收到推播（前提是隊員有在網站開啟通知）。
- **錄音**：先加入語音頻道，輸入 `/record-start` 開始錄製；結束時輸入 `/record-stop`，機器人會混音、上傳，並回覆完成訊息，錄音會出現在網站「課程」區。

## 常見錯誤

- **啟動時顯示「缺少必要設定」**：`.env` 有欄位沒填，照訊息提示補上。
- **「Discord 登入失敗」／ Token 錯誤**：`DISCORD_TOKEN` 填錯、多了空格，或 Token 已被重置。回 Developer Portal 重新 Reset Token，再更新 `.env`。
- **機器人在線但公告沒推播**：多半是 Developer Portal 的 Bot 頁面沒有開啟 **Message Content Intent**（Privileged Gateway Intents 區塊），開啟後重新啟動機器人。也確認 `ANNOUNCEMENT_CHANNEL_ID` 是公告頻道的 ID。
- **`/record-start` 沒反應或進不了語音頻道**：機器人權限不足。邀請機器人時需要 Send Messages、Read Message History、View Channels、Connect、Speak 權限；也要確認該語音頻道的權限設定有允許機器人身分組加入和說話。
- **錄音上傳失敗／公告推播回傳未授權**：`BOT_SECRET` 和 Cloudflare Worker 後台設定的不一致，或後端還沒設定 `BOT_SECRET`。
