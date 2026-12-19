// 站台圖示與靜態快取標頭測試（2026-12-16）。
// 背景：舊 favicon.ico 是建站工具預設紫色「d」512 PNG（89,865 bytes）
// 冒充 .ico，index.html 無 icon link、無 apple-touch-icon，推播 icon/badge
// 也用該圖；非 /assets 靜態檔（影片/圖示）快取為 max-age=0 每次回源驗證。
// 圖示由 scripts/gen-site-icons.py 以 og-image 視覺語言產生（暫代，
// 隊上提供正式 logo 後重新產生）。用法：node scripts/test-site-icons-cache.mjs
import { readFileSync } from "node:fs";
let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed++; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const readBuf = (p) => readFileSync(new URL("../" + p, import.meta.url));

// favicon.ico 必須是真 ICO（magic 00 00 01 00），含 16/32/48，且遠小於舊檔
const ico = readBuf("public/favicon.ico");
check("favicon.ico 為真 ICO 格式", ico[0] === 0 && ico[1] === 0 && ico[2] === 1 && ico[3] === 0);
const icoCount = ico.readUInt16LE(4);
const icoSizes = [];
for (let i = 0; i < icoCount; i++) icoSizes.push(ico[6 + i * 16] || 256);
check("favicon.ico 含 16/32/48", [16, 32, 48].every((s) => icoSizes.includes(s)), icoSizes.join("/"));
check("favicon.ico 小於 20KB（舊檔 89,865 bytes）", ico.length < 20480, ico.length + " bytes");

// PNG 圖示尺寸正確（IHDR 寬高在 offset 16/20）
function pngSize(p) {
  const b = readBuf(p);
  const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  return isPng ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null;
}
for (const [p, want] of [
  ["public/apple-touch-icon.png", 180],
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
  ["public/badge-96.png", 96],
]) {
  const s = pngSize(p);
  check(p + " 為 " + want + "x" + want + " PNG", !!s && s[0] === want && s[1] === want,
    s ? s.join("x") : "非 PNG");
}

// 頁面有宣告 icon（不再只靠瀏覽器慣例猜 /favicon.ico）
const index = read("index.html");
check("index.html 宣告 favicon.ico", index.includes('rel="icon" href="/favicon.ico?v=20261219"'));
check("index.html 宣告 icon-192", index.includes('href="/icon-192.png?v=20261219"'));
check("index.html 宣告 apple-touch-icon", index.includes('rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=20261219"'));
check("index.html 宣告隊徽 team-logo", index.includes('href="/team-logo.png"'));
check("JSON-LD Organization logo 為隊徽", index.includes('"logo":"https://frc7526.com/team-logo.png"'));
const privacy = read("public/privacy.html");
check("privacy.html 宣告 favicon 與 apple-touch-icon",
  privacy.includes('rel="icon" href="/favicon.ico?v=20261219"') && privacy.includes('rel="apple-touch-icon"'));

// 推播 icon/badge 改用正確圖示（badge 須透明底白字，不用不透明圖）
const sw = read("public/sw.js");
check("sw.js 推播 icon 用 icon-192", sw.includes('icon: "/icon-192.png?v=20261219"'));
check("sw.js 推播 badge 用 badge-96", sw.includes('badge: "/badge-96.png?v=20261219"'));
check("sw.js 不再引用 favicon.ico", !sw.includes("favicon.ico"));

// _headers：非雜湊靜態檔有快取，且原有安全標頭與 /assets、/sw.js 規則不變
const headers = read("public/_headers");
function ruleFor(path) {
  const m = headers.match(new RegExp("^" + path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\n((?:  .+\\n?)+)", "m"));
  return m ? m[1] : "";
}
for (const p of ["/videos/*", "/favicon.ico", "/apple-touch-icon.png", "/icon-192.png",
                 "/icon-512.png", "/badge-96.png", "/og-image.png"]) {
  check("_headers " + p + " 一週快取+SWR",
    ruleFor(p).includes("Cache-Control: public, max-age=604800, stale-while-revalidate=86400"));
}
for (const p of ["/privacy.html", "/privacy", "/robots.txt", "/sitemap.xml", "/manifest.webmanifest"]) {
  check("_headers " + p + " 一小時快取+SWR",
    ruleFor(p).includes("Cache-Control: public, max-age=3600, stale-while-revalidate=86400"));
}
check("_headers /assets 維持 immutable", ruleFor("/assets/*").includes("max-age=31536000, immutable"));
check("_headers /sw.js 維持 no-cache", ruleFor("/sw.js").includes("Cache-Control: no-cache"));
check("_headers 安全標頭仍在", headers.includes("Content-Security-Policy:") &&
  headers.includes("Strict-Transport-Security:") && headers.includes("X-Content-Type-Options: nosniff"));

// PWA manifest 完整性：index 有宣告、JSON 可解析、圖示引用實際存在且尺寸相符、
// 捷徑指向 App.tsx 真實路由（避免捷徑改名後 manifest 指向死路）
check("index.html 宣告 manifest", index.includes('rel="manifest" href="/manifest.webmanifest"'));
let manifest = null;
try { manifest = JSON.parse(read("public/manifest.webmanifest")); } catch { /* 下方斷言會失敗 */ }
check("manifest.webmanifest 為合法 JSON", !!manifest);
if (manifest) {
  check("manifest name/short_name/start_url/scope 齊全",
    !!manifest.name && !!manifest.short_name && manifest.start_url === "/" && manifest.scope === "/");
  for (const icon of manifest.icons ?? []) {
    const s = pngSize("public" + icon.src.split("?")[0]);
    check("manifest 圖示 " + icon.src + " 存在且尺寸=" + icon.sizes,
      !!s && icon.sizes === s[0] + "x" + s[1], s ? s.join("x") : "非 PNG/不存在");
  }
  check("manifest 含 192 與 512 圖示（可安裝門檻）",
    ["/icon-192.png", "/icon-512.png"].every((src) => (manifest.icons ?? []).some((i) => i.src.split("?")[0] === src)));
  const app = read("src/App.tsx");
  for (const sc of manifest.shortcuts ?? []) {
    check("manifest 捷徑 " + sc.url + " 為真實路由",
      app.includes('path="' + sc.url + '"') && !!sc.name);
  }
}

console.log(`\ntest-site-icons-cache: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
