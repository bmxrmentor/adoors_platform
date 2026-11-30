# Spec: Abonos, documentos y archivos

> **Estado:** `completo`  
> **Creado:** 2026-11-23  
> **Módulos NestJS:** `backend/src/payments/`, `backend/src/documents/`, `backend/src/files/`

---

## 01 · Contexto

- `POST/GET /api/orders/:id/payment-reports` · `GET /api/payment-reports?status=PENDING|CONFIRMED|REJECTED|ALL` (`{ items, total }`) · `POST /api/payment-reports/:id/review` con `{ action: 'CONFIRM'|'REJECT', reason? }`
- `GET/POST /api/documents` (`?q=&category=`) · `DELETE /api/documents/:id`
- `GET/POST /api/clients/:id/quotes` · `DELETE /api/quotes/:id` · `POST /api/quotes/:id/share` (`{ days? }`) → `{ url, expiresAt }` · `GET /api/public/quotes/:token` (**público**, `302` a una URL firmada de 5 min)
- `POST /api/files/sign` → `{ key, upload, maxBytes }` (presigned POST en S3; `PUT` firmado en disco local) · `GET /api/files/url?key=…` → URL firmada de 5 min (la clave lleva `/`, por eso va en query y no en la ruta)
- Hecho: `files/` (servicio, controladores, `file-rules`), `payments/`, `documents/`, migración `quote-share-links`, y en el front `components/payments/*`, `components/clients/ClientQuotes.vue`, `views/shared/Documents.vue`, `composables/useFiles.ts`, `utils/image.ts`.
- *(frontend)* `components/payments/{ReportPaymentForm,PendingPaymentsBanner}.vue`, `views/admin/Documents.vue`, `components/clients/ClientQuotes.vue`

---

## 02 · Qué hace

- **Abonos en campo:** el vendedor reporta un abono (monto, método, nota, foto del comprobante); Administración lo confirma o rechaza. Al confirmar, el monto se suma al anticipo de la orden **en la misma transacción**.
- **Documentos:** PDFs que sube Administración (catálogos, guías, precios) y ve todo el equipo, con categoría y búsqueda.
- **Cotizaciones por cliente:** varios PDF por cliente (solo Administración). El cliente las abre por un **enlace con token firmado y expiración**.
- **Archivos:** todo va a S3 privado detrás de `FileStorage`; el archivo **nunca pasa por Nest** (el front sube directo con presigned POST; Nest firma y verifica).

---

## 03 · Reglas

- **Confirmar abono** (`confirmBlock`): el anticipo acumulado no puede pasar del monto cotizado (si ya hay monto). Se bloquea el abono y la orden (`FOR UPDATE`) para que dos confirmaciones simultáneas no sumen doble; un abono ya revisado responde `409`.
- Rechazar exige motivo (opcional en texto). Ambas acciones dejan entrada en `activity_log`.
- El monto de un abono es > 0, a 2 decimales, en MXN.
- **Enlace de cotización:** `POST /quotes/:id/share` genera un token aleatorio de 256 bits; se guarda **solo su hash** y `expiresAt` (default 30 días). `GET /public/quotes/:token` valida y redirige a una URL firmada de 5 min; token vencido o desconocido → `404`.
- Documentos y cotizaciones **solo los sube y borra Administración**; la lectura de documentos es para todo autenticado.
- Claves de archivo: `<carpeta>/<ownerId>/<uuid>.<ext>`. Límites: evidencias 15 MB, documentos 20 MB, catálogos 50 MB. El tipo se valida por firma de bytes, no solo por extensión.
- Imágenes: comprimidas a WebP en el navegador antes de subirse.
- En local y e2e: `FILE_DRIVER=local` (disco) con implementación falsa de `FileStorage`.

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `DIRECTOR` / `ADMIN` | Revisar abonos, subir/borrar documentos y cotizaciones, generar enlaces |
| `SELLER` | Reportar abonos **solo de sus órdenes**; ver los suyos; ver documentos |
| `INSTALLER` | Ver documentos |
| Público (sin sesión) | Solo `GET /public/quotes/:token` con un token vigente |

---

## 05 · Casos edge

- Abono sobre una orden ajena → `404`.
- Confirmar dos veces el mismo abono → el segundo recibe `409` "Este abono ya fue revisado".
- Abono que pasa del saldo → `409` con `MSG_PAYMENT_EXCEEDS`.
- Token de cotización vencido → `404` (no revela si existió).
- Archivo con extensión `.pdf` pero bytes de ejecutable → `400`.

