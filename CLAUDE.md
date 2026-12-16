# CLAUDE.md — plataforma Adoors

## Idioma

Responder siempre en **español**. Código, rutas y nombres de tablas en inglés.

## Contexto

Reemplaza la plataforma hecha en Lovable + Supabase (`/Users/wbk/Projects/adoors`, **solo lectura**: está sincronizada con Lovable). El traspaso completo, los hallazgos de seguridad y el plan de datos están en `specs/migracion-desde-lovable.md`. Moneda: **MXN**.

## Flujo

Spec-driven igual que bmx, tanda y utch-sur-backend: antes de un feature nuevo, copiar `specs/_template.md`, resolver la sección 09 y luego implementar. Al terminar, marcar el spec como `completo`.

## Backend (`backend/`)

- **NestJS 11 (Express 5)** + TypeORM + Postgres 16, `SnakeNamingStrategy`. En Express 5 los comodines llevan nombre: `/api/{*path}`, no `/api/(.*)`.
- Tablas `snake_case` en inglés; columnas `camelCase` **con `name` explícito** en cada `@Column` y `@JoinColumn`.
- Entidades heredan de `config/base.entity.ts` (`id` uuid, `createdAt`, `updatedAt`).
- Fechas con hora: **`timestamptz`**. Fechas sin hora: `date` como string `YYYY-MM-DD`.
- Montos: `numeric(12,2)` en **MXN** con `DecimalNumberTransformer`; todo cálculo en centavos enteros (`utils/money.ts`: `toCents`, `sumMoney`, `roundMoney`). El front **nunca** calcula montos, utilidad ni permisos.
- Imports relativos (no hay `NODE_PATH=src`).
- Roles (`ROLES`): `SUPERADMIN`, `DIRECTOR`, `ADMIN`, `SELLER`, `INSTALLER`. **Un rol por usuario.** `SUPERADMIN` pasa siempre y gestiona a cualquier rol; `DIRECTOR` pasa en todo salvo lo exclusivo de SUPERADMIN y ve finanzas globales; `ADMIN` opera el pipeline pero NO entra a finanzas globales ni gestiona Directores. SUPERADMIN, DIRECTOR y ADMIN también **venden**: tienen su panel de ventas personal (tablero, meta y comisiones propias). Los usuarios **no se borran**: soft delete (`deletedAt`).
- Auth: JWT en la **cookie `adoors_session`** (`httpOnly`, `Secure`, `SameSite=Strict`, `Path=/api`), verificado con `jwt.verify` y con `sessionVersion` revocable. Endpoints protegidos: `@ApiCookieAuth('adoors_session')` + `@UseGuards(AuthGuard, RolesGuard)` + `@AdminAccess()` (ADMIN y DIRECTOR) / `@Roles('SELLER', …)` / `@Roles('DIRECTOR')`. Rol incorrecto → 401.
- CSRF: además de `SameSite=Strict`, todo `POST/PUT/PATCH/DELETE` exige el header `X-Requested-With: adoors` (`CsrfGuard` global).
- "Solo lo propio" (mi orden, mi cliente, mi abono) se valida en el servicio. Si no es tuyo → **404**, no 403. Un campo que tu rol no puede cambiar → 403 con el nombre del campo.
- **Costos internos y utilidad**: viven en `order_costs`, nunca en `orders`; ningún DTO de SELLER o INSTALLER los incluye. Es la corrección del hallazgo de seguridad #1 del sistema anterior.
- Las **fechas de etapa** (`stageChangedAt`, `approvedAt`, `completedAt`, `paidAt`) las fija solo el servidor (`orders/utils/order-lifecycle.ts`); ningún DTO las acepta.
- Reglas de negocio puras en `utils/` con pruebas unitarias: `orders/utils/{order-lifecycle,order-permissions,profit,finance-summary,stalled-orders}.ts`, `payments/utils/payment-rules.ts`, `surveys/utils/survey-equipment.ts`, `users/utils/role-rules.ts`.
- El historial (`activity_log`) se escribe desde los servicios, **en la misma transacción** que el cambio. No hay triggers de BD.
- Archivos: **todo a S3 privado** detrás de `FileStorage`; ningún servicio llama al SDK directo. En local y e2e: `FILE_DRIVER=local`. El archivo nunca pasa por Nest: el front sube directo (presigned POST) y Nest solo firma y verifica. Se guardan **claves**, nunca URLs. Nada con lectura pública: la cotización al cliente va por enlace con token firmado y expiración.
- Migraciones: `pnpm m:gen` (revisar el SQL) y corren solas al arrancar (`migrationsRun: true`).

