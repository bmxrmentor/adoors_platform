# Spec: Cobranza y comisiones

> **Estado:** `completo` (2026-11-29: 5 pruebas unitarias y 12 e2e; vistas verificadas en Chrome real)  
> **Creado:** 2026-11-29  
> **Módulo NestJS:** `backend/src/collections/`  
> **Origen (Lovable):** `components/control-pagos.tsx`, sección "Cobranza" de `admin.tsx`, "Comisiones y Cobranza" de `vendedor.tsx`, `lib/portal.ts` (`calcularComision`), `lib/finalizar-orden.ts`.  
> **Relacionado:** `abonos-y-archivos.md` (abonos reportados en campo y su confirmación), `clientes-y-ordenes.md` (candado de "Pagada").

---

## 01 · Contexto

- `GET /api/collections` → órdenes por cobrar (Administración).
- `GET /api/commissions?sellerId&state` → comisiones (Administración: todas; vendedor: las suyas). `state`: `PENDING`, `PAID`, `IN_PROGRESS`; además existe `NONE` ("Sin comisión": garantía o monto $0, nunca queda pendiente).
- `PATCH /api/orders/:id` con `commissionPaid` (ya existe, solo Administración) marca una comisión como pagada.
- Ya hecho: `orders/utils/{profit,order-lifecycle}.ts` (`calculateSellerCommission`, `finalizeBlock`) con pruebas, y las reglas de etapa en `clientes-y-ordenes.md`.
- *(frontend)* `views/admin/Collections.vue`, `views/seller/Commissions.vue`, `components/orders/{PaymentControl,BalanceBadge}.vue`

---

## 02 · Qué hace

- **Cobranza:** lista las órdenes que ya se vendieron y están en proceso de cobro, con **monto, anticipo y saldo pendiente**; desde ahí Administración registra el anticipo y, cuando el cobro está completo, marca la orden como **Pagada** (con el candado de costos).
- **Control de pagos en la orden:** desde `APPROVED` en adelante, el detalle muestra monto, anticipo y **saldo pendiente** (insignia "Saldo pendiente: $X" en las tarjetas del Kanban cuando hay anticipo).
- **Comisiones:** el vendedor ve sus órdenes con la comisión que le corresponde y si está **Pagada** o **Pendiente**; Administración marca el pago.

---

## 03 · Reglas

- **Qué entra a Cobranza:** `ON_ROUTE`, `INSTALLED`, `TO_COLLECT` y `PAID`. (Lovable solo mostraba `en_ruta`, `instalado` y `pagado`; `por_cobrar` quedaba fuera aunque es la etapa de cobro: decidido incluirla.)
- **Saldo pendiente** = `max(0, quotedAmount − downPayment)` calculado **en el servidor** en centavos; el front nunca lo calcula (`balance` ya viene en la vista de orden).
- **Anticipo:** Administración lo edita en la orden (`PATCH`, ya implementado) **y** se incrementa al confirmar un abono reportado (`abonos-y-archivos.md`). Nunca puede superar el monto cotizado.
- **Candado de "Pagada"** (`finalizeBlock`): monto > $0 **y** costos capturados; las garantías (`isWarranty`) se finalizan sin ambos. Se valida en un único método de servicio, igual al arrastrar, en el detalle o en Cobranza. Respuesta `409` con el mensaje.
- **Comisión del vendedor:** `calculateSellerCommission(quotedAmount, prospectOrigin)` → **4 %** si el prospecto es propio, **3 %** si lo aportó la empresa. La marca MERIK **no** cambia la comisión.
- **Comisión pendiente** = orden propia en `PAID` con `commissionPaid = false`. Solo Administración cambia `commissionPaid`.
- Si Administración fijó `sellerCommission` (monto pactado) **ese monto manda** sobre el cálculo por porcentaje (decidido 2026-11-29).
- El `activity_log` registra quién marcó una comisión como pagada y quién registró cada anticipo.

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `DIRECTOR` / `ADMIN` | Ver Cobranza completa; editar anticipo; marcar Pagada (con candado); marcar comisión pagada; ver comisiones de todos |
| `SELLER` | Ver **sus** comisiones y el saldo de **sus** órdenes; reportar abonos (`abonos-y-archivos.md`); nunca marcar pagada ni comisión pagada |
| `INSTALLER` | No ve montos, saldos ni comisiones (401 en estos endpoints) |

