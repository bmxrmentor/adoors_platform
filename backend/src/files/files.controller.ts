import { Body, Controller, Get, HttpCode, Param, Put, Query, Req, Res, SetMetadata, UseGuards, BadRequestException, Inject, NotFoundException, Post, PayloadTooLargeException } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard';
import { SESSION_COOKIE } from '../constants/session';
import { SKIP_CSRF_KEY } from '../constants/key-decorators';
import { ROLES } from '../constants/roles';
import { FILE_STORAGE, FileStorage, mimeFromKey } from './file-storage';
import { LocalStorage } from './local.storage';
import { FilesService } from './files.service';
import { FileUrlQuery, SignUploadDto } from './dto/files.dto';

@ApiTags('Files')
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  private actor(req: Request) {
    return { id: req.idUser, role: req.roleUser as ROLES };
  }

  @Post('sign')
  @ApiCookieAuth(SESSION_COOKIE)
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Presigned POST para subir directo al almacenamiento (el archivo no pasa por Nest)' })
  sign(@Req() req: Request, @Body() dto: SignUploadDto) {
    return this.files.sign(dto, this.actor(req));
  }

  @Get('url')
  @ApiCookieAuth(SESSION_COOKIE)
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'URL de lectura de 5 minutos (?key=…)' })
  url(@Req() req: Request, @Query() q: FileUrlQuery) {
    return this.files.readUrl(q.key, this.actor(req));
  }
}

/**
 * Solo para `FILE_DRIVER=local` (desarrollo y e2e): hace lo que S3 hace con una URL firmada.
 * La firma HMAC y su vencimiento son la autorización; con S3 estas rutas responden 404.
 */
@ApiTags('Files')
@Controller('files/local')
export class LocalFilesController {
  constructor(@Inject(FILE_STORAGE) private readonly storage: FileStorage) {}

  private local() {
    if (!(this.storage instanceof LocalStorage)) throw new NotFoundException();
    return this.storage;
  }

  @Put(':key')
  @HttpCode(204)
  @SetMetadata(SKIP_CSRF_KEY, true)
  async upload(@Param('key') key: string, @Query() q: Record<string, string>, @Req() req: Request) {
    const store = this.local();
    const ok = store.verifyUpload(key, q);
    if (!ok) throw new BadRequestException('Firma de subida inválida o vencida');
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > ok.maxBytes) throw new PayloadTooLargeException('El archivo es demasiado grande');
      chunks.push(chunk as Buffer);
    }
    await store.put({ key, body: Buffer.concat(chunks), mime: q.mime });
  }

  @Get(':key')
  async read(@Param('key') key: string, @Query() q: Record<string, string>, @Res() res: Response) {
    const store = this.local();
    if (!store.verifyRead(key, q)) throw new NotFoundException();
    if (!(await store.head(key))) throw new NotFoundException();
    res.setHeader('Content-Type', mimeFromKey(key));
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(await store.read(key));
  }
}
