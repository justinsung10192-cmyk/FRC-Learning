import { defineConfig } from "vite";
import dyadComponentTagger from "@dyad-sh/react-vite-component-tagger";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
      },
    },
  },
  plugins: [dyadComponentTagger(), react()],
  build: {
    rollupOptions: {
      output: {
        // 分割 vendor chunk：載入更快，也讓單檔小到可分批直接上傳部署。
        manualChunks(id: string) {
          if (id.includes("/src/pages/public/OfficialSite")) return "official-site";
          if (id.includes("/src/lib/site-content")) return "site-content-data";
          // 課程資料獨立 chunk：改課文不失效其他快取，學習首頁不必載全部課文
          if (id.includes("/src/data/robot-course")) return "data-robot-course";
          if (id.includes("/src/data/fusion-course")) return "data-fusion-course";
          if (id.includes("/src/data/machining-course")) return "data-machining-course";
          if (id.includes("/src/components/track-sims/")) return "track-sims";
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]react-dom[\\/]/.test(id)) return "vendor-react-dom";
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return "vendor-react";
          if (id.includes("@radix-ui")) return "vendor-ui";
          if (id.includes("lucide-react")) return "vendor-icons";
          // Three.js 只給官網遊戲用，獨立 chunk 隨遊戲 lazy 載入，不拖慢全站
          if (/[\\/]three[\\/]/.test(id)) return "vendor-three";
          return "vendor-misc";
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
