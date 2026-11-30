import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CsrfGuard } from './csrf.guard';
import { RolesGuard } from './roles.guard';
import { ADMIN_KEY, ROLES_KEY, SKIP_CSRF_KEY } from '../../constants/key-decorators';

const ctx = (req: any, meta: Record<string, unknown> = {}) => {
  const handler = () => undefined;
  Object.entries(meta).forEach(([k, v]) => Reflect.defineMetadata(k, v, handler));
  return {
    getType: () => 'http',
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
};

describe('CsrfGuard', () => {
  const guard = new CsrfGuard(new Reflector());

  it('GET pasa sin header', () => {
    expect(guard.canActivate(ctx({ method: 'GET', headers: {} }))).toBe(true);
  });

  it('POST sin X-Requested-With: adoors → 403', () => {
    expect(() => guard.canActivate(ctx({ method: 'POST', headers: {} }))).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(ctx({ method: 'PATCH', headers: { 'x-requested-with': 'XMLHttpRequest' } })),
    ).toThrow(ForbiddenException);
  });

  it('POST con el header pasa', () => {
    expect(guard.canActivate(ctx({ method: 'POST', headers: { 'x-requested-with': 'adoors' } }))).toBe(true);
  });

  it('@SkipCsrf() pasa sin header', () => {
    expect(guard.canActivate(ctx({ method: 'POST', headers: {} }, { [SKIP_CSRF_KEY]: true }))).toBe(true);
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('sin decorador → cualquier sesión pasa', () => {
    expect(guard.canActivate(ctx({ roleUser: 'INSTALLER' }))).toBe(true);
  });

  it('@AdminAccess() → ADMIN y DIRECTOR pasan; SELLER e INSTALLER 401', () => {
    const meta = { [ADMIN_KEY]: 'ADMIN' };
    expect(guard.canActivate(ctx({ roleUser: 'ADMIN' }, meta))).toBe(true);
    expect(guard.canActivate(ctx({ roleUser: 'DIRECTOR' }, meta))).toBe(true);
    expect(() => guard.canActivate(ctx({ roleUser: 'SELLER' }, meta))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(ctx({ roleUser: 'INSTALLER' }, meta))).toThrow(UnauthorizedException);
  });

  it('@Roles("DIRECTOR") (finanzas globales) deja fuera a ADMIN', () => {
    const meta = { [ROLES_KEY]: ['DIRECTOR'] };
    expect(guard.canActivate(ctx({ roleUser: 'DIRECTOR' }, meta))).toBe(true);
    expect(() => guard.canActivate(ctx({ roleUser: 'ADMIN' }, meta))).toThrow(UnauthorizedException);
  });

  it('@Roles("SELLER", "ADMIN") → INSTALLER 401, SELLER y ADMIN pasan, DIRECTOR siempre', () => {
    const meta = { [ROLES_KEY]: ['SELLER', 'ADMIN'] };
    expect(() => guard.canActivate(ctx({ roleUser: 'INSTALLER' }, meta))).toThrow(UnauthorizedException);
    expect(guard.canActivate(ctx({ roleUser: 'SELLER' }, meta))).toBe(true);
    expect(guard.canActivate(ctx({ roleUser: 'ADMIN' }, meta))).toBe(true);
    expect(guard.canActivate(ctx({ roleUser: 'DIRECTOR' }, meta))).toBe(true);
  });
});
