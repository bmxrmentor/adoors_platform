import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../config/base.entity';
import { DOCUMENT_CATEGORY } from '../../constants/orders';
import { UserEntity } from '../../users/entities/user.entity';

/** `catalogos` ("Documentos"): PDFs que sube Administración y ve todo el equipo. */
@Entity({ name: 'documents' })
export class DocumentEntity extends BaseEntity {
  @Column({ name: 'title', length: 200 })
  title: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'category', type: 'enum', enum: DOCUMENT_CATEGORY, enumName: 'documents_category_enum', default: DOCUMENT_CATEGORY.CATALOGS })
  category: DOCUMENT_CATEGORY;

  @Column({ name: 'fileKey', type: 'text' })
  fileKey: string;

  @Column({ name: 'fileName', type: 'text', nullable: true })
  fileName: string;

  @Column({ name: 'sizeBytes', type: 'bigint', nullable: true, transformer: { to: (v) => v, from: (v) => (v === null ? null : Number(v)) } })
  sizeBytes: number;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'uploadedBy' })
  uploadedBy: UserEntity;

  @Column({ name: 'uploadedByName', length: 120, nullable: true })
  uploadedByName: string;
}
