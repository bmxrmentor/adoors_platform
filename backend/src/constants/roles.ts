/**
 * Roles de Adoors. Un usuario tiene UN solo rol (en la plataforma anterior podía haber filas
 * duplicadas; la migración se queda con el de mayor prioridad: `ROLE_PRIORITY`).
 *  - SUPERADMIN pasa siempre y gestiona a cualquier rol (cuenta de respaldo: admin@adoors.com).
 *  - DIRECTOR ve finanzas globales y pasa en todo menos lo exclusivo de SUPERADMIN.
 *  - ADMIN opera el pipeline, pero NO entra a finanzas globales ni gestiona Directores.
 * SUPERADMIN, DIRECTOR y ADMIN también venden: tienen su panel de ventas personal.
 */
export enum ROLES {
  SUPERADMIN = 'SUPERADMIN',
  DIRECTOR = 'DIRECTOR',
  ADMIN = 'ADMIN',
  SELLER = 'SELLER',
  INSTALLER = 'INSTALLER',
}

/** Mayor prioridad primero. */
export const ROLE_PRIORITY: ROLES[] = [ROLES.SUPERADMIN, ROLES.DIRECTOR, ROLES.ADMIN, ROLES.SELLER, ROLES.INSTALLER];

/** Roles con operación administrativa (pipeline global, personal, costos por orden). */
export const OPERATIONS_ROLES: ROLES[] = [ROLES.SUPERADMIN, ROLES.DIRECTOR, ROLES.ADMIN];

/** Roles que ven finanzas globales. */
export const GLOBAL_FINANCE_ROLES: ROLES[] = [ROLES.SUPERADMIN, ROLES.DIRECTOR];

export const isOperations = (role: ROLES | string | undefined): boolean => OPERATIONS_ROLES.includes(role as ROLES);

/** A quién puede crear, editar, desactivar, eliminar y restaurar cada rol. */
export const MANAGEABLE_ROLES: Record<ROLES, ROLES[]> = {
  [ROLES.SUPERADMIN]: [ROLES.SUPERADMIN, ROLES.DIRECTOR, ROLES.ADMIN, ROLES.SELLER, ROLES.INSTALLER],
  [ROLES.DIRECTOR]: [ROLES.DIRECTOR, ROLES.ADMIN, ROLES.SELLER, ROLES.INSTALLER],
  [ROLES.ADMIN]: [ROLES.ADMIN, ROLES.SELLER, ROLES.INSTALLER],
  [ROLES.SELLER]: [],
  [ROLES.INSTALLER]: [],
};
