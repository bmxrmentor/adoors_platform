import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, QueryFailedError, Repository, SelectQueryBuilder } from 'typeorm';
import { OrderEntity } from './entities/order.entity';
import { OrderCostEntity } from './entities/order_cost.entity';
import { ProspectContactEntity } from './entities/prospect_contact.entity';
import { ClientEntity } from '../clients/entities/client.entity';
import { UserEntity } from '../users/entities/user.entity';
import { InstallationEvidenceEntity } from '../evidence/entities/installation_evidence.entity';
import { FilesService } from '../files/files.service';
import { ActivityService } from '../audit/activity.service';
import { isOperations, ROLES } from '../constants/roles';
import { USER_STATUS } from '../constants/users';
import { CONTACT_MEDIUM, ORDER_STATUS, PROSPECT_ORIGIN, SERVICE_TYPE, STAGE_LIMIT_DAYS } from '../constants/orders';
import { Actor } from '../users/services/users.service';
import { ChangeStageDto, SendQuoteDto, ContactDto, CreateOrderDto, ListOrdersQuery, UpdateOrderDto } from './dto/order.dto';
import { applyStageDates, EMPTY_STAGE_DATES, finalizeBlock } from './utils/order-lifecycle';
import { forbiddenFields } from './utils/order-permissions';
import { rejectionBlock, stageTransitionBlock } from './utils/order-transitions';
import { makeFolio } from './utils/folio';
import { stalledDays } from './utils/stalled-orders';
import { PIPELINE_PENDING_STATUSES, SELLER_PENDING_STATUSES } from './utils/pending-orders';
import { roundMoney, toCents } from '../utils/money';
import { toOrderView } from './serializers/order.serializer';
import { CoverEvidence, coverKeys, CoverSurvey } from './utils/cover-photo';

