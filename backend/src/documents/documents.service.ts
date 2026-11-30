import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ActivityService } from '../audit/activity.service';
import { ClientEntity } from '../clients/entities/client.entity';
import { DOCUMENT_CATEGORY } from '../constants/orders';
import { FilesService } from '../files/files.service';
import { UserEntity } from '../users/entities/user.entity';
import { ClientQuoteEntity } from './entities/client_quote.entity';
import { DocumentEntity } from './entities/document.entity';
import { CreateDocumentDto, CreateQuoteDto, ListDocumentsQuery } from './dto/document.dto';
import { hashShareToken, looksLikeShareToken, newShareToken, SHARE_DEFAULT_DAYS, shareExpiry } from './utils/share-token';

const docView = (d: DocumentEntity) => ({
  id: d.id, title: d.title, description: d.description, category: d.category, fileKey: d.fileKey,
  fileName: d.fileName, sizeBytes: d.sizeBytes, uploadedByName: d.uploadedByName, createdAt: d.createdAt,
});
const quoteView = (q: ClientQuoteEntity) => ({
  id: q.id, clientId: (q as any).clientId ?? q.client?.id, fileName: q.fileName, fileKey: q.fileKey, createdAt: q.createdAt,
  shareExpiresAt: q.shareExpiresAt, shared: !!q.shareExpiresAt && q.shareExpiresAt > new Date(),
});

@Injectable()
export class DocumentsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly activity: ActivityService,
    private readonly files: FilesService,
  ) {}

  // ───────────── documentos del equipo ─────────────

  async list(query: ListDocumentsQuery) {
    const qb = this.ds.getRepository(DocumentEntity).createQueryBuilder('d').orderBy('d.createdAt', 'DESC');
    if (query.category) qb.andWhere('d.category = :c', { c: query.category });
    if (query.q?.trim()) qb.andWhere('(d.title ILIKE :q OR d.description ILIKE :q OR d."fileName" ILIKE :q)', { q: `%${query.q.trim().replace(/[%_\\]/g, '\\$&')}%` });
    return { items: (await qb.getMany()).map(docView) };
  }

  async create(dto: CreateDocumentDto, actorId: string) {
    const category = dto.category ?? DOCUMENT_CATEGORY.CATALOGS;
    const { sizeBytes } = await this.files.verifyUploaded(dto.fileKey, 'DOCUMENT', actorId, category);
    const user = await this.ds.getRepository(UserEntity).findOneByOrFail({ id: actorId });
    const saved = await this.ds.getRepository(DocumentEntity).save(
      this.ds.getRepository(DocumentEntity).create({
        title: dto.title, description: dto.description || null, category, fileKey: dto.fileKey, fileName: dto.fileName,
        sizeBytes, uploadedBy: { id: actorId } as UserEntity, uploadedByName: user.fullName,
      }),
    );
    return docView(saved);
  }

  async remove(id: string) {
    const doc = await this.ds.getRepository(DocumentEntity).findOneBy({ id });
    if (!doc) throw new NotFoundException('Documento no encontrado');
    await this.ds.getRepository(DocumentEntity).delete(id);
    await this.files.remove(doc.fileKey);
  }

  // ───────────── cotizaciones por cliente ─────────────

  private async client(id: string) {
    const c = await this.ds.getRepository(ClientEntity).findOneBy({ id });
    if (!c) throw new NotFoundException('Cliente no encontrado');
    return c;
  }

  private async quote(id: string) {
    const q = await this.ds.getRepository(ClientQuoteEntity).findOne({ where: { id }, relations: { client: true } });
    if (!q) throw new NotFoundException('Cotización no encontrada');
    return q;
  }

  async listQuotes(clientId: string) {
    await this.client(clientId);
    const rows = await this.ds.getRepository(ClientQuoteEntity).find({ where: { client: { id: clientId } }, relations: { client: true }, order: { createdAt: 'DESC' } });
    return { items: rows.map(quoteView) };
  }

  async createQuote(clientId: string, dto: CreateQuoteDto) {
    await this.client(clientId);
    await this.files.verifyUploaded(dto.fileKey, 'CLIENT_QUOTE', clientId);
    const saved = await this.ds.getRepository(ClientQuoteEntity).save(
      this.ds.getRepository(ClientQuoteEntity).create({ client: { id: clientId } as ClientEntity, fileName: dto.fileName, fileKey: dto.fileKey }),
    );
    return quoteView(await this.quote(saved.id));
  }

  async removeQuote(id: string) {
    const q = await this.quote(id);
    await this.ds.getRepository(ClientQuoteEntity).delete(id);
    await this.files.remove(q.fileKey);
  }

  /** Genera (o renueva) el enlace. Un token nuevo deja inservible el anterior. El token solo se devuelve aquí. */
  async shareQuote(id: string, appUrl: string, days = SHARE_DEFAULT_DAYS) {
    const q = await this.quote(id);
    const token = newShareToken();
    const expiresAt = shareExpiry(days);
    await this.ds.getRepository(ClientQuoteEntity).update(q.id, { shareTokenHash: hashShareToken(token), shareExpiresAt: expiresAt });
    return { url: `${appUrl.replace(/\/$/, '')}/api/public/quotes/${token}`, expiresAt };
  }

  /** Público: token vigente → URL firmada de 5 min. Desconocido, vencido o mal formado → 404 (no revela si existió). */
  async openSharedQuote(token: string): Promise<string> {
    if (!looksLikeShareToken(token)) throw new NotFoundException();
    const q = await this.ds.getRepository(ClientQuoteEntity).findOneBy({ shareTokenHash: hashShareToken(token) });
    if (!q || !q.shareExpiresAt || q.shareExpiresAt <= new Date()) throw new NotFoundException();
    return this.files.signedUrlFor(q.fileKey);
  }
}
