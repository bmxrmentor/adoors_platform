import api from './api';
import type { ServiceType } from '@/utils/labels';

export interface Evidence {
  id: string;
  installerName: string | null;
  photoKeys: string[];
  beforePhotoKeys: string[];
  closingComments: string | null;
  completedAt: string;
}

export type ScheduleBucket = 'LATE' | 'TODAY' | 'TOMORROW' | 'LATER' | 'UNSCHEDULED';

export interface AgendaItem {
  id: string;
  folio: string;
  status: 'APPROVED' | 'ON_ROUTE';
  serviceType: ServiceType;
  requiredService: string;
  scheduledAt: string | null;
  bucket: ScheduleBucket;
  arrivedAt: string | null;
  /** Asignada hace menos de 48 h y sin llegada: el servidor la calcula y la manda primero */
  isNew: boolean;
  notes: string | null;
  installerNotes: string | null;
  sellerNotes: string | null;
  client: { businessName: string; phone: string | null; address: string | null };
}

export interface HistoryItem {
  id: string;
  folio: string;
  requiredService: string;
  completedAt: string | null;
  client: { businessName: string; address: string | null };
}

export default {
  list(orderId: string) {
    return api.get<{ items: Evidence[] }>(`/orders/${orderId}/evidence`);
  },
  finish(orderId: string, body: { photoKeys: string[]; beforePhotoKeys?: string[]; closingComments?: string }) {
    return api.post<Evidence & { orderStatus: string }>(`/orders/${orderId}/evidence`, body);
  },
  agenda() {
    return api.get<{ items: AgendaItem[] }>('/installer/agenda');
  },
  history() {
    return api.get<{ items: HistoryItem[] }>('/installer/history');
  },
};
