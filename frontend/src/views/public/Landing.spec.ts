import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import Landing from './Landing.vue';
import { router as appRouter } from '@/router';

let app: ReturnType<typeof createApp> | null = null;
const mountLanding = async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Landing }, { path: '/portal', component: { render: () => h('div') } }] });
  router.push('/');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(Landing) });
  app.use(router).mount(el);
  await nextTick();
  return el;
};
const meta = (name: string) => document.head.querySelector(`meta[name="${name}"]`)?.getAttribute('content');

beforeEach(() => {
  document.body.innerHTML = '';
  document.head.innerHTML = '<meta name="robots" content="noindex" />';
  document.title = 'Portal Adoors'; // después de reiniciar el <head>, que borra el <title>
});
afterEach(() => { app?.unmount(); app = null; });

describe('Landing (sitio público)', () => {
  it('trae el contenido del sitio anterior: titular, empresas, beneficios y contacto', async () => {
    const el = await mountLanding();
    const text = el.textContent ?? '';
    expect(text).toContain('Soluciones en Accesos Automatizados para la Industria y el Hogar');
    expect(text).toContain('Empresas que confían en nosotros');
    for (const b of ['Garantía Total', 'Alta Calidad', 'Servicio Extraordinario', 'Más de 15 Años']) expect(text).toContain(b);
    expect(text).toContain('República de Uruguay 811-A');
    expect(el.querySelector('a[href="mailto:ventas@adoors.com.mx"]')).toBeTruthy();
    expect(el.querySelector('a[href="tel:+526144149875"]')).toBeTruthy();
    expect(el.querySelectorAll('img[alt^="Logo de"]')).toHaveLength(6);
  });

  it('el catálogo cambia entre industrial (11) y residencial (3) y cotiza por WhatsApp al número del negocio', async () => {
    const el = await mountLanding();
    const cards = () => el.querySelectorAll('#catalogo .group');
    expect(cards()).toHaveLength(11);
    const tabs = el.querySelectorAll<HTMLButtonElement>('[role=tab]');
    tabs[1].click();
    await nextTick();
    expect(cards()).toHaveLength(3);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    const wa = [...el.querySelectorAll<HTMLAnchorElement>('#catalogo .group a')].map((a) => a.href);
    expect(wa.every((h) => h.startsWith('https://wa.me/5216141702542?text='))).toBe(true);
    expect(decodeURIComponent(wa[0])).toContain('puertas de garage residenciales');
  });

  it('el menú de celular abre y cierra', async () => {
    const el = await mountLanding();
    const btn = el.querySelector<HTMLButtonElement>('button[aria-label="Abrir menú"]')!;
    btn.click();
    await nextTick();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('button[aria-label="Cerrar menú"]')).toBeTruthy();
  });

  it('tiene el acceso del personal al portal', async () => {
    const el = await mountLanding();
    expect(el.querySelector('footer a[href="/portal"]')?.textContent).toContain('Acceso del personal');
  });

  it('se indexa solo mientras está abierta y deja el portal en noindex al salir', async () => {
    const el = await mountLanding();
    expect(document.title).toContain('Puertas de Garage y Accesos Automatizados Chihuahua');
    expect(meta('robots')).toBe('index, follow');
    expect(meta('description')).toContain('Más de 15 años');
    expect(el).toBeTruthy();
    app!.unmount();
    app = null;
    expect(document.title).toBe('Portal Adoors');
    expect(meta('robots')).toBe('noindex');
    expect(meta('description')).toBeUndefined();
  });
});

describe('rutas: sitio público y portal', () => {
  it('/ es el sitio público y se ve con o sin sesión; /portal es la entrada del portal', () => {
    const landing = appRouter.resolve('/');
    expect(landing.name).toBe('landing');
    expect(landing.meta.public).toBe(true);
    const portal = appRouter.resolve('/portal');
    expect(portal.name).toBe('home');
    expect(portal.meta.public).toBeFalsy();
  });
});
