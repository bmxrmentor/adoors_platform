import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Brackets, Repository } from 'typeorm';
import { UserEntity } from '../entities/user.entity';
import { ROLES } from '../../constants/roles';
import { BCRYPT_COST, PASSWORD_TOKEN_PURPOSE, USER_STATUS } from '../../constants/users';
import { CLEAN_LOCK } from '../../utils/lockout';
import { CreateStaffDto, ListUsersQuery, UpdateMeDto, UpdateStaffDto } from '../dto/user.dto';
import { PasswordTokensService } from './password-tokens.service';
import { MAILER, Mailer } from '../../mail/mailer';
import { inviteEmail } from '../../mail/templates';
import { toStaffUser } from '../serializers/user.serializer';
import { MSG_ONLY_DIRECTOR, MSG_ONLY_SUPERADMIN, canManageUser, roleChangeBlock } from '../utils/role-rules';

const ROLE_LABEL: Record<ROLES, string> = {
  [ROLES.SUPERADMIN]: 'superadministrador',
  [ROLES.DIRECTOR]: 'director',
  [ROLES.ADMIN]: 'administrador',
  [ROLES.SELLER]: 'vendedor',
  [ROLES.INSTALLER]: 'instalador',
};

export interface Actor {
  id: string;
  role: ROLES;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity) private readonly userRepo: Repository<UserEntity>,
    private readonly tokens: PasswordTokensService,
    private readonly config: ConfigService,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  findActiveById(id: string): Promise<UserEntity | null> {
    return this.userRepo.findOne({ where: { id, status: USER_STATUS.ACTIVE } });
  }

  async findByIdOrFail(id: string): Promise<UserEntity> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return user;
  }

  /** Para el login: trae el hash (que normalmente no se selecciona). */
  findByEmailWithHash(email: string): Promise<UserEntity | null> {
    return this.userRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email })
      .getOne();
  }

  emailExists(email: string): Promise<boolean> {
    return this.userRepo.exist({ where: { email } });
  }

  async updateMe(id: string, dto: UpdateMeDto): Promise<UserEntity> {
    const patch: Partial<UserEntity> = {};
    if (dto.fullName !== undefined) patch.fullName = dto.fullName;
    if (dto.phone !== undefined) patch.phone = dto.phone || null;
    if (Object.keys(patch).length) await this.userRepo.update(id, patch);
    return this.findByIdOrFail(id);
  }

  /** Sube la versión de sesión: todos los JWT emitidos antes dejan de servir. */
  async revokeSessions(id: string): Promise<void> {
    await this.userRepo.increment({ id }, 'sessionVersion', 1);
  }

  // ───────────── Personal (ADMIN y DIRECTOR) ─────────────

  async list(query: ListUsersQuery) {
    const qb = this.userRepo.createQueryBuilder('u').addSelect('u.passwordHash');
    qb.andWhere(query.deleted ? 'u.deletedAt IS NOT NULL' : 'u.deletedAt IS NULL');
    if (query.role) qb.andWhere('u.role = :role', { role: query.role });
    if (query.status) qb.andWhere('u.status = :status', { status: query.status });
    if (query.search?.trim()) {
      const term = `%${query.search.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((w) => w.where('LOWER(u.fullName) LIKE :term', { term }).orWhere('u.email LIKE :term', { term })),
      );
    }
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [items, total] = await qb
      .orderBy('u.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items: items.map(toStaffUser), total, page, limit };
  }

  /**
   * Alta de personal. Con `password` (la fija Administración) la cuenta nace activa y entra de inmediato, sin
   * correo; sin ella, queda sin contraseña y se manda la invitación por correo (72 h).
   */
  async createStaff(dto: CreateStaffDto, actor: Actor) {
    const block = roleChangeBlock(actor, { id: null, role: null }, dto.role);
    if (block) throw new BadRequestException(block);
    if (await this.emailExists(dto.email)) throw new ConflictException('Ya hay una cuenta con ese correo');
    const passwordHash = dto.password ? await bcrypt.hash(dto.password, BCRYPT_COST) : null;
    const user = await this.userRepo.save(
      this.userRepo.create({ fullName: dto.fullName, email: dto.email, phone: dto.phone ?? null, role: dto.role, passwordHash }),
    );
    if (!passwordHash) await this.sendInvite(user);
    // Nunca se devuelve la contraseña ni su hash: solo se marca si ya tiene una
    return toStaffUser({ ...user, passwordHash: passwordHash ? 'set' : null } as UserEntity);
  }

  async resendInvite(id: string) {
    const user = await this.userRepo.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id }).getOne();
    if (!user) throw new NotFoundException('Usuario no encontrado');
    if (user.passwordHash) throw new ConflictException('Este usuario ya creó su contraseña');
    await this.sendInvite(user);
    return { sent: true };
  }

  async updateStaff(id: string, dto: UpdateStaffDto, actor: Actor) {
    const user = await this.userRepo.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id }).getOne();
    if (!user) throw new NotFoundException('Usuario no encontrado');
    this.assertCanManage(actor, user);
    if (user.deletedAt) throw new ConflictException('Restaura la cuenta antes de editarla');
    if (id === actor.id && dto.status === USER_STATUS.DISABLED) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta');
    }
    if (dto.role !== undefined && dto.role !== user.role) {
      const block = roleChangeBlock(actor, { id: user.id, role: user.role }, dto.role);
      if (block) throw new BadRequestException(block);
    }
    const patch: Partial<UserEntity> = {};
    if (dto.fullName !== undefined) patch.fullName = dto.fullName;
    if (dto.phone !== undefined) patch.phone = dto.phone || null;
    if (dto.role !== undefined) patch.role = dto.role;
    if (dto.status !== undefined) patch.status = dto.status;
    // Contraseña nueva puesta por Administración: quita el bloqueo por intentos y (abajo) cierra sus sesiones
    if (dto.password) {
      patch.passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
      Object.assign(patch, CLEAN_LOCK);
    }
    if (Object.keys(patch).length) await this.userRepo.update(id, patch);
    // Un instalador desactivado (o que deja de serlo) no se queda con órdenes asignadas
    if (user.role === ROLES.INSTALLER && (dto.status === USER_STATUS.DISABLED || (dto.role !== undefined && dto.role !== ROLES.INSTALLER))) {
      await this.userRepo.manager.query('UPDATE orders SET "installerId" = NULL WHERE "installerId" = $1', [id]);
    }
    // Desactivar, cambiar de rol o cambiar la contraseña cierra sus sesiones al momento
    if (dto.password || dto.status === USER_STATUS.DISABLED || (dto.role !== undefined && dto.role !== user.role)) {
      await this.revokeSessions(id);
    }
    return toStaffUser({ ...user, ...patch } as UserEntity);
  }

  private assertCanManage(actor: Actor, user: UserEntity) {
    if (!canManageUser(actor.role, user.role)) {
      throw new BadRequestException(user.role === ROLES.SUPERADMIN ? MSG_ONLY_SUPERADMIN : MSG_ONLY_DIRECTOR);
    }
  }

  /**
   * Soft delete: no se borra la fila. Queda desactivado y fuera de las listas, sin sesiones y sin órdenes
   * pendientes de instalar; sus órdenes, clientes, evidencias e historial conservan su nombre.
   */
  async remove(id: string, actor: Actor) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    this.assertCanManage(actor, user);
    if (id === actor.id) throw new BadRequestException('No puedes eliminar tu propia cuenta');
    if (user.deletedAt) throw new ConflictException('Este usuario ya está eliminado');
    await this.userRepo.update(id, { deletedAt: new Date(), status: USER_STATUS.DISABLED });
    await this.revokeSessions(id);
    if (user.role === ROLES.INSTALLER) {
      await this.userRepo.manager.query('UPDATE orders SET "installerId" = NULL WHERE "installerId" = $1', [id]);
    }
    return { deleted: true };
  }

  /** Restaura a un eliminado; queda DESACTIVADO hasta que Administración lo reactive. */
  async restore(id: string, actor: Actor) {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('Usuario no encontrado');
    this.assertCanManage(actor, user);
    if (!user.deletedAt) throw new ConflictException('Este usuario no está eliminado');
    await this.userRepo.update(id, { deletedAt: null });
    return toStaffUser({ ...user, deletedAt: null } as UserEntity);
  }

  private async sendInvite(user: UserEntity) {
    const token = await this.tokens.issue(user.id, PASSWORD_TOKEN_PURPOSE.INVITE);
    // El token va después del "#": nunca llega al servidor ni a los logs
    const url = `${this.config.get('APP_URL')}/reset-password#${token}`;
    await this.mailer.send(inviteEmail(user.email, user.fullName, url, ROLE_LABEL[user.role]));
  }
}
