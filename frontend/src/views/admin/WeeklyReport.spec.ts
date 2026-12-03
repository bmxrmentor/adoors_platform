import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';

const weekly = vi.fn();
vi.mock('@/api/dashboard', () => ({ default: { weekly: (p: unknown) => weekly(p) } }));
vi.mock('@/components/orders/OrderDetailModal.vue', () => ({
  default: { props: ['open', 'orderId'], render(this: { open: boolean; orderId: string }) { return this.open ? h('div', { 'data-detail': this.orderId }) : null; } },
}));

import WeeklyReport from './WeeklyReport.vue';
import { useSessionStore } from '@/stores/session';

const ids = (list: string[] = [], amount?: number) => (amount === undefined ? { ids: list } : { ids: list, amount });
const metrics = (over: Record<string, unknown> = {}) => ({
  newProspects: ids(), following: ids(), quotesSent: ids([], 0), toClose: ids([], 0), closed: ids([], 0), lost: ids(), withoutContact: ids(), withoutChannel: ids(),
  ...over,
});
const row = (id: string, over = {}) => ({
  id, folio: `ORD-${id}`, status: 'NEW_CONTACT', clientName: `Cliente ${id}`, sellerName: 'Marcia', amount: null,
  prospectChannel: 'OWN', rejectionReason: null, lastContactAt: '2026-11-20T10:00:00Z', daysWithoutContact: 2, ...over,
});
const payload = (over = {}) => ({
  week: { monday: '2026-11-23', sunday: '2026-11-29', current: false, previous: '2026-11-16', next: '2026-11-30' },
  total: metrics({ newProspects: ids(['a', 'b']), closed: ids(['c'], 15000.5), lost: ids(['d']), withoutContact: ids(['b']) }),
  sellers: [
    { id: 's1', name: 'Marcia', ...metrics({ newProspects: ids(['a', 'b']), closed: ids(['c'], 15000.5), withoutContact: ids(['b']) }) },
    { id: null, name: 'Sin vendedor', ...metrics({ lost: ids(['d']) }) },
  ],
  lossReasons: [{ reason: 'PRICE', ids: ['d'] }],
  withoutSeller: ids(),
  sellerOptions: [{ id: 's1', name: 'Marcia' }],
  orders: [row('a'), row('b', { daysWithoutContact: 9, prospectChannel: null }), row('c', { status: 'APPROVED', amount: 15000.5 }), row('d', { status: 'REJECTED', rejectionReason: 'PRICE' })],
  ...over,
});

let app: ReturnType<typeof createApp> | null = null;
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const mount = async () => {
  window.matchMedia = ((q: string) => ({ matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 'x', fullName: 'Admin', email: 'a@x.test', role: 'ADMIN', phone: null };
  session.status = 'authenticated';
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/admin/weekly-report', component: WeeklyReport }] });
  router.push('/admin/weekly-report');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(WeeklyReport) });
  app.use(pinia).use(router).mount(el);
  for (let i = 0; i < 4; i++) await tick();
  return el;
};
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').includes(text)) as HTMLButtonElement;

beforeEach(() => { document.body.innerHTML = ''; weekly.mockReset().mockResolvedValue({ data: payload() }); });
afterEach(() => { app?.unmount(); app = null; });

describe('Reporte Semanal', () => {
  it('pinta la semana, los totales del servidor y la tabla por vendedor', async () => {
    const el = await mount();
    expect(weekly).toHaveBeenCalledWith({ week: undefined, sellerId: undefined });
    expect(el.textContent).toContain('23 nov – 29 nov 2026');
    expect(el.querySelector('[aria-label^="Cerrados: 1"]')?.getAttribute('aria-label')).toContain('15,000.50');
    const rows = [...el.querySelectorAll('tbody tr')];
    expect(rows.map((r) => r.querySelector('th')?.textContent?.trim())).toEqual(['Marcia', 'Sin vendedor']);
    expect(el.textContent).toContain('¿Por qué se perdieron esta semana?');
    expect(el.textContent).toContain('Precio');
  });

  it('cada cifra abre sus órdenes (más días sin contacto primero) y cada orden su detalle', async () => {
    await mount();
    (document.querySelector('[aria-label^="Prospectos nuevos: 2"]') as HTMLButtonElement).click();
    await tick();
    const items = [...document.querySelectorAll('[role=dialog] li')];
    expect(items.map((li) => li.textContent?.includes('Cliente b'))).toEqual([true, false]);
    expect(items[0].textContent).toContain('Sin canal');
    expect(items[0].textContent).toContain('hace 9 días');
    (items[1].querySelector('button') as HTMLButtonElement).click();
    await tick();
    expect(document.querySelector('[data-detail="a"]')).toBeTruthy();
  });

  it('navega de semana y filtra por vendedor pidiéndole al servidor', async () => {
    await mount();
    button('Esta semana').click();
    await tick();
    expect(weekly).toHaveBeenLastCalledWith({ week: undefined, sellerId: undefined });
    (document.querySelector('[aria-label="Semana anterior"]') as HTMLButtonElement).click();
    await tick();
    expect(weekly).toHaveBeenLastCalledWith({ week: '2026-11-16', sellerId: undefined });
    const select = document.querySelector('#weekly-seller') as HTMLSelectElement;
    select.value = 'none';
    select.dispatchEvent(new Event('change'));
    await tick();
    expect(weekly).toHaveBeenLastCalledWith({ week: '2026-11-16', sellerId: 'none' });
  });

  it('copia el resumen para WhatsApp', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await mount();
    button('Copiar resumen').click();
    await tick();
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain('*Reporte semanal ADoors*');
    expect(text).toContain('• Cerrados: 1 ($15,000.50)');
    expect(text).toContain('• Precio: 1');
    expect(text).toContain('1 prospectos con más de 7 días sin contacto');
  });

  it('sin movimiento: estado vacío; con error: reintentar', async () => {
    weekly.mockResolvedValueOnce({ data: payload({ orders: [], sellers: [] }) });
    const el = await mount();
    expect(el.textContent).toContain('Sin movimiento esta semana');
    app?.unmount();
    weekly.mockRejectedValueOnce(new Error('falla'));
    const el2 = await mount();
    expect(el2.textContent).toMatch(/Reintentar|intenta/i);
  });
});
