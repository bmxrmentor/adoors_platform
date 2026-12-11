import { randomUUID } from 'crypto';

/** Tipos que se reconocen por sus primeros bytes (la extensión o el `Content-Type` no bastan). */
export type FileKind = 'pdf' | 'jpeg' | 'png' | 'webp';

export const MIME_BY_KIND: Record<FileKind, string> = {
  pdf: 'application/pdf', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
};
export const EXT_BY_KIND: Record<FileKind, string> = { pdf: 'pdf', jpeg: 'jpg', png: 'png', webp: 'webp' };

/** Firma de bytes → tipo real, o `null` si no es ninguno de los permitidos. */
export const detectKind = (head: Buffer): FileKind | null => {
  if (head.length >= 5 && head.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if (head.length >= 8 && head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (head.length >= 12 && head.subarray(0, 4).toString('latin1') === 'RIFF' && head.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
};

const MB = 1024 * 1024;

export const FILE_PURPOSES = ['PAYMENT_RECEIPT', 'DOCUMENT', 'CLIENT_QUOTE', 'SURVEY_PHOTO', 'EVIDENCE_PHOTO', 'ORDER_QUOTE'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

interface PurposeRule { folder: string; kinds: FileKind[]; maxBytes: number }

/** Carpeta, tipos y tope de tamaño por propósito. Los catálogos pueden pesar más (50 MB). */
export const purposeRule = (purpose: FilePurpose, category?: string): PurposeRule => {
  switch (purpose) {
    case 'PAYMENT_RECEIPT': return { folder: 'abonos', kinds: ['jpeg', 'png', 'webp', 'pdf'], maxBytes: 15 * MB };
    case 'DOCUMENT': return { folder: 'documents', kinds: ['pdf'], maxBytes: (category === 'CATALOGS' ? 50 : 20) * MB };
    case 'CLIENT_QUOTE': return { folder: 'client-quotes', kinds: ['pdf'], maxBytes: 20 * MB };
    case 'SURVEY_PHOTO': return { folder: 'surveys', kinds: ['jpeg', 'png', 'webp'], maxBytes: 15 * MB };
    case 'EVIDENCE_PHOTO': return { folder: 'evidence', kinds: ['jpeg', 'png', 'webp'], maxBytes: 15 * MB };
    // PDF de la cotización de una orden (botón "Cotizar", como en Lovable). Las migradas viven en order-quotes/<folio>/
    case 'ORDER_QUOTE': return { folder: 'quotes', kinds: ['pdf'], maxBytes: 20 * MB };
  }
};

/** `<carpeta>/<ownerId>/<uuid>.<ext>` */
export const buildKey = (purpose: FilePurpose, ownerId: string, kind: FileKind) =>
  `${purposeRule(purpose).folder}/${ownerId}/${randomUUID()}.${EXT_BY_KIND[kind]}`;

/** ¿La clave pertenece a ese propósito y a ese dueño? */
export const keyBelongs = (key: string, purpose: FilePurpose, ownerId: string) =>
  key.startsWith(`${purposeRule(purpose).folder}/${ownerId}/`) && key.split('/').length === 3;

export const kindFromMime = (mime: string): FileKind | null =>
  (Object.entries(MIME_BY_KIND).find(([, m]) => m === mime)?.[0] as FileKind) ?? null;
