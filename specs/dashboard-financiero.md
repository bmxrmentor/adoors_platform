# Spec: Dashboard Financiero Global igual al del sistema anterior

> **Estado:** `completo` (2026-12-03) — reglas tomadas del código de Lovable (descarga del 2026-12-03: `src/components/utilidad-director.tsx`, `src/lib/utilidad.ts`)
> **Creado:** 2026-12-03
> **Módulos:** `backend/src/finance/` (ya existe `GET /api/finance/director`) · *(frontend)* `views/director/Finance.vue`
> **Origen:** revisión de Sebastián (2026-11-30): el equipo y Jorge ya conocen el de Lovable y lo aprobaron con el manual de marca. Este spec **cambia la presentación**; las reglas de utilidad siguen en `finanzas-y-costos.md`.

---

## 01 · Contexto

Diferencias que marcó Sebastián:

| Elemento | Lovable | Plataforma nueva hoy |
|---|---|---|
| Título | "Dashboard Financiero Global", subtítulo "Indicadores operativos y actividad reciente" | "Dashboard financiero" + "Utilidad global…" |
| Tarjetas | **3**: Utilidad de trabajos terminados (en verde) · Total vendido · Costos directos | 7 en dos bloques (cerradas del mes y periodo) + equipos/mantenimientos |
| Aviso | Naranja: "**Costos pendientes: N ventas sin costos ($…) · Ver órdenes**" | Lista "Ventas sin costos" al final |
| Gráfica | Grande, "**Vendido y costos por día**", dos barras por día | Chica, una serie ("Utilidad por día de venta") |
| Periodo | Botón con calendario "1 nov 2026 – 30 nov 2026" | Dos campos de fecha y "Aplicar" |

**Lo que ya entrega el servidor** (`GET /api/finance/director?from&to`): `summary` (vendido, costo, utilidad, margen del periodo), `netProfitMonth` (cerradas del mes), `byService`, `series` por día (`day, sold, price, cost, profit`) y `withoutCosts` (ventas del periodo sin costos). Es decir: **la gráfica de dos barras y el aviso salen de datos que ya existen**; solo cambian la vista y, si hace falta, la definición de las tarjetas.

---

## 02 · Qué hace

El Dashboard Financiero Global se ve y se lee como el de Lovable: 3 tarjetas grandes, el aviso de costos pendientes con liga a esas órdenes, la gráfica de vendido contra costos por día y un selector de periodo con calendario. La raya dorada bajo el título se conserva (decidido el 2026-12-02).

---

## 03 · Reglas (idénticas a `utilidad-director.tsx` de Lovable)

- Las cifras las calcula **el servidor** (`finance/utils/profit.ts`, en centavos). El front solo pinta. **Todas ya existen** en `GET /api/finance/director`:

| Tarjeta / elemento | Texto de Lovable | Regla | Dato del servidor |
|---|---|---|---|
| **Utilidad de Trabajos Terminados** (principal, en verde; roja si es negativa) | "Terminados o cobrados este mes, aunque se hayan vendido antes" | Utilidad de las órdenes **cerradas en el mes en curso** (Pagadas por `paidAt`; Instaladas/Por cobrar por `completedAt`), **no depende del selector** | `netProfitMonth.profit` |
| **Total Vendido** | "Órdenes aprobadas a cobradas · periodo" | Lo vendido (Aprobada → Pagada) ubicado por fecha de venta en el periodo | `summary.sold` |
| **Costos Directos** | "Materiales + mano de obra + comisión" | Costos de las ventas del periodo **con costos capturados** | `summary.cost` |
| **Aviso naranja** | "Costos pendientes: N ventas sin costos capturados ($…). No se suman hasta capturarlos." + **Ver órdenes** | Ventas sin costos **del periodo + las cerradas del mes**, sin repetir | `withoutCosts` **+ agregar** las cerradas del mes sin costos |
| **Gráfica** "Vendido y costos por día" | Barras "Vendido" (color primario) y "Costos directos" (`service-maintenance`); vacío: "Sin ventas en el periodo seleccionado." | Por día de venta del periodo | `series[].sold`, `series[].cost` |
| **Ver órdenes** | Ventana "Ventas sin costos capturados": Folio · Cliente · Etapa · Vendido · **Capturar costos** | "Capturar costos" cierra la ventana y abre el detalle de la orden | (misma lista) |

- **Título:** "Dashboard Financiero Global"; subtítulo "Indicadores operativos y actividad reciente". Se conserva la raya dorada (2026-12-02).
- **Periodo:** botón con calendario y rango "1 nov 2026 – 30 nov 2026"; por omisión el mes en curso, zona de México.
- **Fecha de venta** (para el periodo y la gráfica): `approvedAt`; si no, la fecha de cotización; si no, la de alta (ya es `saleDate` en el servidor).
- Se conserva **debajo** el desglose equipos / mantenimientos (no existe en Lovable, pero ya está y no estorba).

**Único cambio en el servidor:** que `withoutCosts` incluya también las órdenes **cerradas en el mes** sin costos (Lovable: `ventasSinCostos([...ordenes, ...cerradas])`), sin duplicar, con su prueba.

---

## 04 · Autorización

Igual que hoy: `SUPERADMIN` y `DIRECTOR` (`@Roles('DIRECTOR')`); `ADMIN`, `SELLER` e `INSTALLER` → `401`.

---

## 05 · Entidades

Ninguna nueva. Si alguna tarjeta necesita otra definición (§09), se agrega un campo a la respuesta de `director()` y su regla pura en `profit.ts`, con pruebas.

---

## 06 · Casos edge

- Periodo sin ventas → tarjetas en $0.00, sin aviso, gráfica vacía con su mensaje (no un hueco).
- Rango invertido o mayor a un año → `400` con mensaje claro (ya lo valida `resolvePeriod`).
- Venta con monto pero sin costos → cuenta en el aviso y no en el margen (como hoy).

---

## 07 · Lo que NO debe hacer

- No calcular utilidad ni márgenes en el front.
- No mostrar costos ni utilidad a Administración, vendedor ni instalador.

---

## 08 · Criterios de aceptación

- [x] Las 3 tarjetas, el aviso y la gráfica usan las reglas de Lovable; con la copia de producción, noviembre da Total Vendido $279,395.46 y Costos Directos $86,144.53 (las mismas cifras del dashboard anterior). Cuadre final contra Lovable el día del corte.
- [x] Selector de rango con calendario (Reka `RangeCalendar`), en español, desde el lunes, usable con teclado y con toque (al presionar un día se enfoca para que Reka cierre el rango), y a 360 px.
- [x] "Ver órdenes" abre "Ventas sin costos capturados" y "Capturar costos" abre el detalle de la orden. El total del aviso lo suma el servidor (`withoutCostsTotal`) e incluye las cerradas del mes (e2e).
- [x] Vista con sus 4 estados (skeleton, error, sin ventas y datos).

---

## 09 · Preguntas abiertas

- [x] **"Utilidad de trabajos terminados"** → *Cerradas en el mes en curso (Pagadas por fecha de cobro, Instaladas/Por cobrar por fecha de término), aunque se vendieran antes; no depende del selector.*
- [x] **"Total vendido"** y **"Costos directos"** → *Del periodo: lo vendido (Aprobada → Pagada) por fecha de venta, y los costos de esas ventas con costos capturados.*
- [x] ¿Se queda el desglose equipos/mantenimientos? → *Sí, debajo de la gráfica.*
