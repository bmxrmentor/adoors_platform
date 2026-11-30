import { reactive } from 'vue';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  /** Acción destructiva: el botón de confirmar va en rojo */
  danger?: boolean;
}

/** Estado único del diálogo de confirmación; lo pinta <ConfirmDialog /> en App.vue. */
export const confirmState = reactive<{ open: boolean; options: ConfirmOptions; resolve: ((ok: boolean) => void) | null }>({
  open: false,
  options: { title: '' },
  resolve: null,
});

/** Reemplaza a `window.confirm`: `if (await confirmar({ title: '¿Desactivar?', danger: true })) …` */
export const confirmar = (options: ConfirmOptions): Promise<boolean> =>
  new Promise((resolve) => {
    confirmState.options = options;
    confirmState.resolve = resolve;
    confirmState.open = true;
  });

export const useConfirm = () => ({ confirmar });
