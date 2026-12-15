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
          if (!id.includes("node_modules")) return undefined;
          if (/[\\/]react-dom[\\/]/.test(id)) return "vendor-react-dom";
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return "vendor-react";
          if (id.includes("@radix-ui")) return "vendor-ui";
          if (id.includes("lucide-react")) return "vendor-icons";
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
