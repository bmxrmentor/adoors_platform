import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ADMIN_KEY, PUBLIC_KEY, ROLES_KEY } from '../../constants/key-decorators';
import { OPERATIONS_ROLES, ROLES } from '../../constants/roles';

/**
 * Diferencia con BMX: aquí el que "pasa siempre" es SUPERADMIN, y DIRECTOR también salvo en lo exclusivo de SUPERADMIN.
 * - Sin decorador de rol: cualquier sesión válida pasa.
 * - `@AdminAccess()`: ADMIN, DIRECTOR y SUPERADMIN (operación administrativa).
 * - `@Roles(...)`: solo los roles listados (+ SUPERADMIN y DIRECTOR). `@Roles('DIRECTOR')` deja fuera a ADMIN;
 *   `@Roles('SUPERADMIN')` deja fuera también a DIRECTOR
 *   (finanzas globales: el administrador operativo no las ve).
 * Rol incorrecto → 401.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;

    const roles = this.reflector.getAllAndOverride<Array<keyof typeof ROLES>>(ROLES_KEY, targets);
    const admin = this.reflector.getAllAndOverride<string>(ADMIN_KEY, targets);
    const { roleUser } = context.switchToHttp().getRequest<Request>();

    if (roleUser === ROLES.SUPERADMIN) return true;
    const superadminOnly = !!roles?.length && roles.every((r) => r === ROLES.SUPERADMIN);
    if (roleUser === ROLES.DIRECTOR && !superadminOnly) return true;
    if (admin && OPERATIONS_ROLES.includes(roleUser as ROLES)) return true;
    if (roles?.some((role) => role === roleUser)) return true;
    if (roles === undefined && !admin) return true;

    throw new UnauthorizedException('No tienes permiso para hacer esto');
  }
}
