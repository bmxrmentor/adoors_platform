# Spec: Frontend y sistema de diseño

> **Estado:** `en-progreso` — migrado a **shadcn-vue + Reka UI + lucide + vue-sonner** (2026-11-29): componentes `ui/`, layouts, login, personal, tablero y clientes. Faltan las vistas de los demás módulos.  
> **Creado:** 2026-11-23  
> **Proyecto:** `frontend/`

---

## 01 · Contexto

- **Stack:** Vue 3.5 + Vite, `<script setup>` con TypeScript, Pinia, vue-router, **Tailwind CSS 4 + shadcn-vue** (sobre **Reka UI**, el equivalente en Vue de Radix), `@lucide/vue` (íconos, como en Lovable), `vue-sonner` (toasts, equivalente de `sonner`), `class-variance-authority`, `clsx`, `tailwind-merge`, `@vueuse/core`, axios, `@fontsource-variable/archivo`, `@fontsource/barlow`, `@fontsource/barlow-condensed`. Gráficas y calendario con los equivalentes Vue de `recharts` y `react-day-picker` cuando la vista lo pida.
- **Diferencia con BMX:** BMX usa Naive UI. Aquí se usa **shadcn-vue + Reka UI** (decidido 2026-11-29, mismo enfoque que `natura_new`) porque la plataforma anterior está hecha con shadcn/ui (`new-york`) sobre Radix y el objetivo es que se vea lo más parecido posible. Los componentes de shadcn-vue se **copian al repo** (`components/ui/`) y se agregan los propios (`ConfirmDialog`/`useConfirm`, `StatusBadge`, `EmptyState`, `ErrorState`, `PageHeader`, `StatTile`…). Los componentes `App*` hechos a mano y `@vicons/tabler` se reemplazan por los de shadcn-vue y `lucide`; los tokens oklch y la marca no cambian.
- **Estructura** (la misma que BMX):

```
frontend/src/
  design/        tokens.ts (única fuente de verdad) · theme.ts (escribe las variables CSS) · global.css (@theme de Tailwind)
  components/
    ui/          AppButton · AppIconButton · AppInput · AppSelect · AppTextarea · AppCheckbox · AppField · AppCard
                 AppModal · ConfirmDialog · StatusBadge · EmptyState · ErrorState · SkeletonBlock · PageHeader · StatTile
    …            un folder por dominio (orders, board, finance, survey, evidence)
  composables/   useAsync · useBreakpoint · useOnline · useNotify · useConfirm
  layouts/       AuthLayout · PortalLayout (sidebar en escritorio, drawer en móvil)
  views/         auth · director · admin · seller · installer
  api/           un archivo por recurso (auth.ts, users.ts, orders.ts…) — igual que BMX
  stores/        session.ts · ui.ts
  router/        index.ts con guards por rol
  utils/         format.ts (MXN, fechas) · phone.ts · …
```

- El build sale a `../backend/client`; `pnpm dev` con proxy `/api` → `:3000` (mismo origen → la cookie funciona igual que en producción).
- **CSP:** Tailwind compila a CSS estático; hay que verificar que Reka UI (posicionamiento de popovers) no exija `'unsafe-inline'` en `style-src` y, si lo exige, documentarlo.

---

## 02 · Dirección visual: la marca Adoors

Sigue el **Manual de Identidad** que ya usa la plataforma actual. No se rediseña: se conserva.

