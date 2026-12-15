// reduced-motion 補齊＋表單錯誤無障礙關聯測試（2026-12-15 持續優化）。
// 用法：node scripts/test-motion-form-a11y.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { scrollBehaviorFor } from "../src/lib/motion.ts";
import {
  authErrorFieldId, fieldErrorProps, memberErrorFieldId, passwordChangeErrorFieldId,
} from "../src/lib/form-errors.ts";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

console.log("\n== scrollBehavior helper ==");
check("reduced 時 auto（不平滑）", scrollBehaviorFor(true) === "auto");
check("一般使用者維持 smooth", scrollBehaviorFor(false) === "smooth");
const motion = read("src/lib/motion.ts");
check("helper 讀 matchMedia prefers-reduced-motion",
  motion.includes('matchMedia("(prefers-reduced-motion: reduce)")'));

// 全站 JS 不得再有寫死的 smooth（CSS scroll-behavior 由 globals 媒體查詢處理）
function walk(dir) {
  return readdirSync(new URL("../" + dir, import.meta.url), { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}
const srcFiles = walk("src").filter((f) => /\.(ts|tsx)$/.test(f));
const hardSmooth = srcFiles.filter((f) => read(f).includes('behavior: "smooth"'));
check("全站無寫死 behavior smooth", hardSmooth.length === 0, hardSmooth.join(","));
const admin = read("src/pages/admin/SiteContentAdmin.tsx");
check("SiteContentAdmin 4 處改用 scrollBehavior()",
  (admin.match(/behavior: scrollBehavior\(\)/g) || []).length === 4
  && admin.includes('from "@/lib/motion"'));

console.log("\n== globals.css reduced-motion 全域降級 ==");
const css = read("src/globals.css");
const rm = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
check("全域 animation/transition 近乎瞬間（保留結束事件）",
  rm.includes("animation-duration: 0.01ms !important")
  && rm.includes("transition-duration: 0.01ms !important")
  && rm.includes("animation-iteration-count: 1 !important"));
check("spinner 例外放慢不消失", rm.includes(".animate-spin")
  && rm.includes("animation-duration: 2.4s !important")
  && rm.includes("animation-iteration-count: infinite !important"));
check("skeleton 脈衝停靜態", rm.includes(".animate-pulse { animation: none !important; }"));
check("官網既有降級保留", rm.includes(".official-reveal") && rm.includes("html { scroll-behavior: auto; }"));
check("一般使用者 smooth 不受影響", css.includes("scroll-behavior: smooth;"));

console.log("\n== 表單錯誤欄位判定（文案不變、只判定）==");
check("註冊姓名", authErrorFieldId("請輸入姓名") === "account-name");
check("註冊密碼太短", authErrorFieldId("密碼至少需要 8 個字") === "account-password");
check("註冊密碼不一致→第二次欄位", authErrorFieldId("兩次輸入的密碼不一致") === "account-password2");
check("註冊缺金鑰", authErrorFieldId("請輸入加入金鑰（向管理者取得）") === "account-team-key");
check("金鑰不正確", authErrorFieldId("加入金鑰不正確，請向管理者取得正確金鑰後再註冊。") === "account-team-key");
check("Email 已有帳號（含金鑰字樣仍判 Email）",
  authErrorFieldId("此 Email 已有待啟用帳號，請用原密碼加加入金鑰重新註冊，或聯絡管理者。") === "account-email");
check("Email 格式", authErrorFieldId("Email 格式不正確。") === "account-email");
check("Email 或密碼不正確→不硬掛", authErrorFieldId("Email 或密碼不正確。") === null);
check("登入鎖定→不硬掛", authErrorFieldId("登入失敗次數過多，請稍後再試。") === null);
check("無錯誤→null", authErrorFieldId(null) === null);
check("改密碼：新密碼太短", passwordChangeErrorFieldId("新密碼至少需要 8 個字") === "account-new-password");
check("改密碼：不一致→第二次", passwordChangeErrorFieldId("兩次輸入的新密碼不一致") === "account-new-password2");
check("改密碼：目前密碼不正確", passwordChangeErrorFieldId("目前密碼不正確。") === "account-current-password");
check("改密碼：新舊相同→新密碼欄", passwordChangeErrorFieldId("新密碼不可與目前密碼相同。") === "account-new-password");
check("學號錯誤", memberErrorFieldId("學號格式不正確") === "account-student-id");
check("頭像網址錯誤", memberErrorFieldId("頭像網址不正確") === "account-avatar-url");
check("不明錯誤→null", memberErrorFieldId("更新失敗，請稍後再試") === null);

console.log("\n== fieldErrorProps ==");
const hit = fieldErrorProps("密碼至少需要 8 個字", "account-auth-error", "account-password", "account-password");
check("出錯欄位掛 aria-invalid+describedby",
  hit["aria-invalid"] === true && hit["aria-describedby"] === "account-auth-error");
check("非出錯欄位不掛", Object.keys(fieldErrorProps("x", "e", "account-email", "account-password")).length === 0);
check("無錯誤不掛", Object.keys(fieldErrorProps(null, "e", "account-email", null)).length === 0);

console.log("\n== Account.tsx 接線 ==");
const acct = read("src/pages/Account.tsx");
for (const id of ["account-auth-error", "account-name-error", "account-member-error", "account-password-change-error"]) {
  check(`錯誤訊息 id ${id}（role=alert 保留）`,
    acct.includes(`id="${id}" role="alert"`));
}
check("11 個欄位接 fieldErrorProps",
  (acct.match(/\{\.\.\.fieldErrorProps\(/g) || []).length === 11,
  String((acct.match(/\{\.\.\.fieldErrorProps\(/g) || []).length));
check("驗證邏輯/文案未動",
  acct.includes('throw new Error("請輸入姓名")')
  && acct.includes('throw new Error("兩次輸入的密碼不一致")')
  && acct.includes('setPasswordError("新密碼至少需要 8 個字")')
  && acct.includes("await register(email, name, password, teamKey)")
  && acct.includes("await login(email, password)"));
check("載入 spinner 裝飾隱藏＋狀態朗讀",
  acct.includes('aria-hidden="true" className="h-8 w-8 animate-spin')
  && acct.includes('<p role="status" aria-busy="true" className="text-sm text-muted-foreground">確認登入狀態中…</p>'));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
