# 會議 AI 紀錄 — Discord 開發者後台設定步驟（使用者操作）

> 目的：讓隊伍 Discord bot 能加入語音頻道錄音（`/meeting start|stop`），錄音經網站 Worker
> 上傳校內伺服器並切段供 AI 轉錄。本文件只需做一次；bot 程式在 `discord-bot/`，
> 校內伺服器端在 `server-package/`（見其 README「十五、會議錄音」章節）。

## 0. 前置

- 你是該 Discord 伺服器的管理員（或有「管理伺服器」權限）。
- 已有一個 Discord 應用程式（bot）——公告推播用的就是同一隻，不必新建。
  若還沒有：到 https://discord.com/developers/applications → **New Application** → 取名（如 `FRC 7526 Bot`）→ Create。

## 1. 開啟 Privileged Gateway Intents

1. Developer Portal → 你的應用程式 → 左側 **Bot**。
2. 往下找 **Privileged Gateway Intents** 區塊，開啟：
   - **Message Content Intent**（公告推播讀公告內容需要；沒開 bot 會登入失敗或推播空白）
   - **Server Members Intent**（選配但建議：錄音參與者名單顯示正確暱稱需要；沒開只會顯示 ID 或快取到的名字）
   - Presence Intent **不用開**。
3. 按 **Save Changes**。

> 語音接收本身（GuildVoiceStates）不是 Privileged Intent，不需在此開；程式已宣告。

## 2. 取得 / 確認 Bot Token

Bot 頁面 → **Reset Token** → 複製，填入 `discord-bot/.env` 的 `DISCORD_TOKEN`。
⚠️ Token 等同密碼：不要貼到聊天、截圖或 GitHub；重置後舊 Token 立即失效，bot 要重啟。

## 3. 邀請連結（scope 與權限）

1. 左側 **OAuth2 → URL Generator**。
2. **Scopes** 勾：`bot`、`applications.commands`（斜線指令需要後者）。
3. **Bot Permissions** 勾：
   - 文字：View Channels、Send Messages、Read Message History、Embed Links（選配）
   - 語音：**Connect**、**Speak**、**Use Voice Activity**
   - 不需要 Administrator，也不要勾 Manage Channels / Manage Roles 等管理權限（最小權限）。
4. 複製產生的 URL，在瀏覽器開啟 → 選隊伍伺服器 → 授權。
   - bot 已在伺服器裡的話，重新授權一次即可補上語音權限與 commands scope，不會踢掉原 bot。
5. 到伺服器「伺服器設定 → 角色」確認 bot 角色存在；再檢查要錄音的**語音頻道權限**（編輯頻道 → 權限）：
   bot 角色（或 @everyone）需允許 **Connect / Speak / Use Voice Activity**，且沒有被頻道覆寫拒絕。
   指令所在文字頻道需允許 bot **Send Messages**（知情同意公告發在那裡）。

## 4. 設定 .env 並啟動

在 `discord-bot/` 資料夾：複製 `.env.example` 為 `.env`，填 `DISCORD_TOKEN`、`BOT_SECRET`
（須與 Cloudflare Worker 的 `BOT_SECRET` 完全相同）、`ANNOUNCEMENT_CHANNEL_ID`、`DISCORD_GUILD_ID`；
會議錄音選填 `MEETING_RETENTION_DAYS`（預設 30）、`MEETING_SEGMENT_MINUTES`（預設 10）、
`MEETING_VOICE_CHANNEL_ID`（網站前端開始錄音未指定頻道時的預設語音頻道；前端逐場填的優先）。

```bash
npm install   # 第一次；含 @discordjs/voice、@discordjs/opus、prism-media、ffmpeg-static
npm start
```

看到 `Logged in as ...` 與 `Slash commands registered` 即上線。
bot 必須保持運行（關終端機/休眠就離線）；長期使用請放在常開的電腦上。

## 5. 使用（幹部限定）

只有具 **Manage Server（管理伺服器）或 Moderate Members（禁言成員）** 權限的幹部能操作錄音指令。

| 指令 | 說明 |
|---|---|
| `/meeting start [channel] [title]` | 先在文字頻道公告知情同意（誰開始、用途、保存期限、如何退出/停止），再加入語音頻道錄音；bot 狀態顯示「🔴 錄音中」 |
| `/meeting stop` | 離開語音、混音、切 10 分鐘段、上傳校內伺服器並回報網站 |
| `/meeting status` | 查看錄音中狀態與待重傳清單 |
| `/meeting retry [meeting_id]` | 重傳上傳失敗保留在 bot 本機的錄音 |
| `/meeting delete meeting_id` | 刪除該場錄音與轉錄分段（經網站派工校內伺服器） |
| `/record-start`、`/record-stop` | 舊指令別名，同上流程 |

也可從網站會議頁「開始錄音」：幹部勾選同意確認後，bot 會領取指令、公告知情同意並
加入指定（或預設）語音頻道錄音，結束後回網站產生逐字稿與 AI 紀錄；兩種入口的
會議編號與紀錄互通（契約見 `meeting-ai-contract.md`）。

錄音開始前公告後，不同意者離開語音頻道或靜音即可。校內伺服器離線時上傳會明確失敗、
檔案保留在 bot 本機 `pending-meetings/`，不會假裝成功；恢復後用 `/meeting retry`。

## 6. 常見問題

- **`/meeting` 指令沒出現**：邀請連結漏勾 `applications.commands`，重跑第 3 步；或 bot 未重啟（指令在啟動時註冊）。
- **bot 進不了語音 / 進去但沒錄到聲音**：頻道權限覆寫拒絕 Connect/Speak/Use Voice Activity；或發言者用了 Push-to-Talk 以外的方式但未被偵測——先確認 Discord 語音設定綠圈有亮。
- **啟動就登入失敗**：多半 Message Content Intent 沒開或 Token 錯誤（見第 1、2 步）。
- **上傳失敗「校內伺服器目前離線」**：校內伺服器/tunnel 未連通，錄音已保留本機，恢復後 `/meeting retry`；同時看校內伺服器狀態頁。
- **回報網站失敗**：`BOT_SECRET` 與 Worker 不一致，或 Worker 尚未部署 `/api/bot-meeting` 端點（部署順序：Worker 先、bot 後）。
