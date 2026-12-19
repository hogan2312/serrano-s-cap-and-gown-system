import { useEffect, useState } from "react";
import emblem from "../assets/serranos-emblem.webp";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "scag_install_prompt_dismissed_v1";

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const mqStandalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
  return Boolean(mqStandalone || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua);
  const isCriOSOrFx = /CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isWebKit && !isCriOSOrFx;
}

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === "1";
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
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage quota errors
    }
  }

  async function handleInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      return;
    }
    if (isIosSafari()) {
      setShowIosGuide(true);
    }
  }

  if (installed || dismissed) return null;
  if (!deferredPrompt && !showIosGuide) return null;

  return (
    <div className="scg-install-banner" role="dialog" aria-label="Install Serrano's Cap and Gown">
      <div className="scg-install-banner__inner">
        <img
          src={emblem}
          alt=""
          aria-hidden="true"
          className="scg-install-banner__icon"
          width={40}
          height={40}
        />
        <div className="scg-install-banner__copy">
          <strong>Download app</strong>
          {deferredPrompt ? (
            <span>Install SCAG for faster access and offline support.</span>
          ) : (
            <span>Tap Share in Safari, then &ldquo;Add to Home Screen&rdquo;.</span>
          )}
        </div>
        <div className="scg-install-banner__actions">
          {deferredPrompt && (
            <button
              type="button"
              className="scg-install-banner__btn scg-install-banner__btn--primary"
              onClick={handleInstall}
            >
              Install
            </button>
          )}
          <button
            type="button"
            className="scg-install-banner__btn scg-install-banner__btn--ghost"
            onClick={handleDismiss}
            aria-label="Dismiss install prompt"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
