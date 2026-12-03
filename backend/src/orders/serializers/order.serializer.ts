import { ROLES } from '../../constants/roles';
import { OrderEntity } from '../entities/order.entity';
import { fromCents, toCents } from '../../utils/money';
import { stalledDays } from '../utils/stalled-orders';
import { followUpDays, needsPaymentConfirmation } from '../utils/card-alerts';

export interface ViewExtras {
  costsRecorded: boolean;
  /** Solo en el tablero de Administración: clave de la foto de portada (o `null`). */
  coverKey?: string | null;
}

const person = (u?: { id: string; fullName: string; phone?: string | null } | null) =>
  u ? { id: u.id, fullName: u.fullName, phone: u.phone ?? null } : null;

const client = (o: OrderEntity) => ({
  id: o.client.id,
  businessName: o.client.businessName,
  phone: o.client.phone ?? null,
  email: o.client.email ?? null,
  address: o.client.address ?? null,
});

/** Saldo calculado por el servidor, en centavos exactos. El front nunca lo calcula. */
const balance = (o: OrderEntity) => (o.quotedAmount === null ? null : fromCents(toCents(o.quotedAmount) - toCents(o.downPayment)));

/**
 * Una vista por rol. Los costos internos y la utilidad NO viven aquí (están en `order_costs`):
 * ninguna vista los incluye, ni siquiera la de Administración (solo `costsRecorded`).
 * El instalador no ve montos, comisiones, vendedor ni notas internas.
 */
export const toOrderView = (o: OrderEntity, role: ROLES | string, extras: ViewExtras, now = new Date()) => {
  const base = {
    id: o.id,
    folio: o.folio,
    status: o.status,
    client: client(o),
    requiredService: o.requiredService,
    serviceType: o.serviceType,
    scheduledAt: o.scheduledAt ?? null,
    arrivedAt: o.arrivedAt ?? null,
    isWarranty: o.isWarranty,
    stageChangedAt: o.stageChangedAt ?? null,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
  if (role === ROLES.INSTALLER) {
    return { ...base, installerNotes: o.installerNotes ?? null };
  }
  const shared = {
    ...base,
    seller: person(o.seller),
    installer: person(o.installer),
    quotedAmount: o.quotedAmount,
    downPayment: o.downPayment,
    balance: balance(o),
    sellerCommission: o.sellerCommission,
    commissionPaid: o.commissionPaid,
    isMerik: o.isMerik,
    notes: o.notes ?? null,
    rejectionReason: o.rejectionReason ?? null,
    rejectionNote: o.rejectionNote ?? null,
    quoteSentAt: o.quoteSentAt ?? null,
    approvedAt: o.approvedAt ?? null,
    completedAt: o.completedAt ?? null,
    paidAt: o.paidAt ?? null,
    stalledDays: stalledDays(o, now),
    // Reporte Semanal: canal del prospecto y último contacto (lo fija el servidor)
    prospectChannel: o.prospectChannel ?? null,
    lastContactAt: o.lastContactAt ?? null,
    // "Requiere seguimiento": cotización enviada hace 3 días o más (lo ve también el vendedor en lo suyo)
    followUpDays: followUpDays(o, now),
  };
  if (role === ROLES.SELLER) return shared;
  return {
    ...shared,
    prospectOrigin: o.prospectOrigin,
    assignmentNotes: o.assignmentNotes ?? null,
    installerNotes: o.installerNotes ?? null,
    quotePdfKey: o.quotePdfKey ?? null,
    costsRecorded: extras.costsRecorded,
    ...(extras.coverKey !== undefined ? { coverKey: extras.coverKey } : {}),
    // "Confirmar Pago": instalada o por cobrar con saldo (solo Administración y Dirección)
    needsPaymentConfirmation: needsPaymentConfirmation(o),
  };
};
