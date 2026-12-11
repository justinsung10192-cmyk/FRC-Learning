import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ProfileProvider } from "@/context/ProfileContext";

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <ProfileProvider>
      <App />
    </ProfileProvider>
  </ThemeProvider>,
);
