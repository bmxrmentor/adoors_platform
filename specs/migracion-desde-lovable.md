# Spec: Migración desde Lovable + Supabase

> **Estado:** `completo`  
> **Creado:** 2026-11-23  
> **Módulos:** todos (`backend/src/…`) + `backend/scripts/migrate-from-supabase.ts` + `backend/src/migration/`

---

## 01 · Contexto

La plataforma actual (Lovable) es React + TanStack Start + Supabase. Toda la lógica de backend vive en **Postgres**: tablas, 10 triggers, 5 RPCs y ~45 policies de RLS; más una sola server function (`personal.functions.ts`) que usa la service-role key para gestionar usuarios. No hay edge functions ni cron.

Esta migración lleva eso a NestJS + TypeORM + Vue, **sin perder datos** y corrigiendo los problemas de seguridad que encontramos.

- Código origen: `/Users/wbk/Projects/adoors` (sincronizado con Lovable: **no se modifica**).
- Esquema real verificado con consultas al Supabase de producción (2026-11-23).
- **Acceso:** no hay cuenta propia de Supabase ni se instala el proyecto de Lovable en local (la cuenta es del cliente). Todo sale desde **Lovable Cloud → Database → Run SQL** (mismo método que Natura, `natura_new/specs/migracion-de-datos.md`) y, para los archivos, desde la app publicada con sesión de Director.

```
Lovable Cloud (Run SQL) ──► export.json ───────► migrate-from-supabase.ts ──► Postgres nuevo ──► informe de cuadre
                          └► hashes.json (opcional) ┘
App publicada (sesión Director) ──► carpeta files/ ──► copia a S3 (según export.csv.files.json)
```

---

## 02 · Volumen real (producción, 2026-11-23)

| Dato | Filas |
|---|---|
| `auth.users` / `perfiles` | 9 |
| `usuario_roles` | 11 (2 usuarios con rol doble) |
| `clientes` | 177 (193 el 2026-11-29) |
| `ordenes` | 123 (138 el 2026-11-29) |
| `levantamientos` | 25 |
| `evidencias_instalacion` | 54 |
| `historial_actividad` | 517 |
| `catalogos` | 13 |
| `cotizaciones` | 3 |
| `abonos_reportados` | 1 |
| `costos_orden` | 0 (tabla deprecada) |

Archivos en Storage: `evidencias` 416 · `documentos_cotizaciones` 63 · `catalogos_digitales` 14 · `cotizaciones-clientes` 3 (496 en total).

Es una migración chica: **un solo script, de una sola corrida**, con ensayo previo en una base de pruebas.

---

## 03 · Mapa de tablas y campos

| Supabase | NestJS | Notas |
|---|---|---|
| `auth.users` + `perfiles` + `usuario_roles` | `users` | Se conserva el UUID. Un solo rol (ver §04). `passwordHash` = `encrypted_password` (bcrypt) |
| `clientes` | `clients` | `vendedor_asignado` → `sellerId` |
| `ordenes` | `orders` + `order_costs` | Costos fuera de `orders` (ver §05). `anticipo` → `downPayment` |
| `costos_orden` | — | Vacía; se descarta |
| `levantamientos` | `surveys` | Columnas en desuso se vuelcan con `equipmentOf()` / `measurementsOf()` (`surveys/utils/survey-equipment.ts`) |
| `evidencias_instalacion` | `installation_evidence` | `fotos_urls`/`fotos_antes` → `photoKeys`/`beforePhotoKeys`; `foto_evidencia_url` es redundante |
| `abonos_reportados` | `payment_reports` | |
| `catalogos` | `documents` | `categoria` → enum `DOCUMENT_CATEGORY` |
| `cotizaciones` | `client_quotes` | |
| `historial_actividad` | `activity_log` | `detalle` (jsonb) se copia tal cual |

### Enums

| Origen | Destino |
|---|---|
| `app_role` `director`/`admin`/`vendedor`/`instalador` | `ROLES` `DIRECTOR`/`ADMIN`/`SELLER`/`INSTALLER`; **`SUPERADMIN` no existe en Lovable**: se asigna con `--role admin@adoors.com=SUPERADMIN` al migrar |
| `estatus_orden` | `ORDER_STATUS` vía `fromLegacyStatus()`. `por_levantamiento` → `NEW_CONTACT`, `por_asignar` → `APPROVED` |
| `tipo_servicio` (texto libre) | `SERVICE_TYPE` vía `fromLegacyServiceType()` |
| `origen_prospecto` `Propio`/`Empresa` | `PROSPECT_ORIGIN` `OWN`/`COMPANY` |
| `motivo_rechazo` `precio`/`despues`/… | `REJECTION_REASON` `PRICE`/`LATER`/… |
| `metodo` `Efectivo`/`Transferencia`/`Tarjeta`/`Cheque`/`Otro` | `PAYMENT_METHOD` |
| `categoria` `Catálogos`/`Guías y manuales`/`Precios y fichas técnicas`/`Otros` | `DOCUMENT_CATEGORY` |

