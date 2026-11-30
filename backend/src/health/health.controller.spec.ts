import { ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller';

const controller = (query: () => Promise<unknown>) => new HealthController({ query } as unknown as DataSource);

describe('GET /health', () => {
  it('responde ok cuando la base contesta, sin más datos', async () => {
    await expect(controller(async () => [{ '?column?': 1 }]).check()).resolves.toEqual({ status: 'ok', db: 'up' });
  });

  it('responde 503 cuando la base falla', async () => {
    await expect(controller(async () => { throw new Error('ECONNREFUSED'); }).check()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('responde 503 si la base no contesta a tiempo', async () => {
    jest.useFakeTimers();
    const pending = controller(() => new Promise(() => undefined)).check();
    const assertion = expect(pending).rejects.toBeInstanceOf(ServiceUnavailableException);
    await jest.advanceTimersByTimeAsync(2100);
    await assertion;
    jest.useRealTimers();
  });
});
