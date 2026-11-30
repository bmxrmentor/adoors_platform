import type { Order, UpdateOrderInput } from '@/api/orders';
import type { ProspectOrigin, ServiceType } from '@/utils/labels';
import { fromLocalInput, toLocalInput } from '@/utils/format';

/** Lo que se captura en el formulario de edición (todo texto, como lo entregan los controles nativos). */
export interface OrderForm {
  requiredService: string;
  serviceType: ServiceType;
  notes: string;
  isMerik: boolean;
  // Solo administración
  sellerId: string;
  installerId: string;
  quotedAmount: string;
  downPayment: string;
  sellerCommission: string;
  commissionPaid: boolean;
  prospectOrigin: ProspectOrigin;
  isWarranty: boolean;
  assignmentNotes: string;
  installerNotes: string;
  scheduledAt: string;
  quoteSentAt: string;
}

const text = (v: string | null | undefined) => v ?? '';
const money = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

export const formFromOrder = (o: Order): OrderForm => ({
  requiredService: o.requiredService,
  serviceType: o.serviceType,
  notes: text(o.notes),
  isMerik: !!o.isMerik,
  sellerId: o.seller?.id ?? '',
  installerId: o.installer?.id ?? '',
  quotedAmount: money(o.quotedAmount),
  downPayment: money(o.downPayment),
  sellerCommission: money(o.sellerCommission),
  commissionPaid: !!o.commissionPaid,
  prospectOrigin: o.prospectOrigin ?? 'OWN',
  isWarranty: o.isWarranty,
  assignmentNotes: text(o.assignmentNotes),
  installerNotes: text(o.installerNotes),
  scheduledAt: toLocalInput(o.scheduledAt),
  quoteSentAt: toLocalInput(o.quoteSentAt),
});

const sameMoney = (form: string, current: number | null | undefined) => (form === '' ? current == null : Number(form) === current);
const asMoney = (form: string): number | null => (form === '' ? null : Number(form));

/**
 * Solo los campos que cambiaron. Un vendedor jamás manda campos de administración (el backend respondería 403
 * con el nombre del campo): lo que no tocó, no viaja.
 */
export const buildPatch = (order: Order, form: OrderForm, ops: boolean): UpdateOrderInput => {
  const patch: UpdateOrderInput = {};
  if (form.requiredService.trim() !== order.requiredService) patch.requiredService = form.requiredService.trim();
  if (form.serviceType !== order.serviceType) patch.serviceType = form.serviceType;
  if (form.notes.trim() !== text(order.notes).trim()) patch.notes = form.notes.trim();
  if (form.isMerik !== !!order.isMerik) patch.isMerik = form.isMerik;
  if (!ops) return patch;

  if (form.sellerId !== (order.seller?.id ?? '')) patch.sellerId = form.sellerId || null;
  if (form.installerId !== (order.installer?.id ?? '')) patch.installerId = form.installerId || null;
  if (!sameMoney(form.quotedAmount, order.quotedAmount)) patch.quotedAmount = asMoney(form.quotedAmount);
  if (!sameMoney(form.downPayment, order.downPayment)) patch.downPayment = asMoney(form.downPayment) ?? 0;
  if (!sameMoney(form.sellerCommission, order.sellerCommission)) patch.sellerCommission = asMoney(form.sellerCommission);
  if (form.commissionPaid !== !!order.commissionPaid) patch.commissionPaid = form.commissionPaid;
  if (form.prospectOrigin !== (order.prospectOrigin ?? 'OWN')) patch.prospectOrigin = form.prospectOrigin;
  if (form.isWarranty !== order.isWarranty) patch.isWarranty = form.isWarranty;
  if (form.assignmentNotes.trim() !== text(order.assignmentNotes).trim()) patch.assignmentNotes = form.assignmentNotes.trim();
  if (form.installerNotes.trim() !== text(order.installerNotes).trim()) patch.installerNotes = form.installerNotes.trim();
  if (form.scheduledAt !== toLocalInput(order.scheduledAt)) patch.scheduledAt = fromLocalInput(form.scheduledAt);
  if (form.quoteSentAt !== toLocalInput(order.quoteSentAt)) patch.quoteSentAt = fromLocalInput(form.quoteSentAt);
  return patch;
};
