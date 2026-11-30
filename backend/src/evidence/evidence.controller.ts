import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { ROLES } from '../constants/roles';
import { EvidenceService } from './evidence.service';
import { CreateEvidenceDto } from './dto/evidence.dto';

@ApiTags('Evidence')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller()
export class EvidenceController {
  constructor(private readonly evidence: EvidenceService) {}

  private actor(req: Request) {
    return { id: req.idUser, role: req.roleUser as ROLES };
  }

  @Get('orders/:orderId/evidence')
  @AdminAccess() @Roles('SELLER', 'INSTALLER')
  list(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.evidence.list(orderId, this.actor(req));
  }

  @Post('orders/:orderId/evidence')
  @AdminAccess() @Roles('INSTALLER')
  @ApiOperation({ summary: 'Terminar: registra la evidencia ya subida y pasa la orden a Instalada' })
  finish(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: CreateEvidenceDto) {
    return this.evidence.finish(orderId, dto, this.actor(req));
  }

  @Get('installer/agenda')
  @Roles('INSTALLER')
  agenda(@Req() req: Request) {
    return this.evidence.agenda(this.actor(req));
  }

  @Get('installer/history')
  @Roles('INSTALLER')
  history(@Req() req: Request) {
    return this.evidence.history(this.actor(req));
  }
}
