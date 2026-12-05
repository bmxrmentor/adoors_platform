# Spec: Dashboards y métricas operativas

> **Estado:** `completo` (2026-11-29: backend con 17 pruebas unitarias y 15 e2e; vistas verificadas en Chrome real)  
> **Creado:** 2026-11-29  
> **Módulo NestJS:** `backend/src/dashboards/`  
> **Origen (Lovable):** `lib/resumen-diario.ts`, `components/{rendimiento-comercial,rendimiento-instaladores}.tsx`, "Resumen gerencial" de `admin.tsx`, "Dashboard Personal" de `vendedor.tsx`, `lib/finanzas-resumen.ts`.  
> **Relacionado:** `finanzas-y-costos.md` (utilidad, costos y el Dashboard Financiero Global de Dirección).

---

## 01 · Contexto

- `GET /api/dashboard/overview?from&to` → Resumen gerencial (Administración).
- `GET /api/dashboard/seller` → **Panel de ventas personal** (el suyo): lo usan `SELLER` y también `SUPERADMIN`, `DIRECTOR` y `ADMIN`, que además de operar **venden** (en Lovable: "Trabajo Personal → Mi Tablero Comercial" y "Dashboard Personal").
- `GET /api/dashboard/sellers` → Panel de Vendedores (**solo Dirección**).
- Tablero de solo lectura de un vendedor (**solo Dirección**): **no necesita endpoint propio**; la vista `/director/sellers/:id` usa `GET /api/orders/board?sellerId=:id` (ya existe) y oculta mover y editar. La regla real de qué ve cada rol sigue siendo la de `orders`.
- `GET/PUT /api/dashboard/goal` → meta mensual de ventas (lectura: quien vende y Administración; **cambiarla: solo Dirección y Superadmin**), guardada en `app_settings`.
- `GET /api/dashboard/installers` → Rendimiento Técnico (**solo Dirección**).
- Pura y con pruebas (`backend/src/dashboards/utils/`): `operational-metrics.ts`, `seller-metrics.ts`, `installer-metrics.ts`.
- *(frontend)* `views/admin/Overview.vue`, `views/seller/Dashboard.vue`, `views/director/{Sellers,Installers}.vue`, `components/dashboard/{MetricCard,DrillDownModal,GoalProgress}.vue`

---

## 02 · Qué hace

Lo que la plataforma anterior calculaba en el navegador (con todas las órdenes descargadas) pasa al **servidor**, que devuelve las cifras ya calculadas **y las filas que las componen** (para el desglose). El front solo las muestra.

### Resumen gerencial (Administración y Dirección)

- **Cinco tarjetas operativas** en tres filas: **Hoy**, **Acumulado del mes** y **Periodo** (la fila del periodo es la única que usa el selector de fechas):
  1. *Nuevos contactos*: `NEW_CONTACT` **sin vendedor**, por fecha de creación.
  2. *Cotizaciones por hacer*: `WAITING_QUOTE`, por fecha en que entró a la etapa (`stageChangedAt`).
  3. *Sin técnico*: `APPROVED` **sin instalador**, por `stageChangedAt`.
  4. *Cotizaciones enviadas* + **monto enviado**: `QUOTE_SENT`, por la fecha **real** de envío (`quoteSentAt`, nunca la de creación: capturar trabajo atrasado no debe inflar el día de hoy).
  5. *En curso*: `ON_ROUTE`, por `stageChangedAt`.
- **Cada cifra abre su desglose** con exactamente las mismas filas que la suman (`financeBreakdown` de finanzas); columnas: folio, cliente, **tipo de servicio** (insignia) y **técnico** ("Sin asignar" en gris).
- **Cotizado / Vendido / Cobrado** y **Balance global** (Gran total · Venta de equipos · Mantenimientos): definidos en `finanzas-y-costos.md`; aquí solo se muestran.
- **Instalaciones activas** e **historial reciente**.
- Distintivo **MERIK** (teal) en filas y tarjetas que lo son.

