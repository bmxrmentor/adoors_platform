/*
 * Service worker de Adoors (la app instalada en el celular).
 *
 *  - Carga rápida: los archivos de la app (`/assets`, `/icons`) llevan huella en el nombre, así que se guardan y se
 *    sirven del caché; el resto de la app se pide siempre a la red.
 *  - Sin señal: si falla una navegación, se muestra la pantalla de la app (index.html) con su aviso "Sin conexión"
 *    en lugar del error del navegador.
 *  - NUNCA se guarda ni se intercepta: la API (`/api/`: sesión, datos, URLs firmadas), lo que no sea GET ni lo que
 *    venga de otro origen (S3). Así no queda en el caché nada privado ni una respuesta vieja de la sesión.
 */
const VERSION = 'v1';
const SHELL = `adoors-shell-${VERSION}`;
const ASSETS = `adoors-assets-${VERSION}`;
const MAX_ASSETS = 150;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.add(new Request('/index.html', { cache: 'reload' }))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const trim = async (cache) => {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((k) => cache.delete(k)));
};

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // S3 y cualquier otro origen
  if (url.pathname.startsWith('/api/')) return; // la API nunca pasa por el caché

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && (response.headers.get('content-type') || '').includes('text/html')) {
            const copy = response.clone();
            caches.open(SHELL).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(ASSETS).then(async (cache) => {
                await cache.put(request, copy);
                await trim(cache);
              });
            }
            return response;
          }),
      ),
    );
  }
});
