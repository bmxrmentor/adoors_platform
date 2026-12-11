import api from './api';
import type { ContactMedium, ProspectChannel, ProspectOrigin, RejectionReason, ServiceType } from '@/utils/labels';
import type { StageKey } from '@/utils/stages';

const resource = '/orders';

export interface OrderClient {
  id: string;
  businessName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export interface Person {
  id: string;
  fullName: string;
  phone: string | null;
}

/**
 * Vista de una orden. Qué campos llegan depende del rol (lo decide el backend):
 *  - instalador: sin montos, vendedor ni notas internas;
 *  - vendedor: sus montos y comisión, sin origen del prospecto ni notas de asignación;
 *  - administración: todo menos los costos (solo `costsRecorded`).
 * Los costos y la utilidad nunca viajan aquí.
 */
export interface Order {
  id: string;
  folio: string;
  status: StageKey;
  client: OrderClient;
  requiredService: string;
  serviceType: ServiceType;
  scheduledAt: string | null;
  arrivedAt: string | null;
  isWarranty: boolean;
  stageChangedAt: string | null;
  createdAt: string;
  updatedAt: string;
  installerNotes?: string | null;
  seller?: Person | null;
  installer?: Person | null;
  quotedAmount?: number | null;
  downPayment?: number;
  balance?: number | null;
  sellerCommission?: number | null;
  commissionPaid?: boolean;
  isMerik?: boolean;
  notes?: string | null;
  rejectionReason?: RejectionReason | null;
  rejectionNote?: string | null;
  quoteSentAt?: string | null;
  approvedAt?: string | null;
  completedAt?: string | null;
  paidAt?: string | null;
  stalledDays?: number | null;
  /** Cotización enviada hace 3+ días: "Requiere seguimiento" (lo calcula el servidor) */
  followUpDays?: number | null;
  /** Instalada o por cobrar con saldo: "Confirmar Pago" (solo Administración y Dirección) */
  needsPaymentConfirmation?: boolean;
  /** Canal del prospecto (Reporte Semanal); nulo en órdenes viejas */
  prospectChannel?: ProspectChannel | null;
  /** Último contacto: lo fija el servidor (alta y "Registré contacto") */
  lastContactAt?: string | null;
  prospectOrigin?: ProspectOrigin;
  assignmentNotes?: string | null;
  quotePdfKey?: string | null;
  costsRecorded?: boolean;
  /** Solo en el tablero de Administración: clave de la foto de portada de la tarjeta */
  coverKey?: string | null;
}

export interface OrderList {
  items: Order[];
  total: number;
  page: number;
  limit: number;
}

export interface OrderFilters {
  status?: StageKey;
  q?: string;
  sellerId?: string;
  installerId?: string;
  clientId?: string;
  page?: number;
  limit?: number;
}

export interface CreateOrderInput {
  clientId?: string;
  client?: { businessName: string; phone?: string; email?: string; address?: string };
  requiredService: string;
  serviceType?: ServiceType;
  notes?: string;
  isMerik?: boolean;
  /** Obligatorio si no es mantenimiento */
  prospectChannel?: ProspectChannel;
  // Solo administración
  sellerId?: string;
  prospectOrigin?: ProspectOrigin;
  quotedAmount?: number;
}

export type UpdateOrderInput = Partial<{
  requiredService: string;
  serviceType: ServiceType;
  notes: string;
  isMerik: boolean;
  prospectChannel: ProspectChannel;
  arrivedAt: string;
  sellerId: string | null;
  installerId: string | null;
  quotedAmount: number | null;
  downPayment: number;
  sellerCommission: number | null;
  commissionPaid: boolean;
  prospectOrigin: ProspectOrigin;
  isWarranty: boolean;
  assignmentNotes: string;
  installerNotes: string;
  scheduledAt: string | null;
  quoteSentAt: string | null;
}>;

export interface HistoryEntry {
  id: string;
  action: string;
  detail: Record<string, unknown> | null;
  userId: string | null;
  userName: string | null;
  createdAt: string;
}

export interface ProspectContact {
  id: string;
  medium: ContactMedium;
  note: string | null;
  userName: string | null;
  createdAt: string;
}

export interface PendingCount {
  pipeline: number | null;
  mine: number;
}

export default {
  list(params: OrderFilters = {}) {
    return api.get<OrderList>(resource, { params });
  },
  /** Globos del menú: `pipeline` (solo Administración, `null` para el vendedor) y `mine` (mis prospectos nuevos) */
  pendingCount() {
    return api.get<PendingCount>(`${resource}/pending-count`);
  },
  board(params: Omit<OrderFilters, 'page' | 'limit'> = {}) {
    return api.get<{ items: Order[] }>(`${resource}/board`, { params });
  },
  get(id: string) {
    return api.get<Order>(`${resource}/${id}`);
  },
  create(payload: CreateOrderInput) {
    return api.post<Order>(resource, payload);
  },
  update(id: string, payload: UpdateOrderInput) {
    return api.patch<Order>(`${resource}/${id}`, payload);
  },
  /** Elimina la orden con todo lo suyo (solo Administración/Dirección) */
  remove(id: string) {
    return api.delete<{ deleted: boolean }>(`${resource}/${id}`);
  },
  /** "Cotizar": PDF + monto + fecha de envío; pasa a Cotización enviada (Administración) */
  sendQuote(id: string, body: { quotePdfKey: string; quotedAmount: number; quoteSentAt?: string }) {
    return api.post<Order>(`${resource}/${id}/quote`, body);
  },
  stage(id: string, payload: { status: StageKey; rejectionReason?: RejectionReason; rejectionNote?: string }) {
    return api.post<Order>(`${resource}/${id}/stage`, payload);
  },
  /** Seguimiento comercial: contactos registrados (más reciente primero) */
  contacts(id: string) {
    return api.get<{ items: ProspectContact[] }>(`${resource}/${id}/contacts`);
  },
  /** "Registré contacto": la fecha y el último contacto los fija el servidor; devuelve la orden actualizada */
  addContact(id: string, payload: { medium: ContactMedium; note?: string }) {
    return api.post<Order>(`${resource}/${id}/contacts`, payload);
  },
  history(id: string) {
    return api.get<HistoryEntry[]>(`${resource}/${id}/history`);
  },
};
