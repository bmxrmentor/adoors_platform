import { Column, Entity, JoinColumn, OneToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { DecimalNumberTransformer } from '../../utils/money';
import { OrderEntity } from './order.entity';
import { UserEntity } from '../../users/entities/user.entity';

/**
 * Estructura de costos de una orden (materiales, mano de obra, comisión). Solo ADMIN/DIRECTOR.
 * Que exista la fila equivale a `costos_registrados = true` de la plataforma anterior.
 * La utilidad no se guarda: se calcula en `orders/utils/profit.ts`.
 */
@Entity({ name: 'order_costs' })
export class OrderCostEntity extends BaseEntity {
  @OneToOne(() => OrderEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  @Column({ name: 'materials', type: 'numeric', precision: 12, scale: 2, default: 0, transformer: DecimalNumberTransformer })
  materials: number;

  @Column({ name: 'labor', type: 'numeric', precision: 12, scale: 2, default: 0, transformer: DecimalNumberTransformer })
  labor: number;

  @Column({ name: 'commission', type: 'numeric', precision: 12, scale: 2, default: 0, transformer: DecimalNumberTransformer })
  commission: number;

  /** Quién capturó o actualizó los costos por última vez */
  @Column({ name: 'recordedBy', type: 'uuid', nullable: true })
  recordedBy: string;
}
