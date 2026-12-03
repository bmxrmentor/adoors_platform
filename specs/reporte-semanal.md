# Spec: Reporte Semanal de ventas (canal del prospecto y último contacto)

> **Estado:** `completo` (2026-12-03), salvo el cuadre contra Lovable que se hace con el export del corte — reglas tomadas del código de Lovable (descarga del 2026-12-03: `src/lib/reporte-semanal.ts`, `src/components/reporte-semanal.tsx`, `src/components/seguimiento-prospecto.tsx`)
> **Creado:** 2026-12-03
> **Módulos NestJS:** `backend/src/orders/` (canal, último contacto, contactos) · `backend/src/dashboards/` (reporte)
> **Origen:** función que el sistema anterior publicó el **2026-11-25** (SQL `0036`), después del corte de specs del 23-nov. Sebastián la marcó como base del entrenamiento de ventas.

---

## 01 · Contexto

- `GET /api/dashboard/weekly?week=YYYY-MM-DD[&sellerId=]` — el reporte de la semana que contiene esa fecha.
- `POST /api/orders/:id/contacts` — "Registré contacto" (`{ channel?: medio, note? }`).
- `GET /api/orders/:id/contacts` — contactos de la orden (para "Seguimiento comercial").
- `PATCH /api/orders/:id` acepta `prospectChannel` (y `POST /api/orders` lo pide en prospectos nuevos que no sean mantenimiento).
- **Archivos que toca:**
  - `backend/src/orders/entities/order.entity.ts` (+ `prospectChannel`, `lastContactAt`) · `entities/prospect-contact.entity.ts`
  - `backend/src/orders/dto/order.dto.ts`, `orders.service.ts`, `orders.controller.ts`
  - `backend/src/dashboards/utils/weekly-report.ts` (regla pura, con pruebas) · `dashboards.service.ts` · `dashboards.controller.ts`
  - `backend/src/migration/mappers.ts` (`canal_origen`, `ultimo_contacto`, `contactos_prospecto`) · `migration/weekly-backfill.ts` + `pnpm migrate:weekly` (relleno sobre la base ya migrada)
  - *(frontend)* `views/admin/WeeklyReport.vue`, `router/nav.ts` (*Tableros de Control → Reporte Semanal*), `NewProspectModal.vue` (canal obligatorio), `components/followup/` (`ChannelPicker`, `ContactDialog`, `FollowUpPanel` = bloque **Seguimiento comercial** en el detalle), botón "Registré contacto" en las tarjetas del Pipeline Personal / Mi Tablero

### Datos que ya existen en Lovable (export del 2026-11-29)

| Campo de Lovable | Valores | Destino |
|---|---|---|
| `ordenes.canal_origen` | `anuncio` · `rescate` · `referido` · `propio` (hoy: propio 37, referido 2, vacío 99) | `orders.prospectChannel` (`AD` · `RESCUE` · `REFERRAL` · `OWN`) |
| `ordenes.ultimo_contacto` | lleno en todas (real: solo 2 coinciden con la fecha de alta) | `orders.lastContactAt` |
| `contactos_prospecto` | `id, orden_id, usuario_id, usuario_nombre, medio, nota, creado_en` (0 filas al 29-nov; **se exporta desde el corte del 3-dic**) | `prospect_contacts` |

> El canal **no es** `origen_prospecto` (Empresa/Propio): ese sigue definiendo la comisión (3 % / 4 %).

---

## 02 · Qué hace

Dirección y Administración ven, por semana y por vendedor, cuántos prospectos entraron, se cotizaron, se cerraron y se perdieron (con su motivo), cuántos siguen en seguimiento y por cerrar, y qué prospectos llevan más de 7 días sin contacto o no tienen canal. Cada número abre la lista de sus órdenes. El vendedor registra cada contacto ("Registré contacto") y elige el canal de cada prospecto.

---

## 03 · Reglas (idénticas a `src/lib/reporte-semanal.ts` de Lovable)

