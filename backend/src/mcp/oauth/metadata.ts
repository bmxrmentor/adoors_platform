import { Express, Request, Response } from 'express';

/**
 * Descubrimiento OAuth para el conector (RFC 9728 y RFC 8414). Claude lo pide en la raíz del dominio
 * (`/.well-known/...`), fuera del prefijo `/api`, así que se monta directo en Express antes de la SPA.
 */
export const mcpUrls = (appUrl: string) => {
  const base = appUrl.replace(/\/+$/, '');
  return {
    base,
    resource: `${base}/api/mcp`,
    resourceMetadata: `${base}/.well-known/oauth-protected-resource`,
    authorize: `${base}/api/oauth/authorize`,
    token: `${base}/api/oauth/token`,
    register: `${base}/api/oauth/register`,
  };
};

export const protectedResourceMetadata = (appUrl: string) => {
  const u = mcpUrls(appUrl);
  return {
    resource: u.resource,
    authorization_servers: [u.base],
    bearer_methods_supported: ['header'],
    scopes_supported: ['adoors:read'],
    resource_name: 'Adoors (solo lectura)',
  };
};

export const authorizationServerMetadata = (appUrl: string) => {
  const u = mcpUrls(appUrl);
  return {
    issuer: u.base,
    authorization_endpoint: u.authorize,
    token_endpoint: u.token,
    registration_endpoint: u.register,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['adoors:read'],
  };
};

/** Rutas exactas (y su variante con la ruta del recurso, que algunos clientes piden). */
export const mountWellKnown = (app: Express | { get: Express['get'] }, appUrl: string) => {
  const json = (body: object) => (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(body);
  };
  const prm = json(protectedResourceMetadata(appUrl));
  const asm = json(authorizationServerMetadata(appUrl));
  app.get('/.well-known/oauth-protected-resource', prm);
  app.get('/.well-known/oauth-protected-resource/api/mcp', prm);
  app.get('/.well-known/oauth-authorization-server', asm);
  app.get('/.well-known/openid-configuration', asm);
};
