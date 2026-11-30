# Adoors

Portal operativo de Adoors: prospectos → levantamiento → cotización → instalación con evidencia → cobro → utilidad. Reemplaza la versión de Lovable + Supabase.

- `backend/` — NestJS 11 + TypeORM + PostgreSQL 16
- `frontend/` — Vue 3 + Vite + Pinia + Tailwind 4 + shadcn-vue (build a `backend/client`)
- `specs/` — un spec por feature (empieza por `specs/_README.md`)

## Arranque local

```bash
docker compose up -d                       # Postgres de Adoors en el puerto 5435 (5432-5434 los usan otros proyectos)
cp backend/.env.example backend/.local.env # y ajusta DB_PORT=5435, JWT_SECRET y el Superadmin inicial
cd backend && pnpm install && pnpm start:local
cd frontend && pnpm install && pnpm dev    # http://localhost:5173
```

El primer Superadmin se crea solo al arrancar con `SUPERADMIN_*` del `.env` (si ese correo ya existe, no se toca). Las demás personas entran por invitación desde "Personal".

## Pruebas

```bash
cd backend && pnpm test && pnpm test:e2e
cd frontend && pnpm test && pnpm typecheck
```

## Migrar los datos de Supabase

Ver `specs/migracion-desde-lovable.md` §06: exportar con `backend/scripts/supabase-export.sql`, ensayar con `pnpm migrate:supabase migration-data/export.csv` y aplicar con `--apply`.

## Estado

Hecho: auth, personal y roles (con e2e), clientes y órdenes (API y vistas de tablero y clientes), entidades y migración inicial, reglas de negocio con pruebas, sistema de diseño (shadcn-vue) y shell del frontend. Siguen, en este orden: `migracion-desde-lovable.md` (script de datos), `clientes-y-ordenes.md`, `levantamientos-y-evidencias.md`, `finanzas-y-costos.md`, `abonos-y-archivos.md`.
