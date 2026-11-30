import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { OrderEntity } from '../../orders/entities/order.entity';
import { UserEntity } from '../../users/entities/user.entity';

/** `evidencias_instalacion`. Las fotos viven en S3 con la ruta `evidence/<orderId>/…`. */
@Entity({ name: 'installation_evidence' })
export class InstallationEvidenceEntity extends BaseEntity {
  @Index('IDX_evidence_order')
  @ManyToOne(() => OrderEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'installerId' })
  installer: UserEntity;

  @Column({ name: 'photoKeys', type: 'text', array: true, default: () => "'{}'" })
  photoKeys: string[];

  @Column({ name: 'beforePhotoKeys', type: 'text', array: true, default: () => "'{}'" })
  beforePhotoKeys: string[];

  @Column({ name: 'closingComments', type: 'text', nullable: true })
  closingComments: string;

  @Column({ name: 'completedAt', type: 'timestamptz' })
  completedAt: Date;
}
