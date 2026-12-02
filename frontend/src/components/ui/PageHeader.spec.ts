import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import PageHeader from './PageHeader.vue';
import { useSessionStore } from '@/stores/session';
import type { Role } from '@/api/types';

let app: ReturnType<typeof createApp> | null = null;

/** `back`: lo que vue-router guarda como ubicación anterior (null = se entró directo por un enlace). */
const mountAt = async (path: string, role: Role = 'ADMIN', back: string | null = null) => {
  window.history.replaceState(back ? { back } : {}, '');
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 'u1', fullName: 'Jessica', email: 'j@x.test', role, phone: null };
  session.status = 'authenticated';
  const view = { render: () => h(PageHeader, { title: 'Pantalla', description: 'Descripción' }) };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/admin/summary', component: view }, { path: '/admin/pipeline', component: view }, { path: '/installer/agenda', component: view }],
  });
  router.push(path);
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h('div', [h(view)]) });
  app.use(pinia).use(router).mount(el);
  await nextTick();
  return { el, router };
};
const back = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('[aria-label="Volver"]');

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { app?.unmount(); app = null; vi.restoreAllMocks(); });

describe('PageHeader: control Volver', () => {
  it('muestra el título, la raya dorada y el control Volver en una pantalla que no es el inicio', async () => {
    const { el } = await mountAt('/admin/pipeline');
    expect(el.querySelector('h1')?.textContent).toBe('Pantalla');
    expect(el.querySelector('h1')?.className).toContain('raya-arena');
    expect(back(el)).toBeTruthy();
  });

  it('en el inicio del rol y sin historial no hay a dónde volver: no se muestra', async () => {
    const { el } = await mountAt('/admin/summary', 'ADMIN', null);
    expect(back(el)).toBeNull();
  });

  it('en el inicio pero habiendo venido de otra pantalla sí se muestra', async () => {
    const { el } = await mountAt('/admin/summary', 'ADMIN', '/admin/pipeline');
    expect(back(el)).toBeTruthy();
  });

  it('con historial regresa a la pantalla anterior', async () => {
    const { el, router } = await mountAt('/admin/pipeline', 'ADMIN', '/admin/summary');
    const spy = vi.spyOn(router, 'back');
    back(el)!.click();
    expect(spy).toHaveBeenCalledOnce();
  });

  it('si se entró directo (sin historial) lleva al inicio del rol, no a una pantalla en blanco', async () => {
    const { el, router } = await mountAt('/admin/pipeline', 'ADMIN', null);
    back(el)!.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(router.currentRoute.value.path).toBe('/admin/summary');
  });

  it('el instalador vuelve a su agenda', async () => {
    const { el, router } = await mountAt('/admin/pipeline', 'INSTALLER', null);
    back(el)!.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(router.currentRoute.value.path).toBe('/installer/agenda');
  });
});
