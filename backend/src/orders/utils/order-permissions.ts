import { GLOBAL_FINANCE_ROLES, isOperations, ROLES } from '../../constants/roles';
import { ORDER_STATUS } from '../../constants/orders';

/** Campos que el VENDEDOR puede cambiar en una orden propia. El resto es de Administración. */
export const SELLER_EDITABLE_FIELDS = ['requiredService', 'serviceType', 'notes', 'status', 'isMerik', 'rejectionReason', 'rejectionNote', 'prospectChannel'] as const;

/**
 * Campos que el INSTALADOR puede cambiar en una orden asignada.
 * (En la plataforma anterior no había límite y un instalador podía cambiar montos.)
 */
export const INSTALLER_EDITABLE_FIELDS = ['arrivedAt', 'status'] as const;

/** Etapas a las que un instalador puede mover una orden asignada. */
export const INSTALLER_ALLOWED_STATUSES: ORDER_STATUS[] = [ORDER_STATUS.ON_ROUTE, ORDER_STATUS.INSTALLED];

/** ¿Puede este usuario editar la orden? Admin/Director siempre; el vendedor solo la suya. */
export const canEditOrder = (role: ROLES | string, userId: string | undefined, sellerId: string | null): boolean =>
  isOperations(role) ||
  (role === ROLES.SELLER && Boolean(userId) && userId === sellerId);

/** Campos del cambio que ese rol NO puede tocar (vacío = todo permitido). */
export const forbiddenFields = (role: ROLES | string, patchKeys: string[]): string[] => {
  if (isOperations(role)) return [];
  const allowed: readonly string[] =
    role === ROLES.SELLER ? SELLER_EDITABLE_FIELDS : role === ROLES.INSTALLER ? INSTALLER_EDITABLE_FIELDS : [];
  return patchKeys.filter((key) => !allowed.includes(key));
};

/** Superadmin, Director y Admin leen costos; el resto nunca. */
export const canSeeCosts = (role: ROLES | string): boolean => isOperations(role);

/** Solo Superadmin y Dirección ven finanzas globales. */
export const canSeeGlobalFinance = (role: ROLES | string): boolean => GLOBAL_FINANCE_ROLES.includes(role as ROLES);

/** Una orden en edición de levantamiento no retrocede de etapa. */
export const mustMoveToQuote = (surveyExists: boolean, status: ORDER_STATUS): boolean =>
  !surveyExists && status === ORDER_STATUS.NEW_CONTACT;
