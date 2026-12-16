// 程式編輯器 Tab 縮排守衛（2026-12-17 夜間稽核）。
// 舊行為缺口：選取多行按 Tab 會把選取程式碼換成兩空白（整段刪除）、
// Shift+Tab 也插入空白、Tab/Shift+Tab 皆被攔截造成鍵盤陷阱。
// 用法：node scripts/test-code-indent.mjs
import { readFileSync } from "node:fs";
import {
  TAB_HINT,
  indentSelection,
  isTabFocusToggle,
  outdentSelection,
} from "../src/lib/code-indent.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}
const eq = (name, got, want) =>
  check(name, JSON.stringify(got) === JSON.stringify(want), `got=${JSON.stringify(got)} want=${JSON.stringify(want)}`);

// 無選取：游標處插入兩空白（原行為不變）
eq("無選取插入兩空白", indentSelection("ab", 1, 1), { value: "a  b", selStart: 3, selEnd: 3 });
eq("行首游標插入", indentSelection("code", 0, 0), { value: "  code", selStart: 2, selEnd: 2 });

// 有選取：整行縮排、內容不遺失（舊版會刪掉選取）
{
  const src = "if (x) {\n  go();\n}";
  const r = indentSelection(src, 0, src.length);
  eq("全選縮排保留全部程式碼", r.value, "  if (x) {\n    go();\n  }");
  eq("全選縮排後選取仍涵蓋原文", r.value.slice(r.selStart, r.selEnd), src.replace(/\n/g, "\n  "));
}
{
  // 選取第二、三行的一部分
  const src = "a();\nb();\nc();";
  const r = indentSelection(src, 6, 12); // "();\nc(" 一帶
  eq("部分選取只縮排碰到的行", r.value, "a();\n  b();\n  c();");
  check("部分選取起點仍指原字元", r.value[r.selStart] === src[6]);
}
{
  // 選取結束在行首：最後一行不縮排
  const src = "a();\nb();";
  const r = indentSelection(src, 0, 5);
  eq("選取結束於行首不縮排下一行", r.value, "  a();\nb();");
  eq("選取結束於行首的 selEnd", r.selEnd, 7);
}
{
  // 單行部分選取：整行縮排而非取代選取
  const r = indentSelection("go();", 0, 2);
  eq("單行選取整行縮排不刪除", r.value, "  go();");
}

// Shift+Tab 取消縮排
eq("取消兩空白縮排", outdentSelection("  code", 6, 6), { value: "code", selStart: 4, selEnd: 4 });
eq("游標在行首也能取消縮排", outdentSelection("  code", 0, 0), { value: "code", selStart: 0, selEnd: 0 });
eq("只有一空白只移除一格", outdentSelection(" code", 5, 5)?.value, "code");
eq("Tab 縮排移除一個 Tab", outdentSelection("\tcode", 5, 5)?.value, "code");
{
  const src = "  a();\n    b();\nc();";
  const r = outdentSelection(src, 0, src.length);
  eq("多行取消縮排（無縮排行不動）", r.value, "a();\n  b();\nc();");
}
check("無縮排回 null 不改內容", outdentSelection("code", 2, 2) === null);
check("空字串回 null", outdentSelection("", 0, 0) === null);
{
  // 縮排後再取消縮排回到原文
  const src = "a();\n  b();";
  const ind = indentSelection(src, 0, src.length);
  const out = outdentSelection(ind.value, ind.selStart, ind.selEnd);
  eq("縮排→取消縮排還原原文", out.value, src);
}

// Ctrl+M 切換 Tab 移焦點（鍵盤出口）
check("Ctrl+M 是切換鍵", isTabFocusToggle({ key: "m", ctrlKey: true, metaKey: false, altKey: false }));
check("Ctrl+Shift+M 亦可（大寫 M）", isTabFocusToggle({ key: "M", ctrlKey: true, metaKey: false, altKey: false }));
check("Cmd+M 不攔（Mac 系統最小化）", !isTabFocusToggle({ key: "m", ctrlKey: false, metaKey: true, altKey: false }));
check("單按 m 不攔", !isTabFocusToggle({ key: "m", ctrlKey: false, metaKey: false, altKey: false }));
check("提示文字含三種操作", TAB_HINT.includes("Shift+Tab") && TAB_HINT.includes("Ctrl+M"));

// 編輯器接線守衛
const editor = readFileSync(new URL("../src/components/code-editor.tsx", import.meta.url), "utf8");
check("編輯器使用 indentSelection", editor.includes("indentSelection(value, selectionStart, selectionEnd)"));
check("Shift+Tab 走 outdentSelection", editor.includes("e.shiftKey") && editor.includes("outdentSelection(value, selectionStart, selectionEnd)"));
check("舊版選取取代寫法已移除", !editor.includes('value.slice(0, selectionStart) + "  "'));
check("Ctrl+M 切換 tabMovesFocus", editor.includes("isTabFocusToggle(e)") && editor.includes("setTabMovesFocus((v) => !v)"));
check("移焦點模式下 Tab 不攔截", editor.includes('e.key === "Tab" && !readOnly && onChange && !tabMovesFocus'));
check("blur 回復縮排模式", editor.includes("onBlur={() => setTabMovesFocus(false)}"));
check("模式切換有 aria-live 播報", editor.includes('role="status"') && editor.includes("Tab 現在會移動焦點"));
check("提示以 aria-describedby 關聯編輯器", editor.includes("aria-describedby=") && editor.includes("TAB_HINT"));
check("取消縮排無效時不記歷史", editor.includes("if (!result) return;"));

console.log(`test-code-indent: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
