import { Column, Entity, Index } from 'typeorm';
import { Exclude } from 'class-transformer';
import { BaseEntity } from '../../config/base.entity';
import { ROLES } from '../../constants/roles';
import { USER_STATUS } from '../../constants/users';

/** Une `auth.users` + `perfiles` + `usuario_roles` de la plataforma anterior. El id se conserva. */
@Entity({ name: 'users' })
export class UserEntity extends BaseEntity {
  @Index('UQ_users_email', { unique: true })
  @Column({ name: 'email', length: 160 })
  email: string;

  /** null mientras un usuario invitado no crea su contraseña */
  @Exclude()
  @Column({ name: 'passwordHash', nullable: true, select: false })
  passwordHash: string;

  @Column({ name: 'role', type: 'enum', enum: ROLES, enumName: 'users_role_enum' })
  role: ROLES;

  @Column({ name: 'status', type: 'enum', enum: USER_STATUS, enumName: 'users_status_enum', default: USER_STATUS.ACTIVE })
  status: USER_STATUS;

  /** Soft delete (decidido 2026-11-29): el usuario no se borra, se marca. Sus órdenes e historial conservan su nombre. */
  @Exclude()
  @Column({ name: 'deletedAt', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @Column({ name: 'fullName', length: 120 })
  fullName: string;

  @Column({ name: 'phone', length: 20, nullable: true })
  phone: string;

  /** Sube al cerrar sesiones o cambiar contraseña: los JWT con otra versión dejan de servir */
  @Exclude()
  @Column({ name: 'sessionVersion', type: 'int', default: 1 })
  sessionVersion: number;

  @Exclude()
  @Column({ name: 'failedAttempts', type: 'int', default: 0 })
  failedAttempts: number;

  @Exclude()
  @Column({ name: 'lockedUntil', type: 'timestamptz', nullable: true })
  lockedUntil: Date;

  @Exclude()
  @Column({ name: 'lockCount', type: 'int', default: 0 })
  lockCount: number;

  @Column({ name: 'lastLoginAt', type: 'timestamptz', nullable: true })
  lastLoginAt: Date;
}
