import { describe, expect, it, vi } from 'vitest';

vi.mock('@/api/files', () => ({ default: { url: () => Promise.resolve({ data: { url: 'blob:portada' } }) } }));
import { createApp, h, nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import type { Order } from '@/api/orders';
import OrderCard from './OrderCard.vue';
import { useSessionStore } from '@/stores/session';

const order = (over: Partial<Order> = {}): Order => ({
  id: 'o1', folio: 'ORD-1', status: 'QUOTE_SENT', client: { id: 'c', businessName: 'Cliente', phone: null, email: null, address: null },
  requiredService: 'Puerta', serviceType: 'EQUIPMENT_SALE', scheduledAt: null, arrivedAt: null, isWarranty: false, stageChangedAt: null,
  createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', seller: null, installer: null, quotedAmount: 5000, downPayment: 0,
  balance: 5000, sellerCommission: null, commissionPaid: false, isMerik: false, notes: null, ...over,
} as Order);

const mount = async (o: Order, props: Record<string, unknown> = {}) => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 'u', fullName: 'Jessica', email: 'j@x.test', role: 'ADMIN', phone: null };
  session.status = 'authenticated';
  const el = document.createElement('div');
  createApp({ render: () => h(OrderCard, { order: o, ...props }) }).use(pinia).mount(el);
  await nextTick();
  return el.textContent ?? '';
};

describe('OrderCard: alertas de Lovable', () => {
  it('"Requiere seguimiento · hace N días" solo cuando el servidor manda los días', async () => {
    expect(await mount(order({ followUpDays: 4 }))).toContain('Requiere seguimiento · hace 4 días');
    expect(await mount(order({ followUpDays: null }))).not.toContain('Requiere seguimiento');
  });

  it('"Confirmar pago" solo cuando el servidor lo marca', async () => {
    expect(await mount(order({ status: 'INSTALLED', needsPaymentConfirmation: true }))).toContain('Confirmar pago');
    expect(await mount(order({ status: 'INSTALLED', needsPaymentConfirmation: false }))).not.toContain('Confirmar pago');
    expect(await mount(order({ status: 'INSTALLED' }))).not.toContain('Confirmar pago'); // el vendedor no recibe el campo
  });
});

describe('OrderCard: Reporte Semanal', () => {
  it('muestra el canal y "Registré contacto" solo en prospectos activos de venta del tablero personal', async () => {
    expect(await mount(order({ prospectChannel: 'REFERRAL' }))).toContain('Referido');
    expect(await mount(order(), { contactable: true })).toContain('Registré contacto');
    expect(await mount(order())).not.toContain('Registré contacto'); // pipeline general
    expect(await mount(order({ status: 'APPROVED' }), { contactable: true })).not.toContain('Registré contacto');
    expect(await mount(order({ serviceType: 'MAINTENANCE' }), { contactable: true })).not.toContain('Registré contacto');
    // Después de cotización (o en mantenimiento) el vendedor sigue pudiendo dejar nota
    expect(await mount(order({ status: 'APPROVED' }), { contactable: true })).toContain('Agregar nota');
    expect(await mount(order({ serviceType: 'MAINTENANCE' }), { contactable: true })).toContain('Agregar nota');
    expect(await mount(order({ status: 'APPROVED' }))).not.toContain('Agregar nota'); // pipeline general
  });
});

describe('OrderCard: portada', () => {
  it('con portada pinta la foto como botón aparte del detalle; sin portada no', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const el = document.createElement('div');
    const opened: string[] = [];
    createApp({ render: () => h(OrderCard, { order: order({ coverKey: 'surveys/o1/a.jpg' }), onOpen: () => opened.push('detalle') }) }).use(pinia).mount(el);
    await new Promise((r) => setTimeout(r, 20));
    const photo = el.querySelector('[aria-label="Abrir foto: Foto de ORD-1"]') as HTMLButtonElement;
    expect(photo).toBeTruthy();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('blob:portada');
    photo.click();
    expect(opened).toEqual([]);
    expect(await mount(order())).not.toContain('Abrir foto');
    expect((await (async () => { const d = document.createElement('div'); createApp({ render: () => h(OrderCard, { order: order() }) }).use(pinia).mount(d); await nextTick(); return d.querySelector('img'); })())).toBeNull();
  });
});