## Frontend (`frontend/`)

- Vue 3 + Vite, Composition API con `<script setup>`, **Pinia**, vue-router, **Tailwind CSS 4 + shadcn-vue (Reka UI)** + `@lucide/vue` + `vue-sonner`, igual que Lovable y Natura (**diferencia con BMX: no hay Naive UI**).
- Tokens en `src/design/tokens.ts` (los oklch de la marca) → variables CSS (`theme.ts`) → clases de Tailwind (`global.css`, `@theme`). Prohibido poner colores, tamaños o sombras sueltos en componentes (`bg-[#123]`, `text-[13px]`).
- Las vistas usan los componentes de `src/components/ui/` (shadcn-vue copiado al repo + `ConfirmDialog`, `StatusBadge`, `EmptyState`, `ErrorState`, `PageHeader`…), no HTML crudo con clases largas. Inputs a 16 px y `<select>` nativo en celular; sin `window.confirm`.
- El front no guarda sesión: la cookie es httpOnly y `stores/session.ts` pregunta `GET /auth/me` al cargar. `api/api.ts` manda `X-Requested-With: adoors` en todo.
- Toda vista con datos maneja `loading` (**skeleton, nunca spinner**), `empty`, `error` y `success` con `useAsync`. Se fuerzan en dev con `?state=empty|error|loading`.
- Confirmaciones con `confirmar()` (`useConfirm`), nunca `window.confirm/alert`. Avisos con `useNotify()` (toasts con `aria-live`).
- Un archivo por recurso en `src/api/`. Rutas en inglés (`/admin/pipeline`, `/seller/board`, `/installer/agenda`).
- La navegación se define una vez por rol en `router/nav.ts` y la comparten el sidebar de escritorio y el drawer móvil.
- El build sale a `../backend/client`; en dev, `pnpm dev` usa proxy `/api` → `:3000`.
- Mobile-first: todo debe verse bien a 360 px y reacomodarse (no solo encogerse) en 768, 1024 y 1440.
- Detalle completo (incluidas las notas de UX heredadas del sistema anterior) en `specs/frontend-y-sistema-de-diseno.md`.

## Conector de Claude (MCP)

`backend/src/mcp/`: servidor MCP **de solo lectura** (`POST /api/mcp`) con OAuth propio sin estado (`/api/oauth/*`, `/.well-known/*`). Entra solo quien está en `MCP_ALLOWED_EMAILS` con rol Superadmin o Dirección, con su login del panel. Lee por una conexión aparte (`MCP_DB_USER`, solo SELECT, sesión `read_only`) y reutiliza los servicios de lectura del panel. Ninguna tool escribe; en listas no van teléfonos ni correos, y nunca claves de archivos. Detalle y publicación en `specs/conector-mcp.md`.

## Dependencias y seguridad

- Antes de cada entrega: `pnpm audit --prod` en `backend/` y `frontend/` debe salir limpio.
- Las versiones forzadas de dependencias transitivas viven en `backend/pnpm-workspace.yaml` (`overrides`), cada una con el aviso que corrige.

## Pruebas

- `pnpm test` (unitarias) en `backend/` y `frontend/`; `pnpm test:e2e` (Postgres real, base `adoors_test`, `.test.env`) en `backend/`. S3 se simula en e2e con una implementación falsa de `FileStorage`.
- Migración de datos: `pnpm migrate:supabase <export.json> [--hashes <hashes.json>] [--apply]` (ensayo por defecto). Los datos salen de **Lovable Cloud → Run SQL**; no hay cuenta de Supabase ni se instala el proyecto de Lovable. Se prueba con `test/migration.e2e-spec.ts` y la fixture `test/fixtures/supabase-export.ts`.
- Sin Docker: se puede usar el paquete `embedded-postgres` temporal (puerto 54329) y `DB_PORT=54329` para correr e2e y generar migraciones.
