import { useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

export default function PWAUpdatePrompt() {
  const [updating, setUpdating] = useState(false);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) console.info("[SCAG PWA] Service worker registered.");
    },
    onRegisterError(error) {
      console.error("[SCAG PWA] Registration failed:", error);
    },
  });

  if (!needRefresh) return null;

  async function applyUpdate() {
    if (updating) return;
    setUpdating(true);
    try {
      await updateServiceWorker(true);
    } catch (error) {
      console.error("[SCAG PWA] Could not apply update:", error);
      setUpdating(false);
    }
  }

  return (
    <section className="scag-pwa-update" role="status" aria-live="polite" aria-label="Application update available">
      <div className="scag-pwa-update__copy">
        <strong>A new version of SCAG is available.</strong>
        <span>Update to get the latest improvements.</span>
      </div>
      <div className="scag-pwa-update__actions">
        <button type="button" className="scag-pwa-update__primary" onClick={applyUpdate} disabled={updating}>
          {updating ? "Updating…" : "Update now"}
        </button>
        <button type="button" className="scag-pwa-update__secondary" onClick={() => setNeedRefresh(false)} disabled={updating}>
          Later
        </button>
      </div>
    </section>
  );
}
