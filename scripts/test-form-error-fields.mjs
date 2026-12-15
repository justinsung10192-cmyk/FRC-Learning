// 其他頁面表單錯誤欄位關聯測試（2026-12-15 持續優化，接續 Account.tsx 那輪）。
// 用法：node scripts/test-form-error-fields.mjs
import { readFileSync } from "node:fs";
import {
  attendanceRangeInvalidFieldIds, multiFieldErrorProps,
  publicProfileErrorFieldSuffix, seasonCalendarFirstInvalid,
  signoffErrorFieldSuffix,
} from "../src/lib/form-errors.ts";

let passed = 0, failed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed += 1; console.log("  ✓ " + name + (detail ? " — " + detail : "")); }
  else { failed += 1; console.log("  ✗ " + name + (detail ? " — " + detail : "")); }
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log("\n== 出席率報表日期區間 ==");
check("正常區間無出錯欄位", eq(attendanceRangeInvalidFieldIds("2026-01-01", "2026-01-31"), []));
check("缺起始日只掛起始日", eq(attendanceRangeInvalidFieldIds("", "2026-01-31"), ["attendance-from"]));
check("缺結束日只掛結束日", eq(attendanceRangeInvalidFieldIds("2026-01-01", ""), ["attendance-to"]));
check("兩欄都缺都掛", eq(attendanceRangeInvalidFieldIds("", ""), ["attendance-from", "attendance-to"]));
check("起始日晚於結束日兩欄都掛",
  eq(attendanceRangeInvalidFieldIds("2026-02-01", "2026-01-31"), ["attendance-from", "attendance-to"]));
check("同日不算錯誤", eq(attendanceRangeInvalidFieldIds("2026-01-01", "2026-01-01"), []));

console.log("\n== multiFieldErrorProps ==");
const hit = multiFieldErrorProps("起始日不能晚於結束日", "e1", "attendance-from", ["attendance-from", "attendance-to"]);
check("出錯欄位掛 aria-invalid+describedby", hit["aria-invalid"] === true && hit["aria-describedby"] === "e1");
check("非出錯欄位不掛", Object.keys(multiFieldErrorProps("x", "e1", "other", ["attendance-from"])).length === 0);
check("無錯誤不掛", Object.keys(multiFieldErrorProps("", "e1", "attendance-from", ["attendance-from"])).length === 0);

console.log("\n== 賽季日曆第一筆不合法 ==");
const ev = (titleZh, date, endDate = null) => ({ titleZh, date, endDate });
check("空清單合法", seasonCalendarFirstInvalid([]) === null);
check("全部合法", seasonCalendarFirstInvalid([ev("區域賽", "2027-03-01", "2027-03-03")]) === null);
check("缺中文標題→該筆標題欄",
  eq(seasonCalendarFirstInvalid([ev("區域賽", "2027-03-01"), ev("  ", "2027-04-01")]),
    { index: 1, reason: "title", fieldIds: ["season-event-1-title-zh"] }));
check("缺開始日→該筆開始日欄",
  eq(seasonCalendarFirstInvalid([ev("區域賽", "")]),
    { index: 0, reason: "date", fieldIds: ["season-event-0-date"] }));
check("結束日早於開始日→兩日期欄",
  eq(seasonCalendarFirstInvalid([ev("區域賽", "2027-03-03", "2027-03-01")]),
    { index: 0, reason: "range", fieldIds: ["season-event-0-date", "season-event-0-end-date"] }));
check("逐筆順序：第一筆問題優先",
  seasonCalendarFirstInvalid([ev("", ""), ev("", "")]).index === 0);
check("同筆標題優先於日期", seasonCalendarFirstInvalid([ev("", "")]).reason === "title");

console.log("\n== 公開個人資料錯誤判定 ==");
check("入學年份→年份欄", publicProfileErrorFieldSuffix("入學年份請填 2015–2035 的整數年份，或留空。") === "enrollment-year");
check("照片格式→照片欄", publicProfileErrorFieldSuffix("照片限 JPG、PNG 或 WebP 格式") === "public-photo");
check("照片過大→照片欄", publicProfileErrorFieldSuffix("照片檔案過大（上限 8MB）") === "public-photo");
check("儲存失敗→不硬掛", publicProfileErrorFieldSuffix("儲存失敗，請稍後再試") === null);
check("無錯誤→null", publicProfileErrorFieldSuffix(null) === null);

console.log("\n== 簽核表單錯誤判定 ==");
check("連結非 https→連結欄", signoffErrorFieldSuffix("檔案連結必須是 https 開頭。") === "link");
check("上傳失敗→檔案欄", signoffErrorFieldSuffix("檔案上傳失敗：網路錯誤") === "file");
check("至少一項→不硬掛（牽涉三欄）", signoffErrorFieldSuffix("請填寫提交說明，或附上檔案/連結（至少一項）。") === null);
check("檢查清單未完成→不硬掛", signoffErrorFieldSuffix("提交前檢查未完成：請勾選自我檢查。") === null);
check("提交失敗→不硬掛", signoffErrorFieldSuffix("提交失敗，請稍後再試。") === null);
check("無錯誤→null", signoffErrorFieldSuffix(null) === null);

console.log("\n== 元件接線（錯誤 id/role=alert/欄位 props）==");
const att = read("src/pages/AttendanceReport.tsx");
check("AttendanceReport 兩日期欄+錯誤 id",
  att.includes('id="attendance-from"') && att.includes('id="attendance-to"')
  && att.includes('id="attendance-range-error" role="alert"')
  && (att.match(/multiFieldErrorProps\(rangeError/g) || []).length === 2);
check("AttendanceReport 驗證文案未動",
  att.includes('"請選擇起始日與結束日。"') && att.includes('"起始日不能晚於結束日，請調整日期後再查詢。"'));

const extras = read("src/pages/admin/AdminExtras.tsx");
check("AdminExtras 賽季三欄位 id+props",
  extras.includes("season-event-${idx}-title-zh") && extras.includes("season-event-${idx}-date")
  && extras.includes("season-event-${idx}-end-date")
  && (extras.match(/multiFieldErrorProps\(validationError/g) || []).length === 3
  && extras.includes('id="season-calendar-validation-error" role="alert"'));
check("AdminExtras 驗證文案未動",
  extras.includes("筆日期缺少中文標題，請填寫後再儲存。")
  && extras.includes("缺少開始日，請選擇日期後再儲存。")
  && extras.includes("結束日早於開始日，請調整。"));

const prof = read("src/components/PublicProfileEditor.tsx");
check("PublicProfileEditor 年份/照片欄+錯誤 role=alert",
  prof.includes("`${uid}-error`") && prof.includes('role="alert"')
  && (prof.match(/fieldErrorProps\(error/g) || []).length === 2);
check("PublicProfileEditor 驗證文案未動",
  prof.includes('setError("入學年份請填 2015–2035 的整數年份，或留空。")'));

const sign = read("src/pages/learn/SignoffForm.tsx");
check("SignoffForm 檔案/連結欄+錯誤 role=alert+成功 role=status",
  sign.includes("`${uid}-file`") && sign.includes("`${uid}-link`")
  && sign.includes('id={`${uid}-error`} role="alert"')
  && sign.includes('<p role="status"')
  && (sign.match(/fieldErrorProps\(error/g) || []).length === 2);
check("SignoffForm 驗證文案未動",
  sign.includes('setError("檔案連結必須是 https 開頭。")')
  && sign.includes('setError("請填寫提交說明，或附上檔案/連結（至少一項）。")'));

const adm = read("src/pages/AdminAccounts.tsx");
check("AdminAccounts 重設密碼提示關聯（即時提示不加 role=alert 避免逐字朗讀）",
  adm.includes('"aria-describedby": "reset-password-error"')
  && adm.includes('<p id="reset-password-error" className="text-sm text-destructive">密碼至少需要 8 個字'));

console.log(`\n結果：${passed} 通過、${failed} 失敗`);
process.exit(failed ? 1 : 0);
