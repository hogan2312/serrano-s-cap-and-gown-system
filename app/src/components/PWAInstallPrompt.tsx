import { useEffect, useState } from "react";
import { dismiss, notify } from "../lib/toast";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "scag_install_prompt_dismissed_until_v2";
const DISMISS_DAYS = 7;

function wasRecentlyDismissed(): boolean {
  try {
    const until = Number(window.localStorage.getItem(DISMISS_KEY) || 0);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const mqStandalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  return Boolean(mqStandalone || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isWebKit = /WebKit/.test(ua);
  const isCriOSOrFx = /CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isWebKit && !isCriOSOrFx;
}

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return wasRecentlyDismissed();
    } catch {
      return false;
    }
  });
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());

  useEffect(() => {
    if (installed) return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    const media = window.matchMedia?.("(display-mode: standalone)");
    const onDisplayChange = () => {
      if (isStandaloneMode()) {
        setInstalled(true);
        setDeferredPrompt(null);
      }
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    media?.addEventListener?.("change", onDisplayChange);

    if (isIosSafari() && !dismissed) {
      const t = window.setTimeout(() => setShowIosGuide(true), 1200);
      return () => {
        window.clearTimeout(t);
        window.removeEventListener("beforeinstallprompt", onBeforeInstall);
        window.removeEventListener("appinstalled", onAppInstalled);
        media?.removeEventListener?.("change", onDisplayChange);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      media?.removeEventListener?.("change", onDisplayChange);
    };
  }, [dismissed, installed]);

  function handleDismiss() {
    setDismissed(true);
    setShowIosGuide(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 24 * 60 * 60 * 1000));
    } catch {
      // ignore storage quota errors
    }
  }

  async function handleInstall() {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") setInstalled(true);
      } catch (error) {
        console.error("[SCAG PWA] Install prompt failed:", error);
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIosSafari()) {
      setShowIosGuide(true);
    }
  }

  useEffect(() => {
    if (installed || dismissed || (!deferredPrompt && !showIosGuide)) {
      dismiss("pwa-install");
      return;
    }
    notify(deferredPrompt ? "Install SCAG for faster access and offline support." : "Tap Share in Safari, then “Add to Home Screen”.", {
      id: "pwa-install",
      type: "info",
      title: "Download app",
      duration: 0,
      onDismiss: handleDismiss,
      actions: [
        ...(deferredPrompt ? [{ label: "Install", primary: true, onClick: () => void handleInstall() }] : []),
        { label: "Not now", onClick: handleDismiss },
      ],
    });
  }, [installed, dismissed, deferredPrompt, showIosGuide]);

  return null;
}
