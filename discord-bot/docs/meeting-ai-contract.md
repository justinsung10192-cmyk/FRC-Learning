# 會議 AI 整合契約（bot / Worker / 校內伺服器 / 前端，2026-12-19 對齊）

四方共用同一主鍵 `meetingId`，格式 `mtg_YYYYMMDDTHHMMSS_8hex`（UTC）。
兩條開始入口都匯流到同一張 `meetings` 列、同一套回報事件：

| 入口 | meetingId 由誰產生 | 流程 |
|---|---|---|
| Discord `/meeting start` | bot 自產 | bot 公告知情同意 → 加入語音 → `POST /api/bot-meeting {event:"started"}` 建列 → 停止後上傳 → `completed` |
| 網站前端「開始錄音」 | Worker 產生（同格式） | 前端勾選同意確認 → `POST /api/meetings/ai/start {consentAnnounced:true, title?, voiceChannelId?}` 建列並排 job `meeting-record-start` → bot 輪詢領 job → 公告同意、加入語音 → 以同一 meetingId 回報 `started`/`completed` |

前端未填 `voiceChannelId` 時 bot 用其 `.env` 的 `MEETING_VOICE_CHANNEL_ID`；
兩者皆無（或已有錄音進行中、加入語音失敗）bot 回報 `failed` 並在頻道明示，
網站該場會議顯示失敗，不會假裝錄音中。前端停止排 job `meeting-record-stop`
（含 meetingId），bot 領到且與進行中錄音相符才停止。

## 1. Bot 事件回報 `POST /api/bot-meeting`

Header：`x-bot-secret: <BOT_SECRET>`（或校內伺服器 HMAC 簽章）。
全站門鎖開啟時仍放行（機器對機器）。JSON body：

```json
{
  "event": "started | stopped | completed | failed | delete-requested",
  "meetingId": "mtg_20261219T213045_a1b2c3d4",
  "title": "Discord 會議錄音",
  "guildId": "…", "voiceChannelId": "…", "voiceChannelName": "會議室",
  "textChannelId": "…",
  "startedBy": { "id": "…", "name": "幹部甲" },
  "startedAt": "2026-12-19T13:30:45.000Z",
  "endedAt": "2026-12-19T13:45:45.000Z",
  "durationSec": 900,
  "retentionDays": 30,
  "expiresAt": "2027-01-18T13:30:45.000Z",
  "participants": [{ "id": "…", "name": "幹部甲" }],
  "fileRef": "srv:<32hex fileId>",
  "segments": [{ "index": 0, "startSec": 0, "durationSec": 600, "fileRef": "srv:<32hex>" }],
  "error": "failed 時的錯誤訊息",
  "requestedBy": { "id": "…", "name": "幹部甲" }
}
```

各事件語意（Worker `worker/src/meeting-ai.js` `handleBotMeetingEvent`）：

- `started`：建列（`source=discord_ai, status=recording`，頻道/參與者/保存期限/
  同意公告時間=startedAt）或更新既有列（前端先建列、重送皆冪等，狀態不倒退）。
  新建只接受 `mtg_` 格式 id；打到手動會議回 409。
- `stopped`：記錄 `endedAt/durationSec`，狀態維持 `recording` 等上傳完成。
- `completed`：存 `fileRef`+`segments`+參與者 → `recorded`，並派
  `meeting-register` job 給校內伺服器登記 meta。重送冪等（`duplicate:true`，
  補派 register）。回 `{ok, meetingId, status, segments, registered}`；
  `registered:false` 表示校內伺服器當下離線未登記（參照已存 D1，重送 completed 補派）。
- `failed`：→ `failed` + `error_message`（未知會議補建 failed 列讓幹部看得到；
  已 transcribed/draft/published 回 409 不倒退）。
- `delete-requested`：派 `meeting-delete` job（payload 含完整錄音+分段
  `fileRefs`）給校內伺服器，派工成功才清 D1 參照；伺服器離線回
  `503 server_offline` 保留參照，bot 明示未刪除、可重試。逐字稿不在此刪除
  （網站會議頁另有刪除逐字稿）。

## 2. 音檔上傳 `POST /api/bot-ingest`（multipart，`x-bot-secret`）

欄位：`title`、`fileName`、`fileType`（audio/*）、`file`，會議錄音另帶
`meetingId`、`kind=meeting-full|meeting-segment`，分段再帶
`segmentIndex`/`segmentStartSec`/`segmentDurationSec`。
回 `{ok:true, fileId:"srv:<id>", meetingId, kind, segmentIndex}`，
**不建 courses 列**（會議列由 `completed` 事件建立/更新）。
無 `kind` 的舊上傳維持原行為（建 courses 列），相容舊 bot。
校內伺服器離線回 503，bot 保留本機 pending 檔供 `/meeting retry`。

## 3. Bot 領取網站錄音指令

- `POST /api/bot-meeting/poll {}`（`x-bot-secret`）→
  `{ok:true, job:{id, type:"meeting-record-start|meeting-record-stop", payload} | null}`。
  payload（start）：`{meetingId, title, voiceChannelId, textChannelId,
  retentionDays, consentAnnouncedAt, requestedBy}`；stop：`{meetingId, requestedBy}`。
  job 存 `server_jobs`（TTL 10 分鐘，bot 預設每 5 秒輪詢 `MEETING_POLL_MS`）；
  校內伺服器 poll 已排除此二型別，不會互相搶 job。
- `POST /api/bot-meeting/ack {jobId, ok, error?}` 回報執行結果（冪等）。

## 4. 校內伺服器 jobs（Worker 經 poll 派工，`server-package`）

| job | 觸發時機 | payload |
|---|---|---|
| `meeting-register` | bot `completed` | `{meetingId,title,startedAt,endedAt,durationSec,participants,fileRef,segments,retentionDays,expiresAt}` → 寫 `storageDir/meetings/<meetingId>/meta.json` |
| `meeting-delete` | bot `delete-requested` | `{meetingId, fileRefs[]}` → 刪 meta 目錄 + 完整/分段音檔 |
| `meeting-sweep` | Worker 保存期限 cron 清理到期會議時 | `{}` → 掃除到期 meta+音檔（伺服器自身亦定期 sweep） |

## 5. 轉錄（Worker，幹部自備 Groq/OpenAI Whisper 金鑰）

`POST /api/meetings/:id/ai/transcribe`：有 `segments` 時逐段下載 Whisper
轉錄、依 `startSec` 加 `[mm:ss]` 標記合併（完整錄音再長不受 25MB 上限）；
無分段才讀完整檔，>24MB 回 `413 recording_too_large` 並提示分段上傳。
逐字稿也可由 bot 分段上傳：`POST /api/meetings/:id/ai/bot/transcript-chunk`
（seq 冪等），錄音完成也可走舊路徑
`POST /api/meetings/:id/ai/bot/recording-complete`（接受 segments、同樣派 register）。

## 6. 前端 / 發布

- 開始：`POST /api/meetings/ai/start` 必帶 `consentAnnounced:true`
  （勾選「已告知所有與會者並取得錄音同意」），未帶回 `400 consent_required`。
- 編輯：AI 草稿 `PATCH /api/meetings/:id`，手動會議 `PUT /api/meetings/:id`
  兩者並存（同一路徑不同 method）。
- 發布：`POST /api/meetings/:id/ai/publish` 同步 Discord，連結為深連結
  `https://frc7526.com/meetings?meeting=<id>`，前端開啟對應會議詳情。
