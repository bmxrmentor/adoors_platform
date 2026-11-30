import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { ROLES } from '../constants/roles';
import { SurveysService } from './surveys.service';
import { UpsertSurveyDto } from './dto/survey.dto';

@ApiTags('Surveys')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller('orders/:orderId/survey')
export class SurveysController {
  constructor(private readonly surveys: SurveysService) {}

  private actor(req: Request) {
    return { id: req.idUser, role: req.roleUser as ROLES };
  }

  @Get()
  @AdminAccess() @Roles('SELLER', 'INSTALLER')
  @ApiOperation({ summary: 'Levantamiento de la orden (vendedor: la suya; instalador: la asignada)' })
  get(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.surveys.get(orderId, this.actor(req));
  }

  @Put()
  @AdminAccess() @Roles('SELLER')
  @ApiOperation({ summary: 'Crea o edita el levantamiento. El primero en una orden nueva la pasa a Esperando cotización' })
  put(@Req() req: Request, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: UpsertSurveyDto) {
    return this.surveys.upsert(orderId, dto, this.actor(req));
  }
}
