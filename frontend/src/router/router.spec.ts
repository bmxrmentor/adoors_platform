import { describe, expect, it } from 'vitest';
import { router } from './index';

describe('rutas', () => {
  it('la raíz "/" es el inicio del portal (redirige por rol), no el layout de acceso vacío', () => {
    const r = router.resolve('/');
    expect(r.matched.some((m) => m.name === 'home')).toBe(true);
    expect(r.meta.public).toBeFalsy();
  });

  it('login, olvidé y restablecer son públicos y cargan su vista', () => {
    for (const name of ['login', 'forgot', 'reset']) {
      const r = router.resolve({ name });
      expect(r.meta.public).toBe(true);
      expect(r.matched.at(-1)?.name).toBe(name);
    }
  });

  it('todas las rutas del portal exigen sesión', () => {
    for (const path of ['/admin/pipeline', '/me/board', '/seller/board', '/director/finance', '/installer/agenda']) {
      expect(router.resolve(path).meta.public).toBeFalsy();
    }
  });

  it('una ruta inexistente cae en 404 público', () => {
    expect(router.resolve('/no-existe/nada').name).toBe('not-found');
  });
});
