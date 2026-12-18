// Service worker: offline app shell + "share a screenshot to Sadie" (Android share target).
const VERSION = "sadie-v19";
const SHELL = [
  "./", "./index.html", "./css/style.css", "./manifest.webmanifest",
  "./js/app.js", "./js/config.js", "./js/store.js", "./js/rules.js", "./js/sprite.js", "./js/icons.js",
  "./js/sadie3d.js", "./js/game.js", "./js/grave.js", "./js/sound.js", "./js/ocr.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./audio/sadie-meows.mp3",
];
const CDN_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net", "www.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== "sadie-share" && k !== "sadie-cdn").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Android share sheet → POST a screenshot here
  if (e.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    e.respondWith((async () => {
      const form = await e.request.formData();
      const file = form.get("image");
      if (file) {
        const cache = await caches.open("sadie-share");
        await cache.put("shared-image", new Response(file, { headers: { "content-type": file.type || "image/png" } }));
      }
      return Response.redirect("./?shared=1", 303);
    })());
    return;
  }
  if (e.request.method !== "GET") return;

  // Our own files: network first (so updates show up), fall back to cache offline
  // ("no-cache" = always check GitHub for a newer copy, so new pages never mix with old scripts)
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" })
        .then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; })
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
    );
    return;
  }

  // Fonts / three.js / tesseract / firebase SDK: cache first (they're versioned)
  if (CDN_HOSTS.includes(url.hostname) && !url.pathname.includes("/v1/") ) {
    e.respondWith(
      caches.open("sadie-cdn").then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok || res.type === "opaque") c.put(e.request, res.clone());
        return res;
      })
    );
  }
});
