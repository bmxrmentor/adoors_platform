import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { ActivityService } from '../audit/activity.service';
import { isOperations, ROLES } from '../constants/roles';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_REPORT_STATUS } from '../constants/orders';
import { FilesService } from '../files/files.service';
import { OrderEntity } from '../orders/entities/order.entity';
import { UserEntity } from '../users/entities/user.entity';
import { fromCents, toCents } from '../utils/money';
import { PaymentReportEntity } from './entities/payment_report.entity';
import { CreatePaymentReportDto, ListPaymentReportsQuery, ReviewPaymentReportDto } from './dto/payment.dto';
import { confirmBlock, pendingBalance } from './utils/payment-rules';

type Actor = { id: string; role: ROLES };
const LIST_LIMIT = 200;

@Injectable()
export class PaymentsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly activity: ActivityService,
    private readonly files: FilesService,
  ) {}

  private view(r: PaymentReportEntity) {
    const o = r.order;
    return {
      id: r.id,
      orderId: o.id,
      folio: o.folio,
      clientName: o.client?.businessName ?? null,
      amount: r.amount,
      method: r.method,
      note: r.note,
      receiptKey: r.receiptKey,
      status: r.status,
      rejectionReason: r.rejectionReason,
      reportedByName: r.reportedByName,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt,
      // Contexto para quien revisa; no son costos internos.
      quotedAmount: o.quotedAmount,
      downPayment: o.downPayment,
      pendingBalance: pendingBalance(o.quotedAmount, o.downPayment),
    };
  }

  /** Solo lo propio: el vendedor únicamente reporta en sus órdenes; Administración, en cualquiera. */
  private async orderFor(m: EntityManager, orderId: string, actor: Actor, lock = false) {
    const qb = m.getRepository(OrderEntity).createQueryBuilder('o').innerJoinAndSelect('o.client', 'c').leftJoin('o.seller', 's').where('o.id = :orderId', { orderId });
    if (!isOperations(actor.role)) qb.andWhere('s.id = :me', { me: actor.id });
    if (lock) qb.setLock('pessimistic_write', undefined, ['o']);
    const order = await qb.getOne();
    if (!order) throw new NotFoundException('Orden no encontrada');
    return order;
  }

  async report(orderId: string, dto: CreatePaymentReportDto, actor: Actor) {
    const id = await this.ds.transaction(async (m) => {
      const order = await this.orderFor(m, orderId, actor, true);
      if ([ORDER_STATUS.REJECTED, ORDER_STATUS.PAID].includes(order.status)) {
        throw new ConflictException('A esta orden ya no se le pueden reportar abonos');
      }
      if (dto.receiptKey) await this.files.verifyUploaded(dto.receiptKey, 'PAYMENT_RECEIPT', order.id);
      const user = await m.getRepository(UserEntity).findOneByOrFail({ id: actor.id });
      const report = await m.getRepository(PaymentReportEntity).save(
        m.getRepository(PaymentReportEntity).create({
          order: { id: order.id } as OrderEntity,
          amount: dto.amount,
          method: dto.method ?? PAYMENT_METHOD.CASH,
          note: dto.note || null,
          receiptKey: dto.receiptKey ?? null,
          reportedBy: { id: actor.id } as UserEntity,
          reportedByName: user.fullName,
        }),
      );
      await this.activity.log(m, { action: 'PAYMENT_REPORTED', orderId: order.id, folio: order.folio, userId: actor.id, detail: { amount: dto.amount, method: report.method } });
      return report.id;
    });
    return this.one(id);
  }

  private async one(id: string) {
    const r = await this.ds.getRepository(PaymentReportEntity).findOneOrFail({ where: { id }, relations: { order: { client: true } } });
    return this.view(r);
  }

  async list(query: ListPaymentReportsQuery, actor: Actor) {
    const status = query.status ?? PAYMENT_REPORT_STATUS.PENDING;
    const qb = this.ds.getRepository(PaymentReportEntity).createQueryBuilder('r').innerJoinAndSelect('r.order', 'o').innerJoinAndSelect('o.client', 'c').orderBy('r.createdAt', 'DESC').take(LIST_LIMIT);
    if (status !== 'ALL') qb.andWhere('r.status = :status', { status });
    if (!isOperations(actor.role)) qb.andWhere('r."reportedBy" = :me', { me: actor.id });
    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map((r) => this.view(r)), total };
  }

  /** Reportes de una orden (el vendedor, solo si la orden es suya). */
  async forOrder(orderId: string, actor: Actor) {
    await this.orderFor(this.ds.manager, orderId, actor);
    const rows = await this.ds.getRepository(PaymentReportEntity).find({ where: { order: { id: orderId } }, relations: { order: { client: true } }, order: { createdAt: 'DESC' } });
    return { items: rows.map((r) => this.view(r)) };
  }

  /** Confirmar suma al anticipo en la misma transacción; bloquea reporte y orden para que no se sume doble. */
  async review(id: string, dto: ReviewPaymentReportDto, actor: Actor) {
    const reason = dto.reason?.trim();
    if (dto.action === 'REJECT' && !reason) throw new BadRequestException('Escribe el motivo del rechazo');
    await this.ds.transaction(async (m) => {
      const [locked] = await m.query('SELECT id, "orderId" FROM payment_reports WHERE id = $1 FOR UPDATE', [id]);
      if (!locked) throw new NotFoundException('Abono no encontrado');
      await m.query('SELECT id FROM orders WHERE id = $1 FOR UPDATE', [locked.orderId]);
      const report = await m.getRepository(PaymentReportEntity).findOneOrFail({ where: { id }, relations: { order: { client: true } } });
      if (report.status !== PAYMENT_REPORT_STATUS.PENDING) throw new ConflictException('Este abono ya fue revisado');
      const order = report.order;
      if (dto.action === 'CONFIRM') {
        const blocked = confirmBlock(report.amount, order.quotedAmount, order.downPayment);
        if (blocked) throw new ConflictException(blocked);
        const downPayment = fromCents(toCents(order.downPayment) + toCents(report.amount));
        await m.getRepository(OrderEntity).update(order.id, { downPayment });
        report.status = PAYMENT_REPORT_STATUS.CONFIRMED;
      } else {
        report.status = PAYMENT_REPORT_STATUS.REJECTED;
        report.rejectionReason = reason;
      }
      report.reviewedBy = { id: actor.id } as UserEntity;
      report.reviewedAt = new Date();
      await m.getRepository(PaymentReportEntity).save(report);
      await this.activity.log(m, {
        action: dto.action === 'CONFIRM' ? 'PAYMENT_CONFIRMED' : 'PAYMENT_REJECTED',
        orderId: order.id, folio: order.folio, userId: actor.id,
        detail: { amount: report.amount, ...(reason ? { reason } : {}) },
      });
    });
    return this.one(id);
  }
}
