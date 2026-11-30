# Spec: Seguimiento de mantenimientos (6 meses)

> **Estado:** `completo` (2026-11-29: 8 pruebas unitarias de la ventana de meses y 11 e2e; vistas verificadas en Chrome real)  
> **Creado:** 2026-11-29  
> **Módulo NestJS:** `backend/src/maintenance/`  
> **Origen (Lovable):** `components/seguimiento-mantenimientos.tsx`, sección "Seguimiento 6 Meses" del portal de Administración y del vendedor.

---

## 01 · Contexto

- `GET /api/maintenance/follow-up?tab=PENDING|HISTORY&page&limit` → lista de seguimiento.
- `POST /api/maintenance/follow-up/:orderId/contact` → marca "contactado" (nota opcional).
- `DELETE /api/maintenance/follow-up/:orderId/contact` → deshace la marca (solo Administración).
- Se usa hoy (confirmado 2026-11-29: el equipo lo usa o planea usarlo): **se migra completo** y **mejora**: en Lovable la lista era una ventana de un solo mes y el cliente desaparecía sin quedar registro; aquí es una **lista permanente con historial**.
- Entidad nueva: `follow_ups` (`orderId` único, `contactedAt`, `contactedBy`, `note`).
- *(frontend)* `views/admin/FollowUp.vue` y `views/seller/FollowUp.vue` (misma vista con dos pestañas: **Pendientes** e **Historial**), `utils/phone.ts`.

---

## 02 · Qué hace

Lista a los clientes cuya instalación ya cumplió (o está por cumplir) **5 meses** para ofrecerles **mantenimiento preventivo**. Cada tarjeta ofrece: **WhatsApp** con mensaje prellenado, **Crear mantenimiento** (abre "Nuevo prospecto" con cliente, teléfono y dirección cargados) y **Marcar como contactado**.

- **Pendientes:** instalaciones con 5 o más meses, sin contactar y sin mantenimiento posterior.
- **Historial:** lo que ya se atendió, con **quién y cuándo** lo contactó y la nota; consultable y con búsqueda. Nada desaparece.

---

## 03 · Reglas

- **Qué órdenes entran:** estado `INSTALLED`, `TO_COLLECT` o `PAID` y tipo de servicio **distinto de** `MAINTENANCE` (un mantenimiento no genera otro seguimiento), y no garantías.
- **Fecha de instalación:** la evidencia de cierre del instalador más reciente (`installation_evidence.completedAt`); si no hay evidencia, `orders.completedAt`; si tampoco, `stageChangedAt`. (Lovable usaba `actualizado_en`, que cambiaba con cualquier edición y movía la orden de ventana.)
- **Pendiente** = instalada hace **5 meses o más** (calculado en el servidor, zona `America/Mexico_City`, `utils/follow-up-window.ts` con pruebas: fin de mes, año bisiesto) **y** sin `follow_ups` **y** sin una orden de mantenimiento del mismo cliente creada **después** de la instalación.
- **Historial** = con marca de contacto **o** con mantenimiento posterior (esta última se muestra como "Mantenimiento agendado", sin autor).
- **Orden:** pendientes, la más antigua primero (las más atrasadas arriba); historial, la más reciente primero.
- **Corte inicial:** al arrancar no debe aparecer toda la historia de Lovable como pendiente. Solo cuentan instalaciones **desde `followUpSince`** (configuración; valor inicial: fecha del corte menos 6 meses). Lo anterior no se muestra.
- **Un cliente con varias instalaciones** puede salir más de una vez (una tarjeta por orden).
- **WhatsApp:** teléfono de 10 dígitos de México → `52` + número; con otra longitud se usa tal cual; sin teléfono no hay botón. Mensaje fijo en el front: *"Hola, le saludamos de Adoors. Ya se cumplen 6 meses de su instalación; ¿le gustaría agendar su mantenimiento preventivo?"* Abrir WhatsApp **no** marca el contacto: lo marca la persona.
- **Marcar contactado** guarda `contactedAt = ahora` (servidor) y `contactedBy`; es idempotente (marcar dos veces no cambia el autor original). Deja entrada en `activity_log`.
- **Crear mantenimiento** usa `POST /api/orders` con `clientId` y `serviceType = MAINTENANCE` (ya existe); al crearse, el seguimiento pasa solo a Historial.

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `DIRECTOR` / `ADMIN` | Ver todo, marcar y deshacer contacto |
| `SELLER` | Ver y marcar solo clientes **de sus órdenes**; no puede deshacer |
| `INSTALLER` | No (401) |