### Output de `GET /api/collections` (HTTP 200)

```json
{ "items": [ { "orderId": "uuid", "folio": "ORD-…", "status": "INSTALLED",
  "client": { "businessName": "…", "phone": "…" }, "seller": { "fullName": "…" },
  "quotedAmount": 12500.5, "downPayment": 5000.25, "balance": 7500.25,
  "isWarranty": false, "costsRecorded": true } ],
  "totals": { "quoted": 0, "downPayment": 0, "balance": 0 } }
```

Los totales los calcula el servidor con las mismas filas que se listan. **No incluye** costos ni utilidad.

---

## 05 · Casos edge

- Orden sin monto cotizado → `balance: null` (el front muestra "Sin monto").
- Anticipo igual al monto → saldo `0`, pero la orden **no** pasa sola a `PAID`: la marca Administración.
- Marcar `PAID` sin costos → `409` `MSG_COSTS_MISSING`; con monto $0 → `409` `MSG_ZERO_AMOUNT`.
- Vendedor pide comisiones de otro → `404` si usa `sellerId` ajeno (se ignora el parámetro y se acota a lo propio).
- Marcar `commissionPaid` en una orden que no está `PAID` → `409` "La comisión se paga cuando la orden está pagada".
- Orden cancelada o rechazada → no aparece en Cobranza ni genera comisión.

---

## 06 · Lo que NO debe hacer

- No calcular saldos, totales ni comisiones en el navegador.
- No mostrar costos ni utilidad en Cobranza para ADMIN (el costo detallado es de `finanzas-y-costos.md`).
- No sumar un abono al anticipo antes de que Administración lo confirme.
- No dejar que el vendedor marque su propia comisión como pagada.

---

## 07 · Criterios de aceptación

- [x] e2e: Cobranza lista `ON_ROUTE`/`INSTALLED`/`TO_COLLECT`/`PAID` y no las demás; saldo = monto − anticipo; instalador 401.
- [x] e2e: vendedor solo ve sus comisiones (`sellerId` ajeno → 404); no puede marcar `commissionPaid` (403 con el campo); Administración sí, y solo con la orden pagada (409).
- [x] Pruebas unitarias del cálculo 4 % / 3 % con redondeo a centavos y de la precedencia de `sellerCommission` (`dashboards.spec.ts`, `collection-math.spec.ts`).
- [ ] Las comisiones migradas coinciden con las de la plataforma anterior (`comision_pagada`).
- [x] Vistas con sus 4 estados (`admin/Collections.vue`, `shared/Commissions.vue`, ruta `/admin/commissions` para Administración).
- [ ] Las comisiones migradas coinciden con las de la plataforma anterior (se verifica con el ensayo de migración).

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `Collections.vue` | tabla de 8 filas de skeleton | "No hay órdenes por cobrar" | `ErrorState` | tabla con saldo y acciones |
| `Commissions.vue` | tabla de skeleton | "Todavía no tienes comisiones" | `ErrorState` | tabla con comisión y estado Pagada/Pendiente |
| `PaymentControl` (detalle) | skeleton del bloque | "Aún sin anticipo" | mensaje del servidor (409) en `ConfirmDialog`/toast | monto, anticipo, saldo |

---

## 09 · Preguntas abiertas

- [x] ¿`TO_COLLECT` (Por cobrar) entra a Cobranza? → *Sí (decidido 2026-11-29): es la etapa de cobro; en Lovable su ausencia era un olvido.*
- [x] ¿Qué manda si hay `sellerCommission` capturado? → *El monto pactado; sin él, el 4 % / 3 % (decidido 2026-11-29).*
- [ ] ¿La comisión se calcula sobre el **monto cotizado** o sobre lo **cobrado**? → *Hoy: monto cotizado de órdenes pagadas.*
- [x] ¿Comisión por garantías? → *No (monto $0).*