---

## 04 · Roles duplicados

`usuario_roles` tiene 11 filas para 9 usuarios: dos usuarios tienen dos roles. En Adoors hay **un rol por usuario**. El script se queda con el de mayor prioridad (`ROLE_PRIORITY`: DIRECTOR > ADMIN > SELLER > INSTALLER), igual que `rolPrincipal()` de la app anterior, e **imprime la lista de los afectados** para confirmarla con el cliente antes de la corrida real.

---

## 05 · Hallazgos de seguridad del sistema anterior

Verificados contra producción. Esta migración los corrige **por diseño**, no con parches:

| # | Hallazgo | Solución en Adoors |
|---|---|---|
| 1 | **Costos visibles para cualquier autenticado.** La `0024` restringió columnas, pero la `0026` volvió a dar `GRANT SELECT` completo. Verificado: `authenticated` tiene `SELECT` sobre `costo_materiales` y `utilidad_bruta` | Costos en tabla aparte `order_costs`, solo ADMIN/DIRECTOR; ningún DTO de vendedor/instalador los incluye |
| 2 | **El instalador puede cambiar cualquier columna** de sus órdenes (montos, anticipo, etapa). El trigger de protección solo aplica al vendedor | `forbiddenFields()`: el instalador solo cambia llegada y etapa (`ON_ROUTE`/`INSTALLED`) |
| 3 | Subida a `evidencias` sin validar que la carpeta sea una orden propia (`owner = auth.uid()` basta) | Se valida en el servidor que la orden sea suya **antes de firmar** el POST a S3 |
| 4 | El vendedor puede mover su orden a cualquier etapa | Se conserva (decisión §08) pero con la matriz de transiciones documentada y probada |
| 5 | Links públicos permanentes a cotizaciones (`documentos_cotizaciones` público) | Enlace con **token firmado y expiración** (`abonos-y-archivos.md`) |

---

## 06 · Pasos

1. Backend base con auth, entidades, reglas y migración inicial. ✅ *(2026-11-23)*
2. **Script de datos** ✅ *(2026-11-23: 6 pruebas unitarias + 9 e2e contra Postgres real; probado por línea de comandos en ensayo y `--apply`)*:
   - `backend/scripts/supabase-export.sql` — una sola consulta que devuelve **todo en una celda JSON** (incluye los hashes de `auth.users`).
   - `backend/scripts/migrate-from-supabase.ts` + `backend/src/migration/` (`legacy.ts` lector de JSON/CSV del SQL Editor, `mappers.ts` puros, `run.ts` orquestador).
> **Código (2026-11-29):** el script acepta el envoltorio `[{ "export": … }]` de "Copy JSON", `--hashes` (lista de `{ id, encrypted_password }`) y aplica el plan B: sin hash bcrypt válido el usuario se migra sin contraseña y sale en las advertencias para invitarlo desde Personal. `supabase-export.sql` ya no incluye contraseñas; `supabase-hashes.sql` las saca aparte. 7 pruebas unitarias en `src/migration/migration.spec.ts`; el e2e contra Postgres no se re-ejecutó.

3. **Exportar datos** desde Lovable Cloud → Database → **Run SQL** (solo lee; no cambia nada en Lovable):
   - Consulta 1: `backend/scripts/supabase-export.sql` **sin** `auth_users` → "Copy JSON" → `backend/migration-data/export.json`.
   - Consulta 2 (opcional, **hashes**): `backend/scripts/supabase-hashes.sql` (`id`, `email`, `encrypted_password`, `banned_until`, `deleted_at`) → `backend/migration-data/hashes.json`.
   - Consulta 3 (**lista de archivos**): `select bucket_id, name, metadata->>'size' from storage.objects` → `backend/migration-data/storage.json` (para comprobar que los 496 archivos del export existen).
   - Ninguno se pega en chats ni se commitea (`migration-data/` ignorado por git); se borran al terminar. Un hash es una credencial.
