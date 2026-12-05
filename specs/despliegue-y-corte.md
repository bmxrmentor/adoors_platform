# Spec: Despliegue, operación y corte

> **Estado:** `en-progreso` (todo lo que se puede hacer en el repositorio está hecho; faltan las acciones en cuentas externas, ver §07)  
> **Creado:** 2026-11-29  
> **Archivos que toca:** `Dockerfile`, `railway.json` (o el hosting que se elija), `backend/src/health/`, `backend/.env.example`, `backend/src/app.setup.ts` (CSP), `backend/scripts/aws/cors.json`  
> **Referencia:** `natura_new/DEPLOY.md` y `natura_new/Dockerfile` (mismo patrón: una imagen que sirve la API en `/api` y la SPA en `/`).

---

## 01 · Contexto

Hoy Adoors solo corre en local. Para salir hace falta decidir **dónde vive**, con **qué dominio**, **qué correo** manda las invitaciones y **cómo se respalda** antes de apagar Lovable. Este spec es la lista de salida; el traspaso de datos está en `migracion-desde-lovable.md` (§06 y §10).

---

## 02 · Qué hace

Define el entorno de producción y el plan de corte:

```
Dominio (HTTPS) ──► Hosting (1 servicio: Dockerfile) ──► Postgres 16 administrado
                                  │
                                  ├──► S3 privado: adoors-files-prod-205359537713-us-east-2-an  (ya creado)
                                  └──► Resend (correo transaccional)
```

---

## 03 · Reglas

### Hosting y base de datos
- **Un solo servicio** (el `Dockerfile` de la raíz construye la SPA a `backend/client` y corre Nest) + **Postgres 16** administrado. **Railway** (decidido 2026-11-29, igual que Natura).
- La base de producción **empieza vacía** y las migraciones corren solas al arrancar (`migrationsRun: true`). **No arrancar la app antes de la corrida real de datos**: el arranque crea al Superadmin inicial y el script de migración se niega a correr sobre una base con datos (`migracion-desde-lovable.md` §06 paso 6). Orden: `pnpm m:run` → `migrate:supabase --apply` → recién entonces arrancar.
- **HTTPS obligatorio**: la cookie `adoors_session` es `Secure`. Detrás del proxy del hosting, `TRUST_PROXY=true` (para el límite de intentos por IP).
- **Healthcheck** `GET /api/health` (público, sin límite de peticiones, sin datos): **hecho el 2026-11-29** (`backend/src/health/`). Responde `200 {status:"ok",db:"up"}` y `503 {status:"error",db:"down"}` si la base falla o tarda más de 2 s. Railway lo usa desde `railway.json`.

### Dominio y DNS (`adoors.com.mx`)
**Estado actual** (consulta DNS pública, 2026-11-29):

| Registro | Valor hoy | Qué significa |
|---|---|---|
| `NS` | `ns65/ns66.domaincontrol.com` | Los servidores de nombres son de **GoDaddy**, **no** de Cloudflare |
| `A` (raíz) y `www` | `185.158.133.1` | Apunta a **Lovable** (la plataforma actual vive en `adoors.com.mx`) |
| `MX` | `mx1/mx2.hostinger.com` | El **correo del negocio** (buzones) está en Hostinger |
| `TXT` (SPF) | dos registros SPF (`secureserver.net` y `_spf.mail.hostinger.com`) | Un dominio debe tener **un solo** SPF; con dos, el SPF falla. Ya es un problema hoy, aparte de la migración |
| `_dmarc` | `v=DMARC1; p=none` | Sin política de rechazo |

**Confirmado (2026-11-29):** el DNS está en **GoDaddy** (no en Cloudflare). Los registros se editan ahí; el detalle del cambio al corte se resuelve cuando la app ya esté migrada.

