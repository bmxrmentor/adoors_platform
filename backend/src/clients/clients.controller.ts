import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { ROLES } from '../constants/roles';
import { ClientsService } from './clients.service';
import { CreateClientDto, ListClientsQuery, UpdateClientDto } from './dto/client.dto';

@ApiTags('Clients')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@AdminAccess()
@Roles('SELLER')
@Controller('clients')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  private actor(req: Request) {
    return { id: req.idUser, role: req.roleUser as ROLES };
  }

  @Get()
  @ApiOperation({ summary: 'Clientes (el vendedor solo ve los suyos)' })
  list(@Req() req: Request, @Query() query: ListClientsQuery) {
    return this.clients.list(query, this.actor(req));
  }

  @Post()
  create(@Req() req: Request, @Body() dto: CreateClientDto) {
    return this.clients.create(dto, this.actor(req));
  }

  @Get(':id')
  get(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.clients.get(id, this.actor(req));
  }

  @Patch(':id')
  update(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateClientDto) {
    return this.clients.update(id, dto, this.actor(req));
  }
}
