const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export interface AuthorizeParams {
  client_id: string;
  redirect_uri: string;
  state?: string;
  code_challenge: string;
  code_challenge_method: string;
  scope?: string;
  resource?: string;
}

/**
 * Pantalla "Conectar Claude con Adoors": correo y contraseña del panel. HTML autocontenido con estilos
 * en línea (la ruta manda su propia CSP con un nonce). Colores del Manual de identidad de Adoors.
 */
export const loginPage = (p: AuthorizeParams, clientName: string | null, nonce: string, error?: string, email = '') => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conectar Claude · Adoors</title>
<style nonce="${nonce}">
  *{box-sizing:border-box} body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0A1A5C;font-family:Arial,Helvetica,sans-serif;color:#0A1A5C;padding:16px}
  main{width:100%;max-width:400px;background:#fff;border-radius:14px;padding:28px}
  .brand{font-size:13px;letter-spacing:.08em;font-weight:700;color:#2D438F}
  h1{font-size:22px;margin:12px 0 6px} p{margin:0 0 18px;color:#5A6482;line-height:1.45;font-size:15px}
  label{display:block;font-size:14px;font-weight:700;margin:14px 0 6px} input{width:100%;font-size:16px;padding:12px;border:1px solid #C9CEDD;border-radius:10px}
  button{margin-top:20px;width:100%;font-size:16px;font-weight:700;padding:14px;border:0;border-radius:10px;background:#2D438F;color:#fff;cursor:pointer}
  .err{background:#FDECEC;color:#9B1C1C;border-radius:8px;padding:10px 12px;font-size:14px;margin-bottom:6px}
  .fine{font-size:13px;margin-top:16px}
</style></head>
<body><main>
  <div class="brand">ADOORS</div>
  <h1>Conectar Claude</h1>
  <p>${esc(clientName ?? 'Claude')} pide acceso de <strong>solo lectura</strong> a la información de Adoors. Entra con tu correo y contraseña del panel.</p>
  ${error ? `<div class="err" role="alert">${esc(error)}</div>` : ''}
  <form method="post" action="/api/oauth/authorize" autocomplete="on">
    ${(['client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'scope', 'resource'] as const)
      .map((k) => (p[k] !== undefined ? `<input type="hidden" name="${k}" value="${esc(p[k])}">` : ''))
      .join('\n    ')}
    <label for="email">Correo</label>
    <input id="email" name="email" type="email" required autocomplete="username" value="${esc(email)}">
    <label for="password">Contraseña</label>
    <input id="password" name="password" type="password" required autocomplete="current-password">
    <button type="submit">Permitir acceso de solo lectura</button>
  </form>
  <p class="fine">Claude podrá consultar ventas, órdenes, cobranza y utilidad. No podrá crear, editar ni borrar nada.</p>
</main></body></html>`;

/** Página de error simple (cliente o redirect inválido: nunca se redirige a un sitio no verificado). */
export const errorPage = (message: string, nonce: string) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Adoors</title>
<style nonce="${nonce}">body{font-family:Arial,sans-serif;background:#0A1A5C;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px}main{max-width:420px}</style>
</head><body><main><h1>No se pudo conectar</h1><p>${esc(message)}</p></main></body></html>`;
