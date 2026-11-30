import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';

const row = (over: object) => ({
  orderId: 'o1', folio: 'ORD-AAAA', requiredService: 'Puerta seccional', installedAt: '2026-05-20T17:00:00Z', monthsSince: 6,
  client: { id: 'c1', businessName: 'Bodegas del Norte', phone: '614 111 2233', address: 'Av. Industrial 123' },
  state: 'PENDING', contactedAt: null, contactedBy: null, note: null, ...over,
});
const pending = [row({}), row({ orderId: 'o2', folio: 'ORD-BBBB', client: { id: 'c2', businessName: 'Sin teléfono SA', phone: null, address: null } })];
const history = [row({ orderId: 'o3', folio: 'ORD-CCCC', state: 'CONTACTED', contactedAt: '2026-11-20T17:00:00Z', contactedBy: { id: 'u1', fullName: 'Marcia Gómez' }, note: 'Quiere cotización' }), row({ orderId: 'o4', folio: 'ORD-DDDD', state: 'MAINTENANCE_SCHEDULED' })];

const list = vi.fn(async ({ tab }: { tab?: string } = {}) => ({ data: { items: tab === 'HISTORY' ? history : pending, total: 2, page: 1, limit: 100, since: null, counts: { pending: 2, history: 2 } } }));
vi.mock('@/api/maintenance', () => ({ default: { list: (a: any) => (list as any)(a), contact: vi.fn(), undo: vi.fn(), setSince: vi.fn() } }));
vi.mock('@/api/clients', () => ({ default: { list: vi.fn(async () => ({ data: { items: [] } })) } }));
vi.mock('@/api/users', () => ({ default: { list: vi.fn(async () => ({ data: { items: [] } })) } }));
vi.mock('@/api/orders', () => ({ default: { create: vi.fn() } }));

import FollowUp from './FollowUp.vue';
import { useSessionStore } from '@/stores/session';

const mountAs = async (role: 'SELLER' | 'ADMIN') => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const s = useSessionStore();
  s.user = { id: 'u1', fullName: 'Marcia', email: 'm@x.test', role, phone: null };
  s.status = 'authenticated';
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: FollowUp }] });
  router.push('/');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  createApp({ render: () => h(FollowUp) }).use(pinia).use(router).mount(el);
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 30));
  return el;
};
beforeEach(() => (document.body.innerHTML = ''));

describe('Seguimiento 6 meses', () => {
  it('pendientes: WhatsApp con el teléfono a 10 dígitos y el mensaje; sin teléfono no hay botón', async () => {
    const el = await mountAs('SELLER');
    const wa = [...el.querySelectorAll<HTMLAnchorElement>('a')].filter((a) => a.href.startsWith('https://wa.me/'));
    expect(wa).toHaveLength(1);
    expect(wa[0]!.href).toContain('https://wa.me/526141112233?text=');
    expect(decodeURIComponent(wa[0]!.href)).toContain('6 meses de su instalación');
    expect(el.textContent).toContain('Sin teléfono');
    expect(el.textContent).toContain('6 meses');
    expect(el.textContent).toContain('Crear mantenimiento');
    expect(el.textContent).toContain('Marcar como contactado');
  });

  it('historial: quién y cuándo lo contactó, la nota y "mantenimiento agendado"; solo Administración puede deshacer', async () => {
    const seller = await mountAs('SELLER');
    [...seller.querySelectorAll('button')].find((b) => b.textContent?.includes('Historial'))!.click();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 30));
    expect(seller.textContent).toContain('por Marcia Gómez');
    expect(seller.textContent).toContain('Quiere cotización');
    expect(seller.textContent).toContain('Mantenimiento agendado');
    expect([...seller.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Deshacer')).toBe(false);

    document.body.innerHTML = '';
    const admin = await mountAs('ADMIN');
    [...admin.querySelectorAll('button')].find((b) => b.textContent?.includes('Historial'))!.click();
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 30));
    expect([...admin.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Deshacer')).toBe(true);
  });
});
