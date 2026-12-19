import { useEffect, useState } from "react";

function readOnlineState(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

/**
 * Tracks the browser's network hint. `navigator.onLine` is not a guarantee
 * that Supabase is reachable; mutations must still handle request failures.
 */
export function useNetworkStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(readOnlineState);

  useEffect(() => {
    const sync = () => setIsOnline(readOnlineState());
    const goOnline = () => {
      console.info("[SCAG] Network connection restored");
      sync();
    };
    const goOffline = () => {
      console.warn("[SCAG] Network connection lost");
      sync();
    };

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);

    // Refresh the status after the first effect in case the browser changed
    // connectivity between render and subscription.
    sync();

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return isOnline;
}
