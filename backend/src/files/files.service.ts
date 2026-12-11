import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrderEntity } from '../orders/entities/order.entity';
import { isOperations, ROLES } from '../constants/roles';
import { FILE_STORAGE, FileStorage, assertSafeKey, mimeFromKey } from './file-storage';
import { FilePurpose, buildKey, detectKind, keyBelongs, kindFromMime, purposeRule } from './utils/file-rules';
import { SignUploadDto } from './dto/files.dto';

export interface Actor { id: string; role: ROLES }
export const READ_URL_TTL_SECONDS = 300;

/**
 * Firma subidas y lecturas. El archivo nunca pasa por Nest: el navegador sube directo y aquí solo se firma
 * y se verifica (existencia, tamaño y tipo real por firma de bytes).
 */
@Injectable()
export class FilesService {
  constructor(
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>,
  ) {}

  /**
   * ¿Puede este usuario tocar archivos de la orden? Administración siempre; el vendedor, si la orden es suya;
   * el instalador, solo si se pide `installer` y la orden le está asignada.
   */
  private async canUseOrder(orderId: string, actor: Actor, opts: { installer?: boolean } = {}) {
    if (isOperations(actor.role)) return (await this.orders.countBy({ id: orderId })) > 0;
    if (actor.role === ROLES.SELLER) return (await this.orders.count({ where: { id: orderId, seller: { id: actor.id } } })) > 0;
    if (actor.role === ROLES.INSTALLER && opts.installer) return (await this.orders.count({ where: { id: orderId, installer: { id: actor.id } } })) > 0;
    return false;
  }

  /**
   * Cotización PDF de la orden (`order-quotes/<folio>/…`, migrada de la plataforma anterior): la carpeta lleva el
   * FOLIO, no el id. Administración o el vendedor dueño; el instalador no. Lo ajeno responde 404.
   */
  private async canReadOrderQuote(folio: string, actor: Actor) {
    if (isOperations(actor.role)) return (await this.orders.countBy({ folio })) > 0;
    if (actor.role === ROLES.SELLER) return (await this.orders.count({ where: { folio, seller: { id: actor.id } } })) > 0;
    return false;
  }

  /** Quién puede subir a qué: abonos → vendedor dueño o administración; documentos y cotizaciones → administración. */
  private async assertCanUpload(purpose: FilePurpose, ownerId: string, actor: Actor) {
    if (purpose === 'PAYMENT_RECEIPT' || purpose === 'SURVEY_PHOTO' || purpose === 'EVIDENCE_PHOTO') {
      // Levantamiento: vendedor dueño o Administración. Evidencia: instalador asignado o Administración.
      const allowed = purpose === 'EVIDENCE_PHOTO'
        ? isOperations(actor.role) ? await this.canUseOrder(ownerId, actor) : actor.role === ROLES.INSTALLER && (await this.canUseOrder(ownerId, actor, { installer: true }))
        : await this.canUseOrder(ownerId, actor);
      if (!allowed) throw new NotFoundException('Orden no encontrada');
      return;
    }
    if (!isOperations(actor.role)) throw new NotFoundException('No encontrado');
    if (purpose === 'ORDER_QUOTE') {
      if (!(await this.canUseOrder(ownerId, actor))) throw new NotFoundException('Orden no encontrada');
      return;
    }
    // Los documentos se guardan bajo el usuario que sube, para que la clave nunca se comparta entre personas.
    if (purpose === 'DOCUMENT' && ownerId !== actor.id) throw new BadRequestException('La carpeta de documentos es la de quien sube');
  }

  async sign(dto: SignUploadDto, actor: Actor) {
    await this.assertCanUpload(dto.purpose, dto.ownerId, actor);
    const rule = purposeRule(dto.purpose, dto.category);
    const kind = kindFromMime(dto.mime);
    if (!kind || !rule.kinds.includes(kind)) throw new BadRequestException('Tipo de archivo no permitido');
    const key = buildKey(dto.purpose, dto.ownerId, kind);
    const upload = await this.storage.createUpload({ key, mime: dto.mime, maxBytes: rule.maxBytes });
    return { key, upload, maxBytes: rule.maxBytes };
  }

  /**
   * Comprueba que lo subido existe, cabe en el tope y su contenido real coincide con un tipo permitido.
   * Si no pasa, borra el archivo y responde 400. Devuelve el tamaño.
   */
  async verifyUploaded(key: string, purpose: FilePurpose, ownerId: string, category?: string): Promise<{ sizeBytes: number }> {
    if (!keyBelongs(key, purpose, ownerId)) throw new BadRequestException('Archivo inválido');
    const head = await this.storage.head(key);
    if (!head) throw new BadRequestException('El archivo no se subió');
    const rule = purposeRule(purpose, category);
    const kind = detectKind(await this.storage.readStart(key, 16));
    if (head.sizeBytes > rule.maxBytes || !kind || !rule.kinds.includes(kind)) {
      await this.storage.remove(key);
      throw new BadRequestException(head.sizeBytes > rule.maxBytes ? 'El archivo es demasiado grande' : 'El contenido del archivo no coincide con un tipo permitido');
    }
    return { sizeBytes: head.sizeBytes };
  }

  /** URL de lectura de 5 min. El permiso se deduce de la carpeta de la clave; lo ajeno responde 404. */
  async readUrl(key: string, actor: Actor) {
    try { assertSafeKey(key); } catch { throw new NotFoundException('Archivo no encontrado'); }
    const [folder, ownerId] = key.split('/');
    let allowed = false;
    if (folder === 'documents') allowed = true; // lectura para todo el equipo autenticado
    else if (folder === 'client-quotes') allowed = isOperations(actor.role);
    else if (folder === 'abonos') allowed = await this.canUseOrder(ownerId, actor);
    else if (folder === 'order-quotes') allowed = await this.canReadOrderQuote(ownerId, actor);
    else if (folder === 'quotes') allowed = await this.canUseOrder(ownerId, actor); // Administración o el vendedor dueño
    // Fotos de levantamiento y evidencia (y sus rutas de la plataforma anterior): por orden, también el instalador asignado
    else if (['surveys', 'levantamientos', 'evidence', 'evidencias'].includes(folder)) allowed = await this.canUseOrder(ownerId, actor, { installer: true });
    if (!allowed || !(await this.storage.head(key))) throw new NotFoundException('Archivo no encontrado');
    const url = await this.storage.signedUrl({ key, mime: mimeFromKey(key), ttlSeconds: READ_URL_TTL_SECONDS });
    return { url, expiresInSeconds: READ_URL_TTL_SECONDS };
  }

  /** Para enlaces públicos ya validados (cotización al cliente). */
  signedUrlFor(key: string) {
    return this.storage.signedUrl({ key, mime: mimeFromKey(key), ttlSeconds: READ_URL_TTL_SECONDS });
  }

  remove(key: string) {
    return this.storage.remove(key);
  }
}
