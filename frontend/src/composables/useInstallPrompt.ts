import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

export type InstallMode = 'none' | 'native' | 'ios';

const DISMISS_KEY = 'adoors_install_dismissed';
const DISMISS_DAYS = 30;

export interface InstallEnv {
  /** Ya se abrió como app instalada (no desde el navegador) */
  standalone: boolean;
  ios: boolean;
  /** Chrome/Edge en Android avisó que se puede instalar (`beforeinstallprompt`) */
  hasNativePrompt: boolean;
  dismissedAt: number | null;
  now: number;
}

/** Qué ofrecer: botón nativo de instalar, pasos para iPhone, o nada (ya instalada o descartada hace menos de 30 días). */
export const installMode = (e: InstallEnv): InstallMode => {
  if (e.standalone) return 'none';
  if (e.dismissedAt !== null && e.now - e.dismissedAt < DISMISS_DAYS * 86_400_000) return 'none';
  if (e.hasNativePrompt) return 'native';
  if (e.ios) return 'ios';
  return 'none';
};

/** iPhone, iPad y los iPad que se presentan como Mac (con pantalla táctil). Un navegador que dice Android nunca lo es. */
export const isIos = (ua: string, platform: string, touchPoints: number): boolean =>
  !/android/i.test(ua) && (/iphone|ipad|ipod/i.test(ua) || (platform === 'MacIntel' && touchPoints > 1));

interface DeferredPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const readDismissed = (): number | null => {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    return raw ? Number(raw) || null : null;
  } catch {
    return null; // sin almacenamiento (modo privado): simplemente se vuelve a ofrecer
  }
};

/** Estado y acciones para instalar la app en la pantalla de inicio del celular. */
export const useInstallPrompt = () => {
  const deferred = ref<DeferredPrompt | null>(null);
  const installed = ref(false);
  const dismissedAt = ref<number | null>(null);

  const standalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const onPrompt = (e: Event) => {
    e.preventDefault(); // se guarda para ofrecerlo con nuestro botón, no con el mini aviso del navegador
    deferred.value = e as DeferredPrompt;
  };
  const onInstalled = () => {
    installed.value = true;
    deferred.value = null;
  };

  onMounted(() => {
    dismissedAt.value = readDismissed();
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
  });
  onBeforeUnmount(() => {
    window.removeEventListener('beforeinstallprompt', onPrompt);
    window.removeEventListener('appinstalled', onInstalled);
  });

  const mode = computed<InstallMode>(() =>
    installed.value
      ? 'none'
      : installMode({
          standalone: standalone(),
          ios: isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints ?? 0),
          hasNativePrompt: !!deferred.value,
          dismissedAt: dismissedAt.value,
          now: Date.now(),
        }),
  );

  const install = async () => {
    const prompt = deferred.value;
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    deferred.value = null;
    if (outcome === 'accepted') installed.value = true;
  };

  const dismiss = () => {
    dismissedAt.value = Date.now();
    try {
      window.localStorage.setItem(DISMISS_KEY, String(dismissedAt.value));
    } catch {
      /* sin almacenamiento: solo se oculta mientras dure la pestaña */
    }
  };

  return { mode, install, dismiss };
};
