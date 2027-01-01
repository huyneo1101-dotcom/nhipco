const CACHE = 'nhipco-v295';

const CORE = ['./index.html', './manifest.json', './icon.svg',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png', './icons/icon-ios-180.png', './icons/the-ban-bi.webp',
  './fonts/bvp-Regular.woff2', './fonts/bvp-SemiBold.woff2', './fonts/bvp-Bold.woff2', './fonts/lora-italic.woff2', './fonts/lora.woff2', './fonts/nunito.woff2',
  './lib/react-18.2.0.min.js', './lib/react-dom-18.2.0.min.js', './lib/supabase-2.45.4.min.js'];
const TRANG = './index.html';
const CHO_MANG = 400;        
const BO_TAI = 120000;       

const soKho = (k) => +(/^nhipco-v(\d+)$/.exec(k) || [])[1] || 0;
const nghi = (ms) => new Promise((x) => setTimeout(x, ms));
const trongHan = (p) => Promise.race([p.catch(() => null), nghi(3000)]);      


const laTrang = (chu) => chu.includes('id="root"') && chu.trimEnd().endsWith('</html>');

const dauCua = (r) => { const d = new Headers(r.headers); d.delete('content-encoding'); d.delete('content-length'); d.has('x-cz-luc') || d.set('x-cz-luc', Date.now()); return d; };
const luc = (d) => { const n = +d.get('x-cz-luc'); return n <= Date.now() ? n : 0; };      



async function banLuu() {
  const r = (await (await caches.open(CACHE)).match(TRANG)) || (await caches.match(TRANG));
  return r && r.redirected ? new Response(await r.blob(), { headers: dauCua(r) }) : r;
}



let dangCat = Promise.resolve(), catHong = false;
const cat = (chu, dau) => (dangCat = dangCat.then(() => catVao(chu, dau)).then(() => { catHong = false; }, () => { catHong = true; }));
async function catVao(chu, dau) {
  const kho = await caches.open(CACHE), cu = await kho.match(TRANG);
  if (cu && (luc(cu.headers) >= luc(dau) || await cu.text() === chu)) return;
  
  for (const [, f] of chu.matchAll(/<script src="([^"]+)"/g)) if (!(await kho.match(f))) await kho.add(f);
  await kho.put(TRANG, new Response(chu, { headers: dau }));
  
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage('cz-ban');
}

self.addEventListener('install', (e) => {
  
  
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map(async (f) => {
    const r = await fetch(f === TRANG ? './' : f, { cache: 'no-cache' });
    if (f === TRANG) {
      const dau = dauCua(r), chu = r.ok ? await r.text() : '';
      if (!laTrang(chu)) throw new Error('trang chính hỏng');
      return c.put(TRANG, new Response(chu, { headers: dau }));
    }
    if (r.ok) return c.put(f, r);
    if (r.status !== 404 || f.includes('/lib/')) throw new Error(f);
  }))).then(async () => {
    
    
    if (await caches.match('./')) self.skipWaiting();
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('nhipco-') && k !== CACHE && soKho(k) < soKho(CACHE)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});



async function layBanDoi() {
  if (!self.registration.waiting) return;
  for (const k of await caches.keys()) {
    const r = soKho(k) > soKho(CACHE) && await (await caches.open(k)).match(TRANG);
    if (r && luc(r.headers)) await cat(await r.text(), dauCua(r));      
  }
}
self.addEventListener('message', (e) => {
  if (e.data === 'cz-kho' && e.ports[0]) e.waitUntil(layBanDoi().catch(() => {}).then(() => dangCat).then(() => catHong || e.ports[0].postMessage(CACHE)));
});

async function moTrang(e) {
  const bo = new AbortController(), hen = setTimeout(() => bo.abort(), BO_TAI);
  
  const mang = fetch('./', { cache: 'no-cache', signal: bo.signal }).then(async (r) => {
    const dau = dauCua(r), chu = r.ok && !r.redirected ? await r.text() : '';
    if (!laTrang(chu)) return null;        
    cat(chu, dau);
    return new Response(chu, { headers: dau });
  }).catch(() => null).finally(() => clearTimeout(hen));
  e.waitUntil(mang.then(() => dangCat));
  const luu = trongHan(banLuu());
  
  return (await Promise.race([mang, nghi(CHO_MANG)])) || (await luu) || (await mang) || fetch(e.request);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;      

  if (req.mode === 'navigate') {
    e.respondWith(/\/(index\.html)?$/.test(url.pathname) ? moTrang(e) : fetch(req).catch(async () => (await banLuu()) || Response.error()));
    return;
  }

  
  e.respondWith((async () => {
    const kho = await trongHan(caches.open(CACHE)), co = kho && await trongHan(kho.match(req));
    if (co) return co;
    try {
      const r = await fetch(req);
      if (kho && r.ok) e.waitUntil(kho.put(req, r.clone()).catch(() => {}));
      return r;
    } catch (x) { return (await caches.match(req).catch(() => null)) || Response.error(); }
  })());
});
