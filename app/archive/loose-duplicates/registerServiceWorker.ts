export interface SwRegistrationHandlers {
  onUpdateReady?: (registration: ServiceWorkerRegistration) => void;
}

export function registerServiceWorker(handlers: SwRegistrationHandlers = {}): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              handlers.onUpdateReady?.(registration);
            }
          });
        });
      })
      .catch((err) => {
        console.error('[PWA] Service worker registration failed:', err);
      });
  });
}
