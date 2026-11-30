# Spec-Driven Development — plataforma Adoors

Mismo flujo que `bmx`, `tanda` y `utch-sur-backend`: cada feature tiene su spec **antes** del código.

```
1. SPEC       → Copiar _template.md a /specs/[nombre-feature].md
2. REVISIÓN   → Resolver todas las preguntas abiertas (sección 09)
3. ESTADO     → Cambiar a "listo-para-implementar"
4. CÓDIGO     → Implementar siguiendo el spec al pie de la letra
5. CIERRE     → Marcar como "completo" y hacer commit del spec junto al código
```

## El producto en una línea

Adoors vende, instala y da mantenimiento a puertas y equipos industriales. Un prospecto entra por un **vendedor** (o por la empresa), se hace el levantamiento técnico, **Administración** cotiza, el cliente aprueba, se asigna un **instalador**, se instala con evidencia fotográfica, se cobra y se cierra con los costos capturados. **Dirección** ve la utilidad global.

Esta plataforma **reemplaza a la versión hecha en Lovable + Supabase** (React + TanStack + RLS). El detalle del traspaso está en [`migracion-desde-lovable.md`](./migracion-desde-lovable.md).

## Specs del proyecto

Orden sugerido de implementación (cada uno depende de los anteriores):

| # | Spec | Qué cubre | Estado |
|---|---|---|---|
| 1 | [`migracion-desde-lovable.md`](./migracion-desde-lovable.md) | Inventario del sistema anterior, decisiones, hallazgos de seguridad y plan de traspaso de datos y archivos | listo-para-implementar |
| 2 | [`auth-y-personal.md`](./auth-y-personal.md) | Login por cookie, recuperación, invitaciones, roles y gestión de personal | completo (backend) |
| 3 | [`frontend-y-sistema-de-diseno.md`](./frontend-y-sistema-de-diseno.md) | Vue + Tailwind, tokens de la marca, estados, accesibilidad, responsive y notas de UX heredadas | en-progreso |
| 4 | [`clientes-y-ordenes.md`](./clientes-y-ordenes.md) | Clientes, órdenes, pipeline Kanban, etapas, fechas automáticas, permisos por campo | en-progreso (backend y vistas de tablero y clientes) |
| 5 | [`levantamientos-y-evidencias.md`](./levantamientos-y-evidencias.md) | Levantamiento técnico, accesorios, evidencia de instalación, agenda del instalador | completo |
| 6 | [`finanzas-y-costos.md`](./finanzas-y-costos.md) | Costos por orden, utilidad, resumen financiero, dashboard del Director | completo |
| 7 | [`abonos-y-archivos.md`](./abonos-y-archivos.md) | Abonos en campo, documentos, cotizaciones con enlace firmado, `FileStorage` (S3) | completo |
| 8 | [`cobranza-y-comisiones.md`](./cobranza-y-comisiones.md) | Cobranza (saldo pendiente, candado de Pagada), comisiones del vendedor 4 % / 3 % | completo |
| 9 | [`dashboards-y-metricas.md`](./dashboards-y-metricas.md) | Resumen gerencial, Dashboard Personal, Panel de Vendedores, Rendimiento Técnico, meta mensual | completo |
| 10 | [`seguimiento-mantenimientos.md`](./seguimiento-mantenimientos.md) | "Seguimiento 6 meses": clientes por ofrecerles mantenimiento, WhatsApp y alta de mantenimiento | completo |
| 11 | [`contactos-y-ubicacion.md`](./contactos-y-ubicacion.md) | Importar contacto, buscador de clientes, mapa y ubicación (cambia la CSP) | completo |
| 12 | [`despliegue-y-corte.md`](./despliegue-y-corte.md) | Hosting, dominio, correo, respaldos y plan de corte | en-progreso |

## Cobertura de la plataforma anterior (Lovable)

Todo lo que hace hoy la plataforma de Lovable debe migrar. Cada pantalla o función tiene su spec; si aparece algo nuevo, se agrega aquí **antes** de implementarlo.

