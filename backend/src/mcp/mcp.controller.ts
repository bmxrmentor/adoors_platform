import { All, Body, Controller, HttpCode, Logger, Post, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Request, Response } from 'express';
import { Repository } from 'typeorm';
import { SkipCsrf } from '../auth/decorators/skip-csrf.decorator';
import { ROLES } from '../constants/roles';
import { UserEntity } from '../users/entities/user.entity';
import { handleRpc } from './json-rpc';
import { mcpUrls } from './oauth/metadata';
import { mayUseConnector, mcpKey, parseAllowlist, verifyAccess } from './oauth/oauth-tokens';
import { ReadonlyDb } from './readonly';

/**
 * Endpoint MCP del conector de Claude: POST /api/mcp (Streamable HTTP sin estado, respuestas JSON).
 * Cada petición: token Bearer válido + usuario activo, en MCP_ALLOWED_EMAILS, Superadmin/Dirección y sin
 * sesiones cerradas. Cada consulta queda en los logs de Railway con el correo de quien la hizo.
 */
@ApiExcludeController()
@Controller('mcp')
export class McpController {
  private readonly logger = new Logger('MCP');
  private readonly key: Buffer;

  constructor(
    private readonly config: ConfigService,
    private readonly db: ReadonlyDb,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
  ) {
    this.key = mcpKey(this.config.get<string>('JWT_SECRET')!);
  }

  private unauthorized(res: Response, description: string) {
    const u = mcpUrls(this.config.get<string>('APP_URL')!);
    res.setHeader('WWW-Authenticate', `Bearer resource_metadata="${u.resourceMetadata}", error="invalid_token", error_description="${description}"`);
    return res.status(401).json({ error: 'invalid_token', error_description: description });
  }

  @Post()
  @SkipCsrf()
  @HttpCode(200)
  async rpc(@Req() req: Request, @Body() body: unknown, @Res() res: Response) {
    const auth = req.headers.authorization ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const claims = token ? verifyAccess(this.key, token) : null;
    const u = mcpUrls(this.config.get<string>('APP_URL')!);
    if (!claims || claims.aud !== u.resource) return this.unauthorized(res, 'Inicia sesión para usar el conector');

    const user = await this.users.findOne({ where: { id: claims.sub } });
    if (!mayUseConnector(user, parseAllowlist(this.config.get('MCP_ALLOWED_EMAILS')), claims.ver)) {
      this.logger.warn(`token rechazado para ${claims.email} (sin acceso o sesiones cerradas)`);
      return this.unauthorized(res, 'Tu acceso al conector fue retirado');
    }
    const actor = { id: user!.id, role: user!.role as ROLES, email: user!.email.toLowerCase() };
    const log = (tool: string, args: unknown, ms: number, outcome: string) =>
      this.logger.log(`${actor.email} → ${tool} ${JSON.stringify(args).slice(0, 300)} (${outcome}, ${ms} ms)`);

    const services = () => this.db.services();
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map((r) => handleRpc(r, actor, services, log)))).filter(Boolean);
      return out.length ? res.json(out) : res.status(202).end();
    }
    const out = await handleRpc(body as never, actor, services, log);
    return out ? res.json(out) : res.status(202).end();
  }

  /** Sin flujo SSE ni sesiones: GET/DELETE no se usan en modo sin estado. */
  @All()
  @SkipCsrf()
  other(@Res() res: Response) {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido' });
  }
}
