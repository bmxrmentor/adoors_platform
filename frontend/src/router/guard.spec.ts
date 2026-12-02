import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { router } from './index';
import { useSessionStore } from '@/stores/session';
import type { Role } from '@/api/types';

const signIn = (role: Role | null) => {
  setActivePinia(createPinia());
  const session = useSessionStore();
  if (role) {
    session.user = { id: 'u1', fullName: 'Prueba', email: 'p@x.test', role, phone: null };
    session.status = 'authenticated';
  } else {
    session.status = 'guest';
  }
};
const go = async (path: string) => {
  await router.push(path).catch(() => {});
  await router.isReady();
  return router.currentRoute.value;
};

beforeEach(async () => {
  signIn(null); // el guard consulta la sesión: hace falta un Pinia activo antes de navegar
  await router.replace('/login').catch(() => {});
});

describe('guard: /portal (entrada de la app instalada)', () => {
  it('con sesión, cada rol cae en SU inicio y sin aviso de acceso denegado', async () => {
    for (const [role, home] of [['INSTALLER', '/installer/agenda'], ['SELLER', '/seller/dashboard'], ['ADMIN', '/admin/summary'], ['DIRECTOR', '/director/finance']] as const) {
      signIn(role);
      const r = await go('/portal');
      expect(r.path, role).toBe(home);
      expect(r.query.denied, role).toBeUndefined();
    }
  });

  it('sin sesión va al login SIN "next": al entrar, el rol correcto cae en su inicio y no en una pantalla ajena', async () => {
    signIn(null);
    const r = await go('/portal');
    expect(r.name).toBe('login');
    expect(r.query.next).toBeUndefined();
  });

  it('sin sesión, otra pantalla del portal sí recuerda adónde volver', async () => {
    signIn(null);
    const r = await go('/installer/agenda');
    expect(r.name).toBe('login');
    expect(r.query.next).toBe('/installer/agenda');
  });

  it('el sitio público (/) se ve con o sin sesión', async () => {
    signIn(null);
    expect((await go('/')).name).toBe('landing');
    signIn('INSTALLER');
    expect((await go('/')).name).toBe('landing');
  });

  it('con sesión, el login y el olvidé llevan al inicio del rol', async () => {
    signIn('INSTALLER');
    await go('/'); // se parte de otra ruta: navegar a donde ya se está no vuelve a evaluar el guard
    expect((await go('/login')).path).toBe('/installer/agenda');
  });
});
