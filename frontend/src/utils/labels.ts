/** Etiquetas en español de los enums del backend (la fuente de los valores es `backend/src/constants/orders.ts`). */
export type ServiceType = 'EQUIPMENT_SALE' | 'ACCESSORIES_SALE' | 'MAINTENANCE';
export type ProspectOrigin = 'OWN' | 'COMPANY';
export type ProspectChannel = 'AD' | 'RESCUE' | 'REFERRAL' | 'OWN';
export type ContactMedium = 'CALL' | 'WHATSAPP' | 'VISIT' | 'EMAIL' | 'OTHER';
export type RejectionReason = 'PRICE' | 'LATER' | 'DATES' | 'OTHER_SUPPLIER' | 'OUR_FAULT' | 'NO_RESPONSE' | 'OTHER';

export const SERVICE_TYPES: Array<{ value: ServiceType; label: string }> = [
  { value: 'EQUIPMENT_SALE', label: 'Venta de equipo' },
  { value: 'ACCESSORIES_SALE', label: 'Venta de accesorios / refacciones' },
  { value: 'MAINTENANCE', label: 'Mantenimiento / reparación' },
];

export const ORIGINS: Array<{ value: ProspectOrigin; label: string }> = [
  { value: 'OWN', label: 'Propio' },
  { value: 'COMPANY', label: 'De la empresa' },
];

/** Canal del prospecto (Reporte Semanal). NO es el origen de la comisión (Propio / De la empresa). */
export const CHANNELS: Array<{ value: ProspectChannel; label: string }> = [
  { value: 'AD', label: 'Anuncio' },
  { value: 'RESCUE', label: 'Rescate' },
  { value: 'REFERRAL', label: 'Referido' },
  { value: 'OWN', label: 'Propio' },
];

export const CONTACT_MEDIUMS: Array<{ value: ContactMedium; label: string }> = [
  { value: 'CALL', label: 'Llamada' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'VISIT', label: 'Visita' },
  { value: 'EMAIL', label: 'Correo' },
  { value: 'OTHER', label: 'Otro' },
];

/** Días sin contacto a partir de los que un prospecto activo es alerta (el servidor manda los días). */
export const DAYS_WITHOUT_CONTACT = 7;

export const REJECTION_REASONS: Array<{ value: RejectionReason; label: string }> = [
  { value: 'PRICE', label: 'Precio' },
  { value: 'LATER', label: 'Lo dejó para después' },
  { value: 'DATES', label: 'Fechas / tiempo de entrega' },
  { value: 'OTHER_SUPPLIER', label: 'Eligió otro proveedor' },
  { value: 'OUR_FAULT', label: 'Falla nuestra (retraso, atención, error)' },
  { value: 'NO_RESPONSE', label: 'El cliente ya no respondió' },
  { value: 'OTHER', label: 'Otro' },
];

export const NOTE_MIN_LENGTH = 10;

const find = <T extends { value: string; label: string }>(list: T[], value: string | null | undefined) => list.find((i) => i.value === value)?.label ?? null;
export const serviceTypeLabel = (v: string | null | undefined) => find(SERVICE_TYPES, v) ?? '—';
export const originLabel = (v: string | null | undefined) => find(ORIGINS, v) ?? '—';
export const channelLabel = (v: string | null | undefined) => find(CHANNELS, v);
export const mediumLabel = (v: string | null | undefined) => find(CONTACT_MEDIUMS, v) ?? '—';
export const rejectionLabel = (v: string | null | undefined) => find(REJECTION_REASONS, v);

/** Las ventas de equipo se dan de alta solo con cliente y ubicación; el servicio se define en el levantamiento técnico. */
export const SERVICE_TO_DEFINE = 'Por definir en levantamiento';

export const PAYMENT_METHODS: Array<{ value: string; label: string }> = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'TRANSFER', label: 'Transferencia' },
  { value: 'CARD', label: 'Tarjeta' },
  { value: 'CHECK', label: 'Cheque' },
  { value: 'OTHER', label: 'Otro' },
];
export const paymentMethodLabel = (v: string | null | undefined) => find(PAYMENT_METHODS, v) ?? '—';

export const DOCUMENT_CATEGORIES: Array<{ value: string; label: string }> = [
  { value: 'CATALOGS', label: 'Catálogos' },
  { value: 'GUIDES', label: 'Guías' },
  { value: 'PRICES', label: 'Precios' },
  { value: 'OTHER', label: 'Otros' },
];
export const documentCategoryLabel = (v: string | null | undefined) => find(DOCUMENT_CATEGORIES, v) ?? '—';
