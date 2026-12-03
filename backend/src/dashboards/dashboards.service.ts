import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { OrderEntity } from '../orders/entities/order.entity';
import { UserEntity } from '../users/entities/user.entity';
import { InstallationEvidenceEntity } from '../evidence/entities/installation_evidence.entity';
import { SettingsService } from '../settings/settings.service';
import { ROLES } from '../constants/roles';
import { ORDER_STATUS } from '../constants/orders';
import { financeBreakdown, FinanceGroup, FinanceMetric } from '../orders/utils/finance-summary';
import { saleDate } from '../orders/utils/profit';
import { operationalMetrics } from './utils/operational-metrics';
import { sellerMonthMetrics, sellerPanelMetrics } from './utils/seller-metrics';
import { installerMetrics } from './utils/installer-metrics';
import { inPeriod, monthToDatePeriod, resolvePeriod, todayPeriod, weekOf } from './utils/zone';
import { bySeller, daysWithoutContact, hasActivity, lastContact, lossReasons, ReportOrder, WeeklyMetrics, weeklyMetrics } from './utils/weekly-report';

const NONE = 'none';

/** Métricas del reporte como listas de ids (las filas van una sola vez en `orders`). */
const idsOf = (m: WeeklyMetrics<ReportOrder>) => {
  const ids = (l: ReportOrder[]) => l.map((o) => o.id);
  return {
    newProspects: { ids: ids(m.newProspects) },
    following: { ids: ids(m.following) },
    quotesSent: { ids: ids(m.quotesSent), amount: m.quotedAmount },
    toClose: { ids: ids(m.toClose), amount: m.toCloseAmount },
    closed: { ids: ids(m.closed), amount: m.closedAmount },
    lost: { ids: ids(m.lost) },
    withoutContact: { ids: ids(m.withoutContact) },
    withoutChannel: { ids: ids(m.withoutChannel) },
  };
};

/** Fila compacta para los desgloses: lo mínimo para identificar la orden. Nunca costos ni utilidad. */
const toRow = (o: OrderEntity) => ({
  id: o.id,
  folio: o.folio,
  status: o.status,
  clientName: o.client.businessName,
  serviceType: o.serviceType,
  isMerik: o.isMerik,
  sellerName: o.seller?.fullName ?? null,
  installerName: o.installer?.fullName ?? null,
  amount: o.quotedAmount,
  downPayment: o.downPayment,
});

const adapt = (o: OrderEntity) => ({ ...o, sellerId: o.seller?.id ?? null, installerId: o.installer?.id ?? null });

@Injectable()
export class DashboardsService {
  constructor(
    @InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    @InjectRepository(InstallationEvidenceEntity) private readonly evidence: Repository<InstallationEvidenceEntity>,
    private readonly settings: SettingsService,
  ) {}

  /** Todas las órdenes con lo necesario para las métricas (sin costos: viven en `order_costs`). */
  private all(): Promise<OrderEntity[]> {
    return this.orders.find({ relations: { client: true, seller: true, installer: true } });
  }

  // ───────────── Resumen gerencial (Administración y Dirección) ─────────────

