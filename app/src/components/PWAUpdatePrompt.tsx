import { useRegisterSW } from "virtual:pwa-register/react";

export default function PWAUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        console.log("[SCAG PWA] Service worker registered.");
      }
    },
    onRegisterError(error) {
      console.error("[SCAG PWA] Registration failed:", error);
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="alert"
      style={{
        position: "fixed",
        bottom: "20px",
        left: "20px",
        right: "20px",
        zIndex: 99999,
        padding: "16px",
        borderRadius: "12px",
        background: "#281542",
        color: "#ffffff",
        boxShadow: "0 8px 30px rgba(0,0,0,0.2)",
      }}
    >
      <p>A new version of SCAG is available.</p>

      <button onClick={() => updateServiceWorker(true)}>
        Update now
      </button>

      <button onClick={() => setNeedRefresh(false)}>
        Later
      </button>
    </div>
  );
}