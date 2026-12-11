# FRC 7526 隊務與程式教學（整併版）

FRC 教學網站（A）× 7526s-online-home（B）整併後的單一網站。
風格與架構底子用 B（React + Vite + TypeScript + Tailwind + shadcn/ui），
後端一律 Cloudflare（Workers + D1）。
整併計畫見 `MERGE_PLAN.md`。

## 本機開發

```bash
npm install --legacy-peer-deps  # React 19 與 next-themes 0.3 的 peer 衝突，npm 需此旗標（B 原用 pnpm）
npm run dev        # http://localhost:8080，/api 代理到本機 wrangler dev :8787
npm run typecheck  # tsc --noEmit
npm run build      # vite build
```

`.env.example`：`VITE_API_BASE` 留空走 Vite proxy；部署時再設 Worker 網址。

## 帳號

免密碼（姓名＋Email），第一個建立的帳號自動成為初始管理者。
帳號狀態存在 localStorage（key：`frc.profile`）。
`profiles.role` 為 `admin | student`；B 的 `officer` 改用
`team_members.team_role='officer'` 表示，
`canModerate = role==='admin' || teamRole==='officer'`。

## API

唯一出口是 `src/lib/api.ts`（`apiGet`／`apiPost`／`apiPut`／`apiDelete`／
`apiUpload`），一律送 `X-Profile-Id` 表頭。
Worker 新端點（隊務）清單見 `MERGE_PLAN.md` §3。

## 注意

- 本機建置，不推 GitHub、不部署、不碰正式 D1。
- 全站程式碼不得出現該字樣（`.source-b` 參考目錄與既有計畫文件除外）。
- Realtime 已改為每 10 秒輪詢＋手動重新整理按鈕（白板、集思廣益）。
- GitHub 作業預覽沿用無 token 公開 API（60/hr 上限）。
- Drive 上傳需 Google OAuth secrets（Worker 端未設定時回 503），
  課程列表與 metadata 功能不受影響。
