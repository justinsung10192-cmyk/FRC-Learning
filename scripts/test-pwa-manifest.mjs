// PWA manifest 測試（2026-12-16）。
// 背景：站台已有 192/512 圖示、theme-color、apple-touch-icon 與推播
// service worker，CSP 也已宣告 manifest-src 'self'，但缺
// manifest.webmanifest 與 <link rel="manifest">，瀏覽器無法把站台
// 當可安裝的 Web App（加入主畫面只有書籤、無 standalone 顯示與捷徑）。
// 用法：node scripts/test-pwa-manifest.mjs
import { readFileSync, existsSync } from "node:fs";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const readBuf = (p) => readFileSync(new URL("../" + p, import.meta.url));

// manifest 存在且是合法 JSON
check("public/manifest.webmanifest 存在", existsSync(new URL("../public/manifest.webmanifest", import.meta.url)));
let m = null;
try { m = JSON.parse(read("public/manifest.webmanifest")); } catch { /* 下方檢查會失敗 */ }
check("manifest 為合法 JSON", !!m && typeof m === "object");
m = m || {};

// 安裝所需欄位（Chrome installability：name/short_name、icons 192+512、
// start_url、display standalone/minimal-ui/fullscreen）
check("name 與 short_name 齊全", !!m.name && !!m.short_name, `${m.name} / ${m.short_name}`);
check("short_name 不過長（主畫面不截斷）", (m.short_name || "").length <= 12, m.short_name);
check("lang 為 zh-Hant-TW", m.lang === "zh-Hant-TW");
check("start_url 在 scope 內", m.start_url === "/" && m.scope === "/");
check("display 為 standalone", m.display === "standalone");
check("description 非空且不含營隊字樣", !!m.description && !m.description.includes("營隊"));

// theme/background 與 index.html 深色 theme-color、圖示底色一致
const index = read("index.html");
const darkTheme = index.match(/theme-color" media="\(prefers-color-scheme: dark\)" content="([^"]+)"/)?.[1];
check("theme_color 對齊深色 theme-color", !!darkTheme && m.theme_color === darkTheme, m.theme_color);
check("background_color 與 theme_color 一致（啟動畫面不閃色）", m.background_color === m.theme_color);

// icons：宣告尺寸與實際 PNG 尺寸相符、檔案存在、含 192 與 512
function pngSize(p) {
  const b = readBuf(p);
  const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  return isPng ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
}
const icons = Array.isArray(m.icons) ? m.icons : [];
check("icons 含 192x192 與 512x512",
  icons.some((i) => i.sizes === "192x192") && icons.some((i) => i.sizes === "512x512"));
for (const icon of icons) {
  const rel = "public" + icon.src;
  const [w, h] = (icon.sizes || "").split("x").map(Number);
  const actual = existsSync(new URL("../" + rel, import.meta.url)) ? pngSize(rel) : null;
  check(`icon ${icon.src} 存在且尺寸為 ${icon.sizes}`,
    !!actual && actual[0] === w && actual[1] === h && icon.type === "image/png",
    actual ? actual.join("x") : "缺檔或非 PNG");
}

// shortcuts：url 必須是 App.tsx 真實路由、圖示存在
const app = read("src/App.tsx");
const shortcuts = Array.isArray(m.shortcuts) ? m.shortcuts : [];
check("shortcuts 至少 1 條", shortcuts.length >= 1, `${shortcuts.length} 條`);
for (const s of shortcuts) {
  check(`shortcut「${s.name}」url ${s.url} 是真實路由`,
    !!s.name && !!s.url && app.includes(`path="${s.url}"`));
  check(`shortcut「${s.name}」圖示存在`,
    (s.icons || []).every((i) => existsSync(new URL("../public" + i.src, import.meta.url))));
}

// 頁面宣告：index 與 privacy 都連 manifest，iOS 加入主畫面 meta 齊全
check("index.html 宣告 manifest", index.includes('<link rel="manifest" href="/manifest.webmanifest" />'));
check("index.html mobile-web-app-capable", index.includes('name="mobile-web-app-capable" content="yes"'));
check("index.html apple-mobile-web-app-title 與 short_name 一致",
  index.includes(`name="apple-mobile-web-app-title" content="${m.short_name}"`));
check("privacy.html 宣告 manifest",
  read("public/privacy.html").includes('<link rel="manifest" href="/manifest.webmanifest" />'));

// _headers：manifest 一小時快取+SWR，CSP 允許 manifest-src 'self'（未放寬）
const headers = read("public/_headers");
const rule = headers.match(/^\/manifest\.webmanifest\n((?:  .+\n?)+)/m)?.[1] || "";
check("_headers /manifest.webmanifest 一小時快取+SWR",
  rule.includes("Cache-Control: public, max-age=3600, stale-while-revalidate=86400"));
check("CSP manifest-src 維持 'self'", headers.includes("manifest-src 'self'"));

// 部署腳本：manifest 以正確 MIME 上傳（octet-stream 會被瀏覽器拒用）
check("deploy-pages.py manifest MIME 為 application/manifest+json",
  read("scripts/deploy-pages.py").includes('rel.endswith(".webmanifest"): ct = "application/manifest+json"'));

console.log(`\ntest-pwa-manifest: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
