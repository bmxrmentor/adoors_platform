import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { SKIP_CSRF_KEY } from '../../constants/key-decorators';
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '../../constants/session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Respaldo de SameSite=Strict contra CSRF (guard global).
 * Un formulario de otro sitio no puede poner headers propios, y sin CORS en producción
 * tampoco un fetch: exigir `X-Requested-With: adoors` en lo que escribe basta.
 * Aplica también a login y registro (CSRF de login).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method)) return true;

    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    if (req.headers[CSRF_HEADER] !== CSRF_HEADER_VALUE) {
      throw new ForbiddenException('Petición no permitida');
    }
    return true;
  }
}
