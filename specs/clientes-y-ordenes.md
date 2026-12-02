# Spec: Clientes y órdenes (pipeline)

> **Estado:** `en-progreso` — backend completo (2026-11-29: 80 pruebas unitarias y 24 e2e contra Postgres real). Faltan las vistas del front.  
> **Creado:** 2026-11-23  
> **Módulos NestJS:** `backend/src/clients/`, `backend/src/orders/`, `backend/src/audit/`

---

## 01 · Contexto

- `GET/POST /api/clients` · `GET/PATCH /api/clients/:id`
- `GET /api/orders?status&q&sellerId&installerId&clientId&page&limit` · `POST /api/orders` (cliente existente `clientId` **o** nuevo `client`, en una transacción) · `GET/PATCH /api/orders/:id` · `POST /api/orders/:id/stage` · `GET /api/orders/:id/history` (Admin) · `GET /api/orders/board` · `GET /api/orders/stalled` (Admin)
- `PATCH /orders/:id/admin` **se fundió** en `PATCH /orders/:id`: un solo DTO y `forbiddenFields()` responde 403 con el nombre del campo según el rol.
- Hecho: entidades; `orders/utils/{order-lifecycle,order-permissions,order-transitions,stalled-orders,folio}.ts` con pruebas; DTOs; `OrdersService` / `ClientsService`; `audit/ActivityService` (dentro de la transacción); vistas por rol (`orders/serializers`); `test/orders.e2e-spec.ts`.
- Vistas (2026-11-29): `views/orders/Board.vue` (Pipeline general, Mi tablero comercial y Pipeline personal: Kanban con arrastre y "Mover a…", títulos fijos, flechas, lista y búsqueda), `views/orders/Clients.vue`, `components/orders/{OrderCard,OrderDetailModal,NewProspectModal,RejectionDialog}.vue`. La edición manda **solo los campos que cambiaron** (`utils/orderPatch.ts`, con pruebas).
- *(frontend)* `views/admin/Pipeline.vue` (Kanban + Lista), `views/seller/Board.vue` (mi tablero), `components/board/*`, `components/orders/{OrderCard,OrderDetailModal,NewProspectForm,StageSelect,RejectionDialog}.vue`

---

## 02 · Qué hace

Registra prospectos y los lleva por las etapas del pipeline hasta cobrar. Cada rol ve solo lo suyo; Administración ve todo y asigna instalador y agenda.

Etapas (`ORDER_STATUS`): `NEW_CONTACT` → `WAITING_QUOTE` → `QUOTE_SENT` → `APPROVED` → `ON_ROUTE` → `INSTALLED` → `TO_COLLECT` → `PAID`; salidas: `REJECTED` (cotización rechazada / recuperar) y `CANCELLED`.

---

## 03 · Reglas

- **Fechas automáticas** (`applyStageDates`): `stageChangedAt` en cada cambio de etapa; `approvedAt` la primera vez que llega a una etapa vendida; `completedAt` la primera vez en Instalada/Por cobrar; `paidAt` en Pagada. **Nadie las edita**; el DTO no las acepta.
- **Candado de "Pagada"** (`finalizeBlock`): monto > $0 **y** costos capturados; las garantías (`isWarranty`) se finalizan sin monto ni costos. Se valida igual en arrastrar, en el detalle y en cobranza (un solo método de servicio).
- **Rechazo:** pasar a `REJECTED` desde **cualquier camino** exige `rejectionReason` + `rejectionNote`.
- **Permisos por campo** (`forbiddenFields`): el vendedor edita descripción, tipo de servicio, notas, MERIK y la etapa de sus órdenes; el instalador solo `arrivedAt` y pasar a `ON_ROUTE`/`INSTALLED`; **todo lo demás** (vendedor asignado, instalador, monto, anticipo, comisión, origen, agenda, garantía, PDF) es de Administración. Un campo prohibido responde `403` con el nombre del campo (rol incorrecto en el endpoint: `401`; recurso ajeno: `404`).
- **Folio:** `ORD-YYMMDD-XXXX` (4 hex). Único; si choca se reintenta.
- El **levantamiento** ya existente se edita sin mover la etapa (`mustMoveToQuote`).
- Marcar MERIK nunca cambia origen de comisión, dueño ni etapa.
- `commissionPaid` solo lo cambia Administración.
- Toda edición administrativa de un levantamiento ajeno marca `editedByAdmin` y deja entrada en `activity_log` con el autor.
- **Historial:** `activity_log` se escribe en la misma transacción (no por trigger).

