import { toast } from 'vue-sonner';

/** Avisos breves (vue-sonner, región aria-live). Los errores duran más. El texto se pinta como texto, nunca como HTML. */
export const useNotify = () => ({
  success: (text: string) => toast.success(text, { duration: 4000 }),
  error: (text: string) => toast.error(text, { duration: 6000 }),
  info: (text: string) => toast(text, { duration: 4000 }),
});
