import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { UserEntity } from '../../users/entities/user.entity';

/** `clientes`. El vendedor asignado solo ve y edita a sus clientes. */
@Entity({ name: 'clients' })
export class ClientEntity extends BaseEntity {
  @Column({ name: 'businessName', length: 200 })
  businessName: string;

  @Column({ name: 'phone', length: 30, nullable: true })
  phone: string;

  @Column({ name: 'email', length: 160, nullable: true })
  email: string;

  @Column({ name: 'address', type: 'text', nullable: true })
  address: string;

  @Index('IDX_clients_seller')
  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'sellerId' })
  seller: UserEntity;
}
