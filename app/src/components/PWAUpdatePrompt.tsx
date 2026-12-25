import { useEffect } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { dismiss, notify } from "../lib/toast";

export default function PWAUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error: unknown) {
      console.error("[SCAG PWA] Registration failed:", error);
    },
  });

  useEffect(() => {
    if (!needRefresh) return;
    const later = () => { setNeedRefresh(false); dismiss("pwa-update"); };
    notify("Update to get the latest improvements.", {
      id: "pwa-update",
      type: "info",
      title: "A new version of SCAG is available",
      duration: 0,
      onDismiss: later,
      actions: [
        { label: "Update now", primary: true, onClick: () => { updateServiceWorker(true).catch((error) => console.error("[SCAG PWA] Could not apply update:", error)); } },
        { label: "Later", onClick: later },
      ],
    });
  }, [needRefresh, setNeedRefresh, updateServiceWorker]);

  return null;
}