4. **Ensayo** en una base de pruebas vacía: `pnpm m:run` y luego `pnpm migrate:supabase migration-data/export.json [--hashes migration-data/hashes.json]`. Hace todo en una transacción y **revierte siempre** sin `--apply`; imprime conteos, roles dobles, utilidad contra `utilidad_bruta` y advertencias, y escribe `export.csv.report.json` y `export.csv.files.json`.
5. Revisar el reporte con el cliente (roles dobles, advertencias, archivos).
6. **Corrida real**: base de producción vacía, `pnpm m:run` y `pnpm migrate:supabase … --apply`. **No arrancar la app antes** (el arranque crearía al Director inicial y el script se niega a correr sobre una base con datos).
7. **Archivos (496)**. Sin llaves de servicio, los baja el Director desde la app publicada:
   - `documentos_cotizaciones` y `catalogos_digitales`: probablemente públicos → descarga directa por URL (a verificar con el primer archivo).
   - `evidencias` y `cotizaciones-clientes`: privados. Se descargan con **URLs firmadas generadas por la propia app** con la sesión del Director (`createSignedUrls`), con un script de consola que se ejecuta en el navegador **sin modificar el proyecto de Lovable**; guarda cada archivo en `backend/migration-data/files/<bucket>/<ruta>`.
   - Si la política de Storage no deja al Director leer todas las carpetas, se pide al cliente que exporte el bucket desde Lovable Cloud → Storage.
   - Después un script sube `files/` al **bucket nuevo de Adoors** (en la cuenta de AWS de BMX, ver `abonos-y-archivos.md` §09) con la tabla bucket → clave de `export.json.files.json`. *(Depende de `FileStorage`, spec `abonos-y-archivos.md`.)*
8. Módulos por spec (clientes y órdenes, levantamientos, finanzas, cobranza, abonos y archivos, dashboards, seguimiento, contactos y ubicación) y sus vistas. Puesta en producción y corte: `despliegue-y-corte.md`.
9. Periodo de espera: ambos sistemas en línea, la plataforma anterior en solo lectura.

### Qué hace el script con lo raro

| Caso | Qué pasa |
|---|---|
| Usuario con dos roles | Se queda el de mayor prioridad; sale en el reporte |
| Usuario sin rol, sin correo, borrado o con correo repetido | No se migra; advertencia |
| Usuario baneado (`banned_until` futuro) | Se migra como `DISABLED` |
| Contraseña | Con `hashes.json`: se copia el bcrypt tal cual y entran con la de siempre. Sin él, o con un hash que no empiece con `$2` (**plan B**): el Admin invita al usuario y define su contraseña con el flujo normal |
| `por_levantamiento` / `por_asignar` | Se normalizan a `NEW_CONTACT` / `APPROVED`; advertencia |
| Orden cuyo cliente no existe | No se migra (y sus hijos tampoco); advertencia |
| Vendedor o instalador que ya no existe | La orden queda sin asignar; advertencia |
| Fechas de etapa | Se conservan las reales; **no** se recalculan |
| `costos_registrados = true` | Fila en `order_costs`; la utilidad calculada debe coincidir con `utilidad_bruta` |
| Costos distintos de cero con `costos_registrados = false` | No se migran; advertencia |
| Levantamientos con columnas viejas | Se vuelcan a `equipmentTypes` / `measurements` |
| Fotos como URL o como ruta | Siempre se guardan como **clave** (sin dominio) |
| `/docs/guia-de-uso-adoors.pdf` y URLs ajenas | No se migran (la guía fija se queda en el front) |

Claves de destino: `evidencias` conserva su ruta (`levantamientos/…`, `evidencias/…`, `abonos/…`); `documentos_cotizaciones` → `order-quotes/…`; `catalogos_digitales` → `documents/…`; `cotizaciones-clientes` → `client-quotes/…`.

## 07 · Lo que NO debe hacer

- No tocar el repo `/Users/wbk/Projects/adoors` ni el proyecto de Lovable (se sincroniza con su historial).
- No copiar RLS ni funciones SQL tal cual: cada regla se vuelve código con pruebas.
- No migrar la tabla `costos_orden` ni las columnas `ancho_vano_m`, `alto_vano_m`, `tipo_piso`, `alimentacion_electrica`.
- No guardar URLs de Supabase: solo claves de archivo.

---

## 08 · Criterios de aceptación

- [x] El script verifica que lo insertado sea lo planeado y se niega a correr sobre una base con datos.
- [ ] Conteos de cada tabla iguales entre origen y destino (salvo `costos_orden` y lo que el reporte marque como omitido).
- [ ] Todos los usuarios activos entran (con su contraseña de siempre o con la inicial del plan B).
- [ ] **Prueba de compatibilidad de hash**: usuario de prueba creado en Lovable, exportado, importado en pruebas y que entra con su contraseña; luego se elimina.
- [ ] Cada orden conserva etapa, monto, anticipo, fechas y costos; el reporte dice `✓ La utilidad calculada coincide` con los datos reales.
- [ ] Los 496 archivos abren desde la plataforma nueva.
- [ ] Las 3 cotizaciones de cliente y las 63 de órdenes abren con enlace firmado.

---

## 09 · Preguntas abiertas

