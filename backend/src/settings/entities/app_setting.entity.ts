import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';

/** Configuración del negocio que Dirección puede cambiar sin tocar código (p. ej. la meta mensual de ventas). */
@Entity({ name: 'app_settings' })
export class AppSettingEntity extends BaseEntity {
  @Index('UQ_app_settings_key', { unique: true })
  @Column({ name: 'key', length: 80 })
  key: string;

  @Column({ name: 'value', type: 'jsonb' })
  value: unknown;
}
