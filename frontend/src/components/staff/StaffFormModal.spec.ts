import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import type { StaffUser } from '@/api/users';

const create = vi.fn();
const update = vi.fn();
vi.mock('@/api/users', () => ({ default: { create: (...a: unknown[]) => create(...a), update: (...a: unknown[]) => update(...a) } }));
vi.mock('@/composables/useNotify', () => ({ useNotify: () => ({ success: vi.fn(), error: vi.fn() }) }));

import StaffFormModal from './StaffFormModal.vue';

const tick = (ms = 50) => new Promise((r) => setTimeout(r, ms));
const q = <T extends Element>(sel: string) => document.querySelector<T>(`[role=dialog] ${sel}`);
const type = async (el: HTMLInputElement | HTMLSelectElement | null, value: string) => {
  el!.value = value;
  el!.dispatchEvent(new Event('input', { bubbles: true }));
  el!.dispatchEvent(new Event('change', { bubbles: true }));
  await nextTick();
};
const byLabel = (text: string) => {
  const label = [...document.querySelectorAll<HTMLLabelElement>('[role=dialog] label')].find((l) => l.textContent?.includes(text));
  return label?.htmlFor ? document.getElementById(label.htmlFor) as HTMLInputElement : null;
};
const submit = async () => {
  q<HTMLFormElement>('#staff-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await tick();
};

const edgar: StaffUser = {
  id: 'u1', fullName: 'Edgar Niño', email: 'edgar@x.test', phone: '+526141234567', role: 'INSTALLER',
  status: 'ACTIVE', lastLoginAt: null, createdAt: '2026-11-01T00:00:00Z', invitePending: false, deletedAt: null,
};
const ROLES = ['ADMIN', 'SELLER', 'INSTALLER'] as const;

const open = ref(true);
const user = ref<StaffUser | null>(null);
const saved = vi.fn();
let app: ReturnType<typeof createApp> | null = null;

const mount = async (opts: { user?: StaffUser | null; selfId?: string } = {}) => {
  window.matchMedia = ((query: string) => ({
    matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = '';
  open.value = false;
  user.value = opts.user ?? null;
  const pinia = createPinia();
  setActivePinia(pinia);
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({
    render: () => h(StaffFormModal, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), user: user.value, roles: [...ROLES], selfId: opts.selfId, onSaved: saved }),
  });
  app.use(pinia).mount(el);
  await nextTick();
  open.value = true; // el formulario se prepara al abrir
  await tick(80);
};

beforeEach(() => { create.mockReset().mockResolvedValue({ data: {} }); update.mockReset().mockResolvedValue({ data: {} }); saved.mockReset(); });
afterEach(async () => { open.value = false; await tick(); app?.unmount(); app = null; });

describe('StaffFormModal: alta', () => {
  it('con contraseña: manda el teléfono normalizado y la contraseña, avisa y cierra', async () => {
    await mount();
    expect(q('h2')?.textContent).toContain('Nueva persona');
    await type(byLabel('Nombre completo'), 'Nuevo Instalador');
    await type(byLabel('Correo'), 'nuevo@x.test');
    await type(byLabel('Teléfono'), '614 123 4567');
    await type(byLabel('Contraseña'), 'clave-nueva-7');
    await submit();
    expect(create).toHaveBeenCalledWith({ fullName: 'Nuevo Instalador', email: 'nuevo@x.test', phone: '+526141234567', role: 'INSTALLER', password: 'clave-nueva-7' });
    expect(saved).toHaveBeenCalled();
    expect(open.value).toBe(false);
  });

  it('sin contraseña y sin invitación: avisa y no llama a la API', async () => {
    await mount();
    await type(byLabel('Nombre completo'), 'Sin Clave');
    await type(byLabel('Correo'), 'sin@x.test');
    await submit();
    expect(create).not.toHaveBeenCalled();
    expect(q('[role=alert]')?.textContent).toContain('Escribe una contraseña');
    expect(open.value).toBe(true);
  });

  it('"Mandar invitación" oculta la contraseña y el alta va sin ella', async () => {
    await mount();
    await type(byLabel('Nombre completo'), 'Por Invitar');
    await type(byLabel('Correo'), 'invitar@x.test');
    q<HTMLButtonElement>('[role=switch]')!.click();
    await tick();
    expect(byLabel('Contraseña')).toBeNull();
    await submit();
    expect(create).toHaveBeenCalledWith({ fullName: 'Por Invitar', email: 'invitar@x.test', phone: undefined, role: 'INSTALLER' });
  });

  it('"Generar" llena una contraseña válida y el ojito la deja verla', async () => {
    await mount();
    [...document.querySelectorAll<HTMLButtonElement>('[role=dialog] button')].find((b) => b.textContent?.includes('Generar'))!.click();
    await tick();
    const pw = byLabel('Contraseña');
    expect(pw?.value).toMatch(/^(?=.*[A-Za-z])(?=.*\d).{10}$/);
    expect(pw?.type).toBe('password');
    q<HTMLButtonElement>('[aria-label="Mostrar contraseña"]')!.click();
    await tick();
    expect(byLabel('Contraseña')?.type).toBe('text');
  });

  it('muestra el error que responde el servidor y no se cierra', async () => {
    create.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { message: 'Ya hay una cuenta con ese correo' } } });
    await mount();
    await type(byLabel('Nombre completo'), 'Repetido');
    await type(byLabel('Correo'), 'repetido@x.test');
    await type(byLabel('Contraseña'), 'clave-nueva-7');
    await submit();
    expect(q('[role=alert]')?.textContent).toContain('Ya hay una cuenta con ese correo');
    expect(open.value).toBe(true);
  });
});

describe('StaffFormModal: edición', () => {
  it('trae los datos, deja el correo fijo y solo manda lo que cambió', async () => {
    await mount({ user: edgar, selfId: 'otro' });
    expect(q('h2')?.textContent).toContain('Editar persona');
    expect(byLabel('Correo')?.disabled).toBe(true);
    expect(byLabel('Nombre completo')?.value).toBe('Edgar Niño');
    await type(byLabel('Nombre completo'), 'Edgar Alejandro Niño');
    await submit();
    expect(update).toHaveBeenCalledWith('u1', { fullName: 'Edgar Alejandro Niño', phone: '+526141234567' });
    expect(saved).toHaveBeenCalled();
  });

  it('con contraseña nueva la manda; vacía, no', async () => {
    await mount({ user: edgar, selfId: 'otro' });
    await type(byLabel('Contraseña nueva'), 'clave-fresca-2');
    await submit();
    expect(update).toHaveBeenCalledWith('u1', expect.objectContaining({ password: 'clave-fresca-2' }));
  });

  it('cambiar el rol lo manda; quitar el teléfono manda vacío', async () => {
    await mount({ user: edgar, selfId: 'otro' });
    await type(q<HTMLSelectElement>('select'), 'SELLER');
    await type(byLabel('Teléfono'), '');
    await submit();
    expect(update).toHaveBeenCalledWith('u1', { fullName: 'Edgar Niño', phone: '', role: 'SELLER' });
  });

  it('uno mismo no puede cambiarse el rol', async () => {
    await mount({ user: edgar, selfId: 'u1' });
    expect(q<HTMLSelectElement>('select')?.disabled).toBe(true);
    expect(q('form')?.textContent).toContain('No puedes cambiar tu propio rol');
  });
});
