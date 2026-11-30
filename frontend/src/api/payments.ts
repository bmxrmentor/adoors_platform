import api from './api';

export type PaymentMethod = 'CASH' | 'TRANSFER' | 'CARD' | 'CHECK' | 'OTHER';
export type PaymentStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';

export interface PaymentReport {
  id: string;
  orderId: string;
  folio: string;
  clientName: string | null;
  amount: number;
  method: PaymentMethod;
  note: string | null;
  receiptKey: string | null;
  status: PaymentStatus;
  rejectionReason: string | null;
  reportedByName: string | null;
  createdAt: string;
  reviewedAt: string | null;
  quotedAmount: number | null;
  downPayment: number;
  pendingBalance: number;
}

export default {
  report(orderId: string, body: { amount: number; method: PaymentMethod; note?: string; receiptKey?: string }) {
    return api.post<PaymentReport>(`/orders/${orderId}/payment-reports`, body);
  },
  forOrder(orderId: string) {
    return api.get<{ items: PaymentReport[] }>(`/orders/${orderId}/payment-reports`);
  },
  list(params: { status?: PaymentStatus | 'ALL' } = {}) {
    return api.get<{ items: PaymentReport[]; total: number }>('/payment-reports', { params });
  },
  review(id: string, body: { action: 'CONFIRM' | 'REJECT'; reason?: string }) {
    return api.post<PaymentReport>(`/payment-reports/${id}/review`, body);
  },
};
