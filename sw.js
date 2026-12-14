// Fiato · copia guardada en el teléfono para que la app abra sin internet.
// La página va primero a la red (así cada versión nueva llega enseguida) y guarda una copia;
// si no hay red o tarda más de 3 s, abre la última copia guardada.
// Íconos y manifest salen de la copia (casi nunca cambian; si cambian, subir CACHE).
const CACHE = 'fiato-v1';
const PAGE = './';
const FILES = [PAGE, 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const WAIT_MS = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.searchParams.has('nocache')) return;   // el chequeo de versión nueva siempre va a la red
  if (req.mode === 'navigate') { e.respondWith(page(req)); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});

async function page(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {   // sin la caché del navegador: la versión nueva llega al abrir
    if (r.ok && !r.redirected) c.put(PAGE, r.clone());
    return r;
  });
  try {
    const r = await Promise.race([net, new Promise(res => setTimeout(res, WAIT_MS))]);
    if (r) return r;
  } catch (err) {}
  const saved = await c.match(PAGE);
  if (saved) { net.catch(() => {}); return saved; }
  return net;   // todavía no hay copia: queda esperar a la red
}
