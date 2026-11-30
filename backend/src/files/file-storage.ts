/**
 * Único punto de acceso a los archivos. Ningún servicio llama al SDK de AWS directo:
 * en producción es S3 privado; en local y e2e, disco o una implementación falsa.
 * Se guardan CLAVES (`evidencias/<orden>/<archivo>`), nunca URLs.
 */
export type UploadInstructions =
  /** S3: formulario `multipart` con `fields` y, al final, el campo `file`. */
  | { method: 'POST_FORM'; uploadUrl: string; fields: Record<string, string> }
  /** Disco local (dev/e2e): `PUT` del archivo crudo con su `Content-Type`. */
  | { method: 'PUT'; uploadUrl: string; fields: Record<string, string> };

export interface FileStorage {
  readonly provider: 'S3' | 'LOCAL';
  /** Presigned POST: el navegador sube directo; el almacenamiento hace cumplir tamaño y tipo. */
  createUpload(input: { key: string; mime: string; maxBytes: number }): Promise<UploadInstructions>;
  /** Subida desde el servidor (scripts de migración). */
  put(input: { key: string; body: Buffer; mime: string }): Promise<void>;
  /** Tamaño y tipo de lo guardado, o null si no existe. */
  head(key: string): Promise<{ sizeBytes: number; contentType: string | null } | null>;
  /** Primeros `bytes` del archivo (para verificar el tipo real por firma de bytes). */
  readStart(key: string, bytes: number): Promise<Buffer>;
  /** URL de lectura de corta vida (5 min por defecto en el spec). */
  signedUrl(input: { key: string; mime: string; ttlSeconds: number }): Promise<string>;
  remove(key: string): Promise<void>;
}

export const FILE_STORAGE = Symbol('FILE_STORAGE');

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  png: 'image/png', heic: 'image/heic', gif: 'image/gif',
};

/** Tipo por extensión (solo para archivos ya existentes, p. ej. la migración). */
export const mimeFromKey = (key: string): string =>
  MIME_BY_EXT[key.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

/** Claves seguras: sin `..`, sin barra inicial, sin caracteres de control. */
export const assertSafeKey = (key: string): string => {
  if (!key || key.startsWith('/') || key.split('/').some((p) => p === '..' || p === '') || /[\u0000-\u001f]/.test(key)) {
    throw new Error(`Clave de archivo inválida: ${key}`);
  }
  return key;
};
