import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { PAYMENT_METHOD, PAYMENT_REPORT_STATUS } from '../../constants/orders';
import { DecimalNumberTransformer } from '../../utils/money';
import { OrderEntity } from '../../orders/entities/order.entity';
import { UserEntity } from '../../users/entities/user.entity';

/**
 * `abonos_reportados`: el vendedor reporta un abono recibido en campo y Administración lo confirma.
 * Al confirmar, el servicio suma el monto a `orders.downPayment` en la misma transacción.
 */
@Entity({ name: 'payment_reports' })
export class PaymentReportEntity extends BaseEntity {
  @Index('IDX_payment_reports_order')
  @ManyToOne(() => OrderEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  @Column({ name: 'amount', type: 'numeric', precision: 12, scale: 2, transformer: DecimalNumberTransformer })
  amount: number;

  @Column({ name: 'method', type: 'enum', enum: PAYMENT_METHOD, enumName: 'payment_reports_method_enum', default: PAYMENT_METHOD.CASH })
  method: PAYMENT_METHOD;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string;

  @Column({ name: 'receiptKey', type: 'text', nullable: true })
  receiptKey: string;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reportedBy' })
  reportedBy: UserEntity;

  @Column({ name: 'reportedByName', length: 120, nullable: true })
  reportedByName: string;

  @Index('IDX_payment_reports_pending', { where: `"status" = 'PENDING'` })
  @Column({ name: 'status', type: 'enum', enum: PAYMENT_REPORT_STATUS, enumName: 'payment_reports_status_enum', default: PAYMENT_REPORT_STATUS.PENDING })
  status: PAYMENT_REPORT_STATUS;

  @Column({ name: 'rejectionReason', type: 'text', nullable: true })
  rejectionReason: string;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewedBy' })
  reviewedBy: UserEntity;

  @Column({ name: 'reviewedAt', type: 'timestamptz', nullable: true })
  reviewedAt: Date;
}
