import { MANAGEABLE_ROLES, ROLES } from '../../constants/roles';

export const MSG_ONLY_DIRECTOR = 'Solo Dirección puede gestionar cuentas Director';
export const MSG_ONLY_SUPERADMIN = 'Solo el superadministrador puede gestionar esa cuenta';
export const MSG_OWN_ACCESS = 'No puedes cambiar tu propio rol';

/**
 * Quién puede dar o cambiar qué rol (`MANAGEABLE_ROLES`):
 *  - SUPERADMIN gestiona a todos; DIRECTOR, a todos menos al superadmin; ADMIN, a admins, vendedores e instaladores.
 *  - Nadie cambia su propio rol.
 * Devuelve el mensaje de error o `null` si se permite.
 */
export const roleChangeBlock = (
  actor: { id: string; role: ROLES },
  target: { id: string | null; role: ROLES | null },
  newRole: ROLES,
): string | null => {
  const allowed = MANAGEABLE_ROLES[actor.role] ?? [];
  if (!allowed.length) return 'Acceso denegado';
  if (target.id !== null && target.id === actor.id && newRole !== actor.role) return MSG_OWN_ACCESS;
  for (const role of [newRole, target.role]) {
    if (role && !allowed.includes(role)) return role === ROLES.SUPERADMIN ? MSG_ONLY_SUPERADMIN : MSG_ONLY_DIRECTOR;
  }
  return null;
};

/** ¿Puede este rol desactivar, editar o eliminar a ese usuario? */
export const canManageUser = (actor: ROLES, target: ROLES): boolean => (MANAGEABLE_ROLES[actor] ?? []).includes(target);
