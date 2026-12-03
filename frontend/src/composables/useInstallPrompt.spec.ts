import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import { installMode, isIos } from './useInstallPrompt';
import InstallAppBanner from '@/components/layout/InstallAppBanner.vue';

const DAY = 86_400_000;
const base = { standalone: false, ios: false, hasNativePrompt: false, dismissedAt: null, now: 1_800_000_000_000 };

describe('installMode (qué ofrecer)', () => {
  it('Android/Chrome con aviso del navegador → botón nativo; iPhone → pasos; otro navegador → nada', () => {
    expect(installMode({ ...base, hasNativePrompt: true })).toBe('native');
    expect(installMode({ ...base, ios: true })).toBe('ios');
    expect(installMode(base)).toBe('none');
  });
  it('ya instalada (abierta como app) → nada, aunque el navegador ofrezca instalar', () => {
    expect(installMode({ ...base, standalone: true, hasNativePrompt: true })).toBe('none');
    expect(installMode({ ...base, standalone: true, ios: true })).toBe('none');
  });
  it('descartada hace menos de 30 días no vuelve; a los 30 sí', () => {
    expect(installMode({ ...base, ios: true, dismissedAt: base.now - 29 * DAY })).toBe('none');
    expect(installMode({ ...base, ios: true, dismissedAt: base.now - 30 * DAY })).toBe('ios');
  });
});

describe('isIos', () => {
  it('detecta iPhone, iPad y el iPad que se presenta como Mac; no un Mac ni Android', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'iPad', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true); // iPadOS "de escritorio"
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
    expect(isIos('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 'Linux armv81', 5)).toBe(false);
    // Android emulado sobre una Mac (plataforma MacIntel + táctil): sigue siendo Android
    expect(isIos('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile', 'MacIntel', 5)).toBe(false);
  });
});

describe('InstallAppBanner', () => {
  let app: ReturnType<typeof createApp> | null = null;
  const matchMedia = (matches: boolean) => {
    window.matchMedia = ((q: string) => ({ matches, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  };
  const mount = async () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    app = createApp({ render: () => h(InstallAppBanner) });
    app.mount(el);
    await nextTick();
    return el;
  };
  const offerInstall = () => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    e.prompt = async () => {};
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
    return e;
  };

  beforeEach(() => { document.body.innerHTML = ''; window.localStorage.clear(); });
  afterEach(() => { app?.unmount(); app = null; });

  it('en el celular, cuando el navegador ofrece instalar, muestra "Instalar" y se oculta al instalarse', async () => {
    matchMedia(false); // ni escritorio ni app instalada
    const el = await mount();
    expect(el.querySelector('section')).toBeNull();
    const e = offerInstall();
    await nextTick();
    expect(e.defaultPrevented).toBe(true); // se guarda para usar nuestro botón
    const button = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Instalar')!;
    expect(button).toBeTruthy();
    button.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(el.querySelector('section')).toBeNull();
  });

  it('"Ahora no" lo oculta y se acuerda (localStorage)', async () => {
    matchMedia(false);
    const el = await mount();
    offerInstall();
    await nextTick();
    el.querySelector<HTMLButtonElement>('[aria-label="Ahora no"]')!.click();
    await nextTick();
    expect(el.querySelector('section')).toBeNull();
    expect(Number(window.localStorage.getItem('adoors_install_dismissed'))).toBeGreaterThan(0);
  });

  it('en escritorio no se ofrece', async () => {
    matchMedia(true); // todas las consultas de ancho dan true: escritorio (y standalone también, pero basta con una causa)
    const el = await mount();
    offerInstall();
    await nextTick();
    expect(el.querySelector('section')).toBeNull();
  });
});