  async overview(from: string | undefined, to: string | undefined, now = new Date()) {
    const period = resolvePeriod(from, to, now);
    if (typeof period === 'string') throw new BadRequestException(period);
    const orders = await this.all();
    const ops = orders.map(adapt);
    const byId = new Map(orders.map((o) => [o.id, o]));

    const block = (p: { from: Date; to: Date }) => {
      const m = operationalMetrics(ops, p);
      const rows = (list: typeof ops) => list.map((o) => toRow(byId.get(o.id)!));
      return {
        newContacts: { count: m.newContacts.length, rows: rows(m.newContacts) },
        quotesToDo: { count: m.quotesToDo.length, rows: rows(m.quotesToDo) },
        withoutTechnician: { count: m.withoutTechnician.length, rows: rows(m.withoutTechnician) },
        quotesSent: { count: m.quotesSent.length, rows: rows(m.quotesSent), amount: m.sentAmount },
        inProgress: { count: m.inProgress.length, rows: rows(m.inProgress) },
      };
    };

    // Cotizado / Vendido / Cobrado del periodo: se ubican por fecha de venta (aprobación → envío → creación)
    const inSelected = orders.filter((o) => inPeriod(saleDate(o), period));
    const money = (group: FinanceGroup, metric: FinanceMetric) => {
      const b = financeBreakdown(inSelected, group, metric);
      return { total: b.total, count: b.rows.length, rows: b.rows.map(toRow) };
    };
    const groups: FinanceGroup[] = ['GLOBAL', 'SALES', 'MAINTENANCE'];
    const finance = Object.fromEntries(
      groups.map((g) => [g, { quoted: money(g, 'QUOTED'), sold: money(g, 'SOLD'), collected: money(g, 'COLLECTED') }]),
    );

    const active = orders.filter((o) => o.status === ORDER_STATUS.ON_ROUTE).sort((a, b) => (b.stageChangedAt?.getTime() ?? 0) - (a.stageChangedAt?.getTime() ?? 0));
    const recent = orders
      .filter((o) => [ORDER_STATUS.INSTALLED, ORDER_STATUS.TO_COLLECT, ORDER_STATUS.PAID].includes(o.status))
      .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))
      .slice(0, 8);

    return {
      period: { from: period.from.toISOString(), to: period.to.toISOString() },
      operational: { today: block(todayPeriod(now)), month: block(monthToDatePeriod(now)), period: block(period) },
      finance,
      // "Balance global": lo vendido del periodo, en total y por tipo de servicio
      balance: { grand: finance.GLOBAL.sold.total, sales: finance.SALES.sold.total, maintenance: finance.MAINTENANCE.sold.total },
      activeInstallations: active.map(toRow),
      recentInstallations: recent.map(toRow),
    };
  }

  // ───────────── Panel de ventas personal (quien vende) ─────────────

  async sellerPanel(userId: string, now = new Date()) {
    const mine = await this.orders.find({ where: { seller: { id: userId } }, relations: { client: true, seller: true, installer: true } });
    const goal = await this.settings.getNumber('monthlySalesGoal');
    return { month: sellerMonthMetrics(mine, goal, now), orderCount: mine.length };
  }

  getGoal() {
    return this.settings.getNumber('monthlySalesGoal').then((monthlySalesGoal) => ({ monthlySalesGoal }));
  }

  async setGoal(value: number) {
    return { monthlySalesGoal: await this.settings.setNumber('monthlySalesGoal', value) };
  }

  // ───────────── Panel de Vendedores (Dirección) ─────────────

  async sellers(now = new Date()) {
    const goal = await this.settings.getNumber('monthlySalesGoal');
    const orders = await this.all();
    const bySeller = new Map<string, OrderEntity[]>();
    for (const o of orders) if (o.seller) bySeller.set(o.seller.id, [...(bySeller.get(o.seller.id) ?? []), o]);

    // Vendedores activos + cualquiera con órdenes propias (Administración y Dirección también venden)
    const people = await this.users
      .createQueryBuilder('u')
      .where(new Brackets((w) => w.where('u.role = :r AND u.deletedAt IS NULL', { r: ROLES.SELLER }).orWhere('u.id IN (:...ids)', { ids: [...bySeller.keys(), '00000000-0000-0000-0000-000000000000'] })))
      .orderBy('u.fullName', 'ASC')
      .getMany();

    return {
      goal,
      items: people.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        active: !u.deletedAt && u.status === 'ACTIVE',
        ...sellerPanelMetrics(bySeller.get(u.id) ?? [], goal, now),
      })),
    };
  }

  // ───────────── Rendimiento técnico (Dirección) ─────────────

  async installers(now = new Date()) {
    const orders = await this.all();
    const byInstaller = new Map<string, OrderEntity[]>();
    for (const o of orders) if (o.installer) byInstaller.set(o.installer.id, [...(byInstaller.get(o.installer.id) ?? []), o]);

    // Fecha de término = evidencia de cierre más reciente de cada orden
    const ids = orders.map((o) => o.id);
    const finished = new Map<string, Date>();
    if (ids.length) {
      const rows = await this.evidence
        .createQueryBuilder('e')
        .select('e."orderId"', 'orderId')
        .addSelect('MAX(e."completedAt")', 'finishedAt')
        .where('e."orderId" IN (:...ids)', { ids })
        .groupBy('e."orderId"')
        .getRawMany<{ orderId: string; finishedAt: Date }>();
      rows.forEach((r) => finished.set(r.orderId, new Date(r.finishedAt)));
    }

    const people = await this.users
      .createQueryBuilder('u')
      .where(new Brackets((w) => w.where('u.role = :r AND u.deletedAt IS NULL', { r: ROLES.INSTALLER }).orWhere('u.id IN (:...ids)', { ids: [...byInstaller.keys(), '00000000-0000-0000-0000-000000000000'] })))
      .orderBy('u.fullName', 'ASC')
      .getMany();

    return {
      items: people.map((u) => {
        const mine = byInstaller.get(u.id) ?? [];
        const m = installerMetrics(mine, finished, now);
        const byId = new Map(mine.map((o) => [o.id, o]));
        return {
          id: u.id,
          fullName: u.fullName,
          active: !u.deletedAt && u.status === 'ACTIVE',
          finishedThisMonth: m.finishedThisMonth,
          averageDurationMs: m.averageDurationMs,
          activeOrder: m.activeOrderId ? toRow(byId.get(m.activeOrderId)!) : null,
          history: m.history.map((h) => ({ ...toRow(byId.get(h.orderId)!), finishedAt: h.finishedAt, durationMs: h.durationMs })),
        };
      }),
    };
  }

  // ───────────── Reporte Semanal (Administración y Dirección) ─────────────

  /**
   * Reporte de la semana que contiene `week` (por omisión, hoy), con las reglas de `weekly-report.ts`.
   * `sellerId`: un vendedor o `none` (sin vendedor); sin filtro, todo el equipo.
   */
  async weekly(week?: string, sellerId?: string, now = new Date()) {
    const w = weekOf(week, now);
    if (!w) throw new BadRequestException('La semana debe ser una fecha válida AAAA-MM-DD');
    const current = weekOf(undefined, now)!;

    const entities = await this.orders.find({ relations: { client: true, seller: true } });
    const rows = entities.map((o) => ({ ...o, sellerId: o.seller?.id ?? null }) as OrderEntity & ReportOrder);
    const groups = bySeller(rows, w, now);
    const wanted = (id: string | null) => !sellerId || (sellerId === NONE ? id === null : id === sellerId);
    const total = weeklyMetrics(rows.filter((o) => wanted(o.sellerId)), w, now);

    // Vendedores (rol de vendedor) siempre aparecen, aunque estén en ceros; quien más vende con algo que reportar
    const sellers = await this.users.find({ where: { role: ROLES.SELLER }, order: { fullName: 'ASC' } });
    const names = new Map<string, string>(entities.filter((o) => o.seller).map((o) => [o.seller.id, o.seller.fullName]));
    sellers.forEach((u) => names.set(u.id, u.fullName));
    const ids = new Set<string | null>(sellers.filter((u) => !u.deletedAt).map((u) => u.id));
    for (const [k, m] of groups) if (k !== null || hasActivity(m)) ids.add(k);
    const empty = weeklyMetrics([], w, now);
    const table = [...ids]
      .filter(wanted)
      .map((id) => ({ id, name: id === null ? 'Sin vendedor' : names.get(id) ?? 'Sin nombre', m: groups.get(id) ?? empty }))
      .filter((r) => r.id !== null || hasActivity(r.m))
      .sort((a, b) => b.m.closedAmount - a.m.closedAmount || a.name.localeCompare(b.name, 'es'));

    const unassigned = groups.get(null);
    const used = new Set<string>();
    const mark = (list: ReportOrder[]) => list.forEach((o) => used.add(o.id));
    for (const r of table) Object.values(r.m).forEach((v) => Array.isArray(v) && mark(v));
    Object.values(total).forEach((v) => Array.isArray(v) && mark(v));
    if (unassigned) mark([...unassigned.following, ...unassigned.toClose]);

    return {
      week: {
        monday: w.monday,
        sunday: w.sunday,
        current: w.monday === current.monday,
        previous: weekOf(new Date(w.from.getTime() - 86_400_000).toISOString().slice(0, 10))!.monday,
        next: w.monday < current.monday ? weekOf(new Date(w.to.getTime() + 12 * 3_600_000).toISOString().slice(0, 10))!.monday : null,
      },
      total: idsOf(total),
      sellers: table.map((r) => ({ id: r.id, name: r.name, ...idsOf(r.m) })),
      lossReasons: lossReasons(total.lost).map((r) => ({ reason: r.reason, ids: r.orders.map((o) => o.id) })),
      withoutSeller: { ids: unassigned ? [...unassigned.following, ...unassigned.toClose].map((o) => o.id) : [] },
      sellerOptions: sellers.filter((u) => !u.deletedAt).map((u) => ({ id: u.id, name: u.fullName })),
      orders: rows
        .filter((o) => used.has(o.id))
        .map((o) => ({
          id: o.id,
          folio: o.folio,
          status: o.status,
          clientName: o.client.businessName,
          sellerName: o.seller?.fullName ?? null,
          amount: o.quotedAmount,
          prospectChannel: o.prospectChannel ?? null,
          rejectionReason: o.rejectionReason ?? null,
          lastContactAt: lastContact(o),
          daysWithoutContact: daysWithoutContact(o, now),
        })),
    };
  }
}
