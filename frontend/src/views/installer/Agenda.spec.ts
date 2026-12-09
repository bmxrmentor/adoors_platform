import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { AgendaItem } from '@/api/evidence';

const item = (over: Partial<AgendaItem>): AgendaItem => ({
  id: 'x', folio: 'ORD-1', status: 'APPROVED', serviceType: 'EQUIPMENT_SALE', requiredService: 'Puerta', scheduledAt: null, bucket: 'UNSCHEDULED',
  arrivedAt: null, isNew: false, notes: null, installerNotes: null, sellerNotes: null, client: { businessName: 'Cliente', phone: null, address: null }, ...over,
});

const agenda = vi.fn();
vi.mock('@/api/evidence', () => ({ default: { agenda: () => agenda() } }));
vi.mock('@/api/orders', () => ({ default: { stage: vi.fn(), update: vi.fn() } }));
vi.mock('@/components/evidence/FinishInstallModal.vue', () => ({ default: { render: () => null } }));
vi.mock('@/components/survey/SurveyForm.vue', () => ({ default: { render: () => null } }));

import Agenda from './Agenda.vue';

const mountAgenda = async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/installer/agenda', component: Agenda }] });
  router.push('/installer/agenda');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  createApp({ render: () => h(Agenda) }).use(pinia).use(router).mount(el);
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 30));
  return el;
};

beforeEach(() => { document.body.innerHTML = ''; agenda.mockReset(); });

describe('Agenda del instalador', () => {
  it('marca "Nueva" solo las asignaciones nuevas, en el orden que manda el servidor', async () => {
    agenda.mockResolvedValue({ data: { items: [
      item({ id: 'a', folio: 'ORD-NUEVA', isNew: true, client: { businessName: 'Cliente Nuevo', phone: null, address: null } }),
      item({ id: 'b', folio: 'ORD-VIEJA', bucket: 'LATE', scheduledAt: '2026-11-20T16:00:00Z', client: { businessName: 'Cliente Viejo', phone: null, address: null } }),
    ] } });
    const el = await mountAgenda();
    const cards = [...el.querySelectorAll('li')];
    expect(cards.map((c) => c.textContent)).toEqual([expect.stringContaining('Cliente Nuevo'), expect.stringContaining('Cliente Viejo')]);
    expect(cards[0].textContent).toContain('Nueva');
    expect(cards[1].textContent).not.toContain('Nueva');
    expect(el.textContent).toContain('las nuevas primero');
  });

  it('sin asignaciones nuevas no aparece ninguna etiqueta', async () => {
    agenda.mockResolvedValue({ data: { items: [item({ id: 'a' }), item({ id: 'b', folio: 'ORD-2' })] } });
    const el = await mountAgenda();
    expect(el.querySelectorAll('li')).toHaveLength(2);
    expect(el.textContent).not.toMatch(/\bNueva\b/);
  });

  it('sin instalaciones muestra el estado vacío', async () => {
    agenda.mockResolvedValue({ data: { items: [] } });
    const el = await mountAgenda();
    expect(el.textContent).toContain('No tienes instalaciones asignadas');
  });
});
