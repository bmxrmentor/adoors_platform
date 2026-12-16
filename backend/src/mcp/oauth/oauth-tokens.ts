import { createHash, createHmac, randomUUID, timingSafeEqual } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { GLOBAL_FINANCE_ROLES, ROLES } from '../../constants/roles';

/**
 * OAuth 2.1 sin estado para el conector MCP (spec `specs/conector-mcp.md`).
 * No hay tablas nuevas: cliente, código, access y refresh token son JWT firmados con una llave propia
 * derivada de JWT_SECRET (no se confunden con la cookie de sesión del panel). Revocar = quitar el correo de
 * MCP_ALLOWED_EMAILS, desactivar al usuario o "cerrar sesión en todos lados" (sube sessionVersion).
 */

export const ACCESS_TTL_S = 60 * 60; // 1 h
export const REFRESH_TTL_S = 30 * 24 * 60 * 60; // 30 días
export const CODE_TTL_S = 5 * 60; // 5 min

/** Solo los callbacks de Claude pueden registrarse como cliente (evita que otro sitio use el login para robar códigos). */
export const ALLOWED_REDIRECT_HOSTS = ['claude.ai', 'claude.com'];

type TokenType = 'client' | 'code' | 'access' | 'refresh';

export interface ClientClaims { typ: 'client'; ru: string[]; name: string | null }
export interface CodeClaims { typ: 'code'; sub: string; ver: number; cid: string; ru: string; cc: string }
export interface AccessClaims { typ: 'access'; sub: string; ver: number; email: string; aud: string }
export interface RefreshClaims { typ: 'refresh'; sub: string; ver: number; cid: string }

/** Llave separada de la de sesión: un token del conector nunca sirve como cookie del panel ni al revés. */
export const mcpKey = (jwtSecret: string) => createHmac('sha256', jwtSecret).update('adoors-mcp-oauth-v1').digest();

const sign = (key: Buffer, claims: object, ttl?: number) =>
  jwt.sign({ ...claims, jti: randomUUID() }, key, { algorithm: 'HS256', ...(ttl ? { expiresIn: ttl } : {}) });

const verify = <T extends { typ: TokenType }>(key: Buffer, token: string, typ: T['typ']): T | null => {
  try {
    const claims = jwt.verify(token, key, { algorithms: ['HS256'] }) as T;
    return claims?.typ === typ ? claims : null;
  } catch {
    return null;
  }
};

export const signClient = (key: Buffer, c: Omit<ClientClaims, 'typ'>) => sign(key, { typ: 'client', ...c });
export const verifyClient = (key: Buffer, t: string) => verify<ClientClaims>(key, t, 'client');
export const signCode = (key: Buffer, c: Omit<CodeClaims, 'typ'>) => sign(key, { typ: 'code', ...c }, CODE_TTL_S);
export const verifyCode = (key: Buffer, t: string) => verify<CodeClaims>(key, t, 'code');
export const signAccess = (key: Buffer, c: Omit<AccessClaims, 'typ'>) => sign(key, { typ: 'access', ...c }, ACCESS_TTL_S);
export const verifyAccess = (key: Buffer, t: string) => verify<AccessClaims>(key, t, 'access');
export const signRefresh = (key: Buffer, c: Omit<RefreshClaims, 'typ'>) => sign(key, { typ: 'refresh', ...c }, REFRESH_TTL_S);
export const verifyRefresh = (key: Buffer, t: string) => verify<RefreshClaims>(key, t, 'refresh');

/** Huella corta del client_id (el JWT es largo) para amarrar código y refresh token a su cliente. */
export const clientHash = (clientId: string) => createHash('sha256').update(clientId).digest('base64url').slice(0, 22);

/** PKCE S256: base64url(sha256(verifier)) === challenge, comparado en tiempo constante. */
export const pkceOk = (verifier: string | undefined, challenge: string): boolean => {
  if (!verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const a = Buffer.from(createHash('sha256').update(verifier).digest('base64url'));
  const b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
};

export const redirectAllowed = (uri: string): boolean => {
  try {
    const u = new URL(uri);
    return u.protocol === 'https:' && ALLOWED_REDIRECT_HOSTS.includes(u.hostname) && !u.username && !u.password && !u.hash;
  } catch {
    return false;
  }
};

/** "a@b.com, C@d.com" → ['a@b.com', 'c@d.com'] */
export const parseAllowlist = (raw: string | undefined): string[] =>
  (raw ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

export interface McpUserLike { email: string; role: ROLES | string; status: string; sessionVersion?: number | null }

/**
 * ¿Puede este usuario usar el conector? Correo en la lista, activo y con rol que ve finanzas globales
 * (Superadmin o Dirección: el conector muestra costos y utilidad). Con `ver`, además que no haya cerrado sesiones.
 */
export const mayUseConnector = (user: McpUserLike | null | undefined, allowlist: string[], ver?: number): boolean =>
  !!user &&
  user.status === 'ACTIVE' &&
  allowlist.includes(user.email.toLowerCase()) &&
  GLOBAL_FINANCE_ROLES.includes(user.role as ROLES) &&
  (ver === undefined || ver === (user.sessionVersion ?? 1));
