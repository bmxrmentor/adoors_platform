# Spec: Detalles pendientes para igualar al sistema anterior

> **Estado:** `completo` (2026-12-03) salvo §6 (después del corte) y §7 (espera una liga de ejemplo)
> **Creado:** 2026-12-03
> **Origen:** revisión de Sebastián (2026-11-30) y lectura del código de Lovable descargado el 2026-12-03. Son cambios chicos; los grandes tienen su propio spec (`reporte-semanal.md`, `dashboard-financiero.md`).

Cada punto es independiente y se puede entregar por separado.

---

## 1 · Alerta "Requiere seguimiento" en Cotización enviada

- **Lovable** (`admin.tsx`, `AlertaSeguimiento`): en el Pipeline General, una tarjeta en *Cotización enviada* con **3 días o más** muestra "⚠️ Requiere seguimiento · hace N días". Cuenta desde `actualizado_en` (cambia con cualquier edición).
- **Aquí:** el servidor agrega a la orden `followUpDays` (número o `null`) para quien la ve en el pipeline; cuenta desde lo más reciente entre la entrada a la etapa (`stageChangedAt`) y el último "Registré contacto" (`lastContactAt`, desde el Reporte Semanal). El front solo pinta la etiqueta.
- Regla pura en `orders/utils/card-alerts.ts` (`QUOTE_FOLLOW_UP_DAYS = 3`), con pruebas. No se duplica con "Detenida": *Cotización enviada* no tiene límite en `STAGE_LIMIT_DAYS` (igual que Lovable).

## 2 · Alerta "Confirmar Pago" en la tarjeta

- **Lovable** (`alertas-tarjeta.ts`): en *Instalado* o *Por cobrar*, si el monto cotizado es mayor a 0 y lo cobrado (anticipo) no lo cubre, la tarjeta muestra "⚠️ Confirmar Pago".
- **Aquí:** el servidor manda `needsPaymentConfirmation: boolean` solo a Administración/Dirección (el vendedor ya ve su saldo). Comparación en centavos. Pruebas de los bordes (monto 0, anticipo igual, etapas fuera).

## 3 · Confirmar antes de cerrar un formulario con cambios

- **Lovable** (`cierre-seguro.ts`): los formularios en ventana detectan si se escribió algo y, al cerrar, preguntan antes de descartar.
- **Aquí:** `ResponsiveModal` recibe `guard` y detecta solo si se escribió algo (`input`/`change` dentro de la ventana); con cambios, la X, `Esc` y "Cancelar" (`#footer="{ close }"`) piden `confirmar({ title: '¿Descartar los cambios?', … })`. Se activa en los formularios: nuevo prospecto, levantamiento, reportar abono, rechazar, revisar abono, terminar instalación, nueva persona, cambiar contraseña, documentos, clientes, seguimiento y editar orden. La confirmación (`AlertDialog`, `z-60`) siempre queda encima del modal que la abre. (El clic afuera ya no cierra, 2026-12-01.)

## 4 · Personal en tabla (escritorio)

- **Lovable:** tabla con nombre, correo, teléfono, rol y acciones (editar, eliminar).
- **Aquí:** en `≥ 1024 px`, tabla con las mismas columnas más estado y último acceso, y las acciones actuales (Editar, Reenviar invitación, Desactivar, Eliminar, Restaurar) como íconos con nombre accesible para que quepan en una fila. Entre 1024 y 1440 px el correo va debajo del nombre; desde 1440 px tiene su columna. En celular siguen las tarjetas (mobile-first).

## 5 · Cambiar mi contraseña

- `POST /api/auth/change-password` (`{ currentPassword, newPassword }`): exige la actual, aplica la regla de contraseña, cierra las **demás** sesiones (`sessionVersion`) y deja viva la actual (cookie nueva). Límite de intentos como el login.
- En el menú, junto al nombre: "Cambiar contraseña". Resuelve el pendiente de `auth-y-personal.md` §09 (ya se podría obligar a cambiar la contraseña inicial en un paso posterior).

## 5b · Foto de portada en las tarjetas del Pipeline General

- **Lovable** (`portada-orden.tsx`): cada tarjeta del Pipeline General muestra, estilo Trello, la primera foto del levantamiento (si no hay, la de la evidencia); al tocarla se abre grande sin abrir el detalle.
- **Aquí:** `GET /api/orders/board` agrega `coverKey` **solo para Administración/Dirección** (regla pura `orders/utils/cover-photo.ts`: levantamiento más viejo con fotos → evidencia después → antes). La tarjeta la pinta con `SignedImage` y abre `PhotoLightbox`. `SignedImage` pide la URL firmada solo cuando la miniatura está por verse (un tablero con ~80 portadas ya no firma todas al abrir).

## 6 · Al terminar el corte (operativo, sin código)

- **Seguimiento 6 meses:** definir el **corte inicial** (`followUpSince` = fecha del corte menos 6 meses) desde la propia vista, para que no aparezca toda la historia de Lovable como pendiente (`seguimiento-mantenimientos.md` §09).
- **Guía de uso:** subir `docs/guia-de-uso-adoors.pdf` en Documentos → Guías.
- **Vendedor de prueba:** crearlo desde Usuarios / Personal para revisar permisos.

## 7 · Pendiente de información

- **Ligas de cotización mandadas por WhatsApp** (URLs públicas de Supabase Storage). Se decide con una liga real de ejemplo.

---

## Lo que NO debe hacer

- Ninguna de estas alertas se calcula en el front con montos o fechas: llegan del servidor.
- No mostrar "Confirmar Pago" ni montos al instalador.

## Criterios de aceptación

- [x] 1 · Etiqueta a los 3 días en *Cotización enviada*, con prueba de borde (2 días no, 3 sí) y que no aparezca en otras etapas.
- [x] 2 · "Confirmar Pago" con pruebas de borde y solo para Administración/Dirección.
- [x] 3 · Cerrar con cambios pide confirmación; sin cambios cierra directo.
- [x] 4 · Tabla en escritorio y tarjetas en celular, con sus 4 estados.
- [x] 5b · Portada: prueba de la regla y e2e (solo el tablero de Administración la trae; el vendedor y el detalle no).
- [x] 5 · e2e de cambio de contraseña: actual incorrecta → 400; débil → 400; las otras sesiones mueren y la actual sigue.
- [ ] 6 · Hecho después del corte.

## Preguntas abiertas

- [x] ¿Desde cuándo cuenta "Requiere seguimiento"? → *Desde el último contacto (más fiel que `actualizado_en`, que cambia con cualquier edición).*
- [x] ¿El vendedor también ve "Requiere seguimiento" en su Pipeline Personal? → *Sí, en sus propias órdenes (`followUpDays` va en la vista compartida; "Confirmar Pago" solo a Administración/Dirección).*
