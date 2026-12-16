# Spec: Conector de Claude (MCP) de solo lectura

> **Estado:** `en-progreso` (falta revisión de Alonso, `pnpm test`/`pnpm build` y prueba en producción)
> **Creado:** 2026-12-16
> **Módulo NestJS:** `backend/src/mcp/`

---

## 01 · Contexto

Jorge Acosta (dueño, Dirección) y Sebas (Superadmin) quieren preguntarle a Claude (Claude Duet / claude.ai, "conector personalizado") por las ventas, órdenes, cobranza y utilidad de Adoors, igual que ya hacen con Claridad.

- **Rutas:**
  - `GET /.well-known/oauth-protected-resource` y `GET /.well-known/oauth-authorization-server` (raíz del dominio, fuera de `/api`)
  - `POST /api/oauth/register` · `GET|POST /api/oauth/authorize` · `POST /api/oauth/token`
  - `POST /api/mcp` (JSON-RPC, transporte Streamable HTTP sin estado; GET/DELETE → 405)
- **Archivos:** `backend/src/mcp/**`, `app.module.ts` (importa `McpModule`, excluye `/.well-known` de la SPA), `app.setup.ts` (monta `/.well-known`), `auth/auth.module.ts` (exporta `AuthService`), `config/env.validation.ts`, `.env.example`.
- **Base de datos: sin cambios.** Ni tablas ni columnas ni migraciones.

---

## 02 · Qué hace

Un servidor MCP de **solo lectura** con 11 consultas. Cada una reutiliza el mismo servicio de la pantalla equivalente del panel (mismos números). Se entra con el **login del panel** vía OAuth 2.1, y solo los correos de `MCP_ALLOWED_EMAILS` con rol Superadmin o Dirección.

---

## 03 · Consultas (tools)

| Tool | Reutiliza | Contacto de clientes |
|---|---|---|
| `resumen_ventas` (desde, hasta) | `DashboardsService.overview` (Resumen Gerencial) | no |
| `pipeline_actual` | `OrdersService.board` + `stalled` | no |
| `buscar_ordenes` (texto, etapa, vendedor, limite ≤ 50) | `OrdersService.list` | no |
| `detalle_orden` (folio) | `OrdersService.get/contacts`, `FinanceService.getCosts`, `ActivityService.forOrder`, abonos y levantamiento por SQL | **sí** (es la ficha) |
| `desempeno_vendedores` | `DashboardsService.sellers` | no |
| `reporte_semanal` (semana, vendedor) | `DashboardsService.weekly` | no |
| `cobranza` (etapa, texto) | `CollectionsService.collections` + abonos PENDING | no |
| `utilidad` (desde, hasta) | `FinanceService.director` | no |
| `instalaciones` (dias ≤ 60) | agenda por SQL + `DashboardsService.installers` | no |
| `buscar_cliente` (texto) | `ClientsService.list`; si hay **uno** solo, su ficha + órdenes | solo con un resultado |
| `seguimiento_mantenimiento` (vista) | `MaintenanceService.list` | no |

Reglas de salida (`mcp/redact.ts`): en listas y resúmenes se quitan `phone` y `email` (de clientes y del equipo). **Nunca** salen claves de archivos (`quotePdfKey`, `coverKey`, `photoKeys`, `receiptKey`, ...): el conector no entrega fotos ni PDFs. Todas las tools llevan `readOnlyHint: true`.

---

## 04 · Seguridad

1. **Solo lectura en dos capas.** Conexión propia (`mcp/readonly.ts`) con:
   - usuario de Postgres `MCP_DB_USER` que solo tiene `SELECT` (recomendado, ver 06);
   - siempre `default_transaction_read_only=on` y `statement_timeout=15s` en la sesión. Aunque hubiera un bug, Postgres rechaza cualquier escritura.
