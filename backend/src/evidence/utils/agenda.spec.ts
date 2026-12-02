import { isNewAssignment, scheduleBucket, sortAgenda } from './agenda';

// 12:00 en la Ciudad de México (UTC-6 todo el año desde 2022)
const now = new Date('2026-12-02T18:00:00Z');

describe('scheduleBucket', () => {
  it('sin fecha → sin programar', () => expect(scheduleBucket(null, now)).toBe('UNSCHEDULED'));
  it('hoy temprano y hoy tarde (medianoche local, no UTC)', () => {
    expect(scheduleBucket(new Date('2026-12-02T06:00:00Z'), now)).toBe('TODAY'); // 00:00 local
    expect(scheduleBucket(new Date('2026-12-03T05:59:00Z'), now)).toBe('TODAY'); // 23:59 local
  });
  it('un minuto antes de hoy está atrasada', () => expect(scheduleBucket(new Date('2026-12-02T05:59:00Z'), now)).toBe('LATE'));
  it('mañana y después', () => {
    expect(scheduleBucket(new Date('2026-12-03T16:00:00Z'), now)).toBe('TOMORROW');
    expect(scheduleBucket(new Date('2026-12-04T06:00:00Z'), now)).toBe('LATER');
  });
});


describe('isNewAssignment (asignación nueva)', () => {
  const now = new Date('2026-12-01T18:00:00Z');
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

  it('es nueva con menos de 48 h y sin llegada', () => {
    expect(isNewAssignment(hoursAgo(1), null, now)).toBe(true);
    expect(isNewAssignment(hoursAgo(47.9), null, now)).toBe(true);
  });
  it('a las 48 h o más deja de serlo', () => {
    expect(isNewAssignment(hoursAgo(48), null, now)).toBe(false);
    expect(isNewAssignment(hoursAgo(200), null, now)).toBe(false);
  });
  it('si el instalador ya llegó, no es nueva aunque sea reciente', () => {
    expect(isNewAssignment(hoursAgo(2), hoursAgo(1), now)).toBe(false);
  });
  it('sin fecha de asignación (órdenes migradas) nunca es nueva; una fecha futura tampoco', () => {
    expect(isNewAssignment(null, null, now)).toBe(false);
    expect(isNewAssignment(undefined, null, now)).toBe(false);
    expect(isNewAssignment(new Date(now.getTime() + 3_600_000), null, now)).toBe(false);
  });
});

describe('sortAgenda', () => {
  const item = (id: string, isNew: boolean, h: number | null) => ({ id, isNew, assignedAt: h === null ? null : new Date(Date.UTC(2026, 11, 1, 18) - h * 3_600_000) });

  it('las nuevas primero (la más reciente arriba) y el resto conserva su orden', () => {
    const sorted = sortAgenda([item('a-hoy', false, null), item('b-nueva-vieja', true, 30), item('c-mañana', false, null), item('d-nueva-reciente', true, 2)]);
    expect(sorted.map((i) => i.id)).toEqual(['d-nueva-reciente', 'b-nueva-vieja', 'a-hoy', 'c-mañana']);
  });
  it('sin nuevas no cambia nada, y no muta la lista original', () => {
    const list = [item('x', false, null), item('y', false, null)];
    expect(sortAgenda(list).map((i) => i.id)).toEqual(['x', 'y']);
    expect(list.map((i) => i.id)).toEqual(['x', 'y']);
  });
});
