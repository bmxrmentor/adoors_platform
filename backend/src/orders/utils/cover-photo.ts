/**
 * Portada de la tarjeta (estilo Trello, como `portada-orden.tsx` de Lovable): la primera foto del levantamiento más
 * viejo con fotos; si no hay, la primera de la evidencia de instalación (después, antes). `null` si no hay ninguna.
 */
export interface CoverSurvey { orderId: string; photoKeys: string[] | null; createdAt: Date }
export interface CoverEvidence { orderId: string; photoKeys: string[] | null; beforePhotoKeys: string[] | null; completedAt: Date }

const first = (...lists: Array<string[] | null | undefined>) => lists.flatMap((l) => l ?? []).find((k) => !!k) ?? null;

export const coverKeys = (surveys: CoverSurvey[], evidence: CoverEvidence[]): Map<string, string> => {
  const covers = new Map<string, string>();
  for (const s of [...surveys].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const key = first(s.photoKeys);
    if (key && !covers.has(s.orderId)) covers.set(s.orderId, key);
  }
  for (const e of [...evidence].sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime())) {
    if (covers.has(e.orderId)) continue;
    const key = first(e.photoKeys, e.beforePhotoKeys);
    if (key) covers.set(e.orderId, key);
  }
  return covers;
};
