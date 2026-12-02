import { describe, expect, it } from 'vitest';
import { router } from './index';

describe('rutas', () => {
  it('la raíz "/" es el sitio público (con o sin sesión) y /portal es el inicio del portal (redirige por rol)', () => {
    const site = router.resolve('/');
    expect(site.name).toBe('landing');
    expect(site.meta.public).toBe(true);
    const portal = router.resolve('/portal');
    expect(portal.matched.some((m) => m.name === 'home')).toBe(true);
    expect(portal.meta.public).toBeFalsy();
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
