const CACHE_NAME = "scag-shell-v1";
self.addEventListener("install", (event) => { event.waitUntil(caches.open(CACHE_NAME)); self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });
