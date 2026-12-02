import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';

const pendingCount = vi.fn();
vi.mock('@/api/orders', () => ({ default: { pendingCount: () => pendingCount() } }));

import SidebarNav from './SidebarNav.vue';
import { useNavCountsStore } from '@/stores/navCounts';
import { useSessionStore } from '@/stores/session';
import type { Role } from '@/api/types';

const mountNav = async (role: Role) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 'u1', fullName: 'Jessica Rivera', email: 'j@x.test', role, phone: null };
  session.status = 'authenticated';
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => h('div') } }] });
  router.push('/');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  createApp({ render: () => h(SidebarNav) }).use(pinia).use(router).mount(el);
  await nextTick();
  return { el, counts: useNavCountsStore() };
};
const item = (el: HTMLElement, label: string) => [...el.querySelectorAll('a')].find((a) => a.textContent?.includes(label));

beforeEach(() => { document.body.innerHTML = ''; pendingCount.mockReset(); });

describe('globos del menú', () => {
  it('Administración ve el globo en Pipeline general con lo pendiente, y Mi tablero con el suyo', async () => {
    const { el, counts } = await mountNav('ADMIN');
    counts.pipeline = 2;
    counts.mine = 1;
    await nextTick();
    expect(item(el, 'Pipeline General')?.querySelector('[aria-label="2 pendientes"]')?.textContent).toBe('2');
    expect(item(el, 'Mi Tablero Comercial')?.querySelector('[aria-label="1 pendientes"]')).toBeTruthy();
    expect(item(el, 'Cobranza')?.querySelector('[aria-label$="pendientes"]')).toBeNull();
  });

  it('sin pendientes no hay globo; 100 o más se muestra como 99+', async () => {
    const { el, counts } = await mountNav('ADMIN');
    counts.pipeline = 0;
    await nextTick();
    expect(el.querySelector('[aria-label$="pendientes"]')).toBeNull();
    counts.pipeline = 250;
    await nextTick();
    expect(item(el, 'Pipeline General')?.querySelector('[aria-label$="pendientes"]')?.textContent).toBe('99+');
  });

  it('el vendedor ve el globo en su Pipeline personal; el instalador no tiene globos', async () => {
    const seller = await mountNav('SELLER');
    seller.counts.mine = 3;
    await nextTick();
    expect(item(seller.el, 'Pipeline Personal')?.querySelector('[aria-label="3 pendientes"]')).toBeTruthy();
    document.body.innerHTML = '';
    const inst = await mountNav('INSTALLER');
    inst.counts.mine = 3;
    await nextTick();
    expect(inst.el.querySelector('[aria-label$="pendientes"]')).toBeNull();
  });
});

describe('Volver al sitio web', () => {
  it('está al pie del menú de todos los roles y lleva al sitio público (/)', async () => {
    for (const role of ['SUPERADMIN', 'ADMIN', 'SELLER', 'INSTALLER'] as Role[]) {
      document.body.innerHTML = '';
      const { el } = await mountNav(role);
      const link = [...el.querySelectorAll('a')].find((a) => a.textContent?.includes('Volver al sitio web'));
      expect(link, role).toBeTruthy();
      expect(link!.getAttribute('href')).toBe('/');
    }
  });
});

describe('store navCounts', () => {
  it('refresh guarda lo que cuenta el servidor y reset lo limpia', async () => {
    setActivePinia(createPinia());
    const counts = useNavCountsStore();
    pendingCount.mockResolvedValue({ data: { pipeline: 5, mine: 2 } });
    await counts.refresh();
    expect([counts.pipeline, counts.mine]).toEqual([5, 2]);
    counts.reset();
    expect([counts.pipeline, counts.mine]).toEqual([null, 0]);
  });

  it('si la consulta falla se queda con el último valor y no lanza error', async () => {
    setActivePinia(createPinia());
    const counts = useNavCountsStore();
    pendingCount.mockResolvedValueOnce({ data: { pipeline: 4, mine: 1 } });
    await counts.refresh();
    pendingCount.mockRejectedValueOnce(new Error('sin red'));
    await expect(counts.refresh()).resolves.toBeUndefined();
    expect([counts.pipeline, counts.mine]).toEqual([4, 1]);
  });
});
