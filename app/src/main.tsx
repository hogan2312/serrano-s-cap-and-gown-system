import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/query/queryClient";
import App from "./app/App.tsx";
import PWAUpdatePrompt from "./components/PWAUpdatePrompt";
import PWAInstallPrompt from "./components/PWAInstallPrompt";
import { Toaster } from "./components/ui/Toaster";

window.addEventListener("error", (event) => {
  console.error(
    "[Serrano's] Unhandled browser error",
    event.error ?? event.message,
  );
});
window.addEventListener("unhandledrejection", (event) => {
  console.error("[Serrano's] Unhandled promise rejection", event.reason);
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        <PWAUpdatePrompt />
        <PWAInstallPrompt />
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
