import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { PUBLIC_KEY } from '../../constants/key-decorators';
import { SESSION_COOKIE } from '../../constants/session';
import { verifyToken } from '../../utils/userToken';
import { DataSource } from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity';
import { USER_STATUS } from '../../constants/users';
import { clearSessionCookie } from '../utils/session-cookie';

/**
 * Lee el JWT de la cookie httpOnly `adoors_session` (diferencia con la tanda: allá iba en el header
 * `auth_token`). Verifica firma, vigencia y sessionVersion. Deja `req.idUser` y `req.roleUser`.
 * Lee al usuario directo con el DataSource (global): cualquier módulo puede usar el guard
 * sin importar UsersModule (evita ciclos de módulos).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly dataSource: DataSource,
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedException('Inicia sesión para continuar');
    }

    const reject = (message: string): never => {
      // Una cookie que ya no sirve se borra para que el front no la siga mandando
      clearSessionCookie(res, this.secureCookie);
      throw new UnauthorizedException(message);
    };

    const result = verifyToken(token, this.config.get<string>('JWT_SECRET'));
    if (typeof result === 'string') return reject(result);

    const user = await this.dataSource
      .getRepository(UserEntity)
      .findOne({ where: { id: result.sub, status: USER_STATUS.ACTIVE } });
    if (!user) return reject('Invalid user');
    // Tokens anteriores a "cerrar sesiones" o a un cambio de contraseña dejan de servir
    if ((result.ver ?? 1) !== user.sessionVersion) {
      return reject('Tu sesión se cerró. Vuelve a entrar');
    }

    req.idUser = user.id;
    // El rol se toma de la BD, no del token: si el admin cambia un rol aplica al momento
    req.roleUser = user.role;
    req.tokenExp = result.exp;
    return true;
  }

  private get secureCookie(): boolean {
    return String(this.config.get('COOKIE_SECURE')) !== 'false';
  }
}
