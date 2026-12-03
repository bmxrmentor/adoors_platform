import { BadRequestException, HttpException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import { UserEntity } from '../../users/entities/user.entity';
import { UsersService } from '../../users/services/users.service';
import { PasswordTokensService } from '../../users/services/password-tokens.service';
import { toSessionUser } from '../../users/serializers/user.serializer';
import { BCRYPT_COST, PASSWORD_TOKEN_PURPOSE, USER_STATUS } from '../../constants/users';
import { SESSION_RENEW_BEFORE_MS } from '../../constants/session';
import { CLEAN_LOCK, isLocked, lockMessage, registerFailure } from '../../utils/lockout';
import { signToken } from '../../utils/userToken';
import { MAILER, Mailer } from '../../mail/mailer';
import { resetPasswordEmail } from '../../mail/templates';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, ResetPasswordDto } from '../dto/auth.dto';

// HttpStatus de Nest no trae 423
const HTTP_LOCKED = 423;

export const INVALID_CREDENTIALS = 'Correo o contraseña incorrectos';

// Hash real de relleno para que un correo inexistente tarde lo mismo que uno existente
const DUMMY_HASH = bcrypt.hashSync('no-password-here', BCRYPT_COST);

export interface IssuedSession {
  token: string;
  maxAgeMs: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly tokens: PasswordTokensService,
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  /** Correo + contraseña, con bloqueo progresivo (5 intentos → 15 min → 1 h → 24 h). No hay registro abierto. */
  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmailWithHash(dto.email);

    if (!user || !user.passwordHash || user.status !== USER_STATUS.ACTIVE) {
      // Igualamos el tiempo de respuesta para no revelar si el correo existe
      await bcrypt.compare(dto.password, DUMMY_HASH);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    if (isLocked(user)) throw new HttpException(lockMessage(user.lockedUntil), HTTP_LOCKED);

    if (!(await bcrypt.compare(dto.password, user.passwordHash))) {
      const next = registerFailure({
        failedAttempts: user.failedAttempts,
        lockedUntil: user.lockedUntil,
        lockCount: user.lockCount,
      });
      await this.dataSource.getRepository(UserEntity).update(user.id, next);
      if (isLocked(next)) throw new HttpException(lockMessage(next.lockedUntil), HTTP_LOCKED);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.dataSource.getRepository(UserEntity).update(user.id, { ...CLEAN_LOCK, lastLoginAt: new Date() });
    delete user.passwordHash;
    return { session: this.issue(user), body: { user: toSessionUser(user) } };
  }

  /** Siempre responde igual (no revela si el correo existe). */
  async forgot(dto: ForgotPasswordDto): Promise<void> {
    const user = await this.usersService.findByEmailWithHash(dto.email);
    if (!user || user.status !== USER_STATUS.ACTIVE) return;
    const token = await this.tokens.issue(user.id, PASSWORD_TOKEN_PURPOSE.RESET);
    // El token va después del "#": nunca llega al servidor ni a los logs
    await this.mailer.send(resetPasswordEmail(user.email, user.fullName, `${this.config.get('APP_URL')}/reset-password#${token}`));
  }

  /** Nueva contraseña (reset o invitación). Cierra todas las sesiones y quita el bloqueo. */
  async reset(dto: ResetPasswordDto): Promise<void> {
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
    await this.dataSource.transaction(async (manager) => {
      const userId = await this.tokens.consume(dto.token, manager);
      const repo = manager.getRepository(UserEntity);
      await repo.update(userId, { passwordHash, ...CLEAN_LOCK });
      await repo.increment({ id: userId }, 'sessionVersion', 1);
    });
  }

  /**
   * Cambiar mi contraseña con la sesión abierta. Exige la actual; responde 400 (no 401) si no coincide, para que el
   * front no lo confunda con una sesión vencida. Cierra las demás sesiones (`sessionVersion`), quita el bloqueo y
   * devuelve una sesión nueva para este dispositivo, que sigue dentro.
   */
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<IssuedSession> {
    const repo = this.dataSource.getRepository(UserEntity);
    const user = await repo.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id: userId }).getOne();
    if (!user || !user.passwordHash || user.status !== USER_STATUS.ACTIVE) throw new UnauthorizedException('Invalid user');
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) throw new BadRequestException('La contraseña actual no es correcta');
    if (await bcrypt.compare(dto.newPassword, user.passwordHash)) throw new BadRequestException('La contraseña nueva debe ser distinta de la actual');

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);
    await this.dataSource.transaction(async (m) => {
      await m.getRepository(UserEntity).update(userId, { passwordHash, ...CLEAN_LOCK });
      await m.getRepository(UserEntity).increment({ id: userId }, 'sessionVersion', 1);
    });
    return this.issue(await repo.findOneByOrFail({ id: userId }));
  }

  async me(userId: string) {
    const user = await this.usersService.findActiveById(userId);
    if (!user) throw new UnauthorizedException('Invalid user');
    return { user, body: { user: toSessionUser(user) } };
  }

  /** Renovación deslizante: token nuevo si al actual le quedan menos de 2 días. */
  maybeRenew(user: UserEntity, tokenExp?: number): IssuedSession | null {
    if (!tokenExp) return null;
    return tokenExp * 1000 - Date.now() < SESSION_RENEW_BEFORE_MS ? this.issue(user) : null;
  }

  async logoutAll(userId: string): Promise<void> {
    await this.usersService.revokeSessions(userId);
  }

  private issue(user: UserEntity): IssuedSession {
    const token = signToken(
      { sub: user.id, ver: user.sessionVersion ?? 1 },
      this.config.get<string>('JWT_SECRET'),
      this.config.get<string>('JWT_EXPIRES', '7d'),
    );
    const { exp, iat } = jwt.decode(token) as { exp: number; iat: number };
    return { token, maxAgeMs: (exp - iat) * 1000 };
  }
}
