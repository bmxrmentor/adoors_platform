import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { PasswordTokenEntity } from '../entities/password_token.entity';
import { UserEntity } from '../entities/user.entity';
import { INVITE_TOKEN_HOURS, PASSWORD_TOKEN_PURPOSE, RESET_TOKEN_HOURS } from '../../constants/users';
import { generateSecureToken, hashSecureToken } from '../../utils/secure-token';

const HOURS = {
  [PASSWORD_TOKEN_PURPOSE.RESET]: RESET_TOKEN_HOURS,
  [PASSWORD_TOKEN_PURPOSE.INVITE]: INVITE_TOKEN_HOURS,
};

export const INVALID_LINK_MESSAGE = 'El enlace ya no sirve. Pide uno nuevo';

@Injectable()
export class PasswordTokensService {
  constructor(
    @InjectRepository(PasswordTokenEntity)
    private readonly tokenRepo: Repository<PasswordTokenEntity>,
  ) {}

  /**
   * Emite un token nuevo y deja inservibles los anteriores sin usar del usuario
   * (si pide "olvidé mi contraseña" 3 veces, solo sirve el último correo).
   */
  async issue(userId: string, purpose: PASSWORD_TOKEN_PURPOSE): Promise<string> {
    const now = new Date();
    await this.tokenRepo.update({ user: { id: userId }, usedAt: IsNull() }, { usedAt: now });
    const token = generateSecureToken();
    await this.tokenRepo.save(
      this.tokenRepo.create({
        user: { id: userId } as UserEntity,
        tokenHash: hashSecureToken(token),
        purpose,
        expiresAt: new Date(now.getTime() + HOURS[purpose] * 60 * 60 * 1000),
      }),
    );
    return token;
  }

  /**
   * Marca el token como usado y regresa el id del usuario. Corre dentro de la transacción
   * del cambio de contraseña con bloqueo de fila: dos clics al mismo link no lo usan dos veces.
   */
  async consume(token: string, manager: EntityManager): Promise<string> {
    const row = await manager
      .getRepository(PasswordTokenEntity)
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.user', 'u')
      .where('t.tokenHash = :hash', { hash: hashSecureToken(token) })
      .setLock('pessimistic_write', undefined, ['t'])
      .getOne();

    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now() || !row.user) {
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }
    await manager.getRepository(PasswordTokenEntity).update(row.id, { usedAt: new Date() });
    return row.user.id;
  }
}
