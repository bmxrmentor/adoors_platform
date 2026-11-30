import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { OrderEntity } from '../orders/entities/order.entity';
import { UserEntity } from '../users/entities/user.entity';
import { InstallationEvidenceEntity } from '../evidence/entities/installation_evidence.entity';
import { FollowUpEntity } from './entities/follow_up.entity';
import { ActivityService } from '../audit/activity.service';
import { SettingsService } from '../settings/settings.service';
import { ORDER_STATUS, SERVICE_TYPE } from '../constants/orders';
import { isOperations } from '../constants/roles';
import { Actor } from '../users/services/users.service';
import { isDueForFollowUp, monthsSince, parseSince } from './utils/follow-up-window';
import { ContactDto, FollowUpQuery } from './dto/follow-up.dto';

/** Órdenes que pueden entrar al seguimiento: ya instaladas (o por cobrar / pagadas). */
const INSTALLED_STATUSES = [ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT, ORDER_STATUS.PAID];

export type FollowUpState = 'PENDING' | 'CONTACTED' | 'MAINTENANCE_SCHEDULED';

@Injectable()
export class MaintenanceService {
  constructor(
    @InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>,
    @InjectRepository(FollowUpEntity) private readonly followUps: Repository<FollowUpEntity>,
    @InjectRepository(InstallationEvidenceEntity) private readonly evidence: Repository<InstallationEvidenceEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly activity: ActivityService,
    private readonly settings: SettingsService,
  ) {}

  /** Candidatas (visibles para el rol), con su fecha de instalación y su estado de seguimiento. */
  private async build(actor: Actor, now = new Date()) {
    const qb = this.orders
      .createQueryBuilder('o')
      .innerJoinAndSelect('o.client', 'c')
      .leftJoinAndSelect('o.seller', 's')
      .where('o.status IN (:...statuses)', { statuses: INSTALLED_STATUSES })
      .andWhere('o.serviceType != :maintenance', { maintenance: SERVICE_TYPE.MAINTENANCE })
      .andWhere('o.isWarranty = false');
    // "Solo lo propio": el vendedor solo ve y marca clientes de SUS órdenes
    if (!isOperations(actor.role)) qb.andWhere('s.id = :me', { me: actor.id });
    const orders = await qb.getMany();
    if (!orders.length) return { rows: [], since: await this.settings.getText('followUpSince') };

    const ids = orders.map((o) => o.id);
    // Fecha de instalación: evidencia de cierre más reciente → completedAt → stageChangedAt (no `updatedAt`)
    const ev = await this.evidence
      .createQueryBuilder('e')
      .select('e."orderId"', 'orderId')
      .addSelect('MAX(e."completedAt")', 'finishedAt')
      .where('e."orderId" IN (:...ids)', { ids })
      .groupBy('e."orderId"')
      .getRawMany<{ orderId: string; finishedAt: Date }>();
    const finished = new Map(ev.map((r) => [r.orderId, new Date(r.finishedAt)]));

    const marks = await this.followUps.find({ where: { order: { id: In(ids) } }, relations: { order: true } });
    const markByOrder = new Map(marks.map((m) => [m.order.id, m]));
    const contactors = marks.length ? await this.users.find({ where: { id: In([...new Set(marks.map((m) => m.contactedBy).filter(Boolean))]) } }) : [];
    const nameOf = new Map(contactors.map((u) => [u.id, u.fullName]));

    // Mantenimientos del mismo cliente creados DESPUÉS de la instalación
    const clientIds = [...new Set(orders.map((o) => o.client.id))];
    const maintenance = await this.orders.find({
      where: { client: { id: In(clientIds) }, serviceType: SERVICE_TYPE.MAINTENANCE },
      relations: { client: true },
      select: { id: true, createdAt: true, client: { id: true } },
    });

    const since = parseSince(await this.settings.getText('followUpSince'));
    const rows = orders
      .map((o) => {
        const installedAt = finished.get(o.id) ?? o.completedAt ?? o.stageChangedAt ?? o.createdAt;
        const mark = markByOrder.get(o.id);
        const scheduled = maintenance.some((m) => m.client.id === o.client.id && m.createdAt.getTime() > installedAt.getTime());
        const state: FollowUpState = mark ? 'CONTACTED' : scheduled ? 'MAINTENANCE_SCHEDULED' : 'PENDING';
        return { o, installedAt, mark, state };
      })
      // Lo anterior al corte no se muestra (para no volcar toda la historia de Lovable como pendiente)
      .filter((r) => !since || r.installedAt.getTime() >= since.getTime())
      // Pendiente solo si ya cumplió el plazo; el historial (ya atendido) se muestra siempre
      .filter((r) => r.state !== 'PENDING' || isDueForFollowUp(r.installedAt, now))
      .map((r) => ({
        orderId: r.o.id,
        folio: r.o.folio,
        requiredService: r.o.requiredService,
        installedAt: r.installedAt,
        monthsSince: monthsSince(r.installedAt, now),
        client: { id: r.o.client.id, businessName: r.o.client.businessName, phone: r.o.client.phone ?? null, address: r.o.client.address ?? null },
        state: r.state,
        contactedAt: r.mark?.contactedAt ?? null,
        contactedBy: r.mark?.contactedBy ? { id: r.mark.contactedBy, fullName: nameOf.get(r.mark.contactedBy) ?? null } : null,
        note: r.mark?.note ?? null,
      }));
    return { rows, since: await this.settings.getText('followUpSince') };
  }

