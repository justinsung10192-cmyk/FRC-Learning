// 外部連結一致性（2026-12-15 優化）：另開新分頁的連結一律
// rel="noopener noreferrer"，並附 sr-only「（另開新視窗）」提示，
// 讓螢幕閱讀器使用者知道會離開目前頁面；站內錨點與 mailto 不加。

export const EXTERNAL_REL = "noopener noreferrer";

/** 是否為會另開新分頁的外部 http(s) 連結（錨點/mailto/站內路徑為否）。 */
export const isExternalHref = (href: string): boolean => /^https?:/i.test(href);

/** 另開新視窗的 sr-only 提示，放在連結文字最後。 */
export function NewWindowHint({ en = false }: { en?: boolean }) {
  return <span className="sr-only">{en ? " (opens in a new window)" : "（另開新視窗）"}</span>;
}
