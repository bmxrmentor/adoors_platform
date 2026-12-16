import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ActivityService } from '../audit/activity.service';
import { SERVICE_TYPE, SOLD_STATUSES } from '../constants/orders';
import { inPeriod, resolvePeriod } from '../dashboards/utils/zone';
import { OrderEntity } from '../orders/entities/order.entity';
import { OrderCostEntity } from '../orders/entities/order_cost.entity';
import { calculateProfit, closedInMonth, orderProfit, ProfitOrder, profitSeries, saleDate, salesWithoutCosts } from '../orders/utils/profit';
import { roundMoney, sumMoney } from '../utils/money';
import { UpsertCostsDto } from './dto/finance.dto';

type Actor = { id: string };

@Injectable()
export class FinanceService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly activity: ActivityService,
  ) {}

  // ───────────── costos de una orden (Administración y Dirección) ─────────────

  private view(order: OrderEntity, cost: OrderCostEntity | null, recordedByName: string | null) {
    const recorded = !!cost;
    const p = orderProfit(order.quotedAmount, cost?.materials ?? 0, cost?.labor ?? 0, cost?.commission ?? 0);
    return {
      orderId: order.id,
      folio: order.folio,
      recorded,
      materials: cost?.materials ?? 0,
      labor: cost?.labor ?? 0,
      commission: cost?.commission ?? 0,
      price: p.price,
      cost: p.cost,
      // Sin costos capturados no hay utilidad: mostrar monto − 0 sería inflarla
      profit: recorded ? p.profit : null,
      margin: recorded ? p.margin : null,
      recordedByName,
      updatedAt: cost?.updatedAt ?? null,
    };
  }

  private async nameOf(id: string | null) {
    if (!id) return null;
    const [u] = await this.ds.query('SELECT "fullName" FROM users WHERE id = $1', [id]);
    return u?.fullName ?? null;
  }

  async getCosts(orderId: string) {
    const order = await this.ds.getRepository(OrderEntity).findOneBy({ id: orderId });
    if (!order) throw new NotFoundException('Orden no encontrada');
    const cost = await this.ds.getRepository(OrderCostEntity).findOneBy({ order: { id: orderId } });
    return this.view(order, cost, await this.nameOf(cost?.recordedBy ?? null));
  }

  async putCosts(orderId: string, dto: UpsertCostsDto, actor: Actor) {
    await this.ds.transaction(async (m) => {
      await m.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
      const order = await m.getRepository(OrderEntity).findOneBy({ id: orderId });
      if (!order) throw new NotFoundException('Orden no encontrada');
      const repo = m.getRepository(OrderCostEntity);
      const existing = await repo.findOneBy({ order: { id: orderId } });
      // Foto del antes ANTES de mutar la fila (es el mismo objeto)
      const before = existing ? { materials: existing.materials, labor: existing.labor, commission: existing.commission } : null;
      const next = { materials: roundMoney(dto.materials), labor: roundMoney(dto.labor), commission: roundMoney(dto.commission) };
      const row = existing ?? repo.create({ order: { id: orderId } as OrderEntity });
      Object.assign(row, next, { recordedBy: actor.id });
      await repo.save(row);
      await this.activity.log(m, {
        action: existing ? 'COSTS_UPDATED' : 'COSTS_RECORDED', orderId, folio: order.folio, userId: actor.id,
        detail: { before, after: next },
      });
    });
    return this.getCosts(orderId);
  }

  // ───────────── dashboard financiero global (Dirección y Superadmin) ─────────────

  async director(from: string | undefined, to: string | undefined, now = new Date()) {
    const period = resolvePeriod(from, to, now);
    if (typeof period === 'string') throw new BadRequestException(period);

    const [orders, costs] = await Promise.all([
      this.ds.getRepository(OrderEntity).find({ relations: { client: true, seller: true } }),
      this.ds.getRepository(OrderCostEntity).find({ relations: { order: true } }),
    ]);
    const costOf = new Map(costs.map((c) => [c.order.id, c]));
    const rows = orders.map((o) => {
      const c = costOf.get(o.id);
      const row: ProfitOrder & { order: OrderEntity } = {
        id: o.id, status: o.status, quotedAmount: o.quotedAmount, costsRecorded: !!c,
        materials: c?.materials ?? 0, labor: c?.labor ?? 0, commission: c?.commission ?? 0,
        createdAt: o.createdAt, quoteSentAt: o.quoteSentAt, approvedAt: o.approvedAt, completedAt: o.completedAt, paidAt: o.paidAt, order: o,
      };
      return row;
    });

    // Las ventas del periodo se ubican por fecha de venta; la utilidad del mes NO depende del selector
    const inSelected = rows.filter((r) => inPeriod(saleDate(r), period));
    const group = (kind: 'SALES' | 'MAINTENANCE') =>
      calculateProfit(inSelected.filter((r) => (r.order.serviceType === SERVICE_TYPE.MAINTENANCE) === (kind === 'MAINTENANCE')));
    // Las cerradas del mes cuentan en "Utilidad de trabajos terminados": si les faltan costos también se avisan, aunque
    // se hayan vendido fuera del periodo elegido (igual que Lovable: ventasSinCostos([...periodo, ...cerradas])).
    const closed = closedInMonth(rows, now);
    const without = salesWithoutCosts([...inSelected, ...closed]).sort((a, b) => saleDate(b).getTime() - saleDate(a).getTime());

    return {
      period: { from: period.from.toISOString(), to: period.to.toISOString() },
      summary: calculateProfit(inSelected),
      byService: { sales: group('SALES'), maintenance: group('MAINTENANCE') },
      netProfitMonth: calculateProfit(closed),
      series: profitSeries(inSelected).map(({ day, sold, price, cost, profit }) => ({ day, sold, price, cost, profit })),
      // Total del aviso "Costos pendientes": lo suma el servidor (el front nunca suma montos)
      withoutCostsTotal: sumMoney(without.map((r) => r.quotedAmount)),
      // Desglose de "Total Vendido" (Jorge, 16 dic): las mismas órdenes que suma summary.sold, más reciente primero
      soldOrders: inSelected
        .filter((r) => SOLD_STATUSES.includes(r.status))
        .sort((a, b) => saleDate(b).getTime() - saleDate(a).getTime())
        .map((r) => ({
          id: r.id, folio: r.order.folio, status: r.status, serviceType: r.order.serviceType, clientName: r.order.client.businessName,
          sellerName: r.order.seller?.fullName ?? null, amount: r.quotedAmount, soldAt: saleDate(r), costsRecorded: r.costsRecorded,
          profit: r.costsRecorded ? orderProfit(r.quotedAmount, r.materials, r.labor, r.commission).profit : null,
        })),
      withoutCosts: without.map((r) => ({
        id: r.id, folio: r.order.folio, status: r.status, clientName: r.order.client.businessName,
        sellerName: r.order.seller?.fullName ?? null, amount: r.quotedAmount, soldAt: saleDate(r),
      })),
    };
  }
}
