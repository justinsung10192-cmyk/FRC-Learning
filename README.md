# FRC 程式教學網站

Java × WPILib 2026 × 2020 Infinite Recharge，從零到高手的互動教學網站。

## 功能

- **5 個階段、11 堂課**：Java 基礎、WPILib 基礎、Command-Based、感測器與 PID、2020 Infinite Recharge 實作。
- **動手寫程式**：每堂課有可編輯的 Java 起始程式與規則式程式檢查（正規表達式比對），檢查失敗會給提示。
- **測驗**：每堂課 2–3 題選擇題，答題後立即顯示正確答案與解說，成績會記錄在進度裡。
- **2D 模擬（共 5 個）**：底盤駕駛、PID 飛輪、自動模式、2020 射手、Limelight 瞄準，皆以 Canvas 實作。飛輪目標 3500 RPM 時會收斂到約 3475 RPM，不會出現異常數值。
- **帳號系統**：本站帳號，用姓名與 Email 建立帳號，免密碼，不連接任何外部帳號。第一個建立的帳號固定為初始管理者，之後的角色由管理者指派，建立帳號時不能自選角色。
- **管理後台**：出作業、收繳交、批改（0–100 分＋評語）、看全班完成率與測驗成績、管理帳號角色、環境設定（WPILib 版本、Java 版本、輪子直徑、齒輪比、飛輪最高轉速）。
- **AI 除錯**：使用者自備 OpenAI 相容 API Key 與端點，Key 只存在瀏覽器 localStorage，不上傳、不存資料庫；沒有設定 Key 時會顯示設定指引，仍可正常上課。

## 專案結構

```
frc-learning/
├── README.md                 專案說明與部署步驟
├── wrangler.toml             Workers 與 D1 設定
├── package.json              指令與 wrangler 依賴
├── frontend/
│   ├── index.html            頁面結構（課程、作業、管理後台、AI 除錯、部署指南）
│   ├── styles.css            樣式
│   ├── app.js                前端主程式（帳號、檢查、測驗、作業、管理、AI 除錯）
│   ├── curriculum.js         5 階段、11 堂課的完整課程資料
│   └── simulations.js        5 種 2D 模擬（Canvas）
├── worker/
│   └── src/index.js          Cloudflare Workers 後端 API
├── migrations/
│   └── 0001_init.sql         D1 建表 SQL（帳號、作業、繳交、進度、檢查紀錄、設定）
└── scripts/
    └── validate.mjs          完整性驗證腳本
```

## 後端 API

- `GET /api/health`：健康檢查
- `GET /api/profiles`、`POST /api/profiles`：帳號列表與建立
- `POST /api/profiles/:id/role`：管理者指派角色
- `GET /api/assignments`、`POST /api/assignments`：作業列表與建立
- `GET /api/submissions`、`POST /api/submissions`：繳交列表與繳交
- `POST /api/submissions/:id/grade`：批改（0–100 分＋評語）
- `GET /api/progress`、`POST /api/progress`：課程完成與測驗成績
- `POST /api/attempts`：程式檢查紀錄
- `GET /api/settings`、`POST /api/settings`：環境設定

後端沒有回應時，前端會自動改用瀏覽器 localStorage 備援，不影響上課。

## 本機驗證

```bash
node scripts/validate.mjs
```

驗證內容：階段 5 個、課程 11 堂、每堂課至少 3 項檢查、全部檢查規則 regex 可編譯且有提示、全部測驗 answerIndex 在選項範圍內且每題有解說、模擬共 5 個且種類不重複、飛輪目標 3500 RPM 收斂合理、全站檔案無禁止字樣。

## 部署步驟（五步）

1. **建立儲存庫**：把這個專案推到你的儲存庫 main 分支。
2. **建立 D1 資料庫**：執行 `npx wrangler d1 create frc-learning-db`，把回傳的 `database_id` 填入 `wrangler.toml`，再執行 `npx wrangler d1 migrations apply frc-learning-db --remote`。
3. **部署後端**：在專案根目錄執行 `npm install`，再執行 `npx wrangler deploy`，記下 Workers 的網址。
4. **部署前端**：執行 `npx wrangler pages deploy frontend --project-name frc-learning`，或在 Pages 後台把儲存庫連起來，建置目錄設為 `frontend`。
5. **設定與驗收**：把前端 `app.js` 的 `API_BASE` 改成你的 Workers 網址，重新部署；建立第一個帳號，它會自動成為初始管理者，再進管理後台確認作業、進度與環境設定都能正常運作。

## 安全提醒

本站帳號免密碼、後端不做身份驗證，僅供教學／小班內使用，請勿放敏感資料。角色指派只有簡易防護（呼叫者須帶管理者帳號 id），可被偽造，不是真正鑑權。

## 授權

本專案為教學用途，歡迎自由使用與修改。
