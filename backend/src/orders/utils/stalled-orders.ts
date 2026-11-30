import { ORDER_STATUS, STAGE_LIMIT_DAYS } from '../../constants/orders';

interface StageOrder {
  status: ORDER_STATUS;
  createdAt: Date;
  updatedAt?: Date | null;
  stageChangedAt?: Date | null;
}

/** Desde cuándo está la orden en su etapa: cambio de etapa → última actualización → creación. */
export const stageStart = (o: StageOrder): Date => o.stageChangedAt ?? o.updatedAt ?? o.createdAt;

/** Días detenida si rebasa el límite de su etapa; `null` si va a tiempo o la etapa no tiene límite. */
export const stalledDays = (o: StageOrder, now = new Date()): number | null => {
  const limit = STAGE_LIMIT_DAYS[o.status];
  if (limit === undefined) return null;
  const days = Math.floor((now.getTime() - stageStart(o).getTime()) / 86_400_000);
  return days >= limit ? days : null;
};
