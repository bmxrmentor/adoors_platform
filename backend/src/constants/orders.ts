/**
 * Etapas del pipeline. Las dos etapas viejas de la plataforma anterior (`por_levantamiento` y
 * `por_asignar`) ya no existen: la migración las normalizó a NEW_CONTACT y APPROVED.
 */
export enum ORDER_STATUS {
  NEW_CONTACT = 'NEW_CONTACT',
  WAITING_QUOTE = 'WAITING_QUOTE',
  QUOTE_SENT = 'QUOTE_SENT',
  APPROVED = 'APPROVED',
  ON_ROUTE = 'ON_ROUTE',
  INSTALLED = 'INSTALLED',
  TO_COLLECT = 'TO_COLLECT',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

/** Etapas "vendidas" (aprobada → pagada): cuentan para ventas y utilidad. */
export const SOLD_STATUSES: ORDER_STATUS[] = [
  ORDER_STATUS.APPROVED,
  ORDER_STATUS.ON_ROUTE,
  ORDER_STATUS.INSTALLED,
  ORDER_STATUS.TO_COLLECT,
  ORDER_STATUS.PAID,
];

/** Etapas "cotizadas": todavía no son venta. */
export const QUOTED_STATUSES: ORDER_STATUS[] = [
  ORDER_STATUS.NEW_CONTACT,
  ORDER_STATUS.WAITING_QUOTE,
  ORDER_STATUS.QUOTE_SENT,
];

export enum SERVICE_TYPE {
  EQUIPMENT_SALE = 'EQUIPMENT_SALE',
  ACCESSORIES_SALE = 'ACCESSORIES_SALE',
  MAINTENANCE = 'MAINTENANCE',
}

export enum PROSPECT_ORIGIN {
  OWN = 'OWN',
  COMPANY = 'COMPANY',
}

/**
 * Canal por el que llegó el prospecto (Reporte Semanal). NO es `PROSPECT_ORIGIN` (Empresa/Propio), que define la
 * comisión. Lovable: `canal_origen` anuncio · rescate · referido · propio.
 */
export enum PROSPECT_CHANNEL {
  AD = 'AD',
  RESCUE = 'RESCUE',
  REFERRAL = 'REFERRAL',
  OWN = 'OWN',
}

/** Medio de un contacto registrado con "Registré contacto". Lovable: `medio` llamada · whatsapp · visita · correo · otro. */
export enum CONTACT_MEDIUM {
  CALL = 'CALL',
  WHATSAPP = 'WHATSAPP',
  VISIT = 'VISIT',
  EMAIL = 'EMAIL',
  OTHER = 'OTHER',
}

export enum REJECTION_REASON {
  PRICE = 'PRICE',
  LATER = 'LATER',
  DATES = 'DATES',
  OTHER_SUPPLIER = 'OTHER_SUPPLIER',
  OUR_FAULT = 'OUR_FAULT',
  NO_RESPONSE = 'NO_RESPONSE',
  OTHER = 'OTHER',
}

export enum PAYMENT_METHOD {
  CASH = 'CASH',
  TRANSFER = 'TRANSFER',
  CARD = 'CARD',
  CHECK = 'CHECK',
  OTHER = 'OTHER',
}

export enum PAYMENT_REPORT_STATUS {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  REJECTED = 'REJECTED',
}

export enum DOCUMENT_CATEGORY {
  CATALOGS = 'CATALOGS',
  GUIDES = 'GUIDES',
  PRICES = 'PRICES',
  OTHER = 'OTHER',
}

/** Días máximos por etapa antes de marcar la orden como detenida (ajustable con Dirección). */
export const STAGE_LIMIT_DAYS: Partial<Record<ORDER_STATUS, number>> = {
  [ORDER_STATUS.NEW_CONTACT]: 2,
  [ORDER_STATUS.WAITING_QUOTE]: 2,
  [ORDER_STATUS.APPROVED]: 3,
  [ORDER_STATUS.ON_ROUTE]: 7,
  [ORDER_STATUS.INSTALLED]: 7,
  [ORDER_STATUS.TO_COLLECT]: 7,
};