- **Claro por defecto** (fondo hueso), sin modo oscuro en esta fase.
- **Azul Adoors `#2D438F`** para la acción principal y el logo; **Noche `#0A1A5C`** y **Marino `#13287E`** para fondos oscuros (sidebar, encabezados); **Rey `#2F55E0`** como luz en degradados y foco; **Arena `#C9A679`** como acento y datos clave; **Hueso `#F2EFE9`** en fondos claros.
- Tipografía: **Archivo** para títulos (ExtraBold, interlineado cerrado), **Barlow** para texto, **Barlow Condensed** (`font-numero`) para cifras y contadores.
- Elementos de marca: **retícula** (`fondo-reticula`) casi transparente sobre superficies oscuras y **raya arena** (`raya-arena`) bajo los títulos de sección.
- Logo blanco recortado en encabezados oscuros (≥ 120 px de ancho donde quepa); azul sobre fondo claro.
- Imágenes estáticas en **WebP**; las fotos que sube el usuario se comprimen a WebP en el navegador antes de subirse.

---

## 03 · Tokens (`design/tokens.ts`)

Los valores viven en `design/tokens.ts` como **oklch** (los mismos de la plataforma anterior); el hex es el equivalente sRGB calculado con `toHex()`:

| Token | oklch | Hex | Uso |
|---|---|---|---|
| `background` | `0.974 0.006 84.6` | `#F8F6F2` | Fondo de la app (hueso claro) |
| `foreground` | `0.22 0.06 266` | `#0D1936` | Texto principal |
| `card` / `popover` | `1 0 0` | `#FFFFFF` | Tarjetas, modales, menús |
| `primary` | `0.410 0.129 268.1` | `#2D438F` | **Azul Adoors**: botón principal, links, logo |
| `primary-foreground` | `0.99 0.002 247` | `#FBFCFD` | Texto sobre primary |
| `secondary` / `muted` / `hueso` | `0.953 0.009 84.6` | `#F2EFE9` | Superficies suaves, filas hover, skeleton |
| `muted-foreground` | `0.48 0.03 262` | `#545E6F` | Texto secundario |
| `accent` / `navy` | `0.327 0.147 266.7` | `#13287E` | **Marino** |
| `navy-deep` | `0.259 0.119 266.5` | `#0A1A5C` | **Noche**: sidebar y encabezados oscuros |
| `rey` / `ring` | `0.514 0.215 266.6` | `#2F55E0` | **Rey**: anillo de foco, luz en degradados |
| `arena` | `0.746 0.073 73.3` | `#C9A679` | **Arena**: acento y datos clave |
| `arena-ink` | `0.546 0.072 73.5` | `#8A6A3F` | Arena para texto sobre claro |
| `border` / `input` | `0.905 0.012 84` / `0.89 0.014 84` | `#E3DFD7` / `#DFDAD1` | Divisores / bordes de campos |
| `destructive` | `0.577 0.245 27.325` | `#E7000B` | Errores y cancelar |
| `steel` / `steel-light` | `0.72 0.012 250` / `0.90 0.008 250` | `#9FA5AC` / `#DADEE3` | Etapas neutras |
| `whatsapp` | — | `#25D366` | Etapas "en movimiento" y botón de WhatsApp |
| `stage-complete` | `0.70 0.17 162` | `#00BE7D` | Cierres |
| `profit-positive` | `0.50 0.15 150` | `#00792F` | Utilidad positiva |
| `service-maintenance` | `0.56 0.14 58` | `#AF5B00` | Insignia de mantenimiento |
| `merik` | `0.47 0.095 185` | `#006B62` | Marca MERIK (teal) |
| `rechazada` / `-soft` / `-ink` | `0.51 0.25 277` / `0.93 0.035 274` / `0.45 0.23 277` | `#4F3EF0` / `#E0E7FF` / `#422FD0` | Cotización rechazada: índigo, **distinto de las alertas rojas y de los cierres verdes** |

Los pares texto/fondo se prueban con WCAG en `tokens.spec.ts` (texto normal ≥ 4.5:1; bordes de campos y gráficos ≥ 3:1). Ese test es la fuente de verdad: si un valor de arriba no pasa, se ajusta el valor, no el mínimo.

