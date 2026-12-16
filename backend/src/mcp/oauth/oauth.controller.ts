import { Body, Controller, Get, HttpCode, Logger, Post, Query, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { InjectRepository } from '@nestjs/typeorm';
import { Response } from 'express';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { AuthService } from '../../auth/services/auth.service';
import { SkipCsrf } from '../../auth/decorators/skip-csrf.decorator';
import { UserEntity } from '../../users/entities/user.entity';
import { errorPage, loginPage, AuthorizeParams } from './login-page';
import { mcpUrls } from './metadata';
import {
  ACCESS_TTL_S, clientHash, mayUseConnector, mcpKey, parseAllowlist, pkceOk, redirectAllowed,
  signAccess, signClient, signCode, signRefresh, verifyClient, verifyCode, verifyRefresh,
} from './oauth-tokens';

const AUTH_THROTTLE = { default: { ttl: 60_000, limit: Number(process.env.AUTH_THROTTLE_LIMIT ?? 10) } };
const NOT_ALLOWED = 'Este usuario no tiene acceso al conector de Claude. Pídeselo a Sebas.';

type Form = Record<string, string | undefined>;

/**
 * Servidor de autorización OAuth 2.1 (sin estado) del conector MCP. Solo entran los correos de
 * MCP_ALLOWED_EMAILS con rol Superadmin o Dirección, con su correo y contraseña del panel
 * (mismo bloqueo por intentos fallidos que el login normal).
 */
@ApiExcludeController()
@Controller('oauth')
export class OAuthController {
  private readonly logger = new Logger('MCP-OAuth');
  private readonly key: Buffer;

  constructor(
    private readonly config: ConfigService,
    private readonly auth: AuthService,
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
  ) {
    this.key = mcpKey(this.config.get<string>('JWT_SECRET')!);
  }

  private get allowlist() {
    return parseAllowlist(this.config.get<string>('MCP_ALLOWED_EMAILS'));
  }

  private get resource() {
    return mcpUrls(this.config.get<string>('APP_URL')!).resource;
  }

  /** Registro dinámico de cliente (RFC 7591): el client_id es un JWT con sus redirect_uri, sin guardar nada. */
  @Post('register')
  @SkipCsrf()
  @HttpCode(201)
  @Throttle(AUTH_THROTTLE)
  register(@Body() body: { redirect_uris?: unknown; client_name?: unknown }, @Res() res: Response) {
    const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === 'string') : [];
    if (!uris.length || !uris.every(redirectAllowed)) {
      return res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'Solo se aceptan los callbacks de Claude (https://claude.ai o https://claude.com).' });
    }
    const name = typeof body.client_name === 'string' ? body.client_name.slice(0, 80) : null;
    const clientId = signClient(this.key, { ru: uris, name });
    return res.json({
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: name ?? undefined,
      redirect_uris: uris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    });
  }

  /** Valida cliente y redirect antes de mostrar nada; si algo no cuadra NO se redirige (página de error). */
  private checkRequest(p: Partial<AuthorizeParams> & { response_type?: string }): { ok: true; name: string | null } | { ok: false; msg: string } {
    const client = p.client_id ? verifyClient(this.key, p.client_id) : null;
    if (!client) return { ok: false, msg: 'Cliente desconocido. Vuelve a agregar el conector en Claude.' };
    if (!p.redirect_uri || !client.ru.includes(p.redirect_uri) || !redirectAllowed(p.redirect_uri)) return { ok: false, msg: 'La dirección de regreso no es válida.' };
    if (p.response_type !== undefined && p.response_type !== 'code') return { ok: false, msg: 'Solo se admite response_type=code.' };
    if (!p.code_challenge || p.code_challenge_method !== 'S256') return { ok: false, msg: 'Falta PKCE (S256).' };
    return { ok: true, name: client.name };
  }

  /** CSP propia para la página de login: solo su estilo (nonce) y el formulario hacia sí misma y de regreso a Claude. */
  private html(res: Response, status: number, render: (nonce: string) => string) {
    const nonce = randomBytes(16).toString('base64');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self' https://claude.ai https://claude.com; frame-ancestors 'none'; base-uri 'none'`,
    );
    res.setHeader('Cache-Control', 'no-store');
    return res.status(status).type('html').send(render(nonce));
  }

  @Get('authorize')
  authorizeForm(@Query() q: AuthorizeParams & { response_type?: string }, @Res() res: Response) {
    const check = this.checkRequest(q);
    if (!check.ok) return this.html(res, 400, (n) => errorPage(check.msg, n));
    return this.html(res, 200, (n) => loginPage(q, check.name, n));
  }

  @Post('authorize')
  @SkipCsrf()
  @Throttle(AUTH_THROTTLE)
  async authorize(@Body() f: Form, @Res() res: Response) {
    const p: AuthorizeParams = {
      client_id: f.client_id ?? '', redirect_uri: f.redirect_uri ?? '', state: f.state, code_challenge: f.code_challenge ?? '',
      code_challenge_method: f.code_challenge_method ?? '', scope: f.scope, resource: f.resource,
    };
    const check = this.checkRequest(p);
    if (!check.ok) return this.html(res, 400, (n) => errorPage(check.msg, n));
    const email = (f.email ?? '').trim().toLowerCase();

    let userId: string;
    try {
      // Mismo login del panel: contraseña con bcrypt y bloqueo progresivo por intentos fallidos
      const { body } = await this.auth.login({ email, password: f.password ?? '' } as never);
      userId = body.user.id;
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : 'Correo o contraseña incorrectos.';
      this.logger.warn(`login rechazado para ${email || '(sin correo)'}`);
      return this.html(res, 401, (n) => loginPage(p, check.name, n, msg, email));
    }
    const user = await this.users.findOne({ where: { id: userId } });
    if (!mayUseConnector(user, this.allowlist)) {
      this.logger.warn(`acceso al conector negado para ${email}`);
      return this.html(res, 403, (n) => loginPage(p, check.name, n, NOT_ALLOWED, email));
    }
    const code = signCode(this.key, { sub: user!.id, ver: user!.sessionVersion ?? 1, cid: clientHash(p.client_id), ru: p.redirect_uri, cc: p.code_challenge });
    this.logger.log(`autorizado ${user!.email}`);
    const target = new URL(p.redirect_uri);
    target.searchParams.set('code', code);
    if (p.state) target.searchParams.set('state', p.state);
    return res.redirect(302, target.toString());
  }

  private async issue(user: UserEntity, clientId: string) {
    const ver = user.sessionVersion ?? 1;
    return {
      access_token: signAccess(this.key, { sub: user.id, ver, email: user.email.toLowerCase(), aud: this.resource }),
      token_type: 'Bearer',
      expires_in: ACCESS_TTL_S,
      refresh_token: signRefresh(this.key, { sub: user.id, ver, cid: clientHash(clientId) }),
      scope: 'adoors:read',
    };
  }

  @Post('token')
  @SkipCsrf()
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  async token(@Body() f: Form, @Res() res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    const fail = (error: string, description: string, status = 400) => res.status(status).json({ error, error_description: description });
    const clientId = f.client_id ?? '';
    if (!verifyClient(this.key, clientId)) return fail('invalid_client', 'Cliente desconocido', 401);

    if (f.grant_type === 'authorization_code') {
      const code = f.code ? verifyCode(this.key, f.code) : null;
      if (!code || code.cid !== clientHash(clientId) || code.ru !== f.redirect_uri) return fail('invalid_grant', 'Código inválido o vencido');
      if (!pkceOk(f.code_verifier, code.cc)) return fail('invalid_grant', 'PKCE no coincide');
      const user = await this.users.findOne({ where: { id: code.sub } });
      if (!mayUseConnector(user, this.allowlist, code.ver)) return fail('invalid_grant', 'Sin acceso al conector');
      return res.json(await this.issue(user!, clientId));
    }

    if (f.grant_type === 'refresh_token') {
      const rt = f.refresh_token ? verifyRefresh(this.key, f.refresh_token) : null;
      if (!rt || rt.cid !== clientHash(clientId)) return fail('invalid_grant', 'Refresh token inválido o vencido');
      const user = await this.users.findOne({ where: { id: rt.sub } });
      if (!mayUseConnector(user, this.allowlist, rt.ver)) return fail('invalid_grant', 'Sin acceso al conector');
      return res.json(await this.issue(user!, clientId));
    }

    return fail('unsupported_grant_type', 'Solo authorization_code y refresh_token');
  }
}
