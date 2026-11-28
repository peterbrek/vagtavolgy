// Offline működés + automatikus frissítés.
// A játék (index.html) internet mellett mindig a hálózatról jön, így minden indításkor a legújabb fut;
// internet nélkül a tárolt példány indul. Az ikonok és a manifest a tárolóból jönnek.
const CACHE = 'vagtavolgy-v12';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png?v=2', './icon-192.png?v=2', './icon-512.png?v=2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
const isPage = (req, url) => req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // mindig a hálózatról
  if (isPage(req, url)) {
    // hálózat először (legfeljebb 6 mp), utána a tárolt példány
    const net = fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); }
      return res;
    });
    const cached = () => caches.match('./index.html').then((r) => r || caches.match(req, { ignoreSearch: true }));
    const timeout = new Promise((ok) => setTimeout(ok, 6000)).then(cached);
    e.respondWith(Promise.race([net.catch(cached), timeout]).then((r) => r || net));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).then((res) => {
    const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res;
  }).catch(() => caches.match('./index.html'))));
});
