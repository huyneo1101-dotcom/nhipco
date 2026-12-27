const CACHE = 'nhipco-v231';

const CORE = ['./', './index.html', './manifest.json', './icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png', './icons/icon-ios-180.png',
  './fonts/bvp-Regular.woff2', './fonts/bvp-SemiBold.woff2', './fonts/bvp-Bold.woff2', './fonts/lora-italic.woff2', './fonts/lora.woff2', './fonts/nunito.woff2',
  './lib/react-18.2.0.min.js', './lib/react-dom-18.2.0.min.js', './lib/supabase-2.45.4.min.js'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('nhipco-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;      

  
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        
        .then((r) => { if (r.ok && !r.redirected && /\/(index\.html)?$/.test(url.pathname)) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put('./index.html', cp)); } return r; })
        
        .catch(() => caches.match('./index.html').then((r) => (r && !r.redirected ? r : caches.match('./'))))
    );
    return;
  }

  
  e.respondWith(
    caches.match(req).then((cached) =>
      cached || fetch(req).then((r) => {
        if (r && r.ok) {
          const cp = r.clone();
          caches.open(CACHE).then((c) => c.put(req, cp));
        }
        return r;
      }).catch(() => cached)
    )
  );
});
