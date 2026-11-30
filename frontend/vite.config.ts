import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // El build lo sirve NestJS (ServeStaticModule) desde backend/client
  build: { outDir: '../backend/client', emptyOutDir: true, sourcemap: false },
  server: {
    port: 5173,
    // Mismo origen que en producción: la cookie adoors_session funciona igual
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: true } },
  },
  test: { environment: 'jsdom' },
});
