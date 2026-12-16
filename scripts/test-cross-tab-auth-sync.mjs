// 跨分頁登入同步測試（2026-12-17 持續優化）。
// 用法：node scripts/test-cross-tab-auth-sync.mjs
// 缺口：token/profile 存 localStorage、api.ts 每次請求即時讀 token，但
// ProfileContext 的 profile 只在掛載時載入且無 storage 監聽。另一分頁
// 登出或換帳號登入（共用教室電腦）時，本分頁畫面仍顯示舊身分、API 卻
// 已用新身分執行，繳交/進度會記在與畫面不同的人名下。
// 已修：ProfileProvider 監聽 storage 事件同步身分，快照比對防 refresh
// 迴圈；token 消失立即清身分、token 更換套快取後向後端驗證、僅 profile
// 快取變動只更新顯示不打 API。
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

const ctx = read("src/context/ProfileContext.tsx");
const api = read("src/lib/api.ts");
const guard = read("src/components/ProtectedRoute.tsx");

// 前提：api 每次請求即時讀 token（畫面身分與 API 身分可能不一致的根源）
check("api.ts 每次請求即時讀 token（缺口前提）",
  /const token = getToken\(\);/.test(api) && api.includes('headers["Authorization"]'));
check("TOKEN_KEY 由 api.ts 單一來源匯出並被 context 引用",
  api.includes('export const TOKEN_KEY = "frc.token"') &&
  /import \{[^}]*TOKEN_KEY[^}]*\} from "@\/lib\/api"/.test(ctx));

// storage 監聽與清理
check("ProfileProvider 監聽 storage 事件且卸載時移除",
  ctx.includes('window.addEventListener("storage", onStorage)') &&
  ctx.includes('window.removeEventListener("storage", onStorage)'));
check("只回應 token/profile/clear 三種鍵，其餘鍵忽略",
  ctx.includes("event.key !== null && event.key !== TOKEN_KEY && event.key !== LS_KEY"));

// 防迴圈：快照相同直接忽略；本分頁寫入後更新快照
check("快照相同忽略（防兩分頁 refresh 互相觸發迴圈）",
  ctx.includes("prev.token === next.token && prev.profileRaw === next.profileRaw"));
check("applyAuth/clearAuth/refresh/掛載寫入後皆更新快照（4 處）",
  (ctx.match(/rememberAuthSnapshot\(\);/g) || []).length === 4);
check("readAuthSnapshot 讀取有 try/catch 守衛",
  /function readAuthSnapshot\(\): AuthSnapshot \{\s*try \{/.test(ctx));

// 三種情境的處理
const handler = ctx.slice(ctx.indexOf("const onStorage"), ctx.indexOf('window.addEventListener("storage"'));
check("另一分頁登出（token 消失）立即清身分與停用原因",
  /if \(!next\.token\) \{\s*setProfile\(null\);\s*setDisabledReason\(null\);\s*setLoading\(false\);/.test(handler));
check("token 更換（換帳號）套快取後向後端驗證 refresh",
  handler.includes("if (!prev || prev.token !== next.token) void refresh();") &&
  handler.includes("setProfile(cached)"));
check("僅 profile 快取變動只更新顯示、不打 API（refresh 僅快取缺失與 token 更換 2 處）",
  (handler.match(/void refresh\(\);/g) || []).length === 2 &&
  /if \(cached\) \{\s*setProfile\(cached\);\s*\} else \{[^}]*void refresh\(\);[^}]*return;\s*\}/.test(handler));
check("token 先到、profile 快取未跟上時進 loading 而非被守衛導去登入頁",
  handler.includes("setLoading(true);") && guard.includes("if (loading)"));
check("同步處理不寫 localStorage（不新增裸寫入）",
  (ctx.match(/localStorage\.(?:setItem|removeItem)/g) || []).length === 2 &&
  !/localStorage\.(?:setItem|removeItem)/.test(handler));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