**Reglas:**
- **Primero se monta y prueba todo en Railway** con su URL temporal `*.up.railway.app`; después, con un subdominio de pruebas (`nuevo.adoors.com.mx`, un `CNAME` hacia Railway) para probar HTTPS, cookie y correo con el dominio real **sin tocar** la raíz.
- **No romper el correo.** Cualquier cambio de zona (incluido pasarla a Cloudflare) debe **copiar tal cual** los `MX` de Hostinger y los `TXT`; si no, la empresa deja de recibir correo. Antes de cambiar los `NS`, exportar la zona completa de GoDaddy como respaldo.
- **Corte:** la raíz y `www` pasan de `185.158.133.1` (Lovable) a Railway. Para el periodo de espera, Lovable se conserva en otro nombre (`anterior.adoors.com.mx`, configurado como dominio personalizado en Lovable, o su URL `*.lovable.app`). Un día antes, bajar el **TTL a 300 s** para poder revertir rápido.
- **Cloudflare (si se mueve ahí la zona):** arrancar en **solo DNS (nube gris)** para que `TRUST_PROXY=true` funcione como en Natura; con la nube naranja el límite de intentos vería la IP de Cloudflare (la real llega en `CF-Connecting-IP`) y SSL/TLS debe ir en *Full (strict)*. Activar el proxy después, ajustando y probando.
- **Resend:** dominio **`adoors.com.mx`** (decidido 2026-12-04, región EE. UU.). Sus registros son DKIM (`resend._domainkey`) y los CNAME `send` y `rsend` hacia `*.forge.rmta.net`: **no tocan** los `MX` ni el SPF de Hostinger. Remitente: `Adoors <no-responder@adoors.com.mx>`. El SPF duplicado de la raíz sigue siendo un problema aparte.
- **APP_URL** = `https://adoors.com.mx`; el CORS del bucket S3 y la CSP usan ese origen.
- Quien edite el DNS (Sebastian o quien él delegue) solo necesita los valores de los registros; ninguna contraseña se comparte con este proyecto.

### Variables de entorno
`DATABASE`/`DB_*`, `JWT_SECRET` (≥ 32 caracteres, aleatorio), `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `APP_URL` (dominio con `https://`), `MAIL_DRIVER=resend`, `MAIL_FROM`, `RESEND_API_KEY`, `SUPERADMIN_FULL_NAME`/`SUPERADMIN_EMAIL`/`SUPERADMIN_PASSWORD` (solo para el primer arranque, luego se quitan), `FILE_DRIVER=s3`, `AWS_REGION=us-east-2`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `THROTTLE_LIMIT`, `AUTH_THROTTLE_LIMIT`. **Ningún secreto va al repositorio ni a un chat.**

### Correo (Resend)
- Sin correo **no hay** invitaciones ni "olvidé mi contraseña": es **requisito de salida**.
- Dominio propio verificado en Resend (SPF/DKIM). Remitente: p. ej. `Adoors <no-responder@<dominio>>`.
- Probar los dos correos reales (invitación y restablecer) antes del corte.

### Archivos (S3)
- Bucket **privado y exclusivo de Adoors** (ya creado); usuario IAM `adoors-app` con permisos mínimos sobre ese bucket; llaves solo en variables del hosting.
- **CORS del bucket:** hoy solo permite `localhost`. Al tener dominio hay que **agregarlo** a `backend/scripts/aws/cors.json` y a la consola de AWS; sin eso, las subidas de fotos desde producción fallan.
- Rotar la llave de acceso si se llega a exponer; no compartir la del usuario de BMX.

### CSP y cabeceras
- Mantener la CSP cerrada (`'self'`). Excepciones solo las de `contactos-y-ubicacion.md` (Nominatim y tiles de OSM) y el origen del bucket de S3 en `connect-src`/`img-src` (`https://<bucket>.s3.<región>.amazonaws.com`).

### Respaldos (requisito de salida)
- Respaldo automático diario de la base del hosting **y** un respaldo manual (`pg_dump`) justo antes de la corrida real.
- **Restauración de prueba** en una base aparte antes del corte (un respaldo que nunca se restauró no cuenta).
- S3: versionado opcional; los archivos de Lovable se conservan en `migration-data/files/` (cifrados, fuera del repo) hasta cerrar el periodo de espera.

### Seguridad antes de salir
- `pnpm audit --prod` limpio en `backend/` y `frontend/`.
- Cookie `HttpOnly` + `Secure` + `SameSite=Strict` comprobada en producción; CSRF (`X-Requested-With: adoors`) activo.
- Límite de intentos de login activo; Director inicial con contraseña propia (cambiada tras el primer ingreso).

---

## 04 · Plan de corte (cutover)

