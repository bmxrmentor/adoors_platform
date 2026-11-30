import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { OverviewQuery } from '../dashboards/dto/dashboard.dto';
import { FinanceService } from './finance.service';
import { UpsertCostsDto } from './dto/finance.dto';

/** Costos y utilidad: nunca viajan a vendedor ni instalador (401). La utilidad global es solo de Dirección. */
@ApiTags('Finance')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller()
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('orders/:orderId/costs')
  @AdminAccess()
  @ApiOperation({ summary: 'Estructura de costos de la orden con utilidad y margen calculados en el servidor' })
  get(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.finance.getCosts(orderId);
  }

  @Put('orders/:orderId/costs')
  @AdminAccess()
  @ApiOperation({ summary: 'Crea o reemplaza los costos (materiales, mano de obra, comisión)' })
  put(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: UpsertCostsDto) {
    return this.finance.putCosts(orderId, dto, { id: req.idUser });
  }

  @Get('finance/director')
  @Roles('DIRECTOR')
  @ApiOperation({ summary: 'Dashboard financiero global: utilidad del periodo, del mes, serie diaria y ventas sin costos' })
  director(@Query() q: OverviewQuery) {
    return this.finance.director(q.from, q.to);
  }
}