### Output de `GET /api/maintenance/follow-up` (HTTP 200)

```json
{ "items": [ {
  "orderId": "uuid", "folio": "ORD-261106-6f9e", "requiredService": "Puerta seccional 4x3 m",
  "installedAt": "2026-05-20T17:30:00.000Z", "monthsSince": 6,
  "client": { "id": "uuid", "businessName": "Bodegas del Norte", "phone": "6141112233", "address": "Av. Industrial 123" },
  "state": "PENDING", "contactedAt": null, "contactedBy": null, "note": null
} ], "total": 1, "page": 1, "limit": 20 }
```

No incluye montos, costos ni comisiones.

---

## 05 · Casos edge

- Sin pendientes → `{ "items": [] }` (la vista muestra el estado vacío, no esconde la pestaña de historial).
- Cliente sin teléfono → tarjeta sin WhatsApp (el servidor no inventa datos).
- Orden ajena (vendedor) → `404` al marcar; no aparece en su lista.
- Marcar una orden que no es candidata (p. ej. `MAINTENANCE` o no instalada) → `409`.
- Instalador → `401`; sin cookie → `401`.
- Se crea el mantenimiento y luego se cancela → sigue en Historial como "Mantenimiento agendado" (no regresa a Pendientes automáticamente); Administración puede deshacer la marca solo si fue manual.

---

## 06 · Lo que NO debe hacer

- No calcular la ventana ni los meses en el navegador (zona horaria del dispositivo).
- No mostrar montos ni datos de otro vendedor.
- No enviar mensajes por su cuenta: WhatsApp se abre desde el dispositivo de quien lo usa.
- No dejar que desaparezca un seguimiento sin registro de quién lo atendió.

---

## 07 · Criterios de aceptación

- [x] Pruebas unitarias de `follow-up-window` (límite exacto de 5 meses, fin de mes, año bisiesto, cambio de año, día de México vs UTC, `followUpSince`).
- [x] e2e: aparece una instalada hace 5,5 y otra hace 8 meses; no aparece una de 4; un mantenimiento no aparece; marcar contactado la pasa a Historial con autor y fecha; crear un mantenimiento la pasa sola; el vendedor ve y marca solo lo suyo; instalador 401.
- [x] Fecha de instalación = evidencia más reciente, no la última edición.
- [x] El corte `followUpSince` oculta lo anterior (`PUT /maintenance/follow-up/since`, solo Dirección y Superadmin).
- [ ] **Al migrar**, definir `followUpSince` (propuesta: fecha del corte menos 6 meses) para que no aparezca toda la historia de Lovable como pendiente.
- [x] Vista con sus 4 estados (`views/shared/FollowUp.vue`: rutas `/admin/follow-up` y `/seller/follow-up`).

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `FollowUp.vue` · Pendientes | 6 tarjetas de skeleton | "Todo al día: no hay clientes por contactar." | `ErrorState` con reintentar | tarjetas con folio, cliente, producto, fecha, meses, teléfono, WhatsApp, "Crear mantenimiento" y "Marcar como contactado" |
| `FollowUp.vue` · Historial | 6 filas de skeleton | "Aún no hay seguimientos atendidos." | `ErrorState` | filas con cliente, quién y cuándo lo contactó y nota |

---

## 09 · Preguntas abiertas

- [x] ¿La lista desaparece a los 6 meses? → *No: lista permanente con marca "contactado" e historial (decidido 2026-11-29).*
- [x] ¿Quién lo usa? → *Administración y vendedor (como hoy).*
- [ ] ¿Desde qué fecha cuenta `followUpSince`? → *Se configura desde la propia vista (Dirección). Propuesta para el corte: fecha del corte menos 6 meses.*
- [ ] ¿Mantenimientos recurrentes (cada 6 meses después del primero)? → *Fuera de esta fase.*