| Función en Lovable | Origen | Spec |
|---|---|---|
| Login, recuperar contraseña, personal y roles | `auth.tsx`, `gestion-personal.tsx`, `personal.functions.ts` | `auth-y-personal.md` |
| Pipeline General (Kanban y lista), búsqueda, flechas, columna Rechazada, motivo de rechazo | `admin.tsx`, `flechas-tablero.tsx`, `motivo-rechazo.tsx` | `clientes-y-ordenes.md` + `frontend-y-sistema-de-diseno.md` |
| Mi Tablero Comercial / Pipeline Personal, nuevo prospecto, MERIK, origen, garantía | `vendedor.tsx`, `origen-merik.tsx`, `garantia.tsx`, `editar-orden.tsx`, `portada-orden.tsx` | `clientes-y-ordenes.md` |
| Levantamientos técnicos (equipos, medidas, fotos) y edición de Administración | `levantamiento-equipos.tsx`, `editar-levantamiento.tsx` | `levantamientos-y-evidencias.md` |
| Portal del instalador: agenda, evidencia antes/después, historial | `portal-instalador.tsx`, `agenda-instalador.tsx`, `historial-instalador.tsx`, `fotos-evidencia.tsx`, `multi-foto.tsx`, `visor-galeria.tsx` | `levantamientos-y-evidencias.md` |
| Estructura de costos, utilidad, Dashboard Financiero Global | `estructura-costos.tsx`, `utilidad-director.tsx`, `lib/utilidad.ts` | `finanzas-y-costos.md` |
| Cobranza, control de pagos, saldo pendiente, comisiones | `control-pagos.tsx`, "Cobranza" y "Comisiones" | `cobranza-y-comisiones.md` |
| Abonos reportados en campo | `abonos.tsx` | `abonos-y-archivos.md` |
| Documentos (catálogos) y cotizaciones por cliente / enlace firmado | `catalogos.tsx`, `cotizaciones-cliente.tsx` | `abonos-y-archivos.md` |
| Resumen gerencial, actividad de hoy / acumulado, Panel de Vendedores, Rendimiento Técnico, meta mensual | `resumen-diario.ts`, `rendimiento-*.tsx` | `dashboards-y-metricas.md` |
| Seguimiento 6 meses | `seguimiento-mantenimientos.tsx` | `seguimiento-mantenimientos.md` |
| Importar contacto, buscador de clientes, mapa y ubicación | `lib/contactos.ts`, `importar-contacto.tsx`, `buscador-clientes.tsx`, `ubicacion-mapa.tsx` | `contactos-y-ubicacion.md` |
| Fecha de envío de cotización | `fecha-envio-cotizacion.tsx` | `clientes-y-ordenes.md` (`quoteSentAt`, solo Administración) |
| Navegación por rol, sidebar y menú móvil, confirmaciones, estados | `portal-shell.tsx`, `confirmar.tsx` | `frontend-y-sistema-de-diseno.md` |
| Historial de actividad (auditoría) | `historial_actividad` | `clientes-y-ordenes.md` + `migracion-desde-lovable.md` |
| Datos, archivos y contraseñas existentes | Supabase | `migracion-desde-lovable.md` |
| Puesta en producción | — | `despliegue-y-corte.md` |

**Lo que Lovable tiene y NO se migra** (decidido): la tabla `costos_orden` (deprecada), las columnas viejas de levantamiento (`ancho_vano_m`, …), los triggers/RLS (se vuelven código con pruebas) y `contactos_prospecto` (vacía el 2026-11-29).

## Roles

| Enum `ROLES` | Descripción |
|---|---|
| `SUPERADMIN` | Superadministrador (`admin@adoors.com`). Pasa en todo, gestiona a cualquier rol (incluidos Directores y Admins) y es la cuenta de respaldo. Nadie más puede tocarlo |
| `DIRECTOR` | Dirección (Jorge). Ve finanzas globales y los paneles de Vendedores y Rendimiento Técnico; gestiona Directores, Admins, vendedores e instaladores |
| `ADMIN` | Administración (Jessica). Opera el pipeline completo, costos por orden, personal (vendedores, instaladores y admins; **no** directores) y documentos. **No** ve finanzas globales |
| `SELLER` | Vendedor. Solo ve y edita sus clientes y órdenes; reporta abonos |
| `INSTALLER` | Instalador. Solo ve sus órdenes asignadas, su agenda y sube evidencia |

Un usuario tiene **un solo rol**. Decoradores (mismos nombres que en BMX):
- `@AdminAccess()` — `ADMIN`, `DIRECTOR` y `SUPERADMIN` (`OPERATIONS_ROLES`)
- `@Roles('SELLER', 'ADMIN')` — los listados; `SUPERADMIN` y `DIRECTOR` siempre pasan
- `@Roles('DIRECTOR')` — exclusivo de Dirección y Superadmin (`ADMIN` recibe 401); `@Roles('SUPERADMIN')` — solo Superadmin (Director recibe 401)
- `@PublicAccess()` — sin autenticación

Autenticación (igual que BMX):
- El JWT va en la cookie **`adoors_session`**: `httpOnly`, `Secure`, `SameSite=Strict`, `Path=/api`. El front nunca lo ve; sabe quién es con `GET /api/auth/me`.
- Verificado con `JWT_SECRET` y con `sessionVersion` (cerrar sesiones o desactivar a alguien lo invalida al momento).
- CSRF: `SameSite=Strict` + header obligatorio `X-Requested-With: adoors` en métodos que escriben.
- Rol incorrecto → `401`. Recurso ajeno → `404`.

## Stack

| Capa | Tecnología |
|---|---|
| Backend | NestJS 11 (Express 5) + TypeORM + PostgreSQL 16 |
| Archivos | AWS S3 privado detrás de `FileStorage` (subida con presigned POST, lectura con URL firmada de 5 min) |
| Correo | Resend (transaccional) |
| Frontend | Vue 3 + Vite + Pinia + vue-router + **Tailwind CSS 4 + shadcn-vue (Reka UI)** + lucide (diferencia con BMX, que usa Naive UI) |
| Servido | El build de Vue sale a `backend/client` y Nest lo sirve con `ServeStaticModule`; la API vive bajo `/api` |
| Moneda | **MXN**, `numeric(12,2)`, calculado en centavos enteros (`utils/money.ts`) |
| Naming BD | Tablas `snake_case` en inglés, columnas `camelCase` con `name` explícito |
| ID | `uuid` (hereda de `BaseEntity`); los usuarios conservan el UUID que tenían en Supabase |

## Checklist antes de "listo-para-implementar"

- [ ] Sección 09 vacía o con todas las respuestas
- [ ] La tabla de autorización usa roles del enum `ROLES`
- [ ] El JSON de output es el contrato exacto que consume el front
- [ ] Casos edge incluyen: ID inexistente, sin cookie de sesión, rol incorrecto, recurso ajeno
- [ ] Si la vista tiene datos: definidos sus estados `loading / empty / error / success`
