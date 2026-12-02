import { ORDER_STATUS } from '../../constants/orders';

/**
 * Etapas "por atender" del Pipeline General (el globo rojo del menú): todavía no se cotiza al cliente.
 * Son las órdenes en Nuevo contacto y Esperando cotización.
 */
export const PIPELINE_PENDING_STATUSES: ORDER_STATUS[] = [ORDER_STATUS.NEW_CONTACT, ORDER_STATUS.WAITING_QUOTE];

/** Del vendedor (Pipeline personal): sus prospectos nuevos; los mantenimientos no cuentan. */
export const SELLER_PENDING_STATUSES: ORDER_STATUS[] = [ORDER_STATUS.NEW_CONTACT];
