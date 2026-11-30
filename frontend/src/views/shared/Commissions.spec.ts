import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';

const rows = [
  { orderId: 'a', folio: 'ORD-AAAA', status: 'PAID', client: { businessName: 'Bodegas del Norte' }, seller: { id: 's1', fullName: 'Marcia' }, quotedAmount: 20000, balance: 0, prospectOrigin: 'OWN', isWarranty: false, commission: 800, commissionPaid: false, state: 'PENDING', paidAt: null },
  { orderId: 'b', folio: 'ORD-BBBB', status: 'ON_ROUTE', client: { businessName: 'Taller Ruiz' }, seller: { id: 's1', fullName: 'Marcia' }, quotedAmount: 10000, balance: 7500, prospectOrigin: 'OWN', isWarranty: false, commission: 400, commissionPaid: false, state: 'IN_PROGRESS', paidAt: null },
  { orderId: 'c', folio: 'ORD-CCCC', status: 'PAID', client: { businessName: 'Farmacia' }, seller: { id: 's1', fullName: 'Marcia' }, quotedAmount: 5000, balance: 0, prospectOrigin: 'OWN', isWarranty: false, commission: 200, commissionPaid: true, state: 'PAID', paidAt: null },
];
const commissions = vi.fn(async () => ({ data: { items: rows, totals: { pending: 800, paid: 200, inProgress: 400 } } }));
vi.mock('@/api/collections', () => ({ default: { commissions: (...a: unknown[]) => (commissions as any)(...a), collections: vi.fn() } }));
vi.mock('@/api/orders', () => ({ default: { update: vi.fn(), stage: vi.fn() } }));

import Commissions from './Commissions.vue';
import { useSessionStore } from '@/stores/session';

const mountAs = async (role: 'SELLER' | 'ADMIN') => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const s = useSessionStore();
  s.user = { id: 's1', fullName: 'Marcia', email: 'm@x.test', role, phone: null };
  s.status = 'authenticated';
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Commissions }] });
  router.push('/');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  createApp({ render: () => h(Commissions) }).use(pinia).use(router).mount(el);
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 30));
  return el;
};

beforeEach(() => (document.body.innerHTML = ''));

describe('Comisiones', () => {
  it('el vendedor ve su comisión, el saldo y el estado; no ve el botón de pagar ni nombres de otros vendedores', async () => {
    const el = await mountAs('SELLER');
    const t = el.textContent ?? '';
    expect(t).toContain('Comisiones y cobranza');
    expect(t).toContain('Bodegas del Norte');
    expect(t).toContain('$800.00');
    expect(t).toContain('Pendiente');
    expect(t).toContain('Pagada');
    expect(t).toContain('En proceso');
    expect(t).not.toContain('Marcar pagada');
    expect(t).not.toContain('Vendedor: Marcia'); // la columna de vendedor es de Administración
  });

  it('Administración ve al vendedor y puede marcar como pagada solo la comisión pendiente', async () => {
    const el = await mountAs('ADMIN');
    expect(el.textContent).toContain('Vendedor: Marcia');
    const buttons = [...el.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Marcar pagada');
    expect(buttons).toHaveLength(1); // solo la fila PENDING
  });
});
