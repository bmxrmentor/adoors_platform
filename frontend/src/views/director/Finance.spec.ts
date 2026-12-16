import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';

const director = vi.fn();
vi.mock('@/api/finance', () => ({ default: { director: (p: unknown) => director(p) } }));
vi.mock('@/components/orders/OrderDetailModal.vue', () => ({
  default: { props: ['open', 'orderId'], render(this: { open: boolean; orderId: string }) { return this.open ? h('div', { 'data-detail': this.orderId }) : null; } },
}));

import Finance from './Finance.vue';
import { useSessionStore } from '@/stores/session';

const summary = (over = {}) => ({ sold: 0, price: 0, cost: 0, profit: 0, margin: 0, withoutCosts: 0, soldWithoutCosts: 0, ...over });
const payload = (over = {}) => ({
  period: { from: '2026-12-01T06:00:00.000Z', to: '2027-01-01T05:59:59.999Z' },
  summary: summary({ sold: 1025424.96, cost: 665451.08, profit: 359973.88, price: 1025424.96 }),
  byService: { sales: summary({ sold: 900000, profit: 300000, margin: 33.3 }), maintenance: summary({ sold: 125424.96, profit: 59973.88, margin: 47.8 }) },
  netProfitMonth: summary({ profit: 102508.39 }),
  series: [{ day: '2026-12-01', sold: 5000, price: 5000, cost: 3000, profit: 2000 }, { day: '2026-12-02', sold: 8000, price: 8000, cost: 2500, profit: 5500 }],
  withoutCostsTotal: 12300.5,
  soldOrders: [
    { id: 's1', folio: 'ORD-10', status: 'PAID', serviceType: 'EQUIPMENT_SALE', clientName: 'Deportes Américas', sellerName: 'Marcia', amount: 98020, soldAt: '2026-12-05T17:00:00Z', costsRecorded: true, profit: 41000 },
    { id: 's2', folio: 'ORD-11', status: 'APPROVED', serviceType: 'MAINTENANCE', clientName: 'Hector Delgado', sellerName: null, amount: 850, soldAt: '2026-12-04T17:00:00Z', costsRecorded: false, profit: null },
  ],
  withoutCosts: [
    { id: 'o1', folio: 'ORD-1', status: 'APPROVED', clientName: 'Olga Gallegos', sellerName: 'Marcia', amount: 9300, soldAt: '2026-12-01T10:00:00Z' },
    { id: 'o2', folio: 'ORD-2', status: 'INSTALLED', clientName: 'Bodegas', sellerName: null, amount: 3000.5, soldAt: '2026-11-20T10:00:00Z' },
  ],
  ...over,
});

let app: ReturnType<typeof createApp> | null = null;
const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const mount = async () => {
  window.matchMedia = ((q: string) => ({ matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 'd', fullName: 'Jorge', email: 'j@x.test', role: 'DIRECTOR', phone: null };
  session.status = 'authenticated';
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/director/finance', component: Finance }] });
  router.push('/director/finance');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(Finance) });
  app.use(pinia).use(router).mount(el);
  for (let i = 0; i < 4; i++) await tick();
  return el;
};

beforeEach(() => { document.body.innerHTML = ''; director.mockReset().mockResolvedValue({ data: payload() }); });
afterEach(() => { app?.unmount(); app = null; });

describe('Dashboard Financiero Global (igual a Lovable)', () => {
  it('título, subtítulo y las 3 tarjetas con sus notas; la de utilidad resaltada', async () => {
    const el = await mount();
    expect(el.querySelector('h1')?.textContent).toBe('Dashboard Financiero Global');
    expect(el.textContent).toContain('Indicadores operativos y actividad reciente.');
    const tiles = [...el.querySelectorAll('section[aria-label="Resumen"] [role=group], section[aria-label="Resumen"] button')];
    expect(tiles.map((t) => t.querySelector('.t-label')?.textContent)).toEqual(['Utilidad de Trabajos Terminados', 'Total Vendido', 'Costos Directos']);
    expect(tiles[0].textContent).toContain('102,508.39');
    expect(tiles[0].textContent).toContain('Terminados o cobrados este mes');
    expect(tiles[0].className).toContain('bg-profit-positive/5');
    expect(tiles[1].textContent).toContain('1,025,424.96');
    expect(tiles[2].textContent).toContain('665,451.08');
  });

  it('"Total Vendido" es botón y abre el desglose por tipo, con utilidad o "Sin costos"; cada orden abre su detalle', async () => {
    const el = await mount();
    const tile = [...el.querySelectorAll<HTMLButtonElement>('section[aria-label="Resumen"] button')].find((b) => b.textContent?.includes('Total Vendido'))!;
    expect(tile.textContent).toContain('Ver desglose (2)');
    tile.click();
    await tick(80);
    const dialog = document.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Venta de equipos · 1');
    expect(dialog.textContent).toContain('Mantenimientos · 1');
    expect(dialog.textContent).toContain('Deportes Américas');
    expect(dialog.textContent).toContain('Utilidad $41,000.00');
    expect(dialog.textContent).toContain('Sin costos');
    [...dialog.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Hector Delgado'))!.click();
    await tick(80);
    expect(document.querySelector('[data-detail="s2"]')).toBeTruthy();
  });

  it('el aviso de costos pendientes usa el total del servidor y "Ver órdenes" abre la lista', async () => {
    const el = await mount();
    const aviso = el.querySelector('[role=status]')!;
    expect(aviso.textContent).toContain('Costos pendientes: 2 ventas sin costos capturados');
    expect(aviso.textContent).toContain('12,300.50');
    [...aviso.querySelectorAll('button')].find((b) => b.textContent === 'Ver órdenes')!.click();
    await tick(80);
    const dialog = document.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Ventas sin costos capturados');
    expect(dialog.textContent).toContain('ORD-1');
    expect(dialog.textContent).toContain('Sin vendedor');
  });

  it('"Capturar costos" cierra la lista y abre el detalle de esa orden', async () => {
    const el = await mount();
    [...el.querySelectorAll('button')].find((b) => b.textContent === 'Ver órdenes')!.click();
    await tick(80);
    [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')].filter((b) => b.textContent?.trim() === 'Capturar costos')[1].click();
    await tick(80);
    expect(document.querySelector('[data-detail="o2"]')).toBeTruthy();
  });

  it('sin ventas sin costos no hay aviso; sin ventas, la gráfica dice que no hay', async () => {
    director.mockResolvedValue({ data: payload({ withoutCosts: [], withoutCostsTotal: 0, series: [] }) });
    const el = await mount();
    expect(el.querySelector('[role=status]')).toBeNull();
    expect(el.textContent).toContain('Sin ventas en el periodo seleccionado.');
  });

  it('dibuja dos barras por día (vendido y costos directos)', async () => {
    const el = await mount();
    expect(el.textContent).toContain('Vendido y costos por día');
    expect(el.querySelectorAll('svg rect.fill-primary')).toHaveLength(2);
    expect(el.querySelectorAll('svg rect.fill-service-maintenance')).toHaveLength(2);
  });

  it('el selector muestra el periodo que devolvió el servidor (mes en curso en México)', async () => {
    const el = await mount();
    const btn = el.querySelector('button[aria-label^="Periodo:"]')!;
    expect(btn.textContent).toContain('1 dic 2026 – 31 dic 2026');
    expect(director).toHaveBeenCalledWith({});
  });
});
