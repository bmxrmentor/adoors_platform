import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import type { StaffUser } from '@/api/users';

const user = (over: Partial<StaffUser>): StaffUser => ({
  id: 'u', fullName: 'Persona', email: 'p@x.test', phone: null, role: 'INSTALLER', status: 'ACTIVE', lastLoginAt: null,
  createdAt: '2026-11-01T00:00:00Z', invitePending: false, deletedAt: null, ...over,
});
const list = vi.fn();
vi.mock('@/api/users', () => ({ default: { list: (p: unknown) => list(p), update: vi.fn(), remove: vi.fn(), restore: vi.fn(), resendInvite: vi.fn(), create: vi.fn() } }));

import Staff from './Staff.vue';
import { useSessionStore } from '@/stores/session';

let app: ReturnType<typeof createApp> | null = null;
const mount = async () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  const session = useSessionStore();
  session.user = { id: 'me', fullName: 'Jessica', email: 'j@x.test', role: 'ADMIN', phone: null };
  session.status = 'authenticated';
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/admin/staff', component: Staff }] });
  router.push('/admin/staff');
  await router.isReady();
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(Staff) });
  app.use(pinia).use(router).mount(el);
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 30));
  return el;
};

beforeEach(() => {
  document.body.innerHTML = '';
  window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  list.mockResolvedValue({ data: { items: [
    user({ id: 'a', fullName: 'Edgar Niño', email: 'edgar@x.test', phone: '+526141234567', role: 'INSTALLER' }),
    user({ id: 'b', fullName: 'Jorge Acosta', email: 'jorge@x.test', role: 'DIRECTOR' }),
  ] } });
});
afterEach(() => { app?.unmount(); app = null; });

describe('Personal: tabla en escritorio y tarjetas en celular', () => {
  it('la tabla trae nombre, correo, teléfono, rol, estado y acciones', async () => {
    const el = await mount();
    const table = el.querySelector('table')!;
    expect([...table.querySelectorAll('thead th')].map((t) => t.textContent?.trim())).toEqual(['Nombre', 'Correo', 'Teléfono', 'Rol', 'Estado', 'Acciones']);
    const rows = [...table.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Edgar Niño');
    expect(rows[0].querySelector('a[href="tel:+526141234567"]')).toBeTruthy();
    // En la tabla las acciones son íconos con nombre accesible
    expect(rows[0].querySelector('[aria-label="Editar: Edgar Niño"]')).toBeTruthy();
    expect(rows[0].querySelector('[aria-label="Eliminar: Edgar Niño"]')).toBeTruthy();
    // Administración no gestiona a Dirección: sin botones en esa fila
    expect(rows[1].querySelector('button')).toBeNull();
  });

  it('la tabla solo se muestra en escritorio y las tarjetas solo en celular (clases responsivas)', async () => {
    const el = await mount();
    const wrap = el.querySelector('table')!.parentElement!.classList;
    expect(wrap.contains('hidden') && wrap.contains('md:block')).toBe(true);
    expect(el.querySelector('ul')!.classList.contains('md:hidden')).toBe(true);
    expect(el.querySelectorAll('ul > li')).toHaveLength(2);
  });
});
