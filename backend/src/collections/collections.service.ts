import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { OrderEntity } from '../orders/entities/order.entity';
import { OrderCostEntity } from '../orders/entities/order_cost.entity';
import { SOLD_STATUSES } from '../constants/orders';
import { isOperations } from '../constants/roles';
import { Actor } from '../users/services/users.service';
import { commissionDue } from '../orders/utils/commission';
import { sumMoney } from '../utils/money';
import { balanceOf, collectionTotals, commissionState } from './utils/collection-math';
import { COLLECTION_STATUSES, CollectionsQuery, CommissionsQuery } from './dto/collections.dto';

@Injectable()
export class CollectionsService {
  constructor(
    @InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>,
    @InjectRepository(OrderCostEntity) private readonly costs: Repository<OrderCostEntity>,
  ) {}

  /** Cobranza (Administración): órdenes en ruta, instaladas, por cobrar y pagadas, con su saldo. Sin costos ni utilidad. */
  async collections(query: CollectionsQuery) {
    const qb = this.orders
      .createQueryBuilder('o')
      .innerJoinAndSelect('o.client', 'c')
      .leftJoinAndSelect('o.seller', 's')
      .leftJoinAndSelect('o.installer', 'i')
      .where('o.status IN (:...statuses)', { statuses: query.status ? [query.status] : COLLECTION_STATUSES });
    if (query.q?.trim()) {
      const term = `%${query.q.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((w) =>
          w.where('LOWER(o.folio) LIKE :term', { term }).orWhere('LOWER(c.businessName) LIKE :term', { term }).orWhere('LOWER(c.phone) LIKE :term', { term }),
        ),
      );
    }
    const orders = await qb.orderBy('o.stageChangedAt', 'DESC', 'NULLS LAST').getMany();

    const recorded = new Set<string>();
    if (orders.length) {
      const rows = await this.costs
        .createQueryBuilder('c')
        .select('c."orderId"', 'orderId')
        .where('c."orderId" IN (:...ids)', { ids: orders.map((o) => o.id) })
        .getRawMany<{ orderId: string }>();
      rows.forEach((r) => recorded.add(r.orderId));
    }

    const items = orders.map((o) => ({
      orderId: o.id,
      folio: o.folio,
      status: o.status,
      client: { businessName: o.client.businessName, phone: o.client.phone ?? null },
      seller: o.seller ? { fullName: o.seller.fullName } : null,
      installer: o.installer ? { fullName: o.installer.fullName } : null,
      quotedAmount: o.quotedAmount,
      downPayment: o.downPayment,
      balance: balanceOf(o.quotedAmount, o.downPayment),
      isWarranty: o.isWarranty,
      costsRecorded: recorded.has(o.id),
    }));
    return { items, totals: collectionTotals(items) };
  }

  /**
   * Comisiones. Administración ve las de todos (o de un vendedor con `sellerId`); el vendedor solo las suyas:
   * un `sellerId` ajeno responde 404. La comisión de cada orden y el saldo los calcula el servidor.
   */
  async commissions(query: CommissionsQuery, actor: Actor) {
    const ops = isOperations(actor.role);
    if (!ops && query.sellerId && query.sellerId !== actor.id) throw new NotFoundException('Vendedor no encontrado');
    const sellerId = ops ? query.sellerId : actor.id;

    const qb = this.orders
      .createQueryBuilder('o')
      .innerJoinAndSelect('o.client', 'c')
      .innerJoinAndSelect('o.seller', 's')
      .where('o.status IN (:...statuses)', { statuses: SOLD_STATUSES });
    if (sellerId) qb.andWhere('s.id = :sellerId', { sellerId });
    const orders = await qb.orderBy('o.approvedAt', 'DESC', 'NULLS LAST').getMany();

    const all = orders.map((o) => {
      const amount = commissionDue(o);
      return {
        orderId: o.id,
        folio: o.folio,
        status: o.status,
        client: { businessName: o.client.businessName },
        seller: { id: o.seller.id, fullName: o.seller.fullName },
        quotedAmount: o.quotedAmount,
        balance: balanceOf(o.quotedAmount, o.downPayment),
        prospectOrigin: o.prospectOrigin,
        isWarranty: o.isWarranty,
        commission: amount,
        commissionPaid: o.commissionPaid,
        state: commissionState(o.status, o.commissionPaid, amount),
        paidAt: o.paidAt,
      };
    });
    const items = query.state ? all.filter((r) => r.state === query.state) : all;
    const sum = (state: string) => sumMoney(all.filter((r) => r.state === state).map((r) => r.commission));
    return { items, totals: { pending: sum('PENDING'), paid: sum('PAID'), inProgress: sum('IN_PROGRESS') } };
  }
}

