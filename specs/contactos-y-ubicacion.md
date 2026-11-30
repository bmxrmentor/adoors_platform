# Spec: Contactos, búsqueda de clientes y ubicación

> **Estado:** `completo`  
> **Creado:** 2026-11-29  
> **Módulo NestJS:** *(ninguno nuevo; usa `GET /api/clients?q=` y `POST /api/orders`)* — **frontend + CSP**  
> **Origen (Lovable):** `lib/contactos.ts`, `components/{importar-contacto,buscador-clientes,contacto-cliente,ubicacion-mapa}.tsx`.

---

## 01 · Contexto

Son los ayudantes de captura del formulario **"Nuevo prospecto"** y de la edición de cliente. No tienen tablas propias: llenan los campos de `clients` (`businessName`, `phone`, `email`, `address`) que ya existen.

- *(frontend)* `components/orders/NewProspectModal.vue`, `components/clients/{ClientSearch,ContactImport,LocationPicker}.vue`, `utils/{contacts,geocode}.ts`; `LocationPicker` también en la edición de cliente (`views/orders/Clients.vue`).
- *(backend)* sin endpoints nuevos; **cambia la CSP** en `app.setup.ts` (con `app.setup.spec.ts`).

---

## 02 · Qué hace

- **Importar contacto:** en Android (Chrome) abre la agenda del celular (Contact Picker API); en iPhone y escritorio acepta un archivo **`.vcf`** compartido desde Contactos. Rellena nombre, teléfono, correo y empresa.
- **Buscador de clientes:** al crear un prospecto se busca un cliente **existente** (nombre, teléfono, correo, dirección) para no duplicarlo; si no está, se captura uno nuevo.
- **Ubicación con mapa:** buscador con autocompletado y mapa (OpenStreetMap/Leaflet); también "Usar mi ubicación actual". Devuelve la **dirección en texto** (o un enlace de Google Maps si viene del GPS); **no se guardan coordenadas**.

---

## 03 · Reglas

- **Teléfono:** `normalizePhone` deja 10 dígitos de México (quita `+52`, `521`, espacios y guiones); con otra longitud, se conserva lo capturado. El servidor valida longitud máxima (30) y no rechaza formatos extranjeros.
- **`.vcf`:** `parseVcard` lee solo el **primer** contacto; prefiere el teléfono de celular; ignora archivos sin nombre, teléfono ni correo. Se procesa **en el navegador**: el archivo no se sube.
- **Búsqueda de clientes:** usa `GET /api/clients?q=` (ya existe; vendedor solo busca entre los suyos, Administración entre todos). *Debounce* de 300 ms.
- **Mapa:**
  - Geocodificación con **Nominatim** (`nominatim.openstreetmap.org`), tiles de **OpenStreetMap**, centro inicial **Chihuahua** (28.6353, −106.0889).
  - Peticiones **desde el navegador**, con *debounce* ≥ 600 ms y como máximo 1 por segundo (política de uso de Nominatim); atribución de OSM visible en el mapa.
  - Solo viaja a Nominatim el **texto de la dirección que se está buscando** (nunca nombre, teléfono ni nada del cliente).
  - **CSP (cambio obligatorio):** hoy `connectSrc` e `imgSrc` son solo `'self'`. Hay que agregar `https://nominatim.openstreetmap.org` en `connect-src` y `https://*.tile.openstreetmap.org` en `img-src`, y mantener los demás orígenes cerrados.
  - Sin permiso de geolocalización o sin red → se puede **escribir la dirección a mano** (el mapa es una ayuda, no un requisito).
- **Leaflet** se carga **de forma diferida** (solo al abrir el selector) para no pesar en la carga inicial.

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `DIRECTOR` / `ADMIN` | Todo (buscar entre todos los clientes) |
| `SELLER` | Importar contacto, buscar **sus** clientes, usar el mapa |
| `INSTALLER` | No crea prospectos; ve la dirección como texto con enlace a mapas |

---

## 05 · Casos edge

- Safari en iPhone: sin Contact Picker → solo se ofrece `.vcf`.
- `.vcf` con varios contactos → se toma el primero y se avisa con un toast.
- Sin conexión o Nominatim caído → el campo sigue siendo editable; toast "No se pudo buscar la dirección".
- Geolocalización denegada → toast con el motivo y captura manual.
- Cliente con teléfono duplicado en otro vendedor → el buscador del vendedor **no** lo muestra (alcance); al crear, se crea uno propio.

---

## 06 · Lo que NO debe hacer

- No enviar a servicios externos nombre, teléfono ni correo del cliente.
- No guardar coordenadas ni historial de ubicaciones del usuario.
- No subir el `.vcf` al servidor.
- No abrir la CSP más de lo necesario (`*` en `connect-src`/`img-src`).

---

## 07 · Criterios de aceptación

- [x] Pruebas unitarias de `parseVcard` y `normalizePhone` (`utils/contacts.spec.ts`: `+52 614 …`, `521…`, guiones, varios teléfonos, varios contactos, líneas plegadas) y del ritmo de 1 petición/s (`utils/geocode.spec.ts`).
- [x] La CSP permite solo `nominatim.openstreetmap.org` (connect) y `*.tile.openstreetmap.org` (img) además de `'self'` (`app.setup.spec.ts` sobre los encabezados).
- [x] Sin red (Nominatim bloqueado) y con GPS denegado el formulario se llena y guarda igual, con toast del motivo.
- [x] El buscador de clientes respeta el alcance por rol (en Chrome, la vendedora solo ve su cliente y no el de otro vendedor).
- [x] Verificado en Chrome real a 375 px sin scroll horizontal; botones y campos a 44 px.

---

## 08 · Estados de las vistas

| Vista | loading | empty | error | success |
|---|---|---|---|---|
| `ClientSearch` | 3 filas de skeleton | "No hay clientes con ese dato — captura uno nuevo" | toast + captura manual | lista con nombre, teléfono y dirección |
| `LocationPicker` | texto "Buscando…" en el campo (sin spinner) | "Sin resultados: escribe la dirección completa" | toast "No se pudo buscar la dirección" | sugerencias + mapa con marcador |
| `ContactImport` | — | — | toast con el motivo | campos rellenados |

---

## 08b · Notas de implementación

- **Nominatim** se consulta con `utils/geocode.ts`: cola global de 1 petición por segundo, *debounce* de 700 ms al teclear, y aborta la búsqueda anterior. Al tocar el mapa solo viajan las coordenadas.
- El marcador del mapa es un `circleMarker` (SVG) con la clase `.map-pin` y el color del token `--primary`; no usa las imágenes de marcador de Leaflet.
- **Leaflet** (1.9.4) va en su propio *chunk* (150 kB) y se descarga solo al abrir un formulario con `LocationPicker`.
- Nombre al importar contacto: si trae empresa, queda como "Empresa — Persona"; el teléfono se normaliza a 10 dígitos.
- La búsqueda de clientes ya existía en el servidor (`GET /clients?q=`); solo se extrajo a `ClientSearch` con skeleton, mensaje vacío con enlace a "captura uno nuevo" y toast si falla.

---

## 09 · Preguntas abiertas

- [x] ¿Se mantiene Nominatim directo desde el navegador? → *Sí, con *debounce* y cola de 1/s. Si el uso crece: proxy propio con caché y `User-Agent` de Adoors, o proveedor de pago.*
- [x] ¿Se guardan coordenadas para rutas del instalador? → *No en esta fase; la dirección en texto con enlace a mapas basta.*
- [x] ¿"Ubicación actual" como enlace de Google Maps? → *Sí, se conserva.*