- **Globos del menú (2026-12-02):** `GET /api/orders/pending-count` (`@Roles('SELLER','ADMIN')`; el instalador → 401) devuelve `{ pipeline, mine }`. `pipeline` (solo Administración y Dirección; `null` para el vendedor) = órdenes en **Nuevo contacto y Esperando cotización** de todo el equipo; `mine` = mis prospectos en **Nuevo contacto**, **sin mantenimientos**. Las etapas viven en `orders/utils/pending-orders.ts`. Es la regla del globo rojo de Lovable (`pendPipeline`). El front solo pinta el número y lo refresca al entrar, cada 60 s y al cambiar de pantalla; si la consulta falla, no muestra error.
---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `SUPERADMIN` / `DIRECTOR` / `ADMIN` | Todo el pipeline, asignar instalador/agenda, editar campos administrativos, ver historial. **También venden:** su *Mi Tablero Comercial* es el mismo tablero filtrado por `sellerId = yo` (`GET /orders/board?sellerId=<mi id>`); al crear un prospecto personal mandan `sellerId` = su id (el vendedor lo recibe solo) |
| `SELLER` | Crear prospectos para sí; ver y editar **solo los suyos** (clientes y órdenes); nunca montos ajenos ni costos |
| `INSTALLER` | Ver solo sus órdenes asignadas, su agenda y los datos del cliente de esas órdenes |

---

## 05 · Casos edge

- Orden ajena → `404` (no `403`).
- Vendedor intenta cambiar `quotedAmount` → `403` con el campo en el mensaje.
- Arrastrar a Pagada sin costos → `409` con `MSG_COSTS_MISSING`; con monto 0 → `409` con `MSG_ZERO_AMOUNT`.
- Dos administradores mueven la misma tarjeta → gana el último; el otro ve la etapa actual al recargar (sin bloqueo optimista en esta fase).
- Instalador desactivado con órdenes asignadas → las órdenes quedan con `installer = NULL`.

---

## 06 · Lo que NO debe hacer

- No aceptar fechas de etapa del cliente.
- No devolver costos en ningún DTO que no sea de Administración/Director.
- No dejar que el front decida si una orden "se puede" finalizar: solo muestra el mensaje que el backend devuelve (el helper del front es solo para avisar antes de enviar).

---

## 07 · Criterios de aceptación

- [x] Reglas de fechas, candado de pago, permisos por campo y alertas con pruebas unitarias.
- [x] e2e: vendedor ajeno → 404; campo prohibido → 403; instalador no cambia montos; Pagada sin costos → 409 (y monto $0 → 409); rechazo sin motivo → 400; fechas de etapa solo del servidor; ninguna vista del vendedor/instalador trae costos; instalador desactivado libera sus órdenes.
- [x] Kanban con arrastre **y** menú "Mover a…" por teclado; título de columna fijo; flechas de desplazamiento.
- [x] Búsqueda en vivo por nombre, folio, teléfono y dirección (*debounce*; sobre lo ya cargado, sin acentos).
- [ ] Cada vista con sus 4 estados.

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `Pipeline.vue` | 4 columnas de skeleton | "Aún no hay prospectos" + "Nuevo prospecto" | `ErrorState` | columnas con tarjetas |
| `Board.vue` (vendedor) | igual | "Tu tablero está vacío" + "Nuevo prospecto" | `ErrorState` | columnas |
| `OrderDetailModal` | skeleton del modal | — | `ErrorState`/`404` → "Esa orden no existe" | detalle |

---

## 09 · Preguntas abiertas

- [x] ¿Etapas viejas `por_levantamiento` y `por_asignar`? → *Se eliminan; la migración las normaliza.*
- [x] ¿Matriz de transiciones del vendedor? → *Decidido (2026-11-29, propuesta aceptada): el vendedor se mueve entre `NEW_CONTACT`, `WAITING_QUOTE`, `QUOTE_SENT` y `REJECTED` (y recupera una rechazada). De `APPROVED` en adelante, solo Administración. Instalador: `APPROVED`/`ON_ROUTE` → `ON_ROUTE`/`INSTALLED`. Ver `orders/utils/order-transitions.ts`.*
- [x] ¿Concurrencia entre admins? → *Hoy: cada cambio bloquea la fila (`FOR UPDATE`) y gana el último; bloqueo optimista con `updatedAt` queda para una fase posterior (aceptado).*
- [x] ¿Qué ve cada rol de una orden? → *Instalador: sin montos, comisiones, vendedor ni notas internas. Vendedor: sus montos y comisión, sin origen del prospecto, notas de asignación ni costos. Admin/Director: todo salvo costos (solo `costsRecorded`; el detalle de costos es del spec de finanzas).*
- [x] ¿Tablero? → *`GET /orders/board` devuelve todas las órdenes visibles (tope 1000) y el front las agrupa por etapa.*
