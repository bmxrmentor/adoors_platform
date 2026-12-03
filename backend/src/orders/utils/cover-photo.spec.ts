import { coverKeys } from './cover-photo';

const d = (iso: string) => new Date(iso);

describe('coverKeys (portada de la tarjeta)', () => {
  it('primero el levantamiento más viejo con fotos; si no, la evidencia (después y luego antes)', () => {
    const covers = coverKeys(
      [
        { orderId: 'a', photoKeys: ['surveys/a/2.jpg'], createdAt: d('2026-11-05') },
        { orderId: 'a', photoKeys: ['surveys/a/1.jpg', 'surveys/a/1b.jpg'], createdAt: d('2026-11-01') },
        { orderId: 'b', photoKeys: [], createdAt: d('2026-11-01') },
      ],
      [
        { orderId: 'a', photoKeys: ['evidence/a/x.jpg'], beforePhotoKeys: [], completedAt: d('2026-11-10') },
        { orderId: 'b', photoKeys: [], beforePhotoKeys: ['evidence/b/antes.jpg'], completedAt: d('2026-11-10') },
        { orderId: 'c', photoKeys: ['evidence/c/2.jpg'], beforePhotoKeys: null, completedAt: d('2026-11-12') },
        { orderId: 'c', photoKeys: ['evidence/c/1.jpg'], beforePhotoKeys: null, completedAt: d('2026-11-11') },
      ],
    );
    expect(Object.fromEntries(covers)).toEqual({ a: 'surveys/a/1.jpg', b: 'evidence/b/antes.jpg', c: 'evidence/c/1.jpg' });
  });

  it('sin fotos no hay portada', () => {
    expect(coverKeys([{ orderId: 'a', photoKeys: null, createdAt: d('2026-11-01') }], []).size).toBe(0);
  });
});
