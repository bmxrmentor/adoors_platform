import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { ClientEntity } from '../../clients/entities/client.entity';

/**
 * `cotizaciones`: historial de PDFs por cliente (solo Administración). El cliente las abre por un
 * enlace con token firmado y expiración, no por URL pública permanente.
 */
@Entity({ name: 'client_quotes' })
export class ClientQuoteEntity extends BaseEntity {
  @Index('IDX_client_quotes_client')
  @ManyToOne(() => ClientEntity, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'clientId' })
  client: ClientEntity;

  @Column({ name: 'fileName', type: 'text' })
  fileName: string;

  @Index('UQ_client_quotes_key', { unique: true })
  @Column({ name: 'fileKey', type: 'text' })
  fileKey: string;

  /** SHA-256 del token del enlace para el cliente. El token en claro nunca se guarda. */
  @Index('UQ_client_quotes_share_hash', { unique: true, where: '"shareTokenHash" IS NOT NULL' })
  @Column({ name: 'shareTokenHash', type: 'varchar', length: 64, nullable: true })
  shareTokenHash: string | null;

  @Column({ name: 'shareExpiresAt', type: 'timestamptz', nullable: true })
  shareExpiresAt: Date | null;
}
