# Spec: [Nombre del feature]

> **Estado:** `borrador` | `listo-para-implementar` | `en-progreso` | `completo`  
> **Creado:** YYYY-MM-DD  
> **Módulo NestJS:** `backend/src/[nombre-modulo]/`

---

## 01 · Contexto

- **Nombre:** `[Método HTTP] /api/[ruta]`
- **Archivos que toca:**
  - `backend/src/[modulo]/entities/[nombre].entity.ts`
  - `backend/src/[modulo]/dto/[nombre].dto.ts`
  - `backend/src/[modulo]/services/[nombre].service.ts`
  - `backend/src/[modulo]/controllers/[nombre].controller.ts`
  - *(frontend)* `frontend/src/views/[...]/[Componente].vue`

---

## 02 · Qué hace

*Una o dos frases.*

---

## 03 · Inputs y outputs

### Input

| Campo | Tipo | Dónde | Requerido | Notas |
|-------|------|-------|-----------|-------|
| `campo` | `string` | body / param / query | ✓ / — | |

### Output (HTTP 200)

```json
{}
```

### Validaciones

- ...

---

## 04 · Autorización

| Rol | ¿Puede? |
|-----|---------|
| `ADMIN` | ✓ |
| `DIRECTOR` | ✓ |
| `SELLER` | Solo lo propio |

> Auth: cookie **`adoors_session`** (httpOnly) + header `X-Requested-With: adoors` en métodos que escriben. Rol incorrecto → `401`. Recurso ajeno → `404`.

---

## 05 · Entidad(es) involucrada(s)

```ts
@Entity({ name: 'nombre_tabla' })
export class NombreEntity extends BaseEntity {
  @Column({ name: 'campoEjemplo' })
  campoEjemplo: string;
}
```

---

## 06 · Casos edge

- ...

---

## 07 · Lo que NO debe hacer

- ...

---

## 08 · Criterios de aceptación

- [ ] ...

---

## 09 · Preguntas abiertas

- [ ] Pregunta → *Respuesta*
