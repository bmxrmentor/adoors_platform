import { Request } from 'express';

/** IP y user-agent para los consentimientos (con TRUST_PROXY, req.ip ya es la IP real). */
export const requestMeta = (req: Request) => ({
  ip: req.ip ?? '',
  userAgent: String(req.headers['user-agent'] ?? ''),
});
