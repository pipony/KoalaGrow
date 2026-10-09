// KoalaGrow 极简 SW：静态资源 cache-first、导航 network-first 兜底缓存、API 永不缓存
const VERSION = "koalagrow-v2";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.method !== "GET") return;

  if (url.pathname.startsWith("/_next/static/")) {
    // 内容哈希资源：cache-first
    e.respondWith(
      caches.match(e.request).then(
        (hit) =>
          hit ||
          fetch(e.request).then((res) => {
            const copy = res.clone();
            caches.open(VERSION)
              .then((c) => c.put(e.request, copy))
              .catch(() => {});
            return res;
          }),
      ),
    );
    return;
  }

  if (e.request.mode === "navigate") {
    // 导航：network-first，断网回退缓存
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION)
            .then((c) => c.put(e.request, copy))
            .catch(() => {});
          return res;
        })
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match("/"))),
    );
  }
});
