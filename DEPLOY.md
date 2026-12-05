# Despliegue de Adoors (Railway)

Un solo servicio (el `Dockerfile` de la raíz construye la SPA en `backend/client` y Nest sirve la API en `/api` y la SPA en `/`) más un Postgres 16 de Railway. [`railway.json`](railway.json) fija el builder, el healthcheck (`/api/health`) y el reinicio automático. La imagen se probó localmente con estas mismas variables (ver `specs/despliegue-y-corte.md`, notas de implementación).

> **Orden importante:** la base de producción debe recibir los datos de Lovable **antes** de que la app arranque por primera vez (el arranque crea al Superadmin y el script de migración se niega a correr sobre una base con datos). Por eso el servicio de la app se crea **después** del paso 3.

## 1. Proyecto y base

1. Railway → **New Project → Empty Project**; agrega **New → Database → PostgreSQL**. Todavía **no** conectes el repo.
2. Postgres → **Backups**: activa copias diarias.

## 2. Esquema vacío

Desde tu máquina, con la URL **pública** de la base (Postgres → Connect → *Public Network*):

```bash
cd backend
DB_HOST=<host> DB_PORT=<puerto> DB_USER=<user> DB_PASSWORD=<password> DB_NAME=railway DB_SSL=true NODE_ENV=local pnpm m:run
```

Haz un respaldo manual de la base vacía: `pg_dump "<URL pública>" -Fc -f adoors-vacia-$(date +%F).dump`.

## 3. Cargar los datos de Lovable (en el corte)

Pasos del plan de corte en `specs/despliegue-y-corte.md` §04 y `specs/migracion-desde-lovable.md` §06. Resumen:

```bash
# ensayo (no escribe) y revisión del reporte
pnpm migrate:supabase ../migration-data/export.json --hashes ../migration-data/hashes.json
# carga real
pnpm migrate:supabase ../migration-data/export.json --hashes ../migration-data/hashes.json --apply
pnpm upload:files   # archivos nuevos a S3 (reanudable)
```

con las mismas variables `DB_*` del paso 2. Los archivos de `migration-data/` **no** van al repositorio ni al hosting.

## 4. Servicio de la app

Railway → **New → GitHub Repo** (rama `main`; detecta `railway.json`). Variables del servicio:

| Variable | Valor |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | referencias al plugin: `${{Postgres.PGHOST}}`, `${{Postgres.PGPORT}}`, `${{Postgres.PGUSER}}`, `${{Postgres.PGPASSWORD}}`, `${{Postgres.PGDATABASE}}` (red privada: `DB_SSL=false`) |
| `APP_URL` | `https://adoors.com.mx` (con `https://`: en producción la app **no arranca** con `http://`) |
| `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `COOKIE_SECURE` | `true` (con `false` no arranca) |
| `TRUST_PROXY` | `true` |
| `THROTTLE_LIMIT`, `AUTH_THROTTLE_LIMIT` | `120`, `10` |
| `MAIL_DRIVER` / `MAIL_FROM` / `RESEND_API_KEY` | `resend` / `Adoors <no-responder@adoors.com.mx>` / llave de Resend |
| `FILE_DRIVER` | `s3` |
| `AWS_REGION` / `AWS_S3_BUCKET` | `us-east-2` / `adoors-files-prod-205359537713-us-east-2-an` |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | del usuario IAM `adoors-app` (solo en Railway, nunca en el repo ni en un chat) |
| `SUPERADMIN_FULL_NAME`, `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` | solo si la base quedó sin Superadmin; si el correo ya existe por la migración, no se crea otro. Quítalas tras el primer arranque |

No definas `PORT` (Railway lo pone) ni `NODE_ENV` (el `Dockerfile` usa `prod`: sin `/docs`). No uses `DB_SYNC=true`.

## 5. Dominio y HTTPS

Servicio → **Settings → Networking**: primero la URL `*.up.railway.app`; luego `nuevo.adoors.com.mx` (CNAME en GoDaddy hacia el destino que indique Railway) para probar con el dominio real sin tocar `adoors.com.mx`. Actualiza `APP_URL` al dominio con el que se vaya a probar.

Al corte (un día antes baja el TTL a 300 s): la raíz y `www` pasan de `185.158.133.1` (Lovable) a Railway; Lovable se conserva en `anterior.adoors.com.mx` o su URL `*.lovable.app`. **No toques los `MX` ni los `TXT` de Hostinger.**

## 6. Correo (Resend)

Dominio en Resend: `adoors.com.mx` (región EE. UU.). Registros en GoDaddy: TXT `resend._domainkey` (DKIM) y CNAME `send` → `send.forge.rmta.net` y `rsend` → `rsend.forge.rmta.net`. No tocan los `MX` ni el SPF de Hostinger. Prueba una **invitación** y un **olvidé mi contraseña** a un correo real.

## 7. CORS del bucket

`backend/scripts/aws/cors.json` ya incluye `adoors.com.mx`, `www` y `nuevo`. Aplícalo (quien administre la cuenta de AWS):

```bash
aws s3api put-bucket-cors --bucket adoors-files-prod-205359537713-us-east-2-an --cors-configuration file://backend/scripts/aws/cors.json
```

## 8. Comprobación al arrancar

```bash
curl https://adoors.com.mx/api/health   # {"status":"ok","db":"up"}
```

La cookie `adoors_session` debe salir con `HttpOnly; Secure; SameSite=Strict`, y un `POST` sin `X-Requested-With: adoors` responde `403`.

## 9. Respaldos

- Diario automático de Railway **y** manual antes de la corrida real: `pg_dump "<URL pública>" -Fc -f adoors-$(date +%F).dump`.
- **Restauración de prueba** (haz una antes del corte): `createdb adoors_restore && pg_restore -d adoors_restore --no-owner adoors-<fecha>.dump`, y compara conteos (`users`, `orders`, `migrations`).

## 10. Lista de salida

- [ ] Datos migrados y reporte de cuadre sin diferencias sin explicar
- [ ] Variables completas; `/api/health` en 200
- [ ] Dominio con HTTPS y `APP_URL` correcto
- [ ] Invitación y "olvidé mi contraseña" llegan por Resend
- [ ] Foto subida desde el dominio a S3 (CORS aplicado)
- [ ] Respaldo automático activo y restauración de prueba hecha
- [ ] Cada usuario entra con su contraseña; vendedor solo ve lo suyo; instalador solo su agenda
- [ ] `pnpm audit --prod` limpio en `backend/` y `frontend/`