### Panel de ventas personal (SELLER, ADMIN, DIRECTOR y SUPERADMIN)

Lo mismo para quien vende, sea su rol principal o no: todas las cifras son **solo de sus órdenes** (`seller = yo`). Para ADMIN/DIRECTOR/SUPERADMIN es una vista aparte del pipeline global (en el menú, grupo "Trabajo personal").

- **Métricas del mes:** *Venta acumulada* (órdenes propias `APPROVED`→`PAID`), *Meta mensual*, *Progreso de meta* (barra + "Te faltan $X" / "¡Meta alcanzada!"), *Comisiones pendientes*.
- **Monto cotizado propio** y **órdenes cerradas propias** del mes. El cotizado cuenta por la **fecha en que se mandó la cotización** (`quoteSentAt`; si la orden se saltó ese paso, `approvedAt`), nunca por la de alta (igual que el sistema anterior desde el 2026-11-27, `dashboard-personal.ts`; corregido el 2026-12-03).
- **Pipeline Personal**: el Kanban propio (ver `clientes-y-ordenes.md`).

### Panel de Vendedores (Dirección)

- Una tarjeta por **vendedor y por cualquier usuario que tenga órdenes propias** (Administración y Dirección también venden): **venta del mes** (órdenes pagadas del mes), prospectos del mes **propios vs de la empresa** (sin canceladas), **órdenes activas** y progreso hacia la meta.
- Al abrir un vendedor se ve **su tablero en solo lectura** con las mismas 8 columnas que su "Mi Tablero Comercial".
- Un usuario aparece **una sola vez** (el rol es único en Adoors, ya no hay duplicados).

### Rendimiento Técnico (Dirección)

- Por instalador: **terminadas del mes**, **duración promedio** (llegada → evidencia de cierre), **orden activa** e **historial** con duración de cada instalación.
- Fecha de término = **evidencia de cierre más reciente** de la orden.
- **Orden activa** (igual que Lovable, decidido 2026-12-04): en ruta **con llegada registrada** y **sin evidencia de cierre**. Una orden que se quedó "en ruta" sin llegada no cuenta y el técnico sale libre.

---

## 03 · Reglas

- Todo en **centavos enteros** (`utils/money.ts`); el front nunca suma ni compara montos.
- **Zona horaria `America/Mexico_City`** fija para "hoy", "mes" y "periodo" (no la del dispositivo ni la del servidor).
- "Hoy" y "Acumulado del mes" **ignoran** el selector de fechas; solo la fila "Periodo" lo respeta.
- **Fechas de etapa** (`stageChangedAt`, `approvedAt`, `completedAt`, `paidAt`, `quoteSentAt`) son las que fija el servidor; ya no se usa `updatedAt` (en Lovable cualquier edición movía la orden de periodo).
- **Meta mensual:** hoy es **$50,000 MXN fijo** en el código de Lovable. Aquí vive en configuración (`app_settings.monthlySalesGoal`, editable solo por Dirección) con 50,000 de valor inicial.
- **Comisión pendiente** = órdenes propias en `PAID` con `commissionPaid = false`; cada una vale `calculateSellerCommission(quotedAmount, prospectOrigin)` (4 % propio, 3 % empresa; `orders/utils/profit.ts`).
- **Venta acumulada del vendedor** usa `SOLD_STATUSES` y la fecha `approvedAt` (no `updatedAt`).
- Las respuestas por rol no traen costos ni utilidad: eso es solo de `finanzas-y-costos.md` (Dirección).

---

## 04 · Autorización

| Endpoint | `DIRECTOR` | `ADMIN` | `SELLER` | `INSTALLER` |
|---|---|---|---|---|
| `/dashboard/overview` | ✓ | ✓ | 401 | 401 |
| `/dashboard/seller` (panel personal) | ✓ (el suyo) | ✓ (el suyo) | ✓ (el suyo) | 401 |
| `/dashboard/sellers`, `/sellers/:id/board`, `/installers` | ✓ | **401** | 401 | 401 |

