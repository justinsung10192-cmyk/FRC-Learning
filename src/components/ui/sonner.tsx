import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      // viewport-fit=cover 後 toast 預設 offset（桌機 32px/手機 16px）
      // 會落入 Home 指示條/瀏海安全區，操作鈕可能被遮；env() 為 0 時不變
      offset={{ top: 32, left: 32, bottom: "calc(32px + env(safe-area-inset-bottom))", right: "calc(32px + env(safe-area-inset-right))" }}
      mobileOffset={{ top: 16, left: "calc(16px + env(safe-area-inset-left))", bottom: "calc(16px + env(safe-area-inset-bottom))", right: "calc(16px + env(safe-area-inset-right))" }}
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