---

## 06 · Lo que NO debe hacer

- No reutilizar el bucket de BMX ni sus credenciales: Adoors tiene **su propio bucket** y su propio usuario IAM.
- No dejar un bucket con lectura pública (la plataforma anterior lo hacía para cotizaciones y catálogos).
- No sumar el abono al anticipo antes de que Administración lo confirme.
- No guardar el token de cotización en claro.

---

## 07 · Criterios de aceptación

- [x] `confirmBlock` y `pendingBalance` con pruebas.
- [x] e2e de abonos: reportar, confirmar suma al anticipo, doble confirmación 409 (también simultánea), exceso 409, vendedor ajeno 404, rechazo con motivo.
- [x] e2e de enlace de cotización: vigente abre, vencido 404, renovar invalida el anterior, solo el hash en la base.
- [x] `FileStorage` con driver local (URLs firmadas con HMAC y vencimiento) y S3; presigned POST con límite de tamaño y tipo; tipo real por firma de bytes (un `.pdf` con bytes de ejecutable → 400 y se borra).
- [x] Banner "abonos pendientes" para Administración que se refresca cada 60 s.
- [x] Verificado en Chrome real contra S3 (subida directa por presigned POST, foto comprimida a WebP, enlace público sin sesión).

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `PendingPaymentsBanner` | no se muestra | no se muestra | no se muestra (no estorba) | "N abonos por confirmar" |
| `Documents.vue` | 6 tarjetas de skeleton | "Aún no hay documentos" + "Subir documento" | `ErrorState` | tarjetas con chips de categoría y búsqueda |
| `ClientQuotes` | 3 filas | "Este cliente no tiene cotizaciones" | `ErrorState` | lista con "Copiar enlace" y "Eliminar" (con confirmación) |

---

## 08b · Notas de implementación

- **Permiso de lectura por carpeta de la clave:** `documents/` → todo autenticado; `client-quotes/` → Administración; `abonos/<orden>/` → Administración o el vendedor dueño de la orden. Lo ajeno responde `404`. Las carpetas `evidencias/`, `levantamientos/` y `order-quotes/` (archivos migrados) se habilitan con su spec (levantamientos-y-evidencias, finanzas).
- **Subida:** la clave es `<carpeta>/<dueño>/<uuid>.<ext>` (dueño = orden, usuario que sube o cliente); la extensión sale del tipo, no del nombre. Al registrar el abono, documento o cotización, el servidor comprueba que la clave es de ese dueño, que el archivo existe, su tamaño y su firma de bytes.
- **CSP:** con `FILE_DRIVER=s3`, `app.setup.ts` agrega solo el origen del bucket (`https://<bucket>.s3.<región>.amazonaws.com`) a `connect-src` e `img-src`.
- **Enlace de cotización:** un solo token vigente por cotización; generar otro deja sin efecto el anterior. El enlace en claro solo se devuelve en esa respuesta.
- **Cuidado en local:** si `backend/.local.env` tiene `FILE_DRIVER=s3`, las pruebas manuales escriben en el bucket real. Para practicar sin tocarlo, usar `FILE_DRIVER=local` (guarda en `backend/uploads/`).

---

## 09 · Preguntas abiertas

- [x] ¿Dónde viven los archivos? → *En la misma cuenta de AWS que usa BMX, pero en un **bucket nuevo y exclusivo de Adoors** (decidido 2026-11-29).*
- [ ] Configuración del bucket (la crea quien administre la cuenta de AWS): nombre y región; **Block Public Access** activado; cifrado SSE-S3; **CORS** que permita `POST`/`GET` solo desde el dominio de Adoors (y `http://localhost:5173` en pruebas); versionado opcional. Un **usuario IAM propio** (no el de BMX) con permisos `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` y `s3:ListBucket` **solo sobre ese bucket**. Variables: `FILE_DRIVER=s3`, `AWS_S3_BUCKET`, `AWS_REGION` (mismos nombres que BMX), `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`.

- [x] ¿Enlace de cotización? → *Token firmado con expiración (2026-11-23).*
- [x] ¿Cuántos días de vigencia del enlace? → *30 días, renovable por Administración (decidido 2026-11-29).*
- [x] ¿La guía de uso (`public/docs/`) pasa al almacenamiento? → *No: se queda en el front como archivo estático, sin borrado desde la UI.*
