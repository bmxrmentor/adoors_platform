# Spec: Auth y personal

> **Estado:** `en-progreso` — backend completo (2026-11-23) y **ajustado el 2026-11-29** a 5 roles (`SUPERADMIN`) y *soft delete*. Falta la vista de personal en el front.  
> **Creado:** 2026-11-23  
> **Módulos NestJS:** `backend/src/auth/`, `backend/src/users/`

---

## 01 · Contexto

- `POST /api/auth/login` · `POST /api/auth/forgot` · `POST /api/auth/reset` · `GET /api/auth/me` · `POST /api/auth/logout` · `POST /api/auth/logout-all`
- `GET /api/users` · `POST /api/users` · `PATCH /api/users/:id` · `POST /api/users/:id/resend-invite` · `PATCH /api/users/me`
- Archivos: `auth/{guards,services,controllers,dto}`, `users/{entities,services,controllers,utils/role-rules.ts}`, `mail/templates.ts`
- *(frontend)* `views/auth/{Login,ForgotPassword,ResetPassword}.vue`, `views/admin/Staff.vue`, `stores/session.ts`

---

## 02 · Qué hace

Login por correo y contraseña con cookie `httpOnly`; recuperación por correo; alta de personal **solo por invitación** (no hay registro abierto); un rol por usuario; cada rol gestiona a los de abajo (ver §04). Los usuarios **no se borran**: se marcan como eliminados.

---

## 03 · Reglas

- Login con bloqueo progresivo: 5 fallos → 15 min → 1 h → 24 h (`423`). Mismo mensaje y mismo tiempo si el correo no existe.
- Contraseña: 8 a 72 caracteres, con letra y número. `bcrypt` costo 12.
- Invitación y reset: token de un solo uso en el fragmento `#` del link (no llega a logs). Invitación 72 h, reset 1 h. Usarlo cierra todas las sesiones y quita el bloqueo.
- Cambiar rol o desactivar a alguien sube su `sessionVersion`: su sesión deja de servir **al momento**.
- Reglas de rol (`role-rules.ts`, con pruebas): cada rol solo crea y toca a los que **gestiona** (tabla de §04); nadie cambia su propio rol ni se desactiva ni se elimina a sí mismo; el SUPERADMIN solo lo toca otro SUPERADMIN.
- **Soft delete** (decidido 2026-11-29): `DELETE /api/users/:id` **no borra la fila**: pone `deletedAt = ahora`, `status = DISABLED`, cierra sus sesiones y deja sin instalador sus órdenes pendientes. Sus órdenes, clientes, evidencias e historial **conservan** el nombre del autor. Un eliminado no entra, no aparece en la lista ni en los selectores de vendedor/instalador; `GET /api/users?deleted=true` los lista y `POST /api/users/:id/restore` los restaura (queda `DISABLED` hasta reactivarlo). Su correo sigue reservado.
- Las contraseñas de la plataforma anterior (bcrypt de Supabase) se migran tal cual.

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| Rol | Gestiona (crea, edita, desactiva, elimina, restaura) |
|---|---|
| `SUPERADMIN` | **Todos**, incluidos Directores, Admins y otros Superadmin |
| `DIRECTOR` | Directores, Admins, vendedores e instaladores; **no** al Superadmin |
| `ADMIN` | Admins, vendedores e instaladores; **no** a Directores ni Superadmin |
| `SELLER` / `INSTALLER` | Solo su propio perfil (`PATCH /users/me`) |

SUPERADMIN, DIRECTOR y ADMIN **también venden**: pueden ser vendedor de órdenes y clientes y tienen su panel de ventas personal (ver `dashboards-y-metricas.md`).

---

## 05 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `Login.vue` | — (formulario inmediato) | — | mensaje bajo el campo (`401`) o aviso de bloqueo (`423`) | redirige al inicio de su rol |
| `Staff.vue` | skeleton de 5 filas | "Aún no hay personal" + "Invitar" | `ErrorState` con reintentar | tabla/tarjetas; invitado pendiente con badge "Invitación pendiente" |

---

## 06 · Casos edge

- Correo con mayúsculas o espacios → se normaliza.
- Cookie vencida o `sessionVersion` distinta → `401` y se borra la cookie.
- Usuario desactivado con sesión abierta → `401` en su siguiente petición.
- Dos admins invitan al mismo correo a la vez → el segundo recibe `409`.

---

## 07 · Lo que NO debe hacer

- No devolver el token en el body ni guardarlo en `localStorage`.
- No permitir registro abierto.
- No dejar que un ADMIN suba su propio rol.

---

## 08 · Criterios de aceptación

- [x] Cookie `httpOnly`, `SameSite=Strict`, `Path=/api`; el body no trae el token.
- [x] Sin cookie → 401; sin `X-Requested-With` → 403.
- [x] Bloqueo a los 5 intentos (423).
- [x] Reset de un solo uso que cierra las demás sesiones.
- [x] ADMIN no crea ni toca directores; nadie se desactiva a sí mismo.
- [x] Desactivar a alguien invalida su sesión al momento.
- [ ] Vista de personal con sus 4 estados.

---

## 09 · Preguntas abiertas

- [x] ¿Un rol o varios por usuario? → *Uno (la plataforma anterior tenía filas duplicadas por error).*
- [x] ¿Registro abierto? → *No; solo invitación.*
- [x] ¿Eliminar usuarios de verdad? → *No: *soft delete* con bandera `deletedAt` (decidido 2026-11-29). La plataforma anterior borraba y ponía en `NULL` las referencias.*
- [x] ¿Qué roles hay? → *Cinco: SUPERADMIN (`admin@adoors.com`), DIRECTOR (Jorge), ADMIN (Jessica), SELLER, INSTALLER (decidido 2026-11-29).*
