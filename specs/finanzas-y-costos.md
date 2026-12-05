# Spec: Finanzas y costos

> **Estado:** `completo`  
> **Creado:** 2026-11-23  
> **Módulos NestJS:** `backend/src/orders/` (costos), `backend/src/finance/`

---

## 01 · Contexto

- `GET/PUT /api/orders/:id/costs` (Administración y Dirección) · `GET /api/finance/director?from=&to=` (**DIRECTOR y SUPERADMIN**; ADMIN recibe 401)
- **Resumen operativo (cotizado/vendido/cobrado, balance global):** ya lo da `GET /api/dashboard/overview` (spec `dashboards-y-metricas`) con el mismo `financeBreakdown`; no se duplica en un `/finance/summary`.
- Hecho: `finance/` (servicio, controlador, DTO), `orders/utils/{profit,finance-summary}.ts` con pruebas, y en el front `components/finance/{CostStructure,ProfitChart}.vue` y `views/director/Finance.vue`.
- *(frontend)* `components/finance/CostStructure.vue` (en todo detalle de orden, solo ADMIN/DIRECTOR), `views/admin/Summary.vue`, `views/director/Finance.vue`

---

## 02 · Qué hace

Cada orden tiene una **estructura de costos** (materiales, mano de obra, comisión). La utilidad es `monto − costos`, calculada en el servidor. Administración ve cotizado/vendido/cobrado; Dirección ve además la utilidad global y la gráfica.

---

## 03 · Reglas

- Costos ≥ 0, a 2 decimales (`roundMoney`), solo números finitos. Guardarlos crea o actualiza la fila de `order_costs` (eso equivale a `costos_registrados`) y deja entrada en `activity_log`.
- **Utilidad** (`calculateProfit`): solo cuentan las órdenes vendidas (`APPROVED` → `PAID`); la utilidad se calcula **solo sobre ventas con costos**; las ventas sin costos se listan aparte con su monto.
- **Fecha de venta** para el periodo: `approvedAt` → `quoteSentAt` → `createdAt`.
- **Utilidad neta del mes**: órdenes cerradas del mes actual (usa `paidAt` para pagadas y `completedAt` para instaladas), **independiente del selector de periodo**.
- **Cotizado / Vendido / Cobrado**: el total y el desglose al abrir la cifra usan **exactamente las mismas filas** (`financeBreakdown`). Ventas = equipos y accesorios; Mantenimiento = reparaciones.
- **Periodo del Balance global** (cotizado/vendido/cobrado): cada orden se ubica por su **fecha de venta** (`approvedAt` → `quoteSentAt` → `createdAt`), igual que "Total vendido". **Diferencia deliberada con Lovable**, que en el Balance usa la fecha de creación (por eso allá el Balance y la tarjeta de arriba pueden no cuadrar: p. ej. 1–4 dic 2026, $2,000 contra $19,046.09). Decidido con el cliente el 2026-12-04.
- **Resumen operativo diario**: las filas "del día" son independientes del selector de fecha; solo la fila del periodo aplica el selector.
- **Alertas de órdenes detenidas** por etapa (`stalledDays`, límites en `STAGE_LIMIT_DAYS`).
- Los montos se calculan en **centavos enteros**; nunca `Number` sumado directamente.

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `SUPERADMIN` / `DIRECTOR` | Todo, incluido `GET /finance/director` |
| `ADMIN` | Costos por orden y resumen operativo; **`/finance/director` → 401** |
| `SELLER` / `INSTALLER` | Nada de costos ni utilidad. Su dashboard personal solo trae sus propias cifras (cotizado/vendido/cobrado de sus órdenes) |

---

## 05 · Casos edge

- Costos negativos, `NaN` o `Infinity` → `400` "Captura costos válidos".
- Orden inexistente → `404`.
- Venta sin costos → aparece en "Sin costos" con alerta, no suma a la utilidad.
- Periodo sin ventas → margen 0, sin división entre cero.

---

## 06 · Lo que NO debe hacer

- No incluir costos ni utilidad en ningún DTO de vendedor o instalador.
- No calcular utilidad, margen ni desgloses en el front.
- No usar la comisión pactada del vendedor (`orders.sellerCommission`) como si fuera el **costo** de comisión (`order_costs.commission`): son dos cifras distintas.

---

## 07 · Criterios de aceptación

- [x] `orderProfit`, `calculateProfit`, `closedInMonth`, `profitSeries`, `salesWithoutCosts`, `financeBreakdown` con pruebas.
- [x] e2e: ADMIN a `/finance/director` → 401; SELLER/INSTALLER a `/orders/:id/costs` → 401; ninguna vista de orden, lista ni dashboard del vendedor o instalador trae costos, utilidad ni margen.
- [x] e2e de captura (crea/actualiza la misma fila, antes/después en el historial), validaciones (`Captura costos válidos`), utilidad solo sobre ventas con costos, periodo sin ventas, utilidad neta del mes independiente del selector.
- [ ] La utilidad del mes coincide con `utilidad_bruta` de la plataforma anterior → **se verifica el día del corte** con los datos migrados (comparar contra Lovable).
- [x] Vista de Dirección con gráfica y lista "ventas sin costos" (verificada en Chrome real, también a 375 px).

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `OrderCosts` (detalle de orden) | skeleton del bloque | "Aún sin costos capturados" + campos en $0 | mensaje del servidor | materiales, mano de obra, comisión, utilidad y margen |
| `director/Finance.vue` | tarjetas y gráfica en skeleton | "Sin ventas en este periodo" | `ErrorState` | cifras, gráfica y lista "ventas sin costos" |

---

## 08b · Notas de implementación

- **Sin costos no hay utilidad:** `GET /orders/:id/costs` responde `profit: null` y `margin: null` mientras no exista la fila; mostrar monto − 0 inflaría la utilidad.
- **"Mes" en la zona del negocio:** `closedInMonth` ahora usa `America/Mexico_City` (antes, la zona del servidor); con prueba en la frontera 30 nov / 1 dic.
- **Dirección** recibe `summary` (periodo), `byService` (equipos vs mantenimiento), `netProfitMonth`, `series` diaria, y `withoutCosts` del periodo. El periodo ubica las ventas por fecha de venta (`approvedAt` → `quoteSentAt` → `createdAt`).
- El **candado de "Pagada"** (costos capturados y monto > 0) ya existía; capturar costos desde el detalle de la orden lo desbloquea.

---

## 09 · Preguntas abiertas

- [x] ¿Zona horaria para "hoy" y "mes"? → *`America/Mexico_City` fija.*
- [x] ¿La comisión (costo) se calcula sola o se captura aparte? → *Se captura aparte en `order_costs`; se conserva. (La comisión que se le debe al vendedor es otra cosa: `cobranza-y-comisiones.md`.)*
