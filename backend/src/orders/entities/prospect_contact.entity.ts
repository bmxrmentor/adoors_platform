import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { CONTACT_MEDIUM } from '../../constants/orders';
import { OrderEntity } from './order.entity';
import { UserEntity } from '../../users/entities/user.entity';

/**
 * `contactos_prospecto`: cada "Registré contacto" del vendedor (o de Administración). Es un registro de eventos: no se
 * edita ni se borra. La fecha del contacto es `createdAt` (la fija el servidor).
 */
@Entity({ name: 'prospect_contacts' })
export class ProspectContactEntity extends BaseEntity {
  @Index('IDX_prospect_contacts_order')
  @ManyToOne(() => OrderEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'userId' })
  user: UserEntity | null;

  /** Se conserva aunque el usuario cambie de nombre o se elimine. */
  @Column({ name: 'userName', type: 'varchar', length: 120, nullable: true })
  userName: string | null;

  @Column({ name: 'medium', type: 'enum', enum: CONTACT_MEDIUM, enumName: 'prospect_contacts_medium_enum' })
  medium: CONTACT_MEDIUM;

  @Column({ name: 'note', type: 'text', nullable: true })
  note: string | null;
}
