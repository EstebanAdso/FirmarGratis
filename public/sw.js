/* FirmarGratis service worker — offline + compartir hacia la app. */
const VERSION = '__VERSION__';
const PRECACHE = self.__PRECACHE || [];
const CACHE = `fg-${VERSION}`;
const RUNTIME = 'fg-runtime-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('fg-') && k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function stash(file) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('firmargratis', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('handoff');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('handoff', 'readwrite');
      tx.objectStore('handoff').put({ file, at: Date.now() }, 'pending');
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Web Share Target: un PDF compartido desde WhatsApp/Archivos abre el editor.
  if (req.method === 'POST' && url.pathname === '/compartir') {
    event.respondWith((async () => {
      try {
        const data = await req.formData();
        const file = data.get('file');
        if (file && typeof file === 'object' && file.size <= 60 * 1024 * 1024) await stash(file);
      } catch (_) { /* ignorar */ }
      return Response.redirect('/firmar?source=share', 303);
    })());
    return;
  }
  if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  // Videos: el navegador los pide por partes (Range); se dejan pasar directo, sin caché.
  if (url.pathname.startsWith('/video/')) return;

  // Páginas: red primero (para recibir actualizaciones), caché si no hay conexión.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(CACHE)).put(url.pathname, res.clone());
        return res;
      } catch (_) {
        const cache = await caches.open(CACHE);
        return (await cache.match(url.pathname)) || (await cache.match(url.pathname + '.html')) || (await cache.match('/firmar')) || Response.error();
      }
    })());
    return;
  }

  // Recursos con hash y de pdf.js: caché primero.
  event.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && (url.pathname.startsWith('/_astro/') || url.pathname.startsWith('/pdfjs/') || url.pathname.startsWith('/icons/'))) {
      (await caches.open(RUNTIME)).put(req, res.clone());
    }
    return res;
  })());
});