(`SUPERADMIN` pasa siempre; la columna *Director* aplica igual a `SUPERADMIN`.)

- "Solo lo propio" se valida en el servicio: el vendedor nunca recibe cifras de otro.
- `ADMIN` no entra a lo exclusivo de Dirección (mismo criterio que finanzas globales).

---

## 05 · Casos edge

- Rango de fechas invertido (`from > to`) → `400`; sin rango = mes en curso.
- Vendedor sin órdenes → todas las cifras en `0` y meta al `0 %` (no divide entre cero).
- Orden en `APPROVED` sin vendedor ni instalador: cuenta en "Sin técnico".
- Órdenes `CANCELLED` no cuentan como prospectos del mes del vendedor.
- Instalador sin evidencias → duración promedio `null` (el front muestra "—").
- Orden terminada sin `arrivedAt` → duración `null` (no se promedia).
- Vendedor desactivado con historial → sigue apareciendo en el panel de Dirección hasta que no tenga órdenes activas.

---

## 06 · Lo que NO debe hacer

- No descargar todas las órdenes al navegador para sumar (Lovable lo hacía).
- No filtrar el periodo por `updatedAt`.
- No mostrar costos, utilidad ni cifras de otro vendedor a `SELLER`.
- No dejar la meta mensual escrita en el código.

---

## 07 · Criterios de aceptación

- [x] Pruebas unitarias de `operational-metrics` (límites de día/mes en zona de México, monto enviado por `quoteSentAt`, sin técnico, desglose = total), `seller-metrics` y `installer-metrics`.
- [x] e2e: ADMIN a `/dashboard/sellers` → 401; vendedor a `/dashboard/seller` solo ve lo suyo; instalador → 401; periodo invertido → 400; Administración también vende; meta solo editable por Dirección; ninguna respuesta trae costos.
- [ ] Verificación con datos migrados: Venta del mes, Cotizado/Vendido/Cobrado y monto enviado de hoy coinciden con la plataforma anterior **con la misma fecha de corte** (los cambios por `updatedAt` vs fechas de etapa se documentan, no se ocultan).
- [x] Cada tarjeta abre su desglose con las mismas filas que el total.
- [x] Cada vista con sus 4 estados.
- [ ] Verificación con datos migrados: cifras contra la plataforma anterior con la misma fecha de corte (se hace con el ensayo de migración).

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `Overview.vue` | 5 tarjetas + 3 bloques de skeleton | "Aún no hay actividad en este periodo" por tarjeta (cifra en $0, no se oculta) | `ErrorState` | tarjetas con cifras; clic abre el desglose |
| `seller/Dashboard.vue` | 4 tarjetas de skeleton | "Todavía no tienes órdenes este mes" | `ErrorState` | métricas, barra de meta y comisiones |
| `director/Sellers.vue` | tarjetas de skeleton | "No hay vendedores activos" | `ErrorState` | tarjetas por vendedor; clic → tablero de solo lectura |
| `director/Installers.vue` | tarjetas de skeleton | "No hay instaladores activos" | `ErrorState` | tarjetas + historial con duración |

---

## 09 · Preguntas abiertas

- [x] ¿Meta mensual única o por vendedor? → *Una global de $50,000, editable por Dirección (decidido 2026-11-29).*
- [x] ¿Periodos por fechas de etapa o por `updatedAt`? → *Fechas de etapa (decidido 2026-11-29). Las cifras históricas migradas pueden diferir de Lovable en meses con ediciones; se documenta en el informe de cuadre.*
- [x] Duración del instalador → *Llegada → evidencia de cierre, igual que hoy.*
- [x] ¿Quién ve "Rendimiento Técnico" y "Panel de Vendedores"? → *Solo Dirección (como en Lovable).*