const isAdmin = isOperations;
const QUOTABLE: ORDER_STATUS[] = [ORDER_STATUS.NEW_CONTACT, ORDER_STATUS.WAITING_QUOTE, ORDER_STATUS.QUOTE_SENT];
const MAX_FUTURE_MS = 24 * 3_600_000;
const forbidden = (fields: string[]) => new ForbiddenException(`No puedes modificar ${fields.length > 1 ? 'los campos' : 'el campo'} ${fields.map((f) => `"${f}"`).join(', ')}`);
const BOARD_LIMIT = 1000;

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity) private readonly repo: Repository<OrderEntity>,
    @InjectRepository(OrderCostEntity) private readonly costs: Repository<OrderCostEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly activity: ActivityService,
    private readonly files: FilesService,
  ) {}

  // ───────────── lectura (siempre acotada al rol) ─────────────

  private baseQuery(actor: Actor, m?: EntityManager): SelectQueryBuilder<OrderEntity> {
    const qb = (m ? m.getRepository(OrderEntity) : this.repo)
      .createQueryBuilder('o')
      .innerJoinAndSelect('o.client', 'c')
      .leftJoinAndSelect('o.seller', 's')
      .leftJoinAndSelect('o.installer', 'i');
    // "Solo lo propio": el vendedor sus órdenes; el instalador las asignadas; el resto, 404.
    if (actor.role === ROLES.SELLER) qb.andWhere('s.id = :me', { me: actor.id });
    else if (actor.role === ROLES.INSTALLER) qb.andWhere('i.id = :me', { me: actor.id });
    else if (!isAdmin(actor.role)) qb.andWhere('1 = 0');
    return qb;
  }

  private async costsRecorded(orders: OrderEntity[]): Promise<Set<string>> {
    if (!orders.length) return new Set();
    const rows = await this.costs
      .createQueryBuilder('c')
      .select('c."orderId"', 'orderId')
      .where('c."orderId" IN (:...ids)', { ids: orders.map((o) => o.id) })
      .getRawMany<{ orderId: string }>();
    return new Set(rows.map((r) => r.orderId));
  }

  /** Portadas de las tarjetas: clave de la primera foto de levantamiento o evidencia de cada orden. */
  private async covers(orders: OrderEntity[]): Promise<Map<string, string>> {
    if (!orders.length) return new Map();
    const ids = orders.map((o) => o.id);
    const surveys: CoverSurvey[] = await this.ds.query(
      `SELECT "orderId", "photoKeys", "createdAt" FROM surveys WHERE "orderId" = ANY($1) AND cardinality("photoKeys") > 0`,
      [ids],
    );
    const evidence: CoverEvidence[] = await this.ds.query(
      `SELECT "orderId", "photoKeys", "beforePhotoKeys", "completedAt" FROM installation_evidence
        WHERE "orderId" = ANY($1) AND cardinality("photoKeys") + cardinality("beforePhotoKeys") > 0`,
      [ids],
    );
    return coverKeys(surveys, evidence);
  }

  /** `withCovers`: el tablero de Administración lleva la portada de cada tarjeta (como el Pipeline General de Lovable). */
  private async present(orders: OrderEntity[], actor: Actor, withCovers = false) {
    const recorded = isAdmin(actor.role) ? await this.costsRecorded(orders) : new Set<string>();
    const covers = withCovers && isAdmin(actor.role) ? await this.covers(orders) : null;
    return orders.map((o) => toOrderView(o, actor.role, { costsRecorded: recorded.has(o.id), ...(covers ? { coverKey: covers.get(o.id) ?? null } : {}) }));
  }

  private filtered(qb: SelectQueryBuilder<OrderEntity>, query: ListOrdersQuery, actor: Actor) {
    if (query.status) qb.andWhere('o.status = :status', { status: query.status });
    if (query.clientId) qb.andWhere('c.id = :clientId', { clientId: query.clientId });
    if (isAdmin(actor.role)) {
      if (query.sellerId) qb.andWhere('s.id = :sellerId', { sellerId: query.sellerId });
      if (query.installerId) qb.andWhere('i.id = :installerId', { installerId: query.installerId });
    }
    if (query.q?.trim()) {
      const term = `%${query.q.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('LOWER(o.folio) LIKE :term', { term })
            .orWhere('LOWER(c.businessName) LIKE :term', { term })
            .orWhere('LOWER(c.phone) LIKE :term', { term })
            .orWhere('LOWER(c.address) LIKE :term', { term }),
        ),
      );
    }
    return qb;
  }

  async list(query: ListOrdersQuery, actor: Actor) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [orders, total] = await this.filtered(this.baseQuery(actor), query, actor)
      .orderBy('o.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items: await this.present(orders, actor), total, page, limit };
  }

  /** Tablero Kanban: todas las órdenes visibles (el front las agrupa por etapa). */
  async board(query: ListOrdersQuery, actor: Actor) {
    const orders = await this.filtered(this.baseQuery(actor), query, actor).orderBy('o.stageChangedAt', 'DESC', 'NULLS LAST').take(BOARD_LIMIT).getMany();
    return { items: await this.present(orders, actor, true) };
  }

  /**
   * Globos del menú. `pipeline`: todas las órdenes por atender (solo Administración; `null` para el vendedor).
   * `mine`: mis prospectos nuevos, sin mantenimientos. Se cuenta en el servidor: el front solo pinta el número.
   */
  async pendingCounts(actor: Actor) {
    const mine = await this.repo.createQueryBuilder('o').leftJoin('o.seller', 's')
      .where('s.id = :me', { me: actor.id })
      .andWhere('o.status IN (:...st)', { st: SELLER_PENDING_STATUSES })
      .andWhere('o.serviceType != :maintenance', { maintenance: SERVICE_TYPE.MAINTENANCE })
      .getCount();
    const pipeline = isAdmin(actor.role)
      ? await this.repo.createQueryBuilder('o').where('o.status IN (:...st)', { st: PIPELINE_PENDING_STATUSES }).getCount()
      : null;
    return { pipeline, mine };
  }

  /** Órdenes detenidas por encima del límite de su etapa (solo Administración). */
  async stalled(now = new Date()) {
    const orders = await this.repo
      .createQueryBuilder('o')
      .innerJoinAndSelect('o.client', 'c')
      .leftJoinAndSelect('o.seller', 's')
      .leftJoinAndSelect('o.installer', 'i')
      .where('o.status IN (:...statuses)', { statuses: Object.keys(STAGE_LIMIT_DAYS) })
      .andWhere('o.isWarranty = false')
      .getMany();
    const late = orders
      .map((o) => ({ o, days: stalledDays(o, now) }))
      .filter((x): x is { o: OrderEntity; days: number } => x.days !== null)
      .sort((a, b) => b.days - a.days)
      .map((x) => x.o);
    const actor = { id: '', role: ROLES.ADMIN };
    return { items: await this.present(late, actor) };
  }

  private async findScoped(id: string, actor: Actor, m?: EntityManager) {
    const order = await this.baseQuery(actor, m).andWhere('o.id = :id', { id }).getOne();
    if (!order) throw new NotFoundException('Orden no encontrada');
    return order;
  }

  async get(id: string, actor: Actor) {
    const order = await this.findScoped(id, actor);
    return (await this.present([order], actor))[0];
  }

  history(id: string) {
    return this.activity.forOrder(id);
  }

  // ───────────── escritura ─────────────

  private async activeUser(m: EntityManager, id: string, kind: 'seller' | 'installer') {
    const user = await m.getRepository(UserEntity).findOne({ where: { id, status: USER_STATUS.ACTIVE } });
    const ok = user && (kind === 'installer' ? user.role === ROLES.INSTALLER : user.role !== ROLES.INSTALLER);
    if (!ok) throw new BadRequestException(kind === 'installer' ? 'El instalador no existe o está desactivado' : 'El vendedor no existe o está desactivado');
    return user;
  }

  async create(dto: CreateOrderDto, actor: Actor) {
    const keys = Object.keys(dto).filter((k) => (dto as any)[k] !== undefined && !['clientId', 'client'].includes(k));
    const bad = forbiddenFields(actor.role, keys);
    if (bad.length) throw forbidden(bad);
    if (!!dto.clientId === !!dto.client) throw new BadRequestException('Indica un cliente existente (clientId) o uno nuevo (client), no ambos ni ninguno');
    // Reporte Semanal: todo prospecto de venta dice por qué canal llegó (los mantenimientos no)
    if ((dto.serviceType ?? SERVICE_TYPE.EQUIPMENT_SALE) !== SERVICE_TYPE.MAINTENANCE && !dto.prospectChannel) {
      throw new BadRequestException('Elige cómo llegó el cliente (canal del prospecto)');
    }

    for (let attempt = 0; ; attempt++) {
      try {
        const id = await this.ds.transaction((m) => this.createIn(m, dto, actor));
        return this.get(id, actor);
      } catch (e) {
        // Choque de folio (4 hex por día): se reintenta con otro
        const clash = e instanceof QueryFailedError && (e as any).driverError?.code === '23505' && /UQ_orders_folio/.test((e as any).driverError?.constraint ?? '');
        if (!clash || attempt >= 4) throw e;
      }
    }
  }

  private async createIn(m: EntityManager, dto: CreateOrderDto, actor: Actor): Promise<string> {
    let client: ClientEntity;
    if (dto.clientId) {
      client = await m.getRepository(ClientEntity).findOne({ where: { id: dto.clientId }, relations: { seller: true } });
      if (!client || (!isAdmin(actor.role) && client.seller?.id !== actor.id)) throw new NotFoundException('Cliente no encontrado');
    } else {
      const sellerId = isAdmin(actor.role) ? dto.sellerId : actor.id;
      client = await m.getRepository(ClientEntity).save(
        m.getRepository(ClientEntity).create({
          businessName: dto.client.businessName,
          phone: dto.client.phone || null,
          email: dto.client.email || null,
          address: dto.client.address || null,
          seller: sellerId ? { id: sellerId } : null,
        }),
      );
      client.seller = sellerId ? ({ id: sellerId } as UserEntity) : null;
    }

    let seller: UserEntity | null;
    if (actor.role === ROLES.SELLER) seller = { id: actor.id } as UserEntity;
    else if (dto.sellerId) seller = await this.activeUser(m, dto.sellerId, 'seller');
    else seller = client.seller ? ({ id: client.seller.id } as UserEntity) : null;

    // Como en Lovable: un mantenimiento que da de alta Administración no pasa por ventas, entra directo a
    // "Aprobada" (antes "Por asignar") para asignarle instalador y que le aparezca en su agenda.
    const initial = dto.serviceType === SERVICE_TYPE.MAINTENANCE && isAdmin(actor.role) ? ORDER_STATUS.APPROVED : ORDER_STATUS.NEW_CONTACT;
    const dates = applyStageDates(null, initial, EMPTY_STAGE_DATES);
    const folio = makeFolio();
    const now = new Date();
    const order = await m.getRepository(OrderEntity).save(
      m.getRepository(OrderEntity).create({
        folio,
        client: { id: client.id } as ClientEntity,
        seller,
        requiredService: dto.requiredService,
        serviceType: dto.serviceType ?? SERVICE_TYPE.EQUIPMENT_SALE,
        status: initial,
        quotedAmount: dto.quotedAmount === undefined ? null : roundMoney(dto.quotedAmount),
        prospectOrigin: dto.prospectOrigin ?? PROSPECT_ORIGIN.OWN,
        isMerik: dto.isMerik ?? false,
        notes: dto.notes || null,
        prospectChannel: dto.prospectChannel ?? null,
        lastContactAt: now, // el alta cuenta como primer contacto (Lovable: `ultimo_contacto` = alta)
        ...dates,
      }),
    );
    await this.activity.log(m, { action: 'ORDER_CREATED', orderId: order.id, folio, userId: actor.id, detail: { clientId: client.id, serviceType: order.serviceType } });
    return order.id;
  }

  async update(id: string, dto: UpdateOrderDto, actor: Actor) {
    const patch = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    const keys = Object.keys(patch);
    if (!keys.length) throw new BadRequestException('No hay nada que cambiar');
    const bad = forbiddenFields(actor.role, keys);
    if (bad.length) {
      // Primero 404 si la orden no es suya (no revela que existe); después 403 con el campo
      await this.findScoped(id, actor);
      throw forbidden(bad);
    }

    await this.ds.transaction(async (m) => {
      await m.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [id]);
      const order = await this.findScoped(id, actor, m);
      const changes: Record<string, { from: unknown; to: unknown }> = {};
      const set = (field: keyof OrderEntity, value: unknown) => {
        const from = order[field] as unknown;
        const same = from instanceof Date ? value !== null && new Date(value as string).getTime() === from.getTime() : from === value || (from == null && value == null);
        if (same) return;
        changes[field] = { from, to: value };
        (order as any)[field] = value;
      };

      for (const field of ['requiredService', 'serviceType', 'notes', 'isMerik', 'commissionPaid', 'prospectOrigin', 'prospectChannel', 'isWarranty', 'assignmentNotes', 'installerNotes'] as const) {
        if (field in patch) set(field, patch[field] === '' ? null : patch[field]);
      }
      for (const field of ['quotedAmount', 'downPayment', 'sellerCommission'] as const) {
        if (field in patch) set(field, patch[field] === null ? null : roundMoney(patch[field]));
      }
      for (const field of ['scheduledAt', 'quoteSentAt', 'arrivedAt'] as const) {
        if (!(field in patch)) continue;
        const value = patch[field] === null ? null : new Date(patch[field] as string);
        if (field === 'arrivedAt' && value && value.getTime() > Date.now() + MAX_FUTURE_MS) throw new BadRequestException('La hora de llegada no puede ser futura');
        set(field, value);
      }
      if ('sellerId' in patch) {
        const seller = patch.sellerId ? await this.activeUser(m, patch.sellerId as string, 'seller') : null;
        if ((order.seller?.id ?? null) !== (seller?.id ?? null)) { changes.sellerId = { from: order.seller?.id ?? null, to: seller?.id ?? null }; order.seller = seller; }
      }
      if ('installerId' in patch) {
        const installer = patch.installerId ? await this.activeUser(m, patch.installerId as string, 'installer') : null;
        if ((order.installer?.id ?? null) !== (installer?.id ?? null)) {
          changes.installerId = { from: order.installer?.id ?? null, to: installer?.id ?? null };
          order.installer = installer;
          order.installerAssignedAt = installer ? new Date() : null; // solo el servidor la fija
        }
      }
      if ('commissionPaid' in patch && patch.commissionPaid === true && order.status !== ORDER_STATUS.PAID) {
        throw new ConflictException('La comisión se paga cuando la orden está pagada');
      }
      if (order.quotedAmount !== null && toCents(order.downPayment) > toCents(order.quotedAmount)) {
        throw new BadRequestException('El anticipo no puede ser mayor al monto cotizado');
      }
      if (!Object.keys(changes).length) return;

      await m.getRepository(OrderEntity).save(order);
      await this.activity.log(m, { action: 'ORDER_UPDATED', orderId: order.id, folio: order.folio, userId: actor.id, detail: { changes } });
    });
    return this.get(id, actor);
  }

  /**
   * Elimina la orden con todo lo suyo (contactos, levantamientos, evidencias, abonos, costos: FK en cascada),
   * como el botón "Eliminar orden" de Lovable. Solo Administración/Dirección (`@AdminAccess`). El historial
   * (`activity_log`, sin FK) conserva una foto de la orden para poder rastrearla.
   */
  async remove(id: string, actor: Actor) {
    await this.ds.transaction(async (m) => {
      const order = await m.getRepository(OrderEntity).findOne({ where: { id }, relations: { client: true, seller: true, installer: true } });
      if (!order) throw new NotFoundException('Orden no encontrada');
      await this.activity.log(m, {
        action: 'ORDER_DELETED', orderId: order.id, folio: order.folio, userId: actor.id,
        detail: {
          client: order.client?.businessName ?? null, status: order.status, serviceType: order.serviceType, requiredService: order.requiredService,
          quotedAmount: order.quotedAmount, seller: order.seller?.fullName ?? null, installer: order.installer?.fullName ?? null, createdAt: order.createdAt,
        },
      });
      await m.getRepository(OrderEntity).delete(id);
    });
    return { deleted: true };
  }

  /**
   * "Cotizar" (como en Lovable): Administración sube el PDF, pone el monto y la fecha de envío, y la orden pasa a
   * Cotización enviada. Sirve también para reemplazar la cotización de una orden que ya estaba en esa etapa.
   */
  async sendQuote(id: string, dto: SendQuoteDto, actor: Actor) {
    let replaced: string | null = null;
    await this.ds.transaction(async (m) => {
      await m.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [id]);
      const order = await this.findScoped(id, actor, m);
      const from = order.status;
      if (!QUOTABLE.includes(from)) throw new ConflictException('Solo se cotiza una orden en Nuevo contacto, Esperando cotización o Cotización enviada');
      await this.files.verifyUploaded(dto.quotePdfKey, 'ORDER_QUOTE', id);
      const sentAt = dto.quoteSentAt ? new Date(dto.quoteSentAt) : new Date();
      if (sentAt.getTime() > Date.now() + MAX_FUTURE_MS) throw new BadRequestException('La fecha de envío no puede ser futura');
      if (order.quotePdfKey?.startsWith('quotes/') && order.quotePdfKey !== dto.quotePdfKey) replaced = order.quotePdfKey;
      const before = { quotedAmount: order.quotedAmount, quotePdfKey: order.quotePdfKey };
      order.quotePdfKey = dto.quotePdfKey;
      order.quotedAmount = roundMoney(dto.quotedAmount);
      order.quoteSentAt = sentAt;
      if (from !== ORDER_STATUS.QUOTE_SENT) {
        Object.assign(order, applyStageDates(from, ORDER_STATUS.QUOTE_SENT, order));
        order.status = ORDER_STATUS.QUOTE_SENT;
      }
      await m.getRepository(OrderEntity).save(order);
      await this.activity.log(m, {
        action: 'ORDER_QUOTE_SENT', orderId: order.id, folio: order.folio, userId: actor.id,
        detail: { from, to: order.status, before, quotedAmount: order.quotedAmount, quoteSentAt: sentAt },
      });
    });
    if (replaced) await this.files.remove(replaced).catch(() => undefined); // el PDF anterior ya no lo apunta nadie
    return this.get(id, actor);
  }

  async changeStage(id: string, dto: ChangeStageDto, actor: Actor) {
    await this.findScoped(id, actor); // 404 si no es suya, antes de cualquier otra respuesta

    await this.ds.transaction(async (m) => {
      await m.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [id]);
      const order = await this.findScoped(id, actor, m);
      const from = order.status;
      const to = dto.status;
      if (from === to) throw new BadRequestException('La orden ya está en esa etapa');

      const blocked = stageTransitionBlock(actor.role, from, to);
      if (blocked) throw new ForbiddenException(blocked);
      const reject = rejectionBlock(to, dto.rejectionReason, dto.rejectionNote);
      if (reject) throw new BadRequestException(reject);

      if (actor.role === ROLES.INSTALLER && to === ORDER_STATUS.INSTALLED && !(await m.getRepository(InstallationEvidenceEntity).exist({ where: { order: { id } } }))) {
        throw new ConflictException('Sube la evidencia de la instalación para terminar la orden');
      }
      if (to === ORDER_STATUS.PAID) {
        // Candado de "Pagada": monto > 0 y costos capturados (las garantías se finalizan sin ambos)
        const costsRecorded = await m.getRepository(OrderCostEntity).exist({ where: { order: { id } } });
        const message = finalizeBlock({ isWarranty: order.isWarranty, costsRecorded, quotedAmount: order.quotedAmount });
        if (message) throw new ConflictException(message);
      }

      Object.assign(order, applyStageDates(from, to, order));
      order.status = to;
      if (to === ORDER_STATUS.REJECTED) {
        order.rejectionReason = dto.rejectionReason;
        order.rejectionNote = dto.rejectionNote;
      } else if (from === ORDER_STATUS.REJECTED) {
        order.rejectionReason = null;
        order.rejectionNote = null;
      }
      await m.getRepository(OrderEntity).save(order);
      await this.activity.log(m, {
        action: 'ORDER_STAGE_CHANGED',
        orderId: order.id,
        folio: order.folio,
        userId: actor.id,
        detail: { from, to, ...(to === ORDER_STATUS.REJECTED ? { rejectionReason: dto.rejectionReason } : {}) },
      });
    });
    return this.get(id, actor);
  }

  // ───────────── seguimiento comercial (Reporte Semanal) ─────────────

  /** Contactos de la orden, del más reciente al más viejo (vendedor: solo de las suyas; ajena → 404). */
  async contacts(id: string, actor: Actor) {
    if (actor.role === ROLES.INSTALLER) throw new NotFoundException('Orden no encontrada');
    await this.findScoped(id, actor);
    const rows = await this.ds.getRepository(ProspectContactEntity).find({
      where: { order: { id } },
      relations: { user: true },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return {
      items: rows.map((c) => ({ id: c.id, medium: c.medium, note: c.note, userName: c.user?.fullName ?? c.userName, createdAt: c.createdAt })),
    };
  }

  /**
   * "Registré contacto": guarda el contacto y actualiza `lastContactAt` con su historial, todo en una transacción.
   * La fecha y quién lo hizo los pone el servidor. En una orden cerrada se permite (es historial).
   */
  async addContact(id: string, dto: ContactDto, actor: Actor) {
    if (actor.role === ROLES.INSTALLER) throw new NotFoundException('Orden no encontrada');
    await this.findScoped(id, actor);
    await this.ds.transaction(async (m) => {
      await m.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [id]);
      const order = await this.findScoped(id, actor, m);
      const user = await m.getRepository(UserEntity).findOne({ where: { id: actor.id } });
      const contact = await m.getRepository(ProspectContactEntity).save(
        m.getRepository(ProspectContactEntity).create({
          order: { id } as OrderEntity,
          user: user ? ({ id: user.id } as UserEntity) : null,
          userName: user?.fullName ?? null,
          medium: dto.medium ?? CONTACT_MEDIUM.CALL,
          note: dto.note || null,
        }),
      );
      await m.getRepository(OrderEntity).update({ id }, { lastContactAt: contact.createdAt });
      await this.activity.log(m, { action: 'PROSPECT_CONTACTED', orderId: id, folio: order.folio, userId: actor.id, detail: { medium: contact.medium } });
    });
    return this.get(id, actor);
  }
}
