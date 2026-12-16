// 識別欄位全形輸入正規化（2026-12-17 持續優化）。
// 中文輸入法常打出全形英數與符號（ｎａｍｅ＠example.com、７５２６、
// ｈｔｔｐｓ：／／…）：Email 欄位會被瀏覽器原生驗證擋下、加入金鑰與
// 後端雜湊比對不一致、學號存成全形數字。這些欄位本來就不該含全形
// ASCII，輸入當下即轉半形，使用者看得到轉換結果。
// 只轉全形 ASCII（U+FF01–U+FF5E）與全形空白（U+3000），不動中文、
// 姓名與密碼（密碼可能是刻意的全形字元，絕不改寫）。
export function normalizeFullWidthAscii(text: string): string {
  return text.replace(/[\uFF01-\uFF5E\u3000]/g, (ch) =>
    ch === "\u3000" ? " " : String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );
}
