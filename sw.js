// Opens without a signal. Journal data is never kept here, only the app and its fonts.
const V = "out-loud-p2", SHELL = ["./", "app.js", "app.css", "letgo.js", "letgo.css", "mic.js", "manifest.webmanifest", "icon-180.png", "engine.js"];
addEventListener("install", (e) => { skipWaiting(); e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL))); });
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k.startsWith("out-loud-")).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return;
  const fresh = () => fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then((k) => k.put(e.request, c))); } return r; });
  e.respondWith(font ? caches.match(e.request).then((r) => r || fresh()) : fresh().catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("./"))));
});
