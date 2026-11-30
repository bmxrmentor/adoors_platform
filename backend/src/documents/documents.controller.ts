import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAccess } from '../auth/decorators/admin.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { SESSION_COOKIE } from '../constants/session';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto, CreateQuoteDto, ListDocumentsQuery, ShareQuoteDto } from './dto/document.dto';

@ApiTags('Documents')
@ApiCookieAuth(SESSION_COOKIE)
@UseGuards(AuthGuard, RolesGuard)
@Controller()
export class DocumentsController {
  constructor(private readonly docs: DocumentsService, private readonly config: ConfigService) {}

  @Get('documents')
  @ApiOperation({ summary: 'Documentos del equipo (cualquier rol autenticado)' })
  list(@Query() query: ListDocumentsQuery) {
    return this.docs.list(query);
  }

  @Post('documents')
  @AdminAccess() @Roles()
  create(@Req() req: Request, @Body() dto: CreateDocumentDto) {
    return this.docs.create(dto, req.idUser);
  }

  @Delete('documents/:id')
  @AdminAccess() @Roles() @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.docs.remove(id);
  }

  @Get('clients/:clientId/quotes')
  @AdminAccess() @Roles()
  listQuotes(@Param('clientId', ParseUUIDPipe) clientId: string) {
    return this.docs.listQuotes(clientId);
  }

  @Post('clients/:clientId/quotes')
  @AdminAccess() @Roles()
  createQuote(@Param('clientId', ParseUUIDPipe) clientId: string, @Body() dto: CreateQuoteDto) {
    return this.docs.createQuote(clientId, dto);
  }

  @Delete('quotes/:id')
  @AdminAccess() @Roles() @HttpCode(204)
  removeQuote(@Param('id', ParseUUIDPipe) id: string) {
    return this.docs.removeQuote(id);
  }

  @Post('quotes/:id/share')
  @AdminAccess() @Roles()
  @ApiOperation({ summary: 'Genera o renueva el enlace para el cliente (30 días por defecto)' })
  share(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ShareQuoteDto) {
    return this.docs.shareQuote(id, this.config.get('APP_URL'), dto.days);
  }
}

/** Sin sesión: el token del enlace es la autorización. */
@ApiTags('Public')
@Controller('public')
export class PublicQuotesController {
  constructor(private readonly docs: DocumentsService) {}

  @Get('quotes/:token')
  @ApiOperation({ summary: 'Abre la cotización con un enlace vigente (redirige a una URL firmada de 5 min)' })
  async open(@Param('token') token: string, @Res() res: Response) {
    const url = await this.docs.openSharedQuote(token);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.redirect(302, url);
  }
}