- **Radio:** base `0.75 rem`; `sm = base − 4px`, `md = base − 2px`, `lg = base`, `xl = base + 4px`, `2xl = base + 8px`.
- **Espaciado:** escala de 4 px de Tailwind. Márgenes de página 16 (móvil) · 24 (tablet) · 32 (escritorio); contenido máx. 1200.
- **Movimiento:** 120 ms hover · 200 ms abrir/cerrar · 320 ms sheets, con `cubic-bezier(.2,.8,.2,1)`. Con `prefers-reduced-motion` todo pasa a 0 ms y el skeleton deja de brillar.
- **Z-index:** `nav 10 · sheet 40 · modal 50 · toast 60`.
- **Objetivo táctil** mínimo 44 × 44 px. Inputs a **16 px** (evita el zoom de iOS). Nunca texto de menos de 13 px.

**Regla:** prohibido poner colores, tamaños o sombras sueltos en los componentes (`bg-[#123456]`, `text-[13px]`). Todo sale de los tokens mediante las clases de Tailwind que `global.css` expone con `@theme`.

---

## 04 · Componentes base (`components/ui/`)

Todos con el mismo lenguaje: radio `md`, alto 44 px, foco con anillo de 2 px `ring` + 2 px de separación.

| Componente | Variantes | Notas |
|---|---|---|
| `AppButton` | `primary`, `secondary`, `ghost`, `danger` · `md` / `lg` | `loading` deja el ancho fijo y cambia el texto ("Guardando…"), sin spinner. Una sola `primary` por pantalla |
| `AppIconButton` | igual | `aria-label` **obligatorio** (prop requerida en TS) |
| `AppField` + `AppInput` / `AppSelect` / `AppTextarea` / `AppCheckbox` | text, email, tel, number, date, datetime-local | Controles **nativos** (teclado correcto en el celular, gestores de contraseñas); etiqueta siempre visible; ayuda y error debajo con `aria-describedby`; unidad a la derecha ("m", "$") |
| `AppCard` | estática, clicable | La clicable es un `<button>`/`<a>` completo, no un `div` con `@click` |
| `AppModal` | — | `<dialog>` nativo. En móvil es una hoja desde abajo (320 ms); alto con `dvh` y **cuerpo con scroll interno** (`min-h-0`) para que las acciones siempre queden al alcance. Foco atrapado, `Esc` cierra, devuelve el foco |
| `ConfirmDialog` / `useConfirm()` | — | Un solo diálogo global montado en la raíz. **Nunca** `window.confirm`/`alert`. Los avisos de validación van en toast |
| `StatusBadge` | una por etapa y estado de pago | Ícono + texto siempre (nunca solo color) |
| `EmptyState` | — | Ícono, una frase y **una** acción |
| `ErrorState` | `inline`, `page` | Mensaje humano + "Reintentar" |
| `SkeletonBlock` | `text`, `title`, `avatar`, `card`, `row` | Base `muted`, brillo suave; `aria-hidden` |
| `StatTile` | `lg`, `md`, enlace, `alert` | Número en `font-numero` + etiqueta; `role="group"` con `aria-label` completo |
| `PageHeader` | — | Título corto + acción principal a la derecha (debajo en móvil) |

Las vistas **no** usan HTML crudo con clases largas para botones o campos: si hace falta algo nuevo se agrega a `ui/`.

---

## 05 · Estados de carga, vacío, error y éxito

`useAsync(fn)` devuelve `{ data, loading, error, isEmpty, reload }`. Cada vista con datos pinta exactamente uno de estos:

| Estado | Qué se ve |
|---|---|
| `loading` | El skeleton **de ese componente** con la misma forma y tamaño que el contenido (`OrderCardSkeleton`, `BoardColumnSkeleton`, `StatTileSkeleton`…). **Nunca un spinner** (en la plataforma anterior había uno a pantalla completa en `Cargando`). Si tarda menos de 150 ms no se muestra |
| `empty` | `EmptyState` con el siguiente paso: "Aún no tienes prospectos · Nuevo prospecto" |
| `error` | `ErrorState` con mensaje humano y "Reintentar"; el resto de la página sigue usable |
| `success` | Toast breve (4 s, `aria-live="polite"`) + el cambio visible en la pantalla |

