import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { router } from '@/router';

// `pnpm test` corre desde frontend/
const pub = (f: string) => resolve(process.cwd(), 'public', f);
const read = (f: string) => readFileSync(pub(f), 'utf8');

describe('manifiesto (app instalable)', () => {
  const m = JSON.parse(read('manifest.webmanifest'));

  it('abre en modo app, en el portal, con los colores de la marca', () => {
    expect(m).toMatchObject({ name: expect.stringContaining('Adoors'), short_name: 'Adoors', display: 'standalone', lang: 'es-MX', scope: '/', theme_color: '#0A1A5C', background_color: '#0A1A5C' });
    expect(router.resolve(m.start_url).name).toBe('home'); // /portal: lleva a cada rol a su inicio
    expect(router.resolve(m.start_url).meta.public).toBeFalsy();
  });

  it('trae los íconos que pide Android (192, 512 y maskable) y todos existen', () => {
    const sizes = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
    for (const icon of m.icons) expect(existsSync(pub(icon.src.slice(1))), icon.src).toBe(true);
    expect(existsSync(pub('icons/apple-touch-icon.png'))).toBe(true);
  });

  it('el color de la app es el mismo que ya usa index.html (theme-color)', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain(`content="${m.theme_color}"`);
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('apple-mobile-web-app-capable');
  });
});

/** Corre public/sw.js en un entorno simulado y devuelve lo que hace con cada petición. */
const loadWorker = () => {
  const listeners: Record<string, (e: unknown) => void> = {};
  const store = new Map<string, Response>();
  const cache = { put: vi.fn(async (k: string | Request, v: Response) => void store.set(typeof k === 'string' ? k : k.url, v)), add: vi.fn(), keys: vi.fn(async () => []), delete: vi.fn() };
  const caches = {
    open: vi.fn(async () => cache),
    match: vi.fn(async (k: string | Request) => store.get(typeof k === 'string' ? k : k.url)),
    keys: vi.fn(async () => []),
    delete: vi.fn(),
  };
  const fetchMock = vi.fn(async () => new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }));
  const self = { addEventListener: (n: string, fn: (e: unknown) => void) => (listeners[n] = fn), location: { origin: 'https://adoors.com.mx' }, skipWaiting: vi.fn(), clients: { claim: vi.fn() } };
  runInNewContext(read('sw.js'), { self, caches, fetch: fetchMock, URL, Request, Response, Promise });
  const dispatch = (url: string, init: { method?: string; mode?: string } = {}) => {
    const respondWith = vi.fn();
    listeners.fetch({ request: { method: init.method ?? 'GET', url, mode: init.mode ?? 'cors', headers: new Headers() }, respondWith });
    return respondWith;
  };
  return { dispatch, cache, caches, fetchMock, store };
};

describe('service worker', () => {
  it('NUNCA toca la API: ni lectura de datos, ni sesión, ni URLs firmadas', () => {
    const { dispatch, cache } = loadWorker();
    for (const path of ['/api/auth/me', '/api/orders/board', '/api/files/url?key=evidencias%2Fx.jpg', '/api/orders/x/payment-reports']) {
      expect(dispatch(`https://adoors.com.mx${path}`)).not.toHaveBeenCalled();
    }
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('no toca lo que no sea GET ni lo que venga de otro origen (S3, mapas)', () => {
    const { dispatch } = loadWorker();
    expect(dispatch('https://adoors.com.mx/assets/app.js', { method: 'POST' })).not.toHaveBeenCalled();
    expect(dispatch('https://adoors.com.mx/api/orders', { method: 'PATCH' })).not.toHaveBeenCalled();
    expect(dispatch('https://adoors-files-prod.s3.us-east-2.amazonaws.com/evidencias/x.jpg?X-Amz-Signature=abc')).not.toHaveBeenCalled();
    expect(dispatch('https://a.tile.openstreetmap.org/1/2/3.png')).not.toHaveBeenCalled();
  });

  it('una navegación va a la red y, sin señal, cae en la pantalla de la app (index.html)', async () => {
    const { dispatch, fetchMock, store } = loadWorker();
    store.set('/index.html', new Response('<html>shell</html>'));
    fetchMock.mockRejectedValueOnce(new Error('sin señal'));
    const respond = dispatch('https://adoors.com.mx/orders/123', { mode: 'navigate' });
    expect(respond).toHaveBeenCalledOnce();
    expect(await (await respond.mock.calls[0][0]).text()).toBe('<html>shell</html>');
  });

  it('una navegación con señal guarda la pantalla de la app solo si es HTML correcto', async () => {
    const { dispatch, cache, fetchMock } = loadWorker();
    const respond = dispatch('https://adoors.com.mx/portal', { mode: 'navigate' });
    await respond.mock.calls[0][0];
    await new Promise((r) => setTimeout(r, 0));
    expect(cache.put).toHaveBeenCalledWith('/index.html', expect.anything());

    cache.put.mockClear();
    fetchMock.mockResolvedValueOnce(new Response('error', { status: 500, headers: { 'content-type': 'text/html' } }));
    await dispatch('https://adoors.com.mx/portal', { mode: 'navigate' }).mock.calls[0][0];
    await new Promise((r) => setTimeout(r, 0));
    expect(cache.put).not.toHaveBeenCalled(); // un 500 nunca queda como "pantalla de la app"
  });

  it('los archivos con huella (/assets, /icons) se guardan y se sirven del caché la segunda vez', async () => {
    const { dispatch, fetchMock } = loadWorker();
    fetchMock.mockResolvedValue(new Response('js', { status: 200 }));
    await dispatch('https://adoors.com.mx/assets/index-abc123.js').mock.calls[0][0];
    await new Promise((r) => setTimeout(r, 0));
    const second = dispatch('https://adoors.com.mx/assets/index-abc123.js');
    expect(second).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(1); // la segunda salió del caché
  });

  it('otras rutas (p. ej. /robots.txt) las deja pasar sin interceptar', () => {
    const { dispatch } = loadWorker();
    expect(dispatch('https://adoors.com.mx/robots.txt')).not.toHaveBeenCalled();
  });
});
