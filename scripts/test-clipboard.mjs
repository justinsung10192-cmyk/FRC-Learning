// 剪貼簿 fallback 守衛（2026-12-17 夜間稽核）。
// 舊行為缺口：navigator.clipboard 不存在/被拒（舊 Safari、權限受限）
// 就直接失敗，只能手動複製加入金鑰與圖片連結。
// 用法：node scripts/test-clipboard.mjs
import { readFileSync } from "node:fs";
import { copyText } from "../src/lib/clipboard.ts";

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else {
    failed += 1;
    console.log(`FAIL ${name} ${detail}`);
  }
}

function fakeDoc({ execResult = true, execThrows = false } = {}) {
  const state = { appended: null, removed: false, focusedBack: false, execArg: null, selected: null };
  const prev = { focus: () => { state.focusedBack = true; } };
  const ta = {
    value: "", readOnly: false, style: {},
    setAttribute() {},
    focus() {}, select() {},
    setSelectionRange(a, b) { state.selected = [a, b]; },
    remove() { state.removed = true; },
  };
  const doc = {
    activeElement: prev,
    body: { appendChild(el) { state.appended = el; } },
    createElement: () => ta,
    execCommand(cmd) {
      state.execArg = cmd;
      if (execThrows) throw new Error("denied");
      return execResult;
    },
  };
  return { doc, ta, state };
}

// Clipboard API 成功：不走 fallback
{
  let got = null;
  const { doc, state } = fakeDoc();
  const ok = await copyText("key123", { clipboardWrite: async (t) => { got = t; }, doc });
  check("API 成功回 true", ok === true);
  check("API 收到原文", got === "key123");
  check("API 成功不建 textarea", state.appended === null);
}
// API 被拒：退回 execCommand
{
  const { doc, ta, state } = fakeDoc();
  const ok = await copyText("key123", {
    clipboardWrite: async () => { throw new Error("denied"); },
    doc,
  });
  check("API 被拒 fallback 成功", ok === true);
  check("fallback textarea 值正確", ta.value === "key123" && ta.readOnly === true);
  check("fallback 全選（含 iOS setSelectionRange）", JSON.stringify(state.selected) === "[0,6]");
  check("fallback 執行 copy", state.execArg === "copy");
  check("fallback 後移除 textarea", state.removed === true);
  check("fallback 後焦點還原", state.focusedBack === true);
}
// API 不存在：直接 fallback
{
  const { doc } = fakeDoc();
  check("無 API 直接 fallback", (await copyText("x", { clipboardWrite: null, doc })) === true);
}
// execCommand 回 false / 拋錯：回 false 不拋
{
  const a = fakeDoc({ execResult: false });
  check("execCommand false 回 false", (await copyText("x", { clipboardWrite: null, doc: a.doc })) === false);
  check("execCommand false 仍移除 textarea", a.state.removed === true);
  const b = fakeDoc({ execThrows: true });
  check("execCommand 拋錯回 false", (await copyText("x", { clipboardWrite: null, doc: b.doc })) === false);
  check("execCommand 拋錯仍移除 textarea", b.state.removed === true);
}
// 無 doc：回 false
check("無 doc 回 false", (await copyText("x", { clipboardWrite: null, doc: null })) === false);

// 接線守衛：兩處呼叫端都走 copyText、舊直呼已移除
for (const f of ["src/pages/AdminAccounts.tsx", "src/pages/Assignments.tsx"]) {
  const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  check(`${f} 使用 copyText`, src.includes('from "@/lib/clipboard"') && src.includes("copyText("));
  check(`${f} 無舊 clipboard 直呼`, !src.includes("navigator.clipboard.writeText"));
}

console.log(`test-clipboard: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
