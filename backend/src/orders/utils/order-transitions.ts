import { isOperations, ROLES } from '../../constants/roles';
import { ORDER_STATUS } from '../../constants/orders';
import { INSTALLER_ALLOWED_STATUSES } from './order-permissions';

/** Etapas desde/hacia las que el VENDEDOR puede mover su orden (decisión 2026-11-29, hallazgo de seguridad #4). */
export const SELLER_STAGES: ORDER_STATUS[] = [
  ORDER_STATUS.NEW_CONTACT,
  ORDER_STATUS.WAITING_QUOTE,
  ORDER_STATUS.QUOTE_SENT,
  ORDER_STATUS.REJECTED,
];

/** Etapas desde las que el INSTALADOR puede avanzar una orden asignada. */
export const INSTALLER_FROM_STAGES: ORDER_STATUS[] = [ORDER_STATUS.APPROVED, ORDER_STATUS.ON_ROUTE];

export const MSG_REJECTION_REQUIRED = 'Para marcar la orden como rechazada indica el motivo y una nota.';

/**
 * Matriz de transiciones por rol. Devuelve el mensaje de por qué NO se puede, o `null` si se puede.
 *  - SUPERADMIN / DIRECTOR / ADMIN: cualquier etapa (el candado de "Pagada" y el rechazo se validan aparte).
 *  - SELLER: avanza entre Nuevo, Esperando cotización y Cotización enviada, marca Rechazada y la recupera.
 *    De Aprobada en adelante solo Administración.
 *  - INSTALLER: Aprobada/En ruta → En ruta o Instalada.
 */
export const stageTransitionBlock = (role: ROLES | string, from: ORDER_STATUS, to: ORDER_STATUS): string | null => {
  if (isOperations(role)) return null;
  if (role === ROLES.SELLER) {
    return SELLER_STAGES.includes(from) && SELLER_STAGES.includes(to)
      ? null
      : 'Solo Administración puede mover la orden a o desde esa etapa.';
  }
  if (role === ROLES.INSTALLER) {
    return INSTALLER_FROM_STAGES.includes(from) && INSTALLER_ALLOWED_STATUSES.includes(to)
      ? null
      : 'Solo puedes marcar la orden como En ruta o Instalada.';
  }
  return 'No tienes permiso para mover órdenes.';
};

/** Pasar a Rechazada desde cualquier camino exige motivo y nota. */
export const rejectionBlock = (to: ORDER_STATUS, reason?: string | null, note?: string | null): string | null =>
  to === ORDER_STATUS.REJECTED && (!reason || !note?.trim()) ? MSG_REJECTION_REQUIRED : null;
