import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import {
  canonicalForPath,
  DETAIL_TITLE_EVENT,
  getDetailTitle,
  pageMetaForPath,
  robotsForPath,
  scrollDecision,
  titleForPath,
} from "@/lib/route-meta";

// 換頁副作用（2026-12-15）：更新分頁標題、跨頁回頂部、前進/後退還原
// 捲動位置、把鍵盤/螢幕閱讀器焦點移到主要內容，並以 aria-live 播報
// 新頁面名稱。首次載入不搶焦點、不動捲動（保留瀏覽器錨點行為）。
export default function RouteEffects() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const prevPathname = useRef<string | null>(null);
  const scrollByKey = useRef(new Map<string, number>());
  const [announcement, setAnnouncement] = useState("");

  // 動態頁登記詳細標題後（例如 OJ 題目非同步載入完成）即時更新分頁標題；
  // 只套用與目前路徑相符的登記，避免離頁清理誤改新頁標題。
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  useEffect(() => {
    const onDetailTitle = (e: Event) => {
      const path = (e as CustomEvent<string>).detail;
      if (path !== pathnameRef.current) return;
      document.title = getDetailTitle(path) ?? titleForPath(path);
    };
    window.addEventListener(DETAIL_TITLE_EVENT, onDetailTitle);
    return () => window.removeEventListener(DETAIL_TITLE_EVENT, onDetailTitle);
  }, []);

  useEffect(() => {
    const title =
      getDetailTitle(location.pathname) ?? titleForPath(location.pathname);
    // 官網首頁標題可由 CMS SEO 覆寫（OfficialSite 自己的 effect），
    // 這裡先設預設值，避免從平台頁返回時殘留平台標題。
    document.title = title;

    // 索引政策隨路由切換（公開頁 index、登入/證書 token 頁 noindex，
    // 見 route-meta robotsForPath）；首次載入也要寫，直達證書連結的
    // 渲染型爬蟲才讀得到。index.html 不放靜態 meta，避免擋到官網首頁。
    let robotsMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="robots"]',
    );
    if (!robotsMeta) {
      robotsMeta = document.createElement("meta");
      robotsMeta.name = "robots";
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.content = robotsForPath(location.pathname);

    // canonical / og:url 隨路由切換（見 route-meta canonicalForPath）：
    // 公開頁指向自己，非公開頁移除標籤，避免 /game、/legal 被宣告
    // 正規化到首頁、或證書 token 進 og:url。首次載入亦寫。
    const canonical = canonicalForPath(location.pathname);
    let canonicalLink = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (canonical) {
      if (!canonicalLink) {
        canonicalLink = document.createElement("link");
        canonicalLink.rel = "canonical";
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.href = canonical;
    } else {
      canonicalLink?.remove();
    }
    let ogUrlMeta = document.querySelector<HTMLMetaElement>(
      'meta[property="og:url"]',
    );
    if (canonical) {
      if (!ogUrlMeta) {
        ogUrlMeta = document.createElement("meta");
        ogUrlMeta.setAttribute("property", "og:url");
        document.head.appendChild(ogUrlMeta);
      }
      ogUrlMeta.content = canonical;
    } else {
      ogUrlMeta?.remove();
    }

    // description / og / twitter 標題與摘要隨路由切換（見 route-meta
    // pageMetaForPath）：/game、/legal 不再共用官網首頁摘要，非公開
    // 頁回泛稱預設、不殘留上一頁內容。官網首頁 CMS SEO 覆寫在資料
    // 載入後由 OfficialSite effect 執行，不受影響。
    const pageMeta = pageMetaForPath(location.pathname);
    const setMetaContent = (selector: string, value: string) => {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.content = value;
    };
    setMetaContent('meta[name="description"]', pageMeta.description);
    setMetaContent('meta[name="keywords"]', pageMeta.keywords);
    setMetaContent('meta[property="og:title"]', pageMeta.title);
    setMetaContent('meta[property="og:description"]', pageMeta.ogDescription);
    setMetaContent('meta[name="twitter:title"]', pageMeta.title);
    setMetaContent('meta[name="twitter:description"]', pageMeta.ogDescription);

    const decision = scrollDecision({
      prevPathname: prevPathname.current,
      pathname: location.pathname,
      hash: location.hash,
      navigationType,
      savedY: scrollByKey.current.get(location.key) ?? null,
    });
    const isFirst = prevPathname.current === null;
    prevPathname.current = location.pathname;
    if (isFirst) return;

    setAnnouncement(title);
    // 等新頁面渲染後再捲動/移焦點；lazy 頁面載入中時主內容可能還不存在，
    // 用 rAF + 短延遲各試一次，找不到就只捲動。
    const focusMain = (): boolean => {
      const main = document.getElementById("main-content") ?? document.querySelector("main");
      if (!(main instanceof HTMLElement)) return false;
      // 使用者已點進輸入框等元素時不要搶焦點。
      const active = document.activeElement;
      if (active && active !== document.body && active !== main) return true;
      if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
      return true;
    };
    let timer = 0;
    const raf = requestAnimationFrame(() => {
      if (decision.kind === "top") window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      else if (decision.kind === "restore") window.scrollTo({ top: decision.y, behavior: "instant" as ScrollBehavior });
      // lazy 頁面還在載入時主內容不存在，稍後只補移焦點（不重捲）。
      if (!focusMain()) timer = window.setTimeout(focusMain, 350);
    });
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [location.pathname, location.hash, location.key, navigationType]);

  // 離開頁面前記下捲動位置，供前進/後退還原。
  useEffect(() => {
    const key = location.key;
    const save = () => scrollByKey.current.set(key, window.scrollY);
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [location.key]);

  return (
    <div aria-live="polite" role="status" className="sr-only">
      {announcement}
    </div>
  );
}
