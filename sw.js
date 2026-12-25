// v19: приложение открывается из памяти телефона сразу, даже без интернета.
// Свежая версия скачивается в фоне и появляется при следующем открытии.
const CACHE = 'kosynka-v24';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './fonts/manrope-cyrillic-wght-normal.woff2', './fonts/manrope-latin-wght-normal.woff2',
  './fonts/unbounded-cyrillic-wght-normal.woff2', './fonts/unbounded-latin-wght-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('kosynka-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// в кэш кладём только настоящую страницу приложения, а не страницу входа в Wi-Fi или ошибку
const good = res => res && res.ok && res.type === 'basic' && !res.redirected;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

async function page(e) {
  const cache = await caches.open(CACHE);
  const cached = (await cache.match('./index.html')) || (await caches.match('./index.html'));
  const net = fetch(e.request, {cache:'no-store'}).then(async res => {
    if (good(res)) {
      const text = await res.clone().text();
      if (/Версия приложения \d+/.test(text)) await cache.put('./index.html', res.clone());
    }
    return res;
  });
  if (cached) { e.waitUntil(net.catch(() => {})); return cached; }
  try { return await withTimeout(net, 8000); } catch (err) { return (await caches.match('./index.html')) || Response.error(); }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') { e.respondWith(page(e)); return; }
  // проверка обновлений в настройках — всегда из сети
  if (url.searchParams.has('check')) return;
  e.respondWith(caches.match(req, {ignoreSearch:true}).then(hit => hit || fetch(req).then(res => {
    if (good(res)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  })));
});
