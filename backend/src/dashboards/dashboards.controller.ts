import { Body, Controller, Get, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { DashboardsService } from './dashboards.service';
import { OverviewQuery, UpdateGoalDto, WeeklyQuery } from './dto/dashboard.dto';

/**
 * Todas las cifras las calcula el servidor (en la plataforma anterior el navegador descargaba todas las órdenes y
 * sumaba). Ninguna respuesta incluye costos ni utilidad: eso es de `finanzas-y-costos.md`.
 */
@ApiTags('Dashboard')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  @Get('overview')
  @AdminAccess()
  @ApiOperation({ summary: 'Resumen gerencial: hoy, mes y periodo; cotizado/vendido/cobrado; balance (Administración)' })
  overview(@Query() query: OverviewQuery) {
    return this.dashboards.overview(query.from, query.to);
  }

  @Get('weekly')
  @AdminAccess()
  @ApiOperation({ summary: 'Reporte Semanal de ventas por vendedor (Administración y Dirección; el vendedor recibe 401)' })
  weekly(@Query() query: WeeklyQuery) {
    return this.dashboards.weekly(query.week, query.sellerId);
  }

  @Get('seller')
  @AdminAccess()
  @Roles('SELLER')
  @ApiOperation({ summary: 'Mi panel de ventas personal (solo mis órdenes): vendedor, y quien opera y también vende' })
  seller(@Req() req: Request) {
    return this.dashboards.sellerPanel(req.idUser);
  }

  @Get('goal')
  @AdminAccess()
  @Roles('SELLER')
  goal() {
    return this.dashboards.getGoal();
  }

  @Put('goal')
  @Roles('DIRECTOR')
  @ApiOperation({ summary: 'Cambia la meta mensual de ventas (Dirección)' })
  setGoal(@Body() dto: UpdateGoalDto) {
    return this.dashboards.setGoal(dto.monthlySalesGoal);
  }

  @Get('sellers')
  @Roles('DIRECTOR')
  @ApiOperation({ summary: 'Panel de Vendedores (Dirección; ADMIN recibe 401)' })
  sellers() {
    return this.dashboards.sellers();
  }

  @Get('installers')
  @Roles('DIRECTOR')
  @ApiOperation({ summary: 'Rendimiento técnico (Dirección; ADMIN recibe 401)' })
  installers() {
    return this.dashboards.installers();
  }
}
