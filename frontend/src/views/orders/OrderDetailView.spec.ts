import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { Order } from '@/api/orders';

const order: Order = {
  id: 'ord-1', folio: 'ORD-261021-db04', status: 'PAID',
  client: { id: 'c1', businessName: 'OLGA GALLEGOS', phone: '6141708892', email: null, address: 'Circuito Arcángel 18527' },
  requiredService: 'VENTA DE MOTOR 511W', serviceType: 'EQUIPMENT_SALE', scheduledAt: null, arrivedAt: null, isWarranty: false,
  stageChangedAt: null, createdAt: '2026-10-21T10:00:00Z', updatedAt: '2026-10-21T10:00:00Z',
  seller: { id: 's1', fullName: 'MARCIA LIZETH', phone: null }, installer: null, quotedAmount: 9300, downPayment: 9300, balance: 0,
  sellerCommission: null, commissionPaid: false, isMerik: false, notes: null, quotePdfKey: 'order-quotes/ORD-261021-db04/x.pdf',
};

const get = vi.fn();
vi.mock('@/api/orders', () => ({ default: { get: (...a: unknown[]) => get(...a), history: vi.fn(), update: vi.fn(), stage: vi.fn() } }));
vi.mock('@/api/users', () => ({ default: { list: vi.fn(async () => ({ data: { items: [] } })) } }));
// Los bloques que traen sus propios datos se prueban aparte
vi.mock('@/components/survey/OrderSurvey.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/evidence/OrderEvidence.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/finance/CostStructure.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/payments/OrderPayments.vue', () => ({ default: { render: () => null } }));

import OrderDetailView from './OrderDetailView.vue';
import { useSessionStore } from '@/stores/session';

const mountView = async (role: 'SELLER' | 'ADMIN', path = '/orders/ord-1') => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 's1', fullName: 'Marcia', email: 'm@x.test', role, phone: null };
  session.status = 'authenticated';
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { render: () => h('div', 'inicio') } }, { path: '/orders/:id', name: 'order-detail', component: OrderDetailView }],
  });
  router.push(path);
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  createApp({ render: () => h('div', [h(OrderDetailView)]) }).use(pinia).use(router).mount(el);
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 30));
  return el;
};

beforeEach(() => {
  document.body.innerHTML = '';
  get.mockReset();
  get.mockResolvedValue({ data: order });
});

describe('OrderDetailView (detalle como página, para celular)', () => {
  it('pide la orden de la ruta y muestra título, cliente, servicio y montos', async () => {
    const el = await mountView('ADMIN');
    expect(get).toHaveBeenCalledWith('ord-1');
    const text = el.textContent ?? '';
    expect(text).toContain('ORD-261021-db04 · OLGA GALLEGOS');
    expect(text).toContain('VENTA DE MOTOR 511W');
    expect(text).toContain('Circuito Arcángel 18527');
    expect(text).toContain('9,300.00');
    expect(text).toContain('Ver cotización (PDF)');
    expect(el.querySelector('[aria-label="Volver"]')).toBeTruthy();
  });

  it('quien puede editar ve la barra de acciones; en solo lectura (?readonly=1) no', async () => {
    const edit = await mountView('SELLER');
    expect([...edit.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Editar')).toBe(true);
    document.body.innerHTML = '';
    const ro = await mountView('ADMIN', '/orders/ord-1?readonly=1');
    expect([...ro.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Editar')).toBe(false);
  });

  it('Editar abre el formulario con los datos y Cancelar lo cierra', async () => {
    const el = await mountView('ADMIN');
    const click = async (label: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!.click();
      await new Promise((r) => setTimeout(r, 40));
    };
    await click('Editar');
    expect(el.querySelector('#order-form')).toBeTruthy();
    expect(el.querySelector<HTMLTextAreaElement>('#order-form textarea')!.value).toBe('VENTA DE MOTOR 511W');
    await click('Cancelar');
    expect(el.querySelector('#order-form')).toBeNull();
  });

  it('una orden que no existe o no es tuya muestra el error y no el detalle', async () => {
    get.mockRejectedValue({ isAxiosError: true, response: { status: 404, data: { message: 'Orden no encontrada' } } });
    const el = await mountView('SELLER', '/orders/ajena');
    expect(el.textContent).not.toContain('Detalle de la orden · ');
    expect(el.textContent).toContain('Orden no encontrada');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Editar')).toBe(false);
  });
});
