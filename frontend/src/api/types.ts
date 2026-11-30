export type Role = 'SUPERADMIN' | 'DIRECTOR' | 'ADMIN' | 'SELLER' | 'INSTALLER';

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  phone: string | null;
}

export interface SessionResponse {
  user: SessionUser;
}
