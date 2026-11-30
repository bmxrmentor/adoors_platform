import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { ROLES } from '../constants/roles';
import { MaintenanceService } from './maintenance.service';
import { ContactDto, FollowUpQuery, SinceDto } from './dto/follow-up.dto';

/** Seguimiento de mantenimiento a los 5–6 meses. Instalador: 401. Ninguna respuesta trae montos ni costos. */
@ApiTags('Maintenance')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller('maintenance/follow-up')
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  private actor(req: Request) {
    return { id: req.idUser, role: req.roleUser as ROLES };
  }

  @Get()
  @AdminAccess()
  @Roles('SELLER')
  @ApiOperation({ summary: 'Pendientes e historial (el vendedor solo ve clientes de sus órdenes)' })
  list(@Req() req: Request, @Query() query: FollowUpQuery) {
    return this.maintenance.list(query, this.actor(req));
  }

  @Get('since')
  @AdminAccess()
  @Roles('SELLER')
  since() {
    return this.maintenance.getSince();
  }

  @Put('since')
  @Roles('DIRECTOR')
  @ApiOperation({ summary: 'Fecha desde la que cuenta el seguimiento (Dirección y Superadmin)' })
  setSince(@Body() dto: SinceDto) {
    return this.maintenance.setSince(dto.since);
  }

  @Post(':orderId/contact')
  @AdminAccess()
  @Roles('SELLER')
  @ApiOperation({ summary: 'Marca "contactado" (idempotente; guarda quién y cuándo)' })
  contact(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: ContactDto) {
    return this.maintenance.contact(orderId, dto, this.actor(req));
  }

  @Delete(':orderId/contact')
  @AdminAccess()
  @ApiOperation({ summary: 'Deshace la marca de contacto (solo Administración)' })
  undo(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.maintenance.undo(orderId, this.actor(req));
  }
}
