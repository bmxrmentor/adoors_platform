import { createApp } from 'vue';
import { createPinia } from 'pinia';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import './design/global.css';
// Estilos de los avisos (vue-sonner no los trae solos: sin esto salen como texto suelto al final de la página)
import 'vue-sonner/style.css';
import { applyCssVars } from './design/theme';
import { setUnauthorizedHandler } from './api/api';
import { useSessionStore } from './stores/session';
import { router } from './router';
import App from './App.vue';

// Los tokens se escriben ANTES de montar: así no hay un parpadeo sin color
applyCssVars();

const app = createApp(App);
const pinia = createPinia();
app.use(pinia).use(router);

// Una sesión que dejó de servir (401 en una ruta protegida) manda al acceso
setUnauthorizedHandler(() => {
  useSessionStore().clear();
  router.push({ name: 'login', query: { next: router.currentRoute.value.fullPath } });
});

app.mount('#app');

// App instalada: el service worker da carga rápida y una pantalla propia sin señal (nunca guarda la API; ver public/sw.js)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
