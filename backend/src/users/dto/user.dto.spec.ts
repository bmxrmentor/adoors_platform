import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListUsersQuery } from './user.dto';

/** Igual que `app.setup.ts`: enableImplicitConversion convierte antes del @Transform. */
const parse = (raw: Record<string, string>) => plainToInstance(ListUsersQuery, raw, { enableImplicitConversion: true });

describe('ListUsersQuery.deleted', () => {
  it('"false" es false (la pantalla Personal pide los activos)', () => {
    expect(parse({ deleted: 'false' }).deleted).toBe(false);
  });

  it('"true" es true (ver eliminados)', () => {
    expect(parse({ deleted: 'true' }).deleted).toBe(true);
  });

  it('sin el parámetro queda sin definir', () => {
    expect(parse({}).deleted).toBeUndefined();
  });

  it('pasa la validación en los tres casos', () => {
    for (const raw of [{ deleted: 'false' }, { deleted: 'true' }, {}]) expect(validateSync(parse(raw))).toHaveLength(0);
  });
});