1. **Congelar el sistema anterior:** acordar con el equipo una hora; después de ella nadie captura en Lovable (el sistema pasa a solo lectura).
2. **Exportar de nuevo** desde Lovable Cloud (`export.json`, `hashes.json`, `storage.json`; ver migración §06): los datos cambian a diario, el ensayo anterior solo sirvió para validar.
3. **Bajar los archivos nuevos** (los creados desde el ensayo) con el script del navegador y subir los faltantes a S3 (`pnpm upload:files` es reanudable).
4. **Respaldo** de la base vacía y de producción; `pnpm m:run`; **ensayo** `migrate:supabase` y revisar el reporte con el cliente (roles dobles, advertencias, cuadre de utilidad); luego `--apply`.
5. **Arrancar la app**; el Director inicial queda activo; verificar el informe de cuadre (conteos, utilidad, archivos).
6. **Probar con personas reales:** cada usuario entra con su contraseña de siempre (o por invitación si falló el hash), el vendedor solo ve lo suyo, el instalador solo ve su agenda.
7. **Periodo de espera** (propuesta: 2 semanas) con Lovable en solo lectura; nada se borra.
8. **Cierre:** respaldo final cifrado de `migration-data/` fuera del repo; borrar los archivos con hashes y datos personales del equipo; el **cliente** decide eliminar el proyecto de Lovable.

**Reversa:** si algo grave aparece antes del paso 7, se vuelve a Lovable (que sigue intacto) y la base nueva se descarta; después del paso 7 solo se corrige hacia adelante.

---

## 05 · Casos edge

- La app arranca antes de migrar → el Director inicial ya existe y el script se niega a correr: reiniciar con base vacía (no con `--force`).
- `APP_URL` sin HTTPS → los links de los correos y la cookie fallan: la validación de arranque debe rechazarlo en producción.
- Resend sin dominio verificado → los correos van a spam o no salen: se detecta en la prueba del paso 6.
- Archivo en la base sin objeto en S3 → el informe de cuadre lo lista (la migración compara claves contra `storage.json`).
- Contraseñas con hash incompatible → ese usuario entra por invitación (plan B).

---

## 06 · Lo que NO debe hacer

- No reutilizar el bucket, el usuario IAM ni las variables de BMX.
- No desplegar con `DB_SYNC=true` ni `COOKIE_SECURE=false`.
- No guardar `migration-data/` en el repositorio ni en el hosting.
- No apagar ni borrar Lovable en el mismo día del corte.
- No arrancar la app antes de aplicar la migración de datos.

---

## 07 · Criterios de aceptación

- [x] `GET /api/health` responde 200 con la base conectada y 503 si no (3 pruebas unitarias y 1 e2e).
- [x] `Dockerfile` construye y arranca localmente (2026-11-30): migraciones al arrancar, `/api/health` 200, SPA y rutas profundas 200, `/docs` 404, corre como usuario `node`.
- [x] Arranque en producción rechazado con `APP_URL` sin HTTPS, `COOKIE_SECURE=false` o `DB_SYNC=true` (`env.validation.spec.ts`, y comprobado con la imagen).
- [x] Cookie `HttpOnly; Secure; SameSite=Strict`, CSRF (`403` sin header) y límite de intentos por IP real con `TRUST_PROXY=true` (IP A bloqueada con 429, IP B sigue con 401): comprobado con la imagen local.
- [ ] La app corre en el dominio con HTTPS (Railway + DNS).
- [ ] Invitación y "olvidé mi contraseña" llegan por Resend a un correo real.
- [ ] Subida de una foto desde el dominio de producción a S3 (`cors.json` ya incluye el dominio; falta aplicarlo en AWS y probar).
- [x] Respaldo `pg_dump -Fc` y `pg_restore` en una base aparte con los mismos conteos (probado en local; el procedimiento está en `DEPLOY.md` §9).
- [ ] Respaldo automático **de Railway** activo y restauración de prueba con la base de producción.
- [ ] Informe de cuadre sin diferencias sin explicar.
- [x] `pnpm audit --prod` limpio en ambos proyectos (2026-11-30).

---

## 07b · Notas de implementación (2026-11-30)

- **Guía operativa:** [`DEPLOY.md`](../DEPLOY.md) (raíz): orden esquema vacío → migración → recién entonces el servicio de la app, variables, dominio, Resend, CORS, respaldos y lista de salida.
- **Variables de la base:** la app usa `DB_HOST/PORT/USER/PASSWORD/NAME` (no `DATABASE_URL`); en Railway se enlazan con `${{Postgres.PGHOST}}`, etc.
- **Validación de producción** (`NODE_ENV=prod|production`): `APP_URL` https, `COOKIE_SECURE=true`, `DB_SYNC=false`.
- **`cors.json`** incluye `https://adoors.com.mx`, `https://www.adoors.com.mx` y `https://nuevo.adoors.com.mx`; falta aplicarlo con `aws s3api put-bucket-cors`.
- **Página de mantenimiento:** no se implementa; Railway no promueve un deploy cuyo healthcheck falla y el servicio anterior sigue atendiendo.
- **Nota de Docker en Mac:** si `docker build` falla con `docker-credential-desktop`, agregar `/Applications/Docker.app/Contents/Resources/bin` al `PATH`.

