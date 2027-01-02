/* PC Builder service worker — offline basics.
   App shell: cache-first. data/*.json: network-first (fresh prices),
   falling back to the last cached copy offline. Bump VERSION on shell changes. */
const VERSION = 'pcbuilder-v2.3-designs';
const SHELL = ['./', 'index.html', 'css/style.css', 'css/intelligence.css', 'css/designs.css', 'js/core.js', 'js/intelligence.js', 'js/app.js',
  'js/config.js', 'manifest.webmanifest', 'assets/icon.svg', 'assets/design/atelier.webp', 'assets/design/marketplace.webp',
  ...['cpu','gpu','motherboard','ram','ssd','psu','case','cooler','monitor','hdd'].map(cat=>'assets/design/categories/'+cat+'.webp')];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/data/')) {
    e.respondWith(fetch(e.request).then(res => {
      if (!res.ok) throw new Error('Data request failed');
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(e.request, copy));
      return res;
    }).catch(async () => (await caches.match(e.request)) || new Response('Offline data unavailable',{status:503})));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
