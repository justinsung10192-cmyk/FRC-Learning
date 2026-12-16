import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-dvh items-center justify-center bg-background px-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-6xl font-black text-primary">404</p>
        <h1 className="text-2xl font-bold">找不到這個頁面</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          你造訪的頁面不存在，或連結已經失效。
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button asChild className="rounded-xl">
            <Link to="/">回官方網站首頁</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl">
            <Link to="/dashboard">前往隊員平台</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl">
            <Link to="/#join">加入我們</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