---

## 08 · Estados de las vistas

No aplica (sin vistas); sí hay una página pública mínima "Servicio en mantenimiento" para el 503 del healthcheck: *loading* = ninguno (HTML estático), *error* = mensaje y teléfono de contacto.

---

## 09 · Preguntas abiertas

- [x] **Hosting:** → *Railway (decidido 2026-11-29), con el mismo patrón que Natura.*
- [x] **DNS:** → *Cloudflare, cuenta de Sebastian; se migra al terminar de montar todo en Railway (decidido 2026-11-29).*
- [x] **Dominio:** → *`adoors.com.mx` (hoy apunta a Lovable).*
- [x] **¿Dónde se editan los registros DNS?** → *En GoDaddy (confirmado 2026-11-29). Mover la zona a Cloudflare queda fuera de alcance; el cambio de registros se define al terminar de migrar la app.*
- [ ] **Correo remitente y dominio** para Resend.
- [ ] **Quién paga y administra** el hosting y la cuenta de AWS (hoy el bucket está en la cuenta de BMX).
- [ ] **Fecha y hora del corte** y duración del periodo de espera (propuesta: 2 semanas).
- [ ] ¿Quién conserva el respaldo cifrado final y cuánto tiempo? → *Propuesta: 12 meses, fuera del hosting.*

---

## 08 · Corte del 2026-12-02 (arranca 17:30)

Lista corta para hoy, con los comandos exactos. Se corre desde `backend/` y usa `backend/.prod.env` (`NODE_ENV=prod`). **Lo que se capture en la plataforma nueva antes del corte se pierde**: la base se vacía y se vuelve a migrar. Cualquier usuario de prueba se crea **después**.

### Antes de las 17:30
- [ ] `git push` y que Railway termine el despliegue en verde (trae la landing en `/`, el alta de usuarios, la agenda del instalador y una migración de una columna).
- [ ] **Resend (cuenta de bmxmentor):** dominio `adoors.com.mx` verificado (DKIM + CNAME `send`/`rsend` en GoDaddy) y en Railway `MAIL_DRIVER=resend`, `RESEND_API_KEY`, `MAIL_FROM="Adoors <no-responder@adoors.com.mx>"`. Probar "Olvidé mi contraseña" a un correo real.
- [ ] Railway: **no** definir `SUPERADMIN_*`; `APP_URL=https://adoors.com.mx` (con `https`).
- [ ] CORS del bucket aplicado con `backend/scripts/aws/cors.json` (si no, las fotos nuevas no suben desde el dominio).
- [ ] Bajar el TTL del DNS de `adoors.com.mx` a 300 s en GoDaddy. **No tocar** los `MX` ni los `TXT` de Hostinger.

### A las 17:30
1. **Congelar Lovable:** avisar al equipo (Jessica, Marcia, Fabricio, Edgar, Israel, Martín) que desde ahora nadie captura ahí.
2. **Exportar de nuevo** desde Lovable Cloud (`export.json`, `hashes.json`, `storage.json`; `migracion-desde-lovable.md` §06) y **bajar los archivos nuevos** con el script de navegador a `backend/migration-data/files/`.
3. **Respaldo y vaciado de la base de producción** (pausa antes el servicio en Railway):
   ```bash
   set -a; source <(grep -E '^(DB_HOST|DB_PORT|DB_USER|DB_PASSWORD|DB_NAME)=' .prod.env); set +a
   export PGPASSWORD="$DB_PASSWORD" PGSSLMODE=require
   pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -Fc -f ~/Documents/adoors-antes-del-corte-$(date +%F).dump
   psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
   NODE_ENV=prod pnpm m:run
   ```
4. **Ensayo y reporte** (no escribe). Revisar conteos, advertencias y la utilidad:
   ```bash
   NODE_ENV=prod pnpm migrate:supabase migration-data/export.json --hashes migration-data/hashes.json --role admin@adoors.com=SUPERADMIN
   ```
   > **No olvidar `--role admin@adoors.com=SUPERADMIN`**: en la corrida anterior faltó y hubo que corregirlo a mano. Jorge queda DIRECTOR y Jessica ADMIN (decidido el 2026-11-29).
