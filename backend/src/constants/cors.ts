import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

// La SPA se sirve desde el mismo dominio; en desarrollo Vite usa proxy, así que tampoco lo necesita.
// Solo se habilita fuera de producción (p. ej. para probar la API desde otra herramienta).
export const CORS: CorsOptions = {
  origin: true,
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
  credentials: true,
};
