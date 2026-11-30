import api from './api';
import type { Role } from './types';
import type { ServiceType } from '@/utils/labels';
import type { StageKey } from '@/utils/stages';

const resource = '/dashboard';

/** Fila de un desglose: lo mínimo para identificar la orden. Nunca trae costos ni utilidad. */
export interface DashRow {
  id: string;
  folio: string;
  status: StageKey;
  clientName: string;
  serviceType: ServiceType;
  isMerik: boolean;
  sellerName: string | null;
  installerName: string | null;
  amount: number | null;
  downPayment: number;
}

export interface Card {
  count: number;
  rows: DashRow[];
  amount?: number;
}

export interface OperationalBlock {
  newContacts: Card;
  quotesToDo: Card;
  withoutTechnician: Card;
  quotesSent: Card;
  inProgress: Card;
}

export interface MoneyCard {
  total: number;
  count: number;
  rows: DashRow[];
}
export type FinanceGroupKey = 'GLOBAL' | 'SALES' | 'MAINTENANCE';
export type FinanceGroupData = { quoted: MoneyCard; sold: MoneyCard; collected: MoneyCard };

export interface Overview {
  period: { from: string; to: string };
  operational: { today: OperationalBlock; month: OperationalBlock; period: OperationalBlock };
  finance: Record<FinanceGroupKey, FinanceGroupData>;
  balance: { grand: number; sales: number; maintenance: number };
  activeInstallations: DashRow[];
  recentInstallations: DashRow[];
}

export interface SellerMonth {
  sales: number;
  goal: number;
  percent: number;
  missing: number;
  reached: boolean;
  pendingCommission: number;
  pendingCommissionCount: number;
  quotedAmount: number;
  closedCount: number;
  soldCount: number;
}

export interface SellerCard {
  id: string;
  fullName: string;
  role: Role;
  active: boolean;
  sales: number;
  goal: number;
  percent: number;
  missing: number;
  reached: boolean;
  ownProspects: number;
  companyProspects: number;
  activeOrders: number;
}

export interface InstallerCard {
  id: string;
  fullName: string;
  active: boolean;
  finishedThisMonth: number;
  averageDurationMs: number | null;
  activeOrder: DashRow | null;
  history: Array<DashRow & { finishedAt: string | null; durationMs: number | null }>;
}

export default {
  overview(params: { from?: string; to?: string } = {}) {
    return api.get<Overview>(`${resource}/overview`, { params });
  },
  seller() {
    return api.get<{ month: SellerMonth; orderCount: number }>(`${resource}/seller`);
  },
  goal() {
    return api.get<{ monthlySalesGoal: number }>(`${resource}/goal`);
  },
  setGoal(monthlySalesGoal: number) {
    return api.put<{ monthlySalesGoal: number }>(`${resource}/goal`, { monthlySalesGoal });
  },
  sellers() {
    return api.get<{ goal: number; items: SellerCard[] }>(`${resource}/sellers`);
  },
  installers() {
    return api.get<{ items: InstallerCard[] }>(`${resource}/installers`);
  },
};