5. **Aplicar:** el mismo comando con `--apply` al final. Debe terminar con `✓ MIGRACIÓN APLICADA`.
6. **Archivos a S3** (reanudable; primero el ensayo, que debe decir todos presentes en disco):
   ```bash
   NODE_ENV=prod pnpm upload:files migration-data/export.json.files.json migration-data/files
   NODE_ENV=prod pnpm upload:files migration-data/export.json.files.json migration-data/files --apply
   ```
7. **Fotos HEIC** (si el export trae `.heic`; los navegadores distintos de Safari no las muestran):
   ```bash
   python3 scripts/convert-heic.py migration-data/export.json.files.json migration-data/files migration-data/jpg
   NODE_ENV=prod pnpm exec ts-node -r tsconfig-paths/register scripts/heic-to-jpg-keys.ts migration-data/jpg            # ensayo
   NODE_ENV=prod pnpm exec ts-node -r tsconfig-paths/register scripts/heic-to-jpg-keys.ts migration-data/jpg --apply
   NODE_ENV=prod pnpm exec ts-node -r tsconfig-paths/register scripts/delete-heic-originals.ts migration-data/export.json.files.json --apply
   ```
8. **Reanudar el servicio** en Railway y verificar (ver abajo).
9. **DNS al final**, cuando todo lo anterior esté verificado: en GoDaddy, raíz y `www` pasan de `185.158.133.1` (Lovable) a Railway; Lovable se conserva en `anterior.adoors.com.mx` o su URL `*.lovable.app`.

### Verificación (antes de mover el DNS)
- [ ] `GET /api/health` → `200`. `GET /` muestra el sitio público y `/portal` lleva al login.
- [ ] Conteos del reporte = origen (usuarios, clientes, órdenes, costos, abonos, documentos, cotizaciones).
- [ ] Roles: `admin@adoors.com` SUPERADMIN, Jorge DIRECTOR, Jessica ADMIN. Ningún `@adoors.local`.
- [ ] Entra con su contraseña de siempre un usuario de cada rol; el vendedor solo ve lo suyo y el instalador solo su agenda.
- [ ] Una orden con evidencia (fotos), una con cotización PDF y un documento abren.
- [ ] "Olvidé mi contraseña" llega por correo.
- [ ] Una foto nueva sube desde el dominio (CORS).
- [ ] Instalar la app en un celular (ver `frontend-y-sistema-de-diseno.md`, PWA).
- [ ] **Seguimiento 6 Meses → definir corte inicial** (fecha del corte menos 6 meses), para que no salga toda la historia de Lovable como pendiente.
- [ ] Subir la guía de uso (`docs/guia-de-uso-adoors.pdf`) en Documentos → Guías, y crear el vendedor de prueba.

### Reversa
Antes de mover el DNS no hay nada que revertir: Lovable sigue intacto y la base nueva se puede vaciar de nuevo. Con el respaldo `adoors-antes-del-corte-<fecha>.dump` se restaura el estado previo: `pg_restore -d <base> --clean --no-owner <archivo>`. Después del DNS, si algo grave aparece, se devuelve el registro `A` a `185.158.133.1` (por eso el TTL de 300 s). **No apagar ni borrar Lovable hoy.**

### Pendiente fuera de este corte
- **Reporte Semanal (después del corte).** El corte corre con el código anterior a canal / último contacto / contactos. **Conservar el `export.json` del corte** (ya trae `canal_origen`, `ultimo_contacto` y `contactos_prospecto`). Cuando se suba esta función: `git push` → Railway aplica la migración `WeeklyReport` al arrancar → desde `backend/`:
  ```bash
  NODE_ENV=prod pnpm migrate:weekly migration-data/export.json            # ensayo: dice cuántos canales, últimos contactos y contactos trae
  NODE_ENV=prod pnpm migrate:weekly migration-data/export.json --apply    # se puede repetir: no duplica ni pisa lo capturado después
  ```
  Luego comparar una semana del Reporte Semanal contra el de Lovable (`reporte-semanal.md` §08).
- **Ligas de cotización ya mandadas por WhatsApp.** En Lovable eran URLs públicas de Supabase Storage (`documentos_cotizaciones`), no de `adoors.com.mx`. Dejan de abrir cuando se apague ese proyecto. Qué hacer con ellas se decide cuando se vea el formato real de una liga mandada.
