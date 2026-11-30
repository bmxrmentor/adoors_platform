import { scheduleBucket } from './agenda';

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
