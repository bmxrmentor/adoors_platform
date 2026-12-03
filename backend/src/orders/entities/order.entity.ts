import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import {
  ORDER_STATUS,
  PROSPECT_CHANNEL,
  PROSPECT_ORIGIN,
  REJECTION_REASON,
  SERVICE_TYPE,
} from '../../constants/orders';
import { DecimalNumberTransformer } from '../../utils/money';
import { ClientEntity } from '../../clients/entities/client.entity';
import { UserEntity } from '../../users/entities/user.entity';

/**
 * `ordenes`. Los costos internos NO viven aquí sino en `order_costs`: así una consulta de
 * vendedor o instalador nunca los trae por accidente (en la plataforma anterior se filtraban).
 * Las fechas de etapa las fija el servicio, nunca el cliente (`orders/utils/order-lifecycle.ts`).
 */
@Index('IDX_orders_installer_schedule', ['installer', 'scheduledAt'])
@Entity({ name: 'orders' })
export class OrderEntity extends BaseEntity {
  @Index('UQ_orders_folio', { unique: true })
  @Column({ name: 'folio', length: 24 })
  folio: string;

  @ManyToOne(() => ClientEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'clientId' })
  client: ClientEntity;

  @Index('IDX_orders_seller')
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'sellerId' })
  seller: UserEntity;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'installerId' })
  installer: UserEntity;

  /** Cuándo se asignó el instalador actual. Solo el servidor la fija (nulo en las órdenes migradas). */
  @Column({ name: 'installerAssignedAt', type: 'timestamptz', nullable: true })
  installerAssignedAt: Date | null;

  @Column({ name: 'requiredService', type: 'text' })
  requiredService: string;

  @Column({ name: 'serviceType', type: 'enum', enum: SERVICE_TYPE, enumName: 'orders_service_type_enum', default: SERVICE_TYPE.EQUIPMENT_SALE })
  serviceType: SERVICE_TYPE;

  @Index('IDX_orders_status')
  @Column({ name: 'status', type: 'enum', enum: ORDER_STATUS, enumName: 'orders_status_enum', default: ORDER_STATUS.NEW_CONTACT })
  status: ORDER_STATUS;

  /** MXN. El front nunca calcula montos. */
  @Column({ name: 'quotedAmount', type: 'numeric', precision: 12, scale: 2, nullable: true, transformer: DecimalNumberTransformer })
  quotedAmount: number | null;

  /** Suma de los abonos confirmados (solo `PaymentService` lo cambia). */
  @Column({ name: 'downPayment', type: 'numeric', precision: 12, scale: 2, default: 0, transformer: DecimalNumberTransformer })
  downPayment: number;

  /** Comisión pactada con el vendedor (distinta del costo de comisión de `order_costs`). */
  @Column({ name: 'sellerCommission', type: 'numeric', precision: 12, scale: 2, nullable: true, transformer: DecimalNumberTransformer })
  sellerCommission: number | null;

  @Column({ name: 'commissionPaid', default: false })
  commissionPaid: boolean;

  @Column({ name: 'prospectOrigin', type: 'enum', enum: PROSPECT_ORIGIN, enumName: 'orders_prospect_origin_enum', default: PROSPECT_ORIGIN.OWN })
  prospectOrigin: PROSPECT_ORIGIN;

  /** Canal del prospecto (Reporte Semanal). Nulo en órdenes viejas; obligatorio al crear un prospecto de venta. */
  @Column({ name: 'prospectChannel', type: 'enum', enum: PROSPECT_CHANNEL, enumName: 'orders_prospect_channel_enum', nullable: true })
  prospectChannel: PROSPECT_CHANNEL | null;

  /** Último contacto con el prospecto. Solo el servidor la fija: al crear la orden y con cada "Registré contacto". */
  @Column({ name: 'lastContactAt', type: 'timestamptz', nullable: true })
  lastContactAt: Date | null;

  /** Trabajo MERIK CUU: independiente del origen de la comisión. */
  @Column({ name: 'isMerik', default: false })
  isMerik: boolean;

  /** Reparación sin cobro: puede finalizarse con monto $0 y sin costos. */
  @Column({ name: 'isWarranty', default: false })
  isWarranty: boolean;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string;

  @Column({ name: 'assignmentNotes', type: 'text', nullable: true })
  assignmentNotes: string;

  /** Indicaciones de Administración para el instalador. */
  @Column({ name: 'installerNotes', type: 'text', nullable: true })
  installerNotes: string;

  @Column({ name: 'quotePdfKey', type: 'text', nullable: true })
  quotePdfKey: string;

  @Column({ name: 'rejectionReason', type: 'enum', enum: REJECTION_REASON, enumName: 'orders_rejection_reason_enum', nullable: true })
  rejectionReason: REJECTION_REASON;

  @Column({ name: 'rejectionNote', type: 'text', nullable: true })
  rejectionNote: string;

  /** Fecha real en que se envió la cotización (la captura Administración). */
  @Column({ name: 'quoteSentAt', type: 'timestamptz', nullable: true })
  quoteSentAt: Date;

  /** Primera vez que pasó a una etapa vendida. Solo el servicio la fija. */
  @Column({ name: 'approvedAt', type: 'timestamptz', nullable: true })
  approvedAt: Date;

  @Column({ name: 'stageChangedAt', type: 'timestamptz', nullable: true })
  stageChangedAt: Date;

  @Column({ name: 'completedAt', type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ name: 'paidAt', type: 'timestamptz', nullable: true })
  paidAt: Date;

  @Column({ name: 'scheduledAt', type: 'timestamptz', nullable: true })
  scheduledAt: Date;

  @Column({ name: 'arrivedAt', type: 'timestamptz', nullable: true })
  arrivedAt: Date;
}
