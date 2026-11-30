import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { PASSWORD_TOKEN_PURPOSE } from '../../constants/users';
import { UserEntity } from './user.entity';

// Links de un solo uso para "olvidé mi contraseña" y para la invitación de coach/admin.
@Entity({ name: 'password_tokens' })
export class PasswordTokenEntity extends BaseEntity {
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: UserEntity;

  /** sha256 del token; el token en claro solo viaja en el correo */
  @Index('UQ_password_tokens_hash', { unique: true })
  @Column({ name: 'tokenHash', length: 64 })
  tokenHash: string;

  @Column({ name: 'purpose', type: 'enum', enum: PASSWORD_TOKEN_PURPOSE })
  purpose: PASSWORD_TOKEN_PURPOSE;

  @Column({ name: 'expiresAt', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'usedAt', type: 'timestamptz', nullable: true })
  usedAt: Date;
}