- [x] ¿Moneda? → *MXN (decidido 2026-11-23).*
- [x] ¿Enlace de cotización al cliente? → *Token firmado con expiración (decidido 2026-11-23).*
- [x] ¿Dónde vive el proyecto nuevo? → *`/Users/wbk/Projects/adoors_new`.*
- [x] ¿UI? → *Tailwind + shadcn-vue (no Naive UI), lo más parecido a la interfaz actual.*
- [x] ¿Acceso a los datos? → *Solo Lovable Cloud (Run SQL) y la app publicada; no hay cuenta de Supabase ni se instala el proyecto (2026-11-29).*
- [ ] ¿Run SQL de Lovable Cloud deja leer `auth.users` (hashes)? → *Se prueba con `select count(*) from auth.users`; si no, plan B.*
- [ ] ¿Puede el Director leer todas las carpetas del bucket `evidencias` con su sesión? → *Se prueba con una orden ajena; si no, exportar el bucket desde Lovable Cloud → Storage.*
- [x] ¿La tabla `contactos_prospecto` (existe en Lovable, no estaba en el inventario)? → *Vacía el 2026-11-29 (0 filas): no se migra. Volver a contarla el día del corte.*
- [x] ¿Quiénes son los 2 usuarios con rol doble y cuál conservar? → *`admin@adoors.com` pasa a SUPERADMIN y Jorge queda DIRECTOR (decidido 2026-11-29).*
- [x] ¿Cuántos días dura el enlace de cotización? → *30 días, renovable por Administración (decidido 2026-11-29).*
- [x] ¿Se limita lo que el vendedor puede mover entre etapas (hallazgo 4)? → *Sí: hasta `QUOTE_SENT` y `REJECTED`; de `APPROVED` en adelante solo Administración (implementado el 2026-11-29).*

---

## 10 · Corte (cutover)

Antes de la corrida real: correo (Resend) configurado (sin él no hay "olvidé mi contraseña"), respaldo de la base nueva con restauración de prueba, ensayo aprobado por el cliente y la plataforma anterior en solo lectura durante el periodo de espera. Una vez aplicado, la base de Lovable no se vuelve a exportar (no hay sincronización continua).

---

## 11 · Resultado del ensayo (2026-11-29, base temporal, sin guardar)

Datos de Lovable Live: 9 usuarios (9 con hash bcrypt, ninguno en plan B), 193 clientes, 138 órdenes, 45 con costos, 29 levantamientos, 63 evidencias, 1 abono, 13 documentos, 3 cotizaciones de cliente, 563 filas de historial. **Conteos origen = migrados, 0 advertencias y la utilidad calculada coincide con `utilidad_bruta`.**

- **Roles dobles:** `admin@adoors.com` y `jorgeaacostaf@gmail.com` tienen ADMIN + DIRECTOR. **Decidido (2026-11-29):** `admin@adoors.com` → **SUPERADMIN** (`--role admin@adoors.com=SUPERADMIN`), Jorge → **DIRECTOR** (prioridad natural), Jessica → **ADMIN**.
- **Archivos:** Storage tiene 568 (252 MB; evidencias 482, documentos_cotizaciones 69, catalogos_digitales 14, cotizaciones-clientes 3). La base referencia **437** y los 437 existen. Los 131 restantes no los referencia ningún registro (huérfanos de registros reemplazados o borrados): se descargan como respaldo pero **no se suben** al bucket nuevo. El "496" de antes era del conteo del 2026-11-23.
- El e2e contra Postgres no se re-ejecutó con el cambio de `--hashes`.

---

## 12 · Resultado de la corrida real (2026-11-30, producción en Railway)

Aplicada con `NODE_ENV=prod pnpm migrate:supabase migration-data/export.json --hashes migration-data/hashes.json --apply`. Conteos origen = migrados (9 usuarios, 193 clientes, 138 órdenes, 45 costos, 29 levantamientos, 63 evidencias, 1 abono, 13 documentos, 3 cotizaciones, 563 historial), 0 advertencias. Los 437 archivos referenciados están en el bucket de producción con el tamaño correcto (`pnpm upload:files`).

- **Superadmin de arranque:** al desplegar con `SUPERADMIN_*` en las variables de Railway la app creó `superadmin@adoors.local`. Se borró y se quitaron esas variables. **Para próximas corridas: migrar los datos antes del primer despliegue y no definir `SUPERADMIN_*` en producción.**
- **Fotos HEIC:** 48 evidencias migradas venían en `.heic` (no se ven fuera de Safari). Se convirtieron a JPG (`sips`, lado mayor 1600, calidad 82) y `scripts/heic-to-jpg-keys.ts` subió los JPG y cambió las claves en `installation_evidence`. Los `.heic` originales siguen en S3 (se pueden borrar). Las fotos nuevas ya se comprimen a WebP en el navegador.

- **Roles corregidos (2026-11-30):** `admin@adoors.com` pasó a SUPERADMIN después de la corrida, como se decidió en §11.
