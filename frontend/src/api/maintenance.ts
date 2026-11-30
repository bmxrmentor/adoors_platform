import api from './api';

const resource = '/maintenance/follow-up';

export type FollowUpState = 'PENDING' | 'CONTACTED' | 'MAINTENANCE_SCHEDULED';

export interface FollowUpRow {
  orderId: string;
  folio: string;
  requiredService: string;
  installedAt: string;
  monthsSince: number;
  client: { id: string; businessName: string; phone: string | null; address: string | null };
  state: FollowUpState;
  contactedAt: string | null;
  contactedBy: { id: string; fullName: string | null } | null;
  note: string | null;
}

export interface FollowUpList {
  items: FollowUpRow[];
  total: number;
  page: number;
  limit: number;
  since: string | null;
  counts: { pending: number; history: number };
}

export default {
  list(params: { tab?: 'PENDING' | 'HISTORY'; page?: number; limit?: number } = {}) {
    return api.get<FollowUpList>(resource, { params });
  },
  contact(orderId: string, note?: string) {
    return api.post<FollowUpRow>(`${resource}/${orderId}/contact`, { note: note || undefined });
  },
  undo(orderId: string) {
    return api.delete<{ undone: boolean }>(`${resource}/${orderId}/contact`);
  },
  setSince(since: string | null) {
    return api.put<{ since: string | null }>(`${resource}/since`, { since });
  },
};
