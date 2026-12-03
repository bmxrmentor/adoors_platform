import api from './api';
import type { SessionResponse } from './types';

const resource = '/auth';

export default {
  login(email: string, password: string) {
    return api.post<SessionResponse>(`${resource}/login`, { email, password });
  },
  me() {
    return api.get<SessionResponse>(`${resource}/me`);
  },
  forgot(email: string) {
    return api.post<void>(`${resource}/forgot`, { email });
  },
  reset(token: string, password: string) {
    return api.post<void>(`${resource}/reset`, { token, password });
  },
  logout() {
    return api.post<void>(`${resource}/logout`);
  },
  /** Pide la actual; cierra mis otras sesiones y deja esta con una cookie nueva */
  changePassword(currentPassword: string, newPassword: string) {
    return api.post<void>(`${resource}/change-password`, { currentPassword, newPassword });
  },
  logoutAll() {
    return api.post<void>(`${resource}/logout-all`);
  },
};
