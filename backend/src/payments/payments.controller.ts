import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { ROLES } from '../constants/roles';
import { PaymentsService } from './payments.service';
import { CreatePaymentReportDto, ListPaymentReportsQuery, ReviewPaymentReportDto } from './dto/payment.dto';

/** El vendedor reporta y ve lo suyo; Administración revisa. Instalador → 401. */
@ApiTags('Payments')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@AdminAccess()
@Roles('SELLER')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  private actor(req: Request) {
    return { id: req.idUser, role: req.roleUser as ROLES };
  }

  @Post('orders/:orderId/payment-reports')
  @ApiOperation({ summary: 'Reporta un abono recibido en campo (no suma al anticipo hasta que se confirme)' })
  report(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: CreatePaymentReportDto) {
    return this.payments.report(orderId, dto, this.actor(req));
  }

  @Get('orders/:orderId/payment-reports')
  forOrder(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.payments.forOrder(orderId, this.actor(req));
  }

  @Get('payment-reports')
  @ApiOperation({ summary: 'Abonos reportados (?status=PENDING|CONFIRMED|REJECTED|ALL). El vendedor ve solo los suyos' })
  list(@Req() req: Request, @Query() query: ListPaymentReportsQuery) {
    return this.payments.list(query, this.actor(req));
  }

  @Post('payment-reports/:id/review')
  @Roles() // sin roles propios: solo Administración (el vendedor no revisa)
  @ApiOperation({ summary: 'Confirma (suma al anticipo en la misma transacción) o rechaza con motivo' })
  review(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewPaymentReportDto) {
    return this.payments.review(id, dto, this.actor(req));
  }
}
