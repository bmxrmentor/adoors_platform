import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ActivityService } from '../audit/activity.service';
import { isOperations, ROLES } from '../constants/roles';
import { ORDER_STATUS } from '../constants/orders';
import { FilesService } from '../files/files.service';
import { OrderEntity } from '../orders/entities/order.entity';
import { applyStageDates } from '../orders/utils/order-lifecycle';
import { mustMoveToQuote } from '../orders/utils/order-permissions';
import { UserEntity } from '../users/entities/user.entity';
import { SurveyEntity } from './entities/survey.entity';
import { UpsertSurveyDto } from './dto/survey.dto';
import { cleanSurvey, surveyIssue } from './utils/survey-rules';

type Actor = { id: string; role: ROLES };

const view = (s: SurveyEntity | null) =>
  s && {
    id: s.id, equipmentTypes: s.equipmentTypes, measurements: s.measurements, sellerNotes: s.sellerNotes,
    photoKeys: s.photoKeys, editedByAdmin: s.editedByAdmin, createdByName: s.createdBy?.fullName ?? null,
    createdAt: s.createdAt, updatedAt: s.updatedAt,
  };

@Injectable()
export class SurveysService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly activity: ActivityService,
    private readonly files: FilesService,
  ) {}

  /** Solo lo propio: Administración cualquiera; vendedor la suya; instalador la que tiene asignada (solo lectura). */
  private async scoped(m: EntityManager, orderId: string, actor: Actor, write: boolean, lock = false) {
    const qb = m.getRepository(OrderEntity).createQueryBuilder('o').leftJoinAndSelect('o.seller', 's').leftJoin('o.installer', 'i').where('o.id = :orderId', { orderId });
    if (actor.role === ROLES.SELLER) qb.andWhere('s.id = :me', { me: actor.id });
    else if (actor.role === ROLES.INSTALLER && !write) qb.andWhere('i.id = :me', { me: actor.id });
    else if (!isOperations(actor.role)) qb.andWhere('1 = 0');
    if (lock) qb.setLock('pessimistic_write', undefined, ['o']);
    const order = await qb.getOne();
    if (!order) throw new NotFoundException('Orden no encontrada');
    return order;
  }

  private latest(m: EntityManager, orderId: string) {
    return m.getRepository(SurveyEntity).findOne({ where: { order: { id: orderId } }, relations: { createdBy: true }, order: { createdAt: 'DESC' } });
  }

  async get(orderId: string, actor: Actor) {
    const order = await this.scoped(this.ds.manager, orderId, actor, false);
    return { serviceType: order.serviceType, survey: view(await this.latest(this.ds.manager, orderId)) };
  }

  async upsert(orderId: string, dto: UpsertSurveyDto, actor: Actor) {
    const removed: string[] = [];
    await this.ds.transaction(async (m) => {
      const order = await this.scoped(m, orderId, actor, true, true);
      const existing = await this.latest(m, orderId);
      const serviceType = dto.serviceType ?? order.serviceType;
      const clean = cleanSurvey(serviceType, dto.equipmentTypes, dto.measurements?.map((x) => ({ width: x.width, height: x.height, equipment: x.equipment ?? '' })) ?? []);
      const issue = surveyIssue(serviceType, clean.equipmentTypes, clean.measurements);
      if (issue) throw new BadRequestException(issue);

      // Fotos nuevas: deben ser de esta orden y reales. Las ya guardadas (incluidas las migradas) se conservan tal cual.
      const keep = existing?.photoKeys ?? [];
      const photoKeys = [...new Set(dto.photoKeys ?? [])];
      for (const key of photoKeys.filter((k) => !keep.includes(k))) await this.files.verifyUploaded(key, 'SURVEY_PHOTO', orderId);
      removed.push(...keep.filter((k) => !photoKeys.includes(k) && k.startsWith(`surveys/${orderId}/`)));

      const before = existing ? { equipmentTypes: existing.equipmentTypes, measurements: existing.measurements, sellerNotes: existing.sellerNotes, photoCount: existing.photoKeys.length, serviceType: order.serviceType } : null;
      // La marca solo la sube el servidor (Administración editando lo ajeno) y nadie la baja
      const byAdmin = isOperations(actor.role) && order.seller?.id !== actor.id;
      const survey = existing ?? m.getRepository(SurveyEntity).create({ order: { id: orderId } as OrderEntity, createdBy: { id: actor.id } as UserEntity, editedByAdmin: false });
      Object.assign(survey, { ...clean, sellerNotes: dto.sellerNotes || null, photoKeys, editedByAdmin: survey.editedByAdmin || byAdmin });
      await m.getRepository(SurveyEntity).save(survey);

      if (serviceType !== order.serviceType) await m.getRepository(OrderEntity).update(order.id, { serviceType });
      // Solo el PRIMER levantamiento de una orden nueva la pasa a "Esperando cotización"; editar nunca mueve la etapa
      if (mustMoveToQuote(!!existing, order.status)) {
        const dates = applyStageDates(order.status, ORDER_STATUS.WAITING_QUOTE, order);
        await m.getRepository(OrderEntity).update(order.id, { stageChangedAt: dates.stageChangedAt, approvedAt: dates.approvedAt, completedAt: dates.completedAt, paidAt: dates.paidAt, status: ORDER_STATUS.WAITING_QUOTE });
        await this.activity.log(m, { action: 'ORDER_STAGE_CHANGED', orderId, folio: order.folio, userId: actor.id, detail: { from: order.status, to: ORDER_STATUS.WAITING_QUOTE, reason: 'SURVEY_CREATED' } });
      }
      await this.activity.log(m, {
        action: existing ? 'SURVEY_UPDATED' : 'SURVEY_CREATED', orderId, folio: order.folio, userId: actor.id,
        // Cuando Administración edita lo ajeno queda el antes y el después
        detail: existing && byAdmin
          ? { editedByAdmin: true, before, after: { ...clean, sellerNotes: dto.sellerNotes || null, photoCount: photoKeys.length, serviceType } }
          : { equipment: clean.equipmentTypes.length, measurements: clean.measurements.length, photos: photoKeys.length },
      });
    });
    await Promise.all(removed.map((k) => this.files.remove(k)));
    return this.get(orderId, actor);
  }
}