Casos propios de Adoors:
- **Sin conexión:** banner fijo arriba "Sin conexión" (`useOnline`); los botones de envío se deshabilitan con `aria-describedby` al banner.
- **Subida de fotos:** cada foto se sube **en cuanto se elige** (no al final) con barra de progreso real y "Quitar"; el navegador del celular puede recargar la página al volver de la cámara, así que las rutas ya subidas y la orden abierta se guardan en `localStorage` (solo ese borrador, nunca la sesión) y "Terminar" solo inserta lo ya subido.
- **Acceso denegado:** si un rol abre una pantalla que no es suya, se muestra "No tienes acceso a esta sección" y se redirige a su inicio (no una pantalla en blanco).

---

## 06 · Estados de interacción

| Elemento | hover | focus-visible | active | disabled |
|---|---|---|---|---|
| Botón primary | azul un tono más claro | anillo 2 px + offset 2 px | un tono más oscuro + `translateY(1px)` | `muted` + `muted-foreground`, `cursor-not-allowed`, con `aria-disabled` y ayuda de por qué |
| Botón secondary / ghost | fondo `muted` | anillo | fondo más oscuro | igual |
| Link | subrayado | anillo | — | — |
| Input | borde `muted-foreground` | borde `primary` + anillo | — | fondo `muted`, texto atenuado |
| Input con error | — | borde `destructive` + anillo `destructive` | — | — |
| Card clicable | borde `primary/40` + elevación | anillo | escala 0.99 | — |
| Ítem de menú | fondo `white/10` | anillo interno | fondo `white/15` | atenuado |
| Nav activo | — | — | — | Fondo `white/10` + `aria-current="page"` |

Hover solo con `@media (hover: hover)` para que en táctil no se quede "pegado".

---

## 07 · Responsive (no es solo encoger)

Breakpoints: `xs < 600` · `sm 600–1023` (tablet) · `md 1024–1439` · `lg ≥ 1440`. Se prueba en **360**, 390, 768, 1024, 1280 y 1440.

| Pantalla | Móvil | Tablet | Escritorio |
|---|---|---|---|
| Navegación | **Drawer** (sheet) con las **mismas opciones, permisos y contadores** que el sidebar | Drawer | Sidebar fija a la izquierda |
| Sidebar del Administrador | 4 grupos con encabezado: *Tableros de control · Operación global · Trabajo personal · Configuración*, cada uno en su caja (`bg-white/5`, `rounded-2xl`, `p-3`, 16 px entre bloques) | igual | igual |
| Pipeline General (Kanban) | Una columna visible a la vez con scroll horizontal por snap | 2–3 columnas | Todas las columnas con **flechas de desplazamiento** y detección de extremos |
| Detalle de orden | **Página completa** `/orders/:id` (`OrderDetailView`): flecha de volver, mismo contenido y acciones, barra Cerrar/Editar pegada al fondo (`sticky`). Ya no abre hoja desde abajo | **Modal centrado** con scroll interno | Modal centrado con scroll interno |
| Lista del pipeline | Tarjetas | Tarjetas en 2 columnas | Tabla con búsqueda |
| Resumen gerencial | Tarjetas apiladas (Gran Total / Venta de Equipos / Mantenimientos) | 2 columnas | 3 columnas |
| Formularios | Un campo por renglón, botón fijo abajo | 2 columnas | Formulario centrado (máx. 640) |

