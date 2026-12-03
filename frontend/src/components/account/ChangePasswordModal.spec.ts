import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';

const changePassword = vi.fn();
vi.mock('@/api/auth', () => ({ default: { changePassword: (...a: unknown[]) => changePassword(...a) } }));
vi.mock('@/composables/useNotify', () => ({ useNotify: () => ({ success: vi.fn(), error: vi.fn() }) }));

import ChangePasswordModal from './ChangePasswordModal.vue';

const open = ref(false);
let app: ReturnType<typeof createApp> | null = null;
const tick = (ms = 50) => new Promise((r) => setTimeout(r, ms));
const input = (label: string) => {
  const l = [...document.querySelectorAll<HTMLLabelElement>('[role=dialog] label')].find((x) => x.textContent?.startsWith(label))!;
  return document.getElementById(l.htmlFor) as HTMLInputElement;
};
const type = async (label: string, v: string) => {
  const el = input(label);
  el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
};
const submit = async () => {
  document.querySelector('#password-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await tick();
};
const fill = async (current: string, next: string, repeat: string) => {
  await type('Contraseña actual', current);
  await type('Contraseña nueva', next);
  await type('Repite la contraseña nueva', repeat);
};

beforeEach(async () => {
  window.matchMedia = ((q: string) => ({ matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = '';
  changePassword.mockReset().mockResolvedValue({});
  open.value = false;
  const el = document.createElement('div');
  document.body.appendChild(el);
  app = createApp({ render: () => h(ChangePasswordModal, { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) }) });
  app.mount(el);
  open.value = true;
  await tick(80);
});
afterEach(async () => { open.value = false; await tick(); app?.unmount(); app = null; });

describe('Cambiar contraseña', () => {
  it('si las nuevas no coinciden avisa y no llama al servidor', async () => {
    await fill('actual-1', 'nueva-clave-2', 'otra-clave-3');
    expect(document.body.textContent).toContain('Las contraseñas no coinciden');
    await submit();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('con todo correcto manda la actual y la nueva y se cierra', async () => {
    await fill('actual-1', 'nueva-clave-2', 'nueva-clave-2');
    await submit();
    expect(changePassword).toHaveBeenCalledWith('actual-1', 'nueva-clave-2');
    expect(open.value).toBe(false);
  });

  it('muestra el error del servidor (p. ej. actual incorrecta) y no se cierra', async () => {
    changePassword.mockRejectedValue({ isAxiosError: true, response: { status: 400, data: { message: 'La contraseña actual no es correcta' } } });
    await fill('mal-1', 'nueva-clave-2', 'nueva-clave-2');
    await submit();
    expect(document.querySelector('[role=dialog] [role=alert]')?.textContent).toContain('La contraseña actual no es correcta');
    expect(open.value).toBe(true);
  });
});
