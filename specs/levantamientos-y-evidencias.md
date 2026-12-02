# Spec: Levantamientos y evidencias de instalación

> **Estado:** `completo`  
> **Creado:** 2026-11-23  
> **Módulos NestJS:** `backend/src/surveys/`, `backend/src/evidence/`

---

## 01 · Contexto

- `GET/PUT /api/orders/:id/survey` (`{ serviceType, survey }`) · `GET/POST /api/orders/:id/evidence` · `GET /api/installer/agenda` · `GET /api/installer/history`
- Hecho: `surveys/` (servicio, controlador, `survey-rules.ts`), `evidence/` (servicio, controlador, `agenda.ts`), propósitos `SURVEY_PHOTO` y `EVIDENCE_PHOTO` en `files/`.
- *(frontend)* `components/survey/SurveyForm.vue` (compartido por Administración y vendedor), `components/evidence/PhotoUploader.vue`, `views/installer/{Agenda,Order,History}.vue`

---

## 02 · Qué hace

El vendedor registra el levantamiento técnico de la orden (equipos, medidas, notas, fotos). El instalador ve su agenda, sube la evidencia **antes y después**, comenta y termina. Administración puede editar el levantamiento y queda marcado.

---

## 03 · Reglas

- **Un formulario compartido** entre Administración y vendedor (no dos versiones).
- Medidas: lista de `{ width, height, equipment }` en texto libre (`"3.20"`, `"2 m 50"`). **Venta de accesorios** no lleva medidas: las piezas van en `equipmentTypes` como `"2 × Control remoto"`.
- El vendedor puede cambiar el tipo de servicio dentro del levantamiento (equipo ↔ accesorios).
- Crear el primer levantamiento de una orden en `NEW_CONTACT` la pasa a `WAITING_QUOTE` (`mustMoveToQuote`); **editar uno existente nunca mueve la etapa**.
- `editedByAdmin` solo lo sube el servidor; el vendedor no puede borrar la marca. La edición administrativa deja en `activity_log` el antes y el después.
- **Evidencia:** fotos "antes" opcionales y evidencia obligatoria. Cada foto se sube **inmediatamente** al elegirla (presigned POST a S3); "Terminar" solo registra las claves ya subidas.
- Las claves de archivo siguen `<carpeta>/<orderId>/<archivo>` para poder autorizar la lectura por orden (`surveys/<id>`, `evidence/<id>`, `receipts/<id>`).
- **Agenda del instalador:** `scheduledAt` + `installerNotes` (las capturan Administración); se ordena por fecha, las órdenes sin fecha al final; etiquetas "Hoy · 10:00", "Mañana · 09:30", "atrasada". Muestra "Indicaciones para ti" (notas de administración + notas del vendedor del levantamiento).

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `DIRECTOR` / `ADMIN` | Ver y editar todo; asignar agenda |
| `SELLER` | Crear y editar el levantamiento de **sus** órdenes; ver la evidencia de sus órdenes |
| `INSTALLER` | Ver el levantamiento de sus órdenes asignadas; subir evidencia solo de ellas |

---

## 05 · Casos edge

- Subir foto a una orden que no es del instalador → `404` **antes** de firmar el POST (corrige el hallazgo 3 de `migracion-desde-lovable.md`).
- Foto que no es imagen o pesa más de 15 MB → `400`.
- Recarga del navegador a mitad de la subida (Android) → se recuperan las claves ya subidas del borrador local.
- Orden sin levantamiento y accesorios → se puede crear sin medidas.

---

## 06 · Lo que NO debe hacer

- No guardar URLs de S3: solo claves.
- No dejar que el instalador vea costos ni montos de la orden.

---

## 07 · Criterios de aceptación