Detalles que se heredan del sistema actual y **no se pierden**:
- El **título de cada columna del Kanban es fijo (sticky)** al desplazarse.
- Cada tarjeta del pipeline muestra la **dirección con ícono de mapa en una sola línea** (`truncate`) y el texto completo en `title`.
- Los valores de las vistas de detalle van **alineados a la izquierda** con la etiqueta de ancho fijo, para formar una columna invisible.
- Notas de administrador en cada tarjeta del pipeline con *placeholder* "Notas de administrador…", **autoguardado** y fecha/hora.
- Botones de **llamar y WhatsApp** (`ContactButtons`) con el teléfono normalizado a +52; detienen `click`/`drag` para que la tarjeta del Kanban no se abra.
- **Importar desde contactos** en "Nuevo prospecto": Contact Picker API en Android Chrome; en iPhone/escritorio, un `.vcf` compartido.
- Insignia **MERIK** teal en tarjetas, y color de etapa **único** en Kanban y listas (`StatusBadge`), con la etapa rechazada en índigo.
- Una orden **detenida** (`stalledDays`) muestra una alerta con los días.

---

## 08 · Jerarquía y texto

- Una acción primaria por pantalla; las demás son `secondary` o `ghost`.
- Títulos cortos ("Pipeline general", "Mi tablero"). Nada de párrafos de bienvenida.
- Mensajes con verbo y siguiente paso: "Captura los costos para finalizar", no "Información requerida pendiente".
- Fechas relativas cuando son recientes ("hace 3 h") con la fecha completa en `title` y `<time datetime>`. Zona `America/Mexico_City`.
- **Montos** siempre con `Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })`. El front **nunca calcula** montos, utilidad ni desgloses: solo los formatea.
- Números importantes grandes en `font-numero`, su explicación pequeña.

---

## 09 · Accesibilidad

- Imágenes con `alt`; las decorativas `alt=""`. Miniaturas de evidencia: "Foto 2 de 4 · Orden ORD-261120-A1B2".
- Botones con nombre accesible; los de solo ícono, `aria-label` obligatorio.
- Navegación completa con teclado, **"Saltar al contenido"** al inicio, orden de foco lógico, foco visible siempre.
- Arrastrar tarjetas del Kanban **tiene alternativa con teclado**: menú "Mover a…" en cada tarjeta.
- Formularios: `label` asociado, errores con `aria-invalid` + `aria-describedby`, resumen de errores arriba al enviar.
- Regiones vivas: toasts con `aria-live="polite"`; errores de envío con `assertive`.
- `lang="es"`. Revisión con axe en las pantallas principales; 0 violaciones serias.

---

## 10 · Lo que NO debe hacer

