import api from './api';
import type { StageKey } from '@/utils/stages';

export type CollectionStatus = 'ON_ROUTE' | 'INSTALLED' | 'TO_COLLECT' | 'PAID';
export type CommissionState = 'IN_PROGRESS' | 'PENDING' | 'PAID' | 'NONE';

export interface CollectionRow {
  orderId: string;
  folio: string;
  status: StageKey;
  client: { businessName: string; phone: string | null };
  seller: { fullName: string } | null;
  installer: { fullName: string } | null;
  quotedAmount: number | null;
  downPayment: number;
  balance: number | null;
  isWarranty: boolean;
  costsRecorded: boolean;
}

export interface CollectionsResponse {
  items: CollectionRow[];
  totals: { quoted: number; downPayment: number; balance: number };
}

export interface CommissionRow {
  orderId: string;
  folio: string;
  status: StageKey;
  client: { businessName: string };
  seller: { id: string; fullName: string };
  quotedAmount: number | null;
  balance: number | null;
  prospectOrigin: 'OWN' | 'COMPANY';
  isWarranty: boolean;
  commission: number;
  commissionPaid: boolean;
  state: CommissionState;
  paidAt: string | null;
}

export interface CommissionsResponse {
  items: CommissionRow[];
  totals: { pending: number; paid: number; inProgress: number };
}

export default {
  collections(params: { status?: CollectionStatus; q?: string } = {}) {
    return api.get<CollectionsResponse>('/collections', { params });
  },
  commissions(params: { state?: CommissionState; sellerId?: string } = {}) {
    return api.get<CommissionsResponse>('/commissions', { params });
  },
};
