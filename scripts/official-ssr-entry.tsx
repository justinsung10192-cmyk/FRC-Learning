// 官網 SSR 渲染入口（test-official-site.mjs 用）：未登入狀態渲染公開首頁，
// 輸出 HTML 供斷言區塊與公開事實。非正式站入口，不進 dist。
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ProfileProvider } from "../src/context/ProfileContext";
import OfficialSite from "../src/pages/public/OfficialSite";

const html = renderToString(
  <MemoryRouter initialEntries={["/"]}>
    <ProfileProvider>
      <OfficialSite />
    </ProfileProvider>
  </MemoryRouter>,
);
console.log(html);
