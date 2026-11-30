import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { OrderEntity } from '../../orders/entities/order.entity';
import { UserEntity } from '../../users/entities/user.entity';

export interface SurveyMeasurement {
  width: string;
  height: string;
  equipment: string;
}

/**
 * `levantamientos`. Se descartan las columnas en desuso (`ancho_vano_m`, `tipo_piso`,
 * `alimentacion_electrica`…): la migración de datos las vuelca en `equipmentTypes` y `measurements`.
 */
@Entity({ name: 'surveys' })
export class SurveyEntity extends BaseEntity {
  @Index('IDX_surveys_order')
  @ManyToOne(() => OrderEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'orderId' })
  order: OrderEntity;

  /** Equipos (o piezas "2 × Control remoto" en venta de accesorios) */
  @Column({ name: 'equipmentTypes', type: 'text', array: true, default: () => "'{}'" })
  equipmentTypes: string[];

  @Column({ name: 'measurements', type: 'jsonb', default: () => "'[]'" })
  measurements: SurveyMeasurement[];

  @Column({ name: 'sellerNotes', type: 'text', nullable: true })
  sellerNotes: string;

  /** Claves de archivo en FileStorage (bucket privado) */
  @Column({ name: 'photoKeys', type: 'text', array: true, default: () => "'{}'" })
  photoKeys: string[];

  /** true si Administración lo editó sin ser el vendedor de la orden; el vendedor no puede borrar la marca */
  @Column({ name: 'editedByAdmin', default: false })
  editedByAdmin: boolean;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdBy' })
  createdBy: UserEntity;
}