  async list(query: FollowUpQuery, actor: Actor) {
    const tab = query.tab ?? 'PENDING';
    const { rows, since } = await this.build(actor);
    const filtered = tab === 'PENDING'
      ? rows.filter((r) => r.state === 'PENDING').sort((a, b) => a.installedAt.getTime() - b.installedAt.getTime()) // la más atrasada primero
      : rows.filter((r) => r.state !== 'PENDING').sort((a, b) => (b.contactedAt ?? b.installedAt).getTime() - (a.contactedAt ?? a.installedAt).getTime());
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    return {
      items: filtered.slice((page - 1) * limit, page * limit),
      total: filtered.length,
      page,
      limit,
      since,
      counts: { pending: rows.filter((r) => r.state === 'PENDING').length, history: rows.filter((r) => r.state !== 'PENDING').length },
    };
  }

  /** Marca "contactado". Idempotente: marcar dos veces no cambia el autor original. */
  async contact(orderId: string, dto: ContactDto, actor: Actor) {
    const { rows } = await this.build(actor); // el alcance por rol ya está aplicado: lo ajeno no aparece
    const row = rows.find((r) => r.orderId === orderId);
    if (!row) {
      const exists = await this.orders.exist({ where: { id: orderId } });
      // Ajena (o inexistente) → 404; propia pero que no es candidata (mantenimiento, sin instalar, garantía) → 409
      const mine = exists && (isOperations(actor.role) || (await this.orders.exist({ where: { id: orderId, seller: { id: actor.id } } })));
      if (!mine) throw new NotFoundException('Orden no encontrada');
      throw new ConflictException('Esta orden no participa en el seguimiento de mantenimiento');
    }
    if (row.state === 'MAINTENANCE_SCHEDULED') throw new ConflictException('Ya tiene un mantenimiento agendado');
    if (row.state === 'CONTACTED') return this.get(orderId, actor);

    await this.ds.transaction(async (m) => {
      const order = await m.getRepository(OrderEntity).findOneOrFail({ where: { id: orderId } });
      await m.getRepository(FollowUpEntity).insert({ order: { id: orderId }, contactedAt: new Date(), contactedBy: actor.id, note: dto.note || null });
      await this.activity.log(m, { action: 'FOLLOW_UP_CONTACTED', orderId, folio: order.folio, userId: actor.id, detail: dto.note ? { note: dto.note } : null });
    });
    return this.get(orderId, actor);
  }

  /** Deshace la marca manual (solo Administración). */
  async undo(orderId: string, actor: Actor) {
    const mark = await this.followUps.findOne({ where: { order: { id: orderId } }, relations: { order: true } });
    if (!mark) throw new NotFoundException('Esta orden no tiene marca de contacto');
    await this.ds.transaction(async (m) => {
      await m.getRepository(FollowUpEntity).delete(mark.id);
      await this.activity.log(m, { action: 'FOLLOW_UP_UNDONE', orderId, folio: mark.order.folio, userId: actor.id, detail: { originalContactedBy: mark.contactedBy } });
    });
    return { undone: true };
  }

  private async get(orderId: string, actor: Actor) {
    const { rows } = await this.build(actor);
    const row = rows.find((r) => r.orderId === orderId);
    if (!row) throw new NotFoundException('Orden no encontrada');
    return row;
  }

  // ───────────── Corte inicial (Dirección) ─────────────

  getSince() {
    return this.settings.getText('followUpSince').then((since) => ({ since }));
  }

  async setSince(since: string | null) {
    if (since !== null && !parseSince(since)) throw new BadRequestException('La fecha no es válida');
    return { since: await this.settings.setText('followUpSince', since) };
  }
}

