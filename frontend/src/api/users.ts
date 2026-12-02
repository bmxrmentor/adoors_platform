import api from './api';
import type { Role } from './types';

const resource = '/users';

export interface StaffUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  status: 'ACTIVE' | 'DISABLED';
  lastLoginAt: string | null;
  createdAt: string;
  invitePending: boolean;
  deletedAt: string | null;
}

export interface StaffList {
  items: StaffUser[];
  total: number;
  page: number;
  limit: number;
}

export default {
  list(params: { role?: Role; status?: string; search?: string; deleted?: boolean; page?: number; limit?: number } = {}) {
    return api.get<StaffList>(resource, { params });
  },
  create(payload: { fullName: string; email: string; phone?: string; role: Role; password?: string }) {
    return api.post<StaffUser>(resource, payload);
  },
  update(id: string, payload: Partial<{ fullName: string; phone: string; role: Role; status: 'ACTIVE' | 'DISABLED'; password: string }>) {
    return api.patch<StaffUser>(`${resource}/${id}`, payload);
  },
  remove(id: string) {
    return api.delete<{ deleted: boolean }>(`${resource}/${id}`);
  },
  restore(id: string) {
    return api.post<StaffUser>(`${resource}/${id}/restore`);
  },
  resendInvite(id: string) {
    return api.post<{ sent: boolean }>(`${resource}/${id}/resend-invite`);
  },
};
