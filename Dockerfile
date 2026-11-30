# Imagen única (Railway): construye la SPA a backend/client, compila Nest y corre todo en un solo servicio.
# La API vive en /api y la SPA en /. Las migraciones corren solas al arrancar.
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /app
# Primero solo los manifiestos: la instalación se cachea mientras no cambien las dependencias
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./frontend/
COPY backend/package.json backend/pnpm-lock.yaml backend/pnpm-workspace.yaml ./backend/
RUN cd frontend && pnpm install --frozen-lockfile && cd ../backend && pnpm install --frozen-lockfile
COPY frontend ./frontend
COPY backend ./backend
# La SPA sale a ../backend/client (vite.config.ts); luego se compila Nest y se quitan las dependencias de desarrollo
RUN cd frontend && pnpm build && cd ../backend && pnpm build && pnpm prune --prod

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=prod
COPY --from=build --chown=node:node /app/backend/node_modules ./node_modules
COPY --from=build --chown=node:node /app/backend/dist ./dist
COPY --from=build --chown=node:node /app/backend/client ./client
COPY --from=build --chown=node:node /app/backend/package.json ./
# No corre como root
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
