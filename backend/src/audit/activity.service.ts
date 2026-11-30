import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { ActivityLogEntity } from './entities/activity_log.entity';

export interface ActivityEntry {
  action: string;
  orderId?: string | null;
  folio?: string | null;
  detail?: Record<string, unknown> | null;
  userId?: string | null;
}

/** Historial: se escribe con el `EntityManager` de la transacción del cambio (no hay triggers). */
@Injectable()
export class ActivityService {
  constructor(@InjectRepository(ActivityLogEntity) private readonly repo: Repository<ActivityLogEntity>) {}

  log(manager: EntityManager, entry: ActivityEntry) {
    return manager.getRepository(ActivityLogEntity).insert({
      action: entry.action,
      orderId: entry.orderId ?? null,
      folio: entry.folio ?? null,
      detail: entry.detail ?? null,
      userId: entry.userId ?? null,
    });
  }

  /** Historial de una orden, del más reciente al más antiguo, con el nombre de quien lo hizo. */
  async forOrder(orderId: string) {
    const rows = await this.repo
      .createQueryBuilder('a')
      .leftJoin('users', 'u', 'u.id = a."userId"')
      .select(['a.id AS id', 'a.action AS action', 'a.detail AS detail', 'a."userId" AS "userId"', 'a."createdAt" AS "createdAt"', 'u."fullName" AS "userName"'])
      .where('a."orderId" = :orderId', { orderId })
      .orderBy('a."createdAt"', 'DESC')
      .getRawMany();
    return rows;
  }
}