- **Solo ventas:** se excluyen los mantenimientos (`serviceType = MAINTENANCE`) de todo el reporte.
- **Semana:** lunes 00:00 al lunes siguiente (excluido), en `America/Mexico_City`. Flechas para ir a la anterior/siguiente y "Esta semana".
- **Prospectos nuevos:** `createdAt` en la semana, sin canceladas.
- **Cotizaciones enviadas** (con monto): fecha de cotización en la semana. *Fecha de cotización* = `quoteSentAt`; si se saltó ese paso y la orden ya pasó por cotización (de *Cotización enviada* en adelante, o rechazada), `approvedAt`.
- **Cerrados** (con monto, destacado): `approvedAt` en la semana y que no esté rechazada ni cancelada.
- **Perdidos:** en *Cotización rechazada* y su cambio de etapa (`stageChangedAt`, si no `updatedAt`) cae en la semana. Se agrupan por motivo ("¿Por qué se perdieron esta semana?").
- **En seguimiento** ("al día de hoy"): **foto actual**, no de la semana: en *Nuevo contacto* o *Esperando cotización*.
- **Por cerrar** ("al día de hoy", con monto): foto actual en *Cotización enviada*.
- **Sin contacto:** activas (en seguimiento o por cerrar) con **más de 7 días** desde el último contacto. *Último contacto* = `lastContactAt`, si no `stageChangedAt`, si no `updatedAt`, si no `createdAt`.
- **Sin canal:** activas sin `prospectChannel`.
- **Por vendedor:** las mismas métricas por cada vendedor (y "Sin vendedor"); filtro de un vendedor o todos. Montos en centavos.
- **Copiar resumen:** texto de la semana para compartir (como `resumenTexto` de Lovable).
- **Registré contacto:** medio `CALL` llamada · `WHATSAPP` · `VISIT` visita · `EMAIL` correo · `OTHER` (por omisión llamada) y nota opcional; guarda quién lo hizo y actualiza `lastContactAt` **en la misma transacción** con su `activity_log`. Ni `lastContactAt` ni la fecha del contacto vienen del cliente: las fija el servidor.
- **Canal:** obligatorio al crear un prospecto que no sea mantenimiento (vendedor y Administración); editable después en "Seguimiento comercial". Las órdenes viejas pueden quedar sin canal.
- **Último contacto al crear:** la fecha de alta.

---

## 04 · Autorización

| Rol | Reporte semanal | Canal y "Registré contacto" |
|---|---|---|
| `SUPERADMIN` / `DIRECTOR` | ✓ todo el equipo | ✓ cualquier orden |
| `ADMIN` | ✓ todo el equipo (está en su portal en Lovable) | ✓ cualquier orden |
| `SELLER` | `401` (en Lovable no lo tiene) | Solo sus órdenes (ajena → `404`) |
| `INSTALLER` | `401` | `401` |

---

## 05 · Entidades

```ts
// orders
@Column({ name: 'prospectChannel', type: 'enum', enum: PROSPECT_CHANNEL, enumName: 'orders_prospect_channel_enum', nullable: true })
prospectChannel: PROSPECT_CHANNEL | null;  // AD | RESCUE | REFERRAL | OWN
@Column({ name: 'lastContactAt', type: 'timestamptz', nullable: true })
lastContactAt: Date | null;               // solo el servidor

@Entity({ name: 'prospect_contacts' })
export class ProspectContactEntity extends BaseEntity {
  @ManyToOne(() => OrderEntity, { nullable: false, onDelete: 'CASCADE' }) @JoinColumn({ name: 'orderId' }) order: OrderEntity;
  @ManyToOne(() => UserEntity, { nullable: true }) @JoinColumn({ name: 'userId' }) user: UserEntity | null;
  @Column({ name: 'userName', type: 'varchar', length: 120, nullable: true }) userName: string | null; // se conserva si el usuario se elimina
  @Column({ name: 'medium', type: 'enum', enum: CONTACT_MEDIUM, enumName: 'prospect_contacts_medium_enum' }) medium: CONTACT_MEDIUM;
  @Column({ name: 'note', type: 'text', nullable: true }) note: string | null;
}
// la fecha del contacto es `createdAt` (servidor)
```

