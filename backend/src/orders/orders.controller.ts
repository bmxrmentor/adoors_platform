import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { ROLES } from '../constants/roles';
import { OrdersService } from './orders.service';
import { ChangeStageDto, SendQuoteDto, ContactDto, CreateOrderDto, ListOrdersQuery, UpdateOrderDto } from './dto/order.dto';

/**
 * Los cuatro roles entran; cada servicio acota lo que ve (vendedor: lo suyo; instalador: lo asignado;
 * recurso ajeno → 404) y por rol cambia la vista de la orden. Ninguna incluye costos ni utilidad.
 */
@ApiTags('Orders')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  private actor(req: Request) {
    return { id: req.idUser, role: req.roleUser as ROLES };
  }

  @Get()
  @ApiOperation({ summary: 'Lista con filtros y búsqueda' })
  list(@Req() req: Request, @Query() query: ListOrdersQuery) {
    return this.orders.list(query, this.actor(req));
  }

  @Get('board')
  @ApiOperation({ summary: 'Órdenes visibles para el Kanban (con ?sellerId=<yo> es Mi Tablero Comercial)' })
  board(@Req() req: Request, @Query() query: ListOrdersQuery) {
    return this.orders.board(query, this.actor(req));
  }

  @Get('pending-count')
  @Roles('SELLER', 'ADMIN')
  @ApiOperation({ summary: 'Globos del menú: prospectos por atender en el Pipeline General (Administración) y en el personal' })
  pendingCount(@Req() req: Request) {
    return this.orders.pendingCounts(this.actor(req));
  }

  @Get('stalled')
  @AdminAccess()
  @ApiOperation({ summary: 'Órdenes detenidas por encima del límite de su etapa' })
  stalled() {
    return this.orders.stalled();
  }

  @Post()
  @Roles('SELLER', 'ADMIN')
  @ApiOperation({ summary: 'Nuevo prospecto (cliente existente o nuevo + orden)' })
  create(@Req() req: Request, @Body() dto: CreateOrderDto) {
    return this.orders.create(dto, this.actor(req));
  }

  @Get(':id')
  get(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(id, this.actor(req));
  }

  @Get(':id/history')
  @AdminAccess()
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.history(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edita campos; los que tu rol no puede cambiar responden 403 con el nombre del campo' })
  update(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOrderDto) {
    return this.orders.update(id, dto, this.actor(req));
  }

  @Delete(':id')
  @AdminAccess()
  @ApiOperation({ summary: 'Elimina la orden y lo suyo (cascada). Solo Administración/Dirección; queda en el historial' })
  remove(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.remove(id, this.actor(req));
  }

  @Post(':id/quote')
  @AdminAccess()
  @ApiOperation({ summary: 'Cotizar: PDF + monto + fecha de envío; la orden pasa a Cotización enviada (Administración)' })
  sendQuote(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendQuoteDto) {
    return this.orders.sendQuote(id, dto, this.actor(req));
  }

  @Post(':id/stage')
  @ApiOperation({ summary: 'Mueve de etapa (matriz por rol, candado de Pagada, rechazo con motivo)' })
  stage(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ChangeStageDto) {
    return this.orders.changeStage(id, dto, this.actor(req));
  }

  @Get(':id/contacts')
  @Roles('SELLER', 'ADMIN')
  @ApiOperation({ summary: 'Contactos registrados de la orden (Seguimiento comercial)' })
  contacts(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.contacts(id, this.actor(req));
  }

  @Post(':id/contacts')
  @Roles('SELLER', 'ADMIN')
  @ApiOperation({ summary: '"Registré contacto": medio y nota; la fecha y el último contacto los fija el servidor' })
  addContact(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContactDto) {
    return this.orders.addContact(id, dto, this.actor(req));
  }
}
