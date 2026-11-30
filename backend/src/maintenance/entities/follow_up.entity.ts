import { Column, Entity, JoinColumn, OneToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { OrderEntity } from '../../orders/entities/order.entity';

/**
 * Marca "contactado" del seguimiento de mantenimiento: una por orden instalada. Que exista la fila es lo que
 * saca a la orden de Pendientes y la pasa al Historial (con quién y cuándo).
 */
@Entity({ name: 'follow_ups' })
export class FollowUpEntity extends BaseEntity {
  @OneToOne(() => OrderEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  /** Fija el servidor al marcar; nunca viene del cliente. */
  @Column({ name: 'contactedAt', type: 'timestamptz' })
  contactedAt: Date;

  @Column({ name: 'contactedBy', type: 'uuid', nullable: true })
  contactedBy: string;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string;
}
