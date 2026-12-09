import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In } from 'typeorm';
import { ActivityService } from '../audit/activity.service';
import { isOperations, ROLES } from '../constants/roles';
import { ORDER_STATUS } from '../constants/orders';
import { FilesService } from '../files/files.service';
import { OrderEntity } from '../orders/entities/order.entity';
import { applyStageDates } from '../orders/utils/order-lifecycle';
import { SurveyEntity } from '../surveys/entities/survey.entity';
import { UserEntity } from '../users/entities/user.entity';
import { InstallationEvidenceEntity } from './entities/installation_evidence.entity';
import { CreateEvidenceDto } from './dto/evidence.dto';
import { isNewAssignment, scheduleBucket, sortAgenda } from './utils/agenda';

type Actor = { id: string; role: ROLES };
const CLOSABLE = [ORDER_STATUS.APPROVED, ORDER_STATUS.ON_ROUTE];
const HISTORY_LIMIT = 100;

const view = (e: InstallationEvidenceEntity) => ({
  id: e.id, installerName: e.installer?.fullName ?? null, photoKeys: e.photoKeys, beforePhotoKeys: e.beforePhotoKeys,
  closingComments: e.closingComments, completedAt: e.completedAt,
});

@Injectable()
export class EvidenceService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly activity: ActivityService,
    private readonly files: FilesService,
  ) {}

  /** Solo lo propio: vendedor la suya, instalador la asignada, Administración todas. Lo ajeno → 404 antes de todo. */
  private async scoped(m: EntityManager, orderId: string, actor: Actor, opts: { write?: boolean; lock?: boolean } = {}) {
    const qb = m.getRepository(OrderEntity).createQueryBuilder('o').leftJoin('o.seller', 's').leftJoin('o.installer', 'i').where('o.id = :orderId', { orderId });
    if (isOperations(actor.role)) { /* todas */ }
    else if (actor.role === ROLES.INSTALLER) qb.andWhere('i.id = :me', { me: actor.id });
    else if (actor.role === ROLES.SELLER && !opts.write) qb.andWhere('s.id = :me', { me: actor.id });
    else qb.andWhere('1 = 0');
    if (opts.lock) qb.setLock('pessimistic_write', undefined, ['o']);
    const order = await qb.getOne();
    if (!order) throw new NotFoundException('Orden no encontrada');
    return order;
  }

  async list(orderId: string, actor: Actor) {
    await this.scoped(this.ds.manager, orderId, actor);
    const rows = await this.ds.getRepository(InstallationEvidenceEntity).find({ where: { order: { id: orderId } }, relations: { installer: true }, order: { completedAt: 'DESC' } });
    return { items: rows.map(view) };
  }

  /** "Terminar": registra la evidencia (las fotos ya están subidas) y pasa la orden a Instalada, todo en una transacción. */
  async finish(orderId: string, dto: CreateEvidenceDto, actor: Actor) {
    await this.scoped(this.ds.manager, orderId, actor, { write: true }); // 404 antes de verificar nada
    const photoKeys = [...new Set(dto.photoKeys)];
    const beforePhotoKeys = [...new Set(dto.beforePhotoKeys ?? [])].filter((k) => !photoKeys.includes(k));
    const saved = await this.ds.transaction(async (m) => {
      const order = await this.scoped(m, orderId, actor, { write: true, lock: true });
      if (!CLOSABLE.includes(order.status)) throw new ConflictException('Esta orden no está lista para cerrarse');
      for (const key of [...photoKeys, ...beforePhotoKeys]) await this.files.verifyUploaded(key, 'EVIDENCE_PHOTO', orderId);
      const now = new Date();
      const evidence = await m.getRepository(InstallationEvidenceEntity).save(
        m.getRepository(InstallationEvidenceEntity).create({
          order: { id: orderId } as OrderEntity, installer: { id: actor.id } as UserEntity,
          photoKeys, beforePhotoKeys, closingComments: dto.closingComments || null, completedAt: now,
        }),
      );
      const dates = applyStageDates(order.status, ORDER_STATUS.INSTALLED, order, now);
      await m.getRepository(OrderEntity).update(orderId, { stageChangedAt: dates.stageChangedAt, approvedAt: dates.approvedAt, completedAt: dates.completedAt, paidAt: dates.paidAt, status: ORDER_STATUS.INSTALLED });
      await this.activity.log(m, { action: 'EVIDENCE_UPLOADED', orderId, folio: order.folio, userId: actor.id, detail: { photos: photoKeys.length, before: beforePhotoKeys.length } });
      await this.activity.log(m, { action: 'ORDER_STAGE_CHANGED', orderId, folio: order.folio, userId: actor.id, detail: { from: order.status, to: ORDER_STATUS.INSTALLED, reason: 'EVIDENCE_UPLOADED' } });
      return evidence.id;
    });
    const row = await this.ds.getRepository(InstallationEvidenceEntity).findOneOrFail({ where: { id: saved }, relations: { installer: true } });
    return { ...view(row), orderStatus: ORDER_STATUS.INSTALLED };
  }

  /** ¿La orden ya tiene evidencia de cierre? (el instalador no puede marcar Instalada sin ella) */
  hasEvidence(m: EntityManager, orderId: string) {
    return m.getRepository(InstallationEvidenceEntity).exist({ where: { order: { id: orderId } } });
  }

  // ───────────── agenda e historial del instalador ─────────────

  private async cards(orders: OrderEntity[]) {
    const ids = orders.map((o) => o.id);
    const surveys = ids.length ? await this.ds.getRepository(SurveyEntity).find({ where: { order: { id: In(ids) } }, relations: { order: true }, order: { createdAt: 'DESC' } }) : [];
    const notes = new Map<string, string>();
    for (const s of surveys) if (!notes.has(s.order.id) && s.sellerNotes) notes.set(s.order.id, s.sellerNotes);
    return { notes };
  }

  /** Mis instalaciones por hacer: por fecha, las sin fecha al final. Sin montos, costos ni vendedor. */
  async agenda(actor: Actor, now = new Date()) {
    const orders = await this.ds.getRepository(OrderEntity).createQueryBuilder('o')
      .innerJoinAndSelect('o.client', 'c').innerJoin('o.installer', 'i')
      .where('i.id = :me', { me: actor.id }).andWhere('o.status IN (:...open)', { open: CLOSABLE })
      .orderBy('o.scheduledAt', 'ASC', 'NULLS LAST').addOrderBy('o.createdAt', 'ASC').getMany();
    const { notes } = await this.cards(orders);
    const items = orders.map((o) => ({
      id: o.id, folio: o.folio, status: o.status, serviceType: o.serviceType, requiredService: o.requiredService,
      scheduledAt: o.scheduledAt, bucket: scheduleBucket(o.scheduledAt, now), arrivedAt: o.arrivedAt,
      isNew: isNewAssignment(o.installerAssignedAt, o.arrivedAt, now), assignedAt: o.installerAssignedAt,
      // Las notas de la orden las veía el instalador en Lovable y traen indicaciones (dirección, qué revisar)
      notes: o.notes ?? null, installerNotes: o.installerNotes, sellerNotes: notes.get(o.id) ?? null,
      client: { businessName: o.client.businessName, phone: o.client.phone, address: o.client.address },
    }));
    // `assignedAt` solo sirve para ordenar: no sale al cliente
    return { items: sortAgenda(items).map(({ assignedAt: _assignedAt, ...item }) => item) };
  }

  async history(actor: Actor) {
    const orders = await this.ds.getRepository(OrderEntity).createQueryBuilder('o')
      .innerJoinAndSelect('o.client', 'c').innerJoin('o.installer', 'i')
      .where('i.id = :me', { me: actor.id }).andWhere('o.status IN (:...done)', { done: [ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT, ORDER_STATUS.PAID] })
      .orderBy('o.completedAt', 'DESC', 'NULLS LAST').take(HISTORY_LIMIT).getMany();
    return {
      items: orders.map((o) => ({ id: o.id, folio: o.folio, requiredService: o.requiredService, completedAt: o.completedAt, client: { businessName: o.client.businessName, address: o.client.address } })),
    };
  }
}
