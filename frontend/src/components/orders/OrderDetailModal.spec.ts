import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { Order } from '@/api/orders';

const order = {
  id: 'ord-1', folio: 'ORD-1', status: 'NEW_CONTACT', client: { id: 'c', businessName: 'Cliente Uno', phone: null, email: null, address: null },
  requiredService: 'Puerta', serviceType: 'EQUIPMENT_SALE', isWarranty: false, createdAt: '2026-11-01T10:00:00Z', updatedAt: '2026-11-01T10:00:00Z',
  seller: null, installer: null, quotedAmount: 1000, downPayment: 0, balance: 1000, isMerik: false, notes: null,
} as unknown as Order;

const get = vi.fn(async () => ({ data: order }));
vi.mock('@/api/orders', () => ({ default: { get: () => get(), history: vi.fn(), update: vi.fn(), stage: vi.fn() } }));
vi.mock('@/api/users', () => ({ default: { list: vi.fn(async () => ({ data: { items: [] } })) } }));
vi.mock('@/components/survey/OrderSurvey.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/evidence/OrderEvidence.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/finance/CostStructure.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/payments/OrderPayments.vue', () => ({ default: { render: () => null } }));

import OrderDetailModal from './OrderDetailModal.vue';
import { useSessionStore } from '@/stores/session';

/** `matches` decide si la pantalla es de escritorio/tablet (min-width) o de celular. */
const screen = (wide: boolean) => {
  window.matchMedia = ((q: string) => ({
    matches: wide, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
};

const open = ref(false);
let app: ReturnType<typeof createApp> | null = null;
const mountModal = async (readonly = false) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 's1', fullName: 'Marcia', email: 'm@x.test', role: 'ADMIN', phone: null };
  session.status = 'authenticated';
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { render: () => h('div') } }, { path: '/orders/:id', name: 'order-detail', component: { render: () => h('div') } }],
  });
  router.push('/');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(OrderDetailModal, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), orderId: 'ord-1', readonly }) });
  app.use(pinia).use(router).mount(el);
  await nextTick();
  return router;
};
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 40)); };

beforeEach(() => { document.body.innerHTML = ''; open.value = false; get.mockClear(); });
afterEach(async () => {
  open.value = false;
  await settle();
  app?.unmount();
  app = null;
});

describe('OrderDetailModal: modal en escritorio, página en celular', () => {
  it('en escritorio abre el modal con el detalle y no navega', async () => {
    screen(true);
    const router = await mountModal();
    open.value = true;
    await settle();
    expect(document.querySelector('[role=dialog]')?.textContent).toContain('ORD-1 · Cliente Uno');
    expect(router.currentRoute.value.fullPath).toBe('/');
    expect(get).toHaveBeenCalled();
  });

  it('en celular NO abre modal: navega a /orders/:id y deja el estado cerrado', async () => {
    screen(false);
    const router = await mountModal();
    open.value = true;
    await settle();
    expect(document.querySelector('[role=dialog]')).toBeNull();
    expect(router.currentRoute.value.fullPath).toBe('/orders/ord-1');
    expect(open.value).toBe(false);
    expect(get).not.toHaveBeenCalled(); // la carga la hace la página, no el modal
  });

  it('en celular conserva el modo solo lectura en la ruta', async () => {
    screen(false);
    const router = await mountModal(true);
    open.value = true;
    await settle();
    expect(router.currentRoute.value.fullPath).toBe('/orders/ord-1?readonly=1');
  });
});