Migración de esquema: dos enum, una `timestamptz`, una columna enum nula y una tabla nueva; no tocan datos existentes. **Revisar el SQL generado** (el generador mete ruido de enums: ver `1796231968177-installer-assigned-at`).

---

## 06 · Casos edge

- Semana sin datos → conteos en 0 y listas vacías (no error).
- `week` inválida → `400`; una semana futura muestra solo las fotos actuales.
- Orden sin canal (migrada) → cuenta en "Sin canal" mientras esté activa.
- Registrar contacto en una orden cerrada: se permite (es historial) pero no la vuelve "activa".
- Doble clic → el botón se deshabilita mientras guarda; si llegan dos, quedan dos contactos (es un registro de eventos).
- Vendedor eliminado: sus contactos conservan `userName`.

---

## 07 · Lo que NO debe hacer

- No confundir canal con origen (comisión).
- No aceptar `lastContactAt` ni fechas de contacto desde el cliente.
- No calcular los conteos en el front.
- No incluir mantenimientos.

---

## 08 · Criterios de aceptación

- [x] `weekly-report.ts` con pruebas: límites exactos de la semana en México, cada métrica, el respaldo de la fecha de cotización, "sin contacto" a los 7 días, sin mantenimientos y el desglose por vendedor y por motivo.
- [x] e2e: el vendedor registra contactos y cambia el canal solo en lo suyo (ajeno 404, instalador 401); el reporte es solo de Administración/Dirección; `lastContactAt` lo fija el servidor.
- [x] La migración trae `canal_origen`, `ultimo_contacto` y `contactos_prospecto` desde el `export.json` del corte (con pruebas en `test/fixtures/supabase-export.ts`).
- [ ] Las cifras de una semana coinciden con el Reporte Semanal de Lovable con la misma fecha de corte. *(Pendiente: con el export del corte, después de `pnpm migrate:weekly`. En la copia local del 29-nov la semana 23–29 nov da 5 nuevos, 7 cotizaciones por $1,144,816.41, 17 por cerrar por $2,429,303.15, 1 cerrado por $29,653.66 y 2 perdidos.)*
- [x] Vista con sus 4 estados, a 360 px y en escritorio; cada número abre su lista y cada orden su detalle.

---

## 09 · Preguntas abiertas

- [x] Definiciones de cada número → *Las de `src/lib/reporte-semanal.ts` de Lovable (ver §03).*
- [x] ¿Semana desde el lunes? → *Sí, lunes 00:00 a lunes 00:00.*
- [x] ¿Quién lo ve? → *Dirección y Administración; el vendedor no.*
- [x] ¿Canal obligatorio? → *Sí en prospectos nuevos que no sean mantenimiento.*
- [x] "Registré contacto" → *Medio (llamada, WhatsApp, visita, correo, otro) + nota opcional.*
- [x] ¿Migrar los contactos a partir del export del corte del 3-dic o esperar a un export posterior? → *Del export del corte, con `pnpm migrate:weekly` (el corte corre con el código anterior). Lovable queda en solo lectura, así que no hay contactos posteriores.*

## 10 · Notas de implementación (2026-12-03)

- **Último contacto en la migración:** el más reciente entre `ultimo_contacto` y los contactos migrados de esa orden (igual en la corrida principal y en el relleno).
- **Relleno idempotente:** solo llena canal y último contacto donde están vacíos y agrega contactos por id; no pisa lo capturado en la plataforma nueva ni cambia `updatedAt`.
- **"Requiere seguimiento"** (`paridad-con-lovable.md` §1) cuenta desde lo más reciente entre la entrada a *Cotización enviada* y el último "Registré contacto".
- El reporte responde ids por cifra y las filas una sola vez (`orders`), con `daysWithoutContact` ya calculado: el front no cuenta ni suma.
- "Copiar resumen" arma el texto en el front con las cifras del servidor (solo formato).