2. **OAuth 2.1 sin estado** (`mcp/oauth/`): registro dinámico (el `client_id` es un JWT con sus `redirect_uri`), PKCE S256 obligatorio, código de 5 min, access token de 1 h, refresh de 30 días. Firmados con una llave derivada de `JWT_SECRET` y con `typ`, así que un token del conector no sirve como cookie del panel ni al revés.
3. **Solo callbacks de Claude** (`https://claude.ai`, `https://claude.com`): el login no puede usarse para mandar códigos a otro sitio.
4. **Login = el del panel** (`AuthService.login`): bcrypt y el mismo bloqueo progresivo por intentos fallidos. Throttle de auth en `/oauth/*`. Página con CSP propia (nonce).
5. **En cada consulta** se vuelve a revisar al usuario: activo, en `MCP_ALLOWED_EMAILS`, Superadmin/Dirección y `sessionVersion` igual al del token.
6. **Registro:** cada consulta escribe en los logs de Railway `correo → tool {args} (ok|input|error, ms)`. Los logins aceptados y rechazados también. No se escribe nada en la base.

### Revocar el acceso de una persona (sin afectar a la otra)

- Quitar su correo de `MCP_ALLOWED_EMAILS` y redeploy: deja de funcionar en la siguiente consulta, y no puede volver a entrar.
- O, sin redeploy, en el panel: desactivar al usuario, o que la persona use "Cerrar sesión en todos lados" (sube `sessionVersion`).

---

## 05 · Pruebas

`backend/src/mcp/mcp.spec.ts` (unitarias, `pnpm test`): lista de correos, quién puede entrar, callbacks permitidos, PKCE, tokens que no se cruzan entre tipos ni llaves, metadatos, que las listas no lleven teléfonos/correos/archivos y la ficha sí lleve teléfono, las 11 tools de solo lectura con esquema cerrado, que ninguna tool llame a un método que escribe, y el protocolo (initialize, notificaciones, tools/list, tools/call, errores).

---

## 06 · Publicación (Alonso, servidor BMX / Railway)

1. **Usuario de solo lectura en el Postgres de Railway** (Railway → Postgres → Data → Query, o `psql`), con una contraseña larga que generes tú:
   ```sql
   CREATE ROLE adoors_mcp_ro LOGIN PASSWORD '<contraseña-larga>';
   GRANT CONNECT ON DATABASE railway TO adoors_mcp_ro;   -- o el nombre real de la base (DB_NAME)
   GRANT USAGE ON SCHEMA public TO adoors_mcp_ro;
   GRANT SELECT ON ALL TABLES IN SCHEMA public TO adoors_mcp_ro;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO adoors_mcp_ro;  -- tablas futuras
   REVOKE SELECT ON password_tokens FROM adoors_mcp_ro;  -- el conector no las usa
   ALTER ROLE adoors_mcp_ro SET default_transaction_read_only = on;
   ```
   Si `ALTER DEFAULT PRIVILEGES` falla por el dueño de las tablas, córrelo como el usuario dueño (`DB_USER`).
2. **Variables del servicio de la app** en Railway:
   - `MCP_ALLOWED_EMAILS=srab17.6@gmail.com,jorgeaacostaf@gmail.com` (deben ser **los correos con los que Sebas y Jorge entran al panel**; si no, cambiar el correo del usuario en Usuarios/Personal o esta lista)
   - `MCP_DB_USER=adoors_mcp_ro`
   - `MCP_DB_PASSWORD=<contraseña-larga>`
3. Merge a `main` y deploy. Revisar en los logs que no haya errores al arrancar.
4. Comprobar: `curl https://adoors.com.mx/.well-known/oauth-protected-resource` → JSON con `"resource":"https://adoors.com.mx/api/mcp"`; `curl -X POST https://adoors.com.mx/api/mcp` → 401 con `WWW-Authenticate`.
5. Cloudflare: si alguna regla (WAF/Bot Fight) bloquea `POST /api/mcp` o `/api/oauth/*` desde los servidores de Anthropic, agregar excepción para esas rutas.

**Dirección del conector:** `https://adoors.com.mx/api/mcp`
En Claude: Configuración → Conectores → Agregar conector personalizado → nombre "Adoors" y esa URL → Conectar → sale la pantalla "Conectar Claude" de Adoors → correo y contraseña del panel.

---

## 07 · Pendiente / fuera de alcance

- Escritura de cualquier tipo (no se hará en este conector).
- Fotos y PDFs.
- MERIK y Natura (plataformas aparte).
