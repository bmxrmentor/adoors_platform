import { describe, expect, it } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import SoldCostChart from './SoldCostChart.vue';

const mount = async (series: Array<{ day: string; sold: number; cost: number }>) => {
  const el = document.createElement('div');
  createApp({ render: () => h(SoldCostChart, { series }) }).mount(el);
  await nextTick();
  return el;
};

describe('SoldCostChart', () => {
  it('dos barras por día, con su tooltip y la tabla para lectores de pantalla', async () => {
    const el = await mount([{ day: '2026-12-01', sold: 1000, cost: 400 }, { day: '2026-12-02', sold: 0, cost: 0 }]);
    expect(el.querySelectorAll('rect')).toHaveLength(4);
    expect(el.querySelector('rect.fill-primary title')?.textContent).toContain('Vendido');
    expect(el.querySelector('rect.fill-service-maintenance title')?.textContent).toContain('Costos directos');
    expect(el.querySelectorAll('table tbody tr')).toHaveLength(2);
  });

  it('la barra más alta llega al tope de un eje "redondo" y los ceros no se dibujan', async () => {
    const el = await mount([{ day: '2026-12-01', sold: 1800, cost: 0 }]);
    const [sold, cost] = [...el.querySelectorAll('rect')];
    expect(Number(cost.getAttribute('height'))).toBe(0);
    expect(Number(sold.getAttribute('height'))).toBeGreaterThan(150); // 1800 de un tope de 2000
  });

  it('con muchos días la gráfica se ensancha (se desplaza) en lugar de encogerse', async () => {
    const series = Array.from({ length: 60 }, (_, i) => ({ day: `2026-10-${String((i % 28) + 1).padStart(2, '0')}`, sold: 100, cost: 50 }));
    const el = await mount(series);
    expect(parseInt(el.querySelector<SVGElement>('svg')!.style.minWidth)).toBeGreaterThan(2000);
  });
});
