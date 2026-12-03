import { afterEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import ResponsiveModal from './ResponsiveModal.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import { confirmState } from '@/composables/useConfirm';

const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const desktop = () => {
  window.matchMedia = ((q: string) => ({
    matches: true, media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
};


describe('ResponsiveModal con guard (formularios)', () => {
  const formOpen = ref(true);
  let formApp: ReturnType<typeof createApp> | null = null;

  const mountForm = async (guard: boolean) => {
    desktop();
    document.body.innerHTML = '';
    formOpen.value = true;
    const el = document.createElement('div');
    document.body.appendChild(el);
    formApp = createApp({
      render: () => [
        h(ResponsiveModal, { open: formOpen.value, 'onUpdate:open': (v: boolean) => (formOpen.value = v), title: 'Formulario', guard }, {
          default: () => h('input', { id: 'campo' }),
          footer: ({ close }: { close: () => void }) => h('button', { id: 'cancelar', onClick: close }, 'Cancelar'),
        }),
        h(ConfirmDialog),
      ],
    });
    formApp.mount(el);
    await tick();
  };
  const typeSomething = async () => {
    const input = document.querySelector<HTMLInputElement>('#campo')!;
    input.value = 'algo';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
  };
  const confirmButton = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('[role=alertdialog] button')].find((b) => b.textContent?.trim() === label);
  const xButton = () => document.querySelector<HTMLButtonElement>('[data-slot=dialog-close]')!;

  afterEach(async () => {
    // Si una prueba dejó la confirmación abierta, se cierra (como "Seguir editando") para no contaminar la siguiente
    if (confirmState.open) {
      confirmState.resolve?.(false);
      confirmState.open = false;
    }
    formOpen.value = false;
    await tick();
    formApp?.unmount();
    formApp = null;
  });

  it('sin cambios, la X cierra directo', async () => {
    await mountForm(true);
    xButton().click();
    await tick();
    expect(formOpen.value).toBe(false);
    expect(document.querySelector('[role=alertdialog]')).toBeNull();
  });

  it('con cambios, la X pregunta: "Seguir editando" deja abierto y "Descartar" cierra', async () => {
    await mountForm(true);
    await typeSomething();
    xButton().click();
    await tick(120);
    expect(document.querySelector('[role=alertdialog]')?.textContent).toContain('¿Descartar los cambios?');
    confirmButton('Seguir editando')!.click();
    await tick(120);
    expect(formOpen.value).toBe(true);

    xButton().click();
    await tick(120);
    confirmButton('Descartar')!.click();
    await tick(120);
    expect(formOpen.value).toBe(false);
  });

  it('"Cancelar" del pie (close) también pregunta si hay cambios', async () => {
    await mountForm(true);
    await typeSomething();
    document.querySelector<HTMLButtonElement>('#cancelar')!.click();
    await tick(120);
    expect(document.querySelector('[role=alertdialog]')).toBeTruthy();
    expect(formOpen.value).toBe(true);
  });

  it('sin guard nunca pregunta, aunque haya cambios', async () => {
    await mountForm(false);
    await typeSomething();
    xButton().click();
    await tick();
    expect(formOpen.value).toBe(false);
    expect(document.querySelector('[role=alertdialog]')).toBeNull();
  });
});
