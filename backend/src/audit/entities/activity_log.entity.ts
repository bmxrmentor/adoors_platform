import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';

/**
 * `historial_actividad`. Se escribe desde los servicios, en la misma transacción que el cambio
 * (no por triggers). Solo lo lee Administración.
 */
@Entity({ name: 'activity_log' })
export class ActivityLogEntity extends BaseEntity {
  @Column({ name: 'action', length: 120 })
  action: string;

  @Index('IDX_activity_log_order')
  @Column({ name: 'orderId', type: 'uuid', nullable: true })
  orderId: string;

  @Column({ name: 'folio', length: 24, nullable: true })
  folio: string;

  @Column({ name: 'detail', type: 'jsonb', nullable: true })
  detail: Record<string, unknown>;

  @Column({ name: 'userId', type: 'uuid', nullable: true })
  userId: string;
}
