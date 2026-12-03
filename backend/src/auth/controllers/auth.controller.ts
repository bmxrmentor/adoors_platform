import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService, IssuedSession } from '../services/auth.service';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, ResetPasswordDto } from '../dto/auth.dto';
import { PublicAccess } from '../decorators/public.decorator';
import { AuthGuard } from '../guards/auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { clearSessionCookie, setSessionCookie } from '../utils/session-cookie';
import { SESSION_COOKIE } from '../../constants/session';

// Login, reset y "olvidé mi contraseña": límite por minuto por IP
const AUTH_THROTTLE = { default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 10), ttl: 60_000 } };

@ApiTags('Auth')
@UseGuards(AuthGuard, RolesGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  @PublicAccess()
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'Correo + contraseña. Pone la cookie de sesión (el body no trae el token)' })
  @ApiResponse({ status: 401, description: 'Correo o contraseña incorrectos' })
  @ApiResponse({ status: 423, description: 'Bloqueado por intentos fallidos' })
  async login(@Res({ passthrough: true }) res: Response, @Body() dto: LoginDto) {
    const { session, body } = await this.authService.login(dto);
    this.setCookie(res, session);
    return body;
  }

  @Post('forgot')
  @PublicAccess()
  @HttpCode(204)
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'Manda el correo para cambiar la contraseña (siempre 204)' })
  async forgot(@Body() dto: ForgotPasswordDto) {
    await this.authService.forgot(dto);
  }

  @Post('reset')
  @PublicAccess()
  @HttpCode(204)
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'Contraseña nueva con el token del correo (reset o invitación)' })
  @ApiResponse({ status: 400, description: 'El enlace ya no sirve' })
  async reset(@Res({ passthrough: true }) res: Response, @Body() dto: ResetPasswordDto) {
    await this.authService.reset(dto);
    clearSessionCookie(res, this.secure);
  }

  @Get('me')
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: 'Usuario de la sesión. Renueva la cookie si está por vencer' })
  async me(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, body } = await this.authService.me(req.idUser);
    const renewed = this.authService.maybeRenew(user, req.tokenExp);
    if (renewed) this.setCookie(res, renewed);
    return body;
  }

  @Post('change-password')
  @HttpCode(204)
  @Throttle(AUTH_THROTTLE)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: 'Cambia mi contraseña: pide la actual, cierra mis otras sesiones y mantiene esta' })
  @ApiResponse({ status: 400, description: 'La actual no coincide, la nueva es débil o es igual a la actual' })
  async changePassword(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() dto: ChangePasswordDto) {
    this.setCookie(res, await this.authService.changePassword(req.idUser, dto));
  }

  @Post('logout')
  @PublicAccess()
  @HttpCode(204)
  @ApiOperation({ summary: 'Borra la cookie de este dispositivo' })
  logout(@Res({ passthrough: true }) res: Response) {
    clearSessionCookie(res, this.secure);
  }

  @Post('logout-all')
  @HttpCode(204)
  @ApiCookieAuth(SESSION_COOKIE)
  @ApiOperation({ summary: 'Cierra mis sesiones en todos los dispositivos' })
  async logoutAll(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logoutAll(req.idUser);
    clearSessionCookie(res, this.secure);
  }

  private setCookie(res: Response, session: IssuedSession) {
    setSessionCookie(res, session.token, session.maxAgeMs, this.secure);
  }

  private get secure(): boolean {
    return String(this.config.get('COOKIE_SECURE')) !== 'false';
  }
}
