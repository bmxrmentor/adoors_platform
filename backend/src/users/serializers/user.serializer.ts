import { UserEntity } from '../entities/user.entity';

/** Lo que ve el propio usuario (login / me / PATCH users/me). */
export const toSessionUser = (user: UserEntity) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  role: user.role,
  phone: user.phone ?? null,
});

/** Fila de la lista de personal (solo Administración). */
export const toStaffUser = (user: UserEntity) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone ?? null,
  role: user.role,
  status: user.status,
  lastLoginAt: user.lastLoginAt ?? null,
  createdAt: user.createdAt,
  // true mientras un invitado no ha creado su contraseña
  invitePending: user.passwordHash === null,
  deletedAt: user.deletedAt ?? null,
});

export type SessionUserDto = ReturnType<typeof toSessionUser>;
