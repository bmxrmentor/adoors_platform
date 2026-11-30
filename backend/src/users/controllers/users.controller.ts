import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { AdminAccess } from '../../auth/decorators/admin.decorator';
import { SESSION_COOKIE } from '../../constants/session';
import { ROLES } from '../../constants/roles';
import { CreateStaffDto, ListUsersQuery, UpdateMeDto, UpdateStaffDto } from '../dto/user.dto';
import { UsersService } from '../services/users.service';
import { toSessionUser } from '../serializers/user.serializer';

@ApiTags('Users')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Patch('me')
  @ApiOperation({ summary: 'Edita mi nombre y teléfono' })
  async updateMe(@Req() req: Request, @Body() dto: UpdateMeDto) {
    return toSessionUser(await this.users.updateMe(req.idUser, dto));
  }

  @Get()
  @AdminAccess()
  @ApiOperation({ summary: 'Personal: lista con filtros (ADMIN y DIRECTOR)' })
  list(@Query() query: ListUsersQuery) {
    return this.users.list(query);
  }

  @Post()
  @AdminAccess()
  @ApiOperation({ summary: 'Alta de personal con invitación por correo' })
  create(@Req() req: Request, @Body() dto: CreateStaffDto) {
    return this.users.createStaff(dto, { id: req.idUser, role: req.roleUser as ROLES });
  }

  @Post(':id/resend-invite')
  @AdminAccess()
  resendInvite(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.resendInvite(id);
  }

  @Patch(':id')
  @AdminAccess()
  @ApiOperation({ summary: 'Cambia nombre, teléfono, rol o estado (reglas de role-rules.ts)' })
  update(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStaffDto) {
    return this.users.updateStaff(id, dto, { id: req.idUser, role: req.roleUser as ROLES });
  }

  @Delete(':id')
  @AdminAccess()
  @ApiOperation({ summary: 'Elimina (soft delete): conserva su historial y órdenes' })
  remove(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.remove(id, { id: req.idUser, role: req.roleUser as ROLES });
  }

  @Post(':id/restore')
  @AdminAccess()
  @ApiOperation({ summary: 'Restaura a un usuario eliminado (queda desactivado)' })
  restore(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.restore(id, { id: req.idUser, role: req.roleUser as ROLES });
  }
}
