// 密碼欄位顯示切換（2026-12-17 夜間稽核）：登入/註冊/變更密碼/後台重設
// 原本都沒有顯示切換（API 金鑰欄位反而有），手機打錯只能整串重打，
// 也不利檢查大小寫。預設仍隱藏、每欄獨立切換、切換鈕 type="button"
// 不送出表單；autoComplete 等屬性原樣透傳給密碼管理員。
import { useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = Omit<ComponentProps<"input">, "type"> & {
  /** 切換鈕 aria-label 的欄位名，如「目前密碼」→「顯示目前密碼」。 */
  toggleLabel: string;
  wrapperClassName?: string;
};

export function PasswordInput({ toggleLabel, wrapperClassName, className, id, ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  return (
    <span className={cn("flex gap-2", wrapperClassName)}>
      <Input
        id={inputId}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        {...props}
        type={visible ? "text" : "password"}
        className={cn("min-w-0 flex-1", className)}
      />
      <button
        type="button"
        aria-pressed={visible}
        aria-controls={inputId}
        aria-label={`${visible ? "隱藏" : "顯示"}${toggleLabel}`}
        onClick={() => setVisible((v) => !v)}
        className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {visible ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
        {visible ? "隱藏" : "顯示"}
      </button>
    </span>
  );
}
