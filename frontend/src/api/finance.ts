import api from './api';
import type { StageKey } from '@/utils/stages';

export interface OrderCosts {
  orderId: string;
  folio: string;
  recorded: boolean;
  materials: number;
  labor: number;
  commission: number;
  price: number;
  cost: number;
  /** null mientras no haya costos capturados */
  profit: number | null;
  margin: number | null;
  recordedByName: string | null;
  updatedAt: string | null;
}

export interface ProfitSummary {
  sold: number;
  price: number;
  cost: number;
  profit: number;
  margin: number;
  withoutCosts: number;
  soldWithoutCosts: number;
}

export interface DirectorFinance {
  period: { from: string; to: string };
  summary: ProfitSummary;
  byService: { sales: ProfitSummary; maintenance: ProfitSummary };
  netProfitMonth: ProfitSummary;
  series: Array<{ day: string; sold: number; price: number; cost: number; profit: number }>;
  /** Total del aviso de costos pendientes (ventas del periodo + cerradas del mes, sin repetir) */
  withoutCostsTotal: number;
  /** Las órdenes que suman "Total Vendido" (mismo periodo), más reciente primero */
  soldOrders: Array<{
    id: string; folio: string; status: StageKey; serviceType: string; clientName: string; sellerName: string | null;
    amount: number | null; soldAt: string; costsRecorded: boolean; profit: number | null;
  }>;
  withoutCosts: Array<{ id: string; folio: string; status: StageKey; clientName: string; sellerName: string | null; amount: number | null; soldAt: string }>;
}

export default {
  costs(orderId: string) {
    return api.get<OrderCosts>(`/orders/${orderId}/costs`);
  },
  saveCosts(orderId: string, body: { materials: number; labor: number; commission: number }) {
    return api.put<OrderCosts>(`/orders/${orderId}/costs`, body);
  },
  director(params: { from?: string; to?: string } = {}) {
    return api.get<DirectorFinance>('/finance/director', { params });
  },
};
