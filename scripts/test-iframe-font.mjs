// iframe loading/title 與字型載入盤點測試（2026-12-15 持續優化）。
// iframe：全站僅課程對話框 2 個（Drive 影片/PDF 預覽），皆為使用者主動開啟的
// 對話框主內容 -> loading="eager" 明示（不 lazy，否則點開還要等）；
// title 帶類型前綴＋未命名 fallback，螢幕閱讀器可辨識；
// sandbox/referrerPolicy 不加（Drive 預覽需其自身權限，加了可能弄壞嵌入，僅盤點記錄）。
// 字型：無外部 webfont（不加中文 webfont、零載入負擔），系統堆疊明示繁中優先序；
// index.html 不得出現 Google Fonts 等外部字型連結，preconnect 僅 API。
// 用法：node scripts/test-iframe-font.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), "utf8");

function tsxFiles(dir) {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(join(root, p)).isDirectory()) return tsxFiles(p);
    return n.endsWith(".tsx") ? [p] : [];
  });
}
function tagsOf(src, tag) {
  const tags = [];
  let i = 0;
  while ((i = src.indexOf("<" + tag, i)) >= 0) {
    const end = src.indexOf(">", i);
    tags.push(src.slice(i, end + 1));
    i = end + 1;
  }
  return tags;
}

console.log("\n== 全站 <iframe> 盤點 ==");
const byFile = {};
let total = 0;
for (const f of tsxFiles("src")) {
  const tags = tagsOf(read(f), "iframe");
  if (tags.length) byFile[f] = tags;
  total += tags.length;
}
check("全站 <iframe> 總數", total === 2, String(total));
check("iframe 僅在 Courses.tsx", Object.keys(byFile).join() === "src/pages/Courses.tsx", Object.keys(byFile).join());
for (const [f, tags] of Object.entries(byFile)) {
  tags.forEach((t, i) => {
    check(`${f} iframe#${i + 1} 有 title`, /\btitle=/.test(t));
    check(`${f} iframe#${i + 1} title 有未命名 fallback`, t.includes("未命名課程"));
    check(`${f} iframe#${i + 1} loading 明示 eager（對話框主內容）`, t.includes('loading="eager"'));
    check(`${f} iframe#${i + 1} 無 sandbox（不弄壞 Drive 嵌入）`, !/\bsandbox=/.test(t));
  });
}
const courses = read("src/pages/Courses.tsx");
check("影片 iframe title 帶類型前綴", courses.includes("課程影片："));
check("PDF iframe title 帶類型前綴", courses.includes("課程文件（PDF）："));
check("影片 iframe allow 含 fullscreen", courses.includes('allow="autoplay; encrypted-media; fullscreen"'));
check("影片 iframe allowFullScreen", courses.includes("allowFullScreen"));
// <video> 盤點（2026-12-17 判讀）：共 3 處各 1 個——TrackLessonPage AI 示範
// （preload none、不自動播放）、Courses 課程影片（使用者點開、preload metadata）、
// robot-game 玩法說明（靜音自動播放、prefers-reduced-motion 時不自動播放、
// 有中文字幕 track）。三者皆原生 controls/playsInline/poster/可辨識名稱；
// 仍不得出現 <audio>/<embed>/<object>。
const videoFiles = tsxFiles("src").filter((f) => /<video[\s>]/.test(read(f))).sort();
check("全站 <video> 恰為已盤點三處各 1 個",
  videoFiles.join() === "src/components/robot-game.tsx,src/pages/Courses.tsx,src/pages/learn/TrackLessonPage.tsx"
  && videoFiles.every((f) => (read(f).match(/<video[\s>]/g) || []).length === 1),
  videoFiles.join());
for (const f of videoFiles) {
  const t = tagsOf(read(f), "video")[0] || "";
  check(`${f} video 有原生 controls（鍵盤可操作）`, /\bcontrols\b/.test(t));
  check(`${f} video playsInline（iPhone 不強制全螢幕）`, t.includes("playsInline"));
  check(`${f} video 有 poster`, /\bposter=/.test(t));
  check(`${f} video 有可辨識名稱（aria-label/title）`, /aria-label=|\btitle=/.test(t));
}
const videoTag = tagsOf(read("src/pages/learn/TrackLessonPage.tsx"), "video")[0] || "";
check('TrackLessonPage video preload="none"（不預載流量）', videoTag.includes('preload="none"'));
check("TrackLessonPage video aria-label 帶影片標題", videoTag.includes("aria-label={video.title}"));
check("TrackLessonPage video 無 autoPlay（不自動播放）", !/autoPlay/.test(videoTag));
check("video figcaption 標示 AI 生成示範影片",
  read("src/pages/learn/TrackLessonPage.tsx").includes("AI 生成示範影片"));
const coursesVideo = tagsOf(read("src/pages/Courses.tsx"), "video")[0] || "";
check('Courses video preload="metadata" 且無 autoPlay（使用者點開才播）',
  coursesVideo.includes('preload="metadata"') && !/autoPlay/.test(coursesVideo));
check("Courses video title 帶課程名與未命名 fallback",
  coursesVideo.includes("課程影片：") && coursesVideo.includes("未命名課程"));
const gameVideo = tagsOf(read("src/components/robot-game.tsx"), "video")[0] || "";
check("robot-game video 自動播放僅限未要求減少動態且靜音",
  gameVideo.includes("autoPlay={!prefersReducedMotion()}") && /\bmuted=/.test(gameVideo));
check('robot-game video preload="metadata"（不預載全片）',
  gameVideo.includes('preload="metadata"'));
check("robot-game video 有中文字幕 track",
  read("src/components/robot-game.tsx").includes('<track kind="subtitles"'));
check("全站無 <audio>/<embed>/<object>", tsxFiles("src").every((f) => !/<(audio|embed|object)[\s>]/.test(read(f))));

console.log("\n== 字型載入盤點 ==");
const indexHtml = read("index.html");
const globals = read("src/globals.css");
const tailwind = read("tailwind.config.ts");
check("index.html 無外部字型連結", !/fonts\.googleapis|fonts\.gstatic|@font-face/.test(indexHtml));
check("globals.css 無 @font-face/外部字型 import", !/@font-face|fonts\.googleapis/.test(globals));
check("index.html preconnect 僅 API", (indexHtml.match(/rel="preconnect"/g) || []).length === 1 && indexHtml.includes("frc-learning-api"));
for (const name of ["PingFang TC", "Microsoft JhengHei", "Noto Sans TC"]) {
  check(`字型堆疊含 ${name}`, tailwind.includes(name));
}
check("繁中字型在 generic sans-serif 之前",
  tailwind.indexOf("Noto Sans TC") < tailwind.indexOf('"sans-serif"') && tailwind.indexOf("Noto Sans TC") > 0);
check("字型堆疊以系統 UI 字開頭", tailwind.includes('"ui-sans-serif"') && tailwind.includes('"system-ui"'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
