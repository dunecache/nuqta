const CACHE = "nuqta-v1";
const CORE = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/offline"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: "reload" }))).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // API: network first, fall back to cache
  if (url.pathname.startsWith("/api/")) {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
          return r;
        })
        .catch(() => caches.match(e.request).then((m) => m || Response.json({ offline: true }, { status: 503 })))
    );
    return;
  }
  // pages/assets: cache first
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(e.request)
          .then((r) => {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
            return r;
          })
          .catch(() => {
            if (e.request.mode === "navigate") return caches.match("/offline");
            throw new Error("offline");
          })
    )
  );
});

self.addEventListener("push", (e) => {
  let data = { title: "Nuqta", body: "New marks update." };
  try {
    if (e.data) data = { ...data, ...e.data.json() };
  } catch {}
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: "nuqta" }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/"));
});

self.addEventListener("sync", (e) => {
  if (e.tag === "nuqta-outbox") {
    e.waitUntil(
      (async () => {
        const clientsList = await clients.matchAll({ type: "window" });
        for (const c of clientsList) c.postMessage({ type: "NUQTA_FLUSH" });
      })()
    );
  }
});
