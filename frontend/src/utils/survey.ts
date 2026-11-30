/** Pieza de una venta de accesorios; se guarda como texto "2 × Control remoto" (igual que el backend). */
export interface AccessoryPiece { piece: string; quantity: string }

export const pieceToText = (p: AccessoryPiece): string => {
  const n = Number(p.quantity) > 0 ? Math.round(Number(p.quantity)) : 1;
  return `${n} × ${p.piece.trim()}`;
};

export const textToPiece = (text: string): AccessoryPiece => {
  const m = /^(\d+)\s*×\s*(.+)$/.exec(text.trim());
  return m ? { quantity: m[1] ?? '1', piece: m[2] ?? '' } : { quantity: '1', piece: text.trim() };
};

export const needsMeasurements = (serviceType: string): boolean => serviceType !== 'ACCESSORIES_SALE';

/** Etiqueta de agenda: "Hoy · 10:00", "Mañana · 09:30", "Atrasada", "Sin fecha" (el servidor decide el día en la zona del negocio). */
export const scheduleLabel = (bucket: string, scheduledAt: string | null, fmtTime: (iso: string) => string, fmtDate: (iso: string) => string): string => {
  if (!scheduledAt) return 'Sin fecha asignada';
  switch (bucket) {
    case 'TODAY': return `Hoy · ${fmtTime(scheduledAt)}`;
    case 'TOMORROW': return `Mañana · ${fmtTime(scheduledAt)}`;
    case 'LATE': return `Atrasada · ${fmtDate(scheduledAt)}`;
    default: return `${fmtDate(scheduledAt)} · ${fmtTime(scheduledAt)}`;
  }
};
