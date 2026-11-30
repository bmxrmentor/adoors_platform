import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { ROLES } from '../constants/roles';
import { CollectionsService } from './collections.service';
import { CollectionsQuery, CommissionsQuery } from './dto/collections.dto';

@ApiTags('Collections')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller()
export class CollectionsController {
  constructor(private readonly collections: CollectionsService) {}

  @Get('collections')
  @AdminAccess()
  @ApiOperation({ summary: 'Cobranza: órdenes por cobrar con saldo y totales (Administración)' })
  list(@Query() query: CollectionsQuery) {
    return this.collections.collections(query);
  }

  @Get('commissions')
  @AdminAccess()
  @Roles('SELLER')
  @ApiOperation({ summary: 'Comisiones: Administración ve las de todos; el vendedor, solo las suyas' })
  commissions(@Req() req: Request, @Query() query: CommissionsQuery) {
    return this.collections.commissions(query, { id: req.idUser, role: req.roleUser as ROLES });
  }
}
