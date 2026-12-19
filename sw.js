/* CueZen service worker — app shell offline + cập nhật ưu tiên mạng cho trang chính */
const CACHE = 'nhipco-v107';
// Phông chữ tự lưu (giao diện 18/12/2026) nằm trong lõi để mở app lần đầu không mạng vẫn đúng chữ.
const CORE = ['./', './index.html', './manifest.json', './icon.svg',
  './fonts/bvp-Regular.woff2', './fonts/bvp-SemiBold.woff2', './fonts/bvp-Bold.woff2', './fonts/lora-italic.woff2'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Trang chính: ưu tiên mạng để luôn nhận bản mới, offline thì lấy cache.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put('./index.html', cp)); return r; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Tài nguyên khác (gồm thư viện CDN): cache-first + lưu runtime để dùng offline.
  e.respondWith(
    caches.match(req).then((cached) =>
      cached || fetch(req).then((r) => {
        if (r && r.ok && (url.origin === location.origin || url.host.includes('jsdelivr'))) {
          const cp = r.clone();
          caches.open(CACHE).then((c) => c.put(req, cp));
        }
        return r;
      }).catch(() => cached)
    )
  );
});
