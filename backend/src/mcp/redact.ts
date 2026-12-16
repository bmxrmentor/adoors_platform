/** Claves que nunca salen por el conector: referencias a archivos privados de S3 (fotos, PDFs, comprobantes). */
const FILE_KEYS = new Set(['quotePdfKey', 'coverKey', 'photoKeys', 'beforePhotoKeys', 'receiptKey', 'fileKey', 'key']);
/** Datos de contacto: solo en la ficha de UN cliente u orden, nunca en listas. */
const CONTACT_KEYS = new Set(['phone', 'email']);

const walk = (value: unknown, drop: Set<string>): unknown => {
  if (Array.isArray(value)) return value.map((v) => walk(v, drop));
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (!drop.has(k)) out[k] = walk(v, drop);
    return out;
  }
  return value;
};

/** Para listas y resúmenes: sin archivos y sin teléfonos ni correos (de clientes ni del equipo). */
export const forList = (value: unknown) => walk(value, new Set([...FILE_KEYS, ...CONTACT_KEYS]));

/** Para la ficha de un cliente u orden: con su teléfono y correo, pero sin archivos. */
export const forDetail = (value: unknown) => walk(value, FILE_KEYS);