- [x] Pruebas de `equipmentOf`, `measurementsOf`, accesorios y tipo de servicio.
- [x] e2e de subida firmada (driver local) y autorización por orden: otro instalador/vendedor → 404 antes de firmar; fotos ajenas, falsas o sin evidencia → 400 sin mover la orden.
- [x] Compresión a WebP en el navegador antes de subir (comprobantes, levantamiento y evidencia).
- [x] `PhotoUploader` con cámara y galería, miniaturas con barra de avance, "Reintentar", "Quitar" y borrador local de las claves ya subidas.
- [x] Verificado en Chrome real (vendedora captura, instalador termina, vendedora ve la evidencia; también a 375 px).
- [x] `isNewAssignment`: nueva solo con menos de 48 h y sin llegada; reasignar la reinicia; quitar el instalador la borra.
- [x] e2e: asignar marca la orden como nueva y la sube al inicio de la agenda; al llegar o pasar 48 h deja de serlo; las migradas no salen como nuevas.
- [x] e2e: terminar dos veces o una orden ya cerrada → 409.

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `SurveyForm` | skeleton del formulario | formulario vacío listo para capturar | `ErrorState` / toast del servidor | datos del levantamiento con miniaturas |
| `installer/Agenda.vue` | 3 tarjetas de skeleton | "No tienes instalaciones asignadas" | `ErrorState` | tarjetas por fecha ("Hoy · 10:00", "atrasada") |
| `PhotoUploader` | miniatura con barra de avance (sin spinner) | "Agrega al menos una foto de evidencia" | miniatura en rojo con "Reintentar" | miniaturas con "Quitar" |

---

## 08b · Notas de implementación

- **Carpetas de claves** (nuevas): `surveys/<orderId>/…` y `evidence/<orderId>/…`. Los archivos migrados conservan `levantamientos/<orden>/…` y `evidencias/<orden>/…`; el permiso de lectura de las cuatro es por orden (Administración, vendedor dueño e instalador asignado). Los **comprobantes de abono** (`abonos/`) NO los lee el instalador.
- **Validaciones del levantamiento:** al menos un equipo/pieza; equipo y mantenimiento piden al menos una medida con ancho y alto (a medias → 400); accesorios guardan siempre sin medidas. Quitar una foto nueva del levantamiento borra el archivo.
- **Terminar** (`POST /orders/:id/evidence`) registra la evidencia y pasa la orden a Instalada en una sola transacción (desde Aprobada o En ruta; otra etapa → 409). El instalador ya no puede marcar Instalada por `/stage` sin evidencia (409).
- **Agenda:** el servidor calcula el cubo (`LATE|TODAY|TOMORROW|LATER|UNSCHEDULED`) en la zona de México; el front solo arma el texto. Sin montos, costos ni vendedor.
- **Asignaciones nuevas (2026-12-01):** la orden guarda `installerAssignedAt` (`timestamptz`, nulo en las migradas). **Solo el servidor** la fija: se actualiza cuando `installerId` cambia a otra persona y se borra si se quita el instalador; ningún DTO la acepta. La agenda marca `isNew = true` mientras la asignación tenga **menos de 48 h y la orden no tenga `arrivedAt`** (`isNewAssignment`, en `evidence/utils/agenda.ts`, con pruebas) y esas tarjetas salen **primero** (la más reciente arriba); el resto conserva el orden por fecha y las sin fecha al final. El front solo pinta la etiqueta "Nueva". Motivo: Edgar no veía sus órdenes nuevas entre las demás.
- **Orden cerrada no se reabre:** `POST /orders/:id/evidence` solo acepta órdenes Aprobadas o En ruta, bajo bloqueo; cualquier otra → `409`. Una orden terminada sale de la agenda y queda en el historial.
- La marca `editedByAdmin` la sube el servidor cuando Administración crea o edita un levantamiento ajeno; el antes y el después van en `activity_log`.
- **Lightbox de fotos (2026-12-01):** en el detalle de la orden, las miniaturas de evidencia (antes y después) abren la foto grande **encima del mismo modal** (`PhotoGallery` + `PhotoLightbox`), sin salir a otra pestaña. Flechas del teclado o de pantalla, deslizar en celular, contador `3 / 7`, `Esc` o clic afuera la cierran y la orden sigue abierta. La URL firmada de cada foto (5 min) se pide al verla y se precargan las vecinas; si ya envejeció se renueva. "Abrir en otra pestaña" sigue disponible. `PhotoUploader` (subida) no cambia.

---

## 09 · Preguntas abiertas

- [ ] ¿Cuánto se conservan las fotos de evidencia? → *Propuesta: sin borrado automático.*
