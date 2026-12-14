import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./app/App.tsx";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("[Serrano’s] Offline shell registration failed", error);
    });
  });
}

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
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