- No usar spinners como estado de carga de una vista.
- No poner colores, tamaños o sombras fuera de los tokens.
- No guardar la sesión en `localStorage` (cookie `httpOnly`).
- No calcular montos, utilidad, costos ni permisos en el front: **mostrar u ocultar** un botón según el rol es comodidad; la regla vive en el backend.
- No duplicar la lógica del detalle de orden entre modal y página: vive en `composables/useOrderDetail.ts`; `OrderDetailBody` y `OrderDetailActions` son solo presentación, y `OrderDetailModal` en celular (< 600 px) navega a `/orders/:id` en lugar de abrir modal. Así las pantallas que "abren una orden" no saben en qué tamaño están (el modo solo lectura viaja como `?readonly=1`).
- Nombres del menú con **mayúscula inicial por palabra** ("Pipeline General", "Seguimiento 6 Meses", "Usuarios / Personal"), como en el sistema anterior. Los globos rojos (`badge` en `router/nav.ts`) los cuenta el servidor (`GET /orders/pending-count`) y se guardan en `stores/navCounts.ts`; 100 o más se muestra como `99+` y el instalador no tiene globos.
- **Decisiones del 2026-12-02:** el control **Volver** va en **todas** las vistas del portal (`PageHeader` con `useGoBack`: regresa al historial de la app o, si se entró directo, al inicio del rol; no se ofrece en el inicio sin historial). **La raya dorada** bajo los títulos se **conserva** aunque Lovable no la llevaba. Se **quedan** las opciones de menú nuevas (Resumen Gerencial, Clientes, Comisiones, Mi Dashboard Personal).
- **Sitio público en `/`** (`views/public/Landing.vue`): es el sitio actual de `adoors.com.mx` (mismo contenido, WhatsApp `5216141702542`), porque el dominio pasa a esta plataforma. **El portal entra por `/portal`**, que decide el guard según el rol (sin sesión va a `/login` sin `next`). La landing usa breakpoints propios (640/768/1024) porque el portal redefine `sm`/`md`/`lg`; es la única pantalla con `index, follow` (el resto lleva `noindex` y `robots.txt` bloquea el portal). "← Volver al sitio web" al pie del menú lleva a `/`.
- **PWA (atajo en iPhone y Android)**: `public/manifest.webmanifest` (`start_url: /portal`, modo `standalone`, íconos 192/512 y maskable, color `#0A1A5C`), `public/sw.js` y etiquetas de iOS en `index.html`. El service worker guarda solo `/assets` e `/icons` (con huella) y la pantalla de la app para cuando no hay señal; **nunca** toca `/api/`, lo que no sea GET ni otros orígenes (S3), así que no queda en el caché ninguna respuesta de sesión ni URL firmada. `sw.js` y el manifiesto se sirven con `Cache-Control: no-cache`. `InstallAppBanner` invita a instalar (Android: botón nativo; iPhone: pasos con Safari) y se oculta en escritorio, ya instalada o 30 días tras "Ahora no". **Sin conexión no se puede guardar nada** (no hay cola de subidas): queda como mejora futura si los instaladores trabajan sin señal.
- **Guía de uso:** `docs/guia-de-uso-adoors.pdf` (se regenera con `python3 docs/build_guia.py`); se sube desde Documentos, categoría Guías.
- No cerrar un modal por clic afuera: `ResponsiveModal` lo bloquea (se cierra con la X, `Esc`, los botones del pie o deslizando la hoja en celular) para no perder lo capturado. Tamaños: 672 px normal y 1024 px con `wide`; alto hasta 94 % de la pantalla.
- No dejar que Reka compense el scrollbar al abrir un modal: `App.vue` envuelve todo en `ConfigProvider :scroll-body="{ padding: false }"` porque en celular y en vistas emuladas `innerWidth − clientWidth` puede dar cientos de px y aprieta la página.
- No usar `window.confirm`, `window.alert` ni `v-html` sin sanitizar.
- No mostrar costos ni utilidad a vendedor o instalador (ni siquiera en el DOM oculto).

---

## 11 · Criterios de aceptación

- [x] `pnpm build` sale a `../backend/client`.
- [x] `tokens.spec.ts` pasa (contraste de todos los pares).
- [ ] Página `/_ui` (solo en dev) con todos los componentes en sus estados.
- [ ] Ninguna vista muestra un spinner o un hueco en blanco mientras carga.
- [ ] Cada vista con datos tiene sus 4 estados, forzables con `?state=empty|error|loading` en dev.
- [ ] Todo se ve bien a 360 px y se reacomoda en 768, 1024 y 1440.
- [ ] axe sin violaciones serias en login, pipeline y detalle de orden.

---

## 12 · Preguntas abiertas

- [x] ¿Librería de componentes? → *shadcn-vue + Reka UI + lucide, igual que la plataforma anterior y que Natura (decidido 2026-11-29; sustituye la decisión del 2026-11-23 de no usar ninguna).*
- [x] ¿Modo oscuro? → *No en esta fase; la marca vive en claro con superficies navy.*
- [ ] ¿Usar `vue-i18n` aunque solo haya español? → *Propuesta: no; textos directos en español (un solo mercado).*
- [ ] ¿Instalable como PWA? → *Propuesta: solo el manifest ("Agregar a inicio"); sirve a instaladores en campo. Service worker en Fase 2.*
