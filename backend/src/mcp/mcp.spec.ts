import { createHash } from 'crypto';
import { ROLES } from '../constants/roles';
import { handleRpc } from './json-rpc';
import { authorizationServerMetadata, protectedResourceMetadata } from './oauth/metadata';
import {
  clientHash, mayUseConnector, mcpKey, parseAllowlist, pkceOk, redirectAllowed,
  signAccess, signClient, signCode, signRefresh, verifyAccess, verifyClient, verifyCode, verifyRefresh,
} from './oauth/oauth-tokens';
import { forDetail, forList } from './redact';
import { TOOLS, toolList } from './tools';

const KEY = mcpKey('x'.repeat(40));
const ALLOW = parseAllowlist(' srab17.6@gmail.com , JorgeAAcostaF@gmail.com ,');
const jorge = { email: 'jorgeaacostaf@gmail.com', role: ROLES.DIRECTOR, status: 'ACTIVE', sessionVersion: 3 };

describe('conector MCP · OAuth', () => {
  it('lista de correos: minúsculas, sin espacios ni vacíos', () => {
    expect(ALLOW).toEqual(['srab17.6@gmail.com', 'jorgeaacostaf@gmail.com']);
  });

  it('solo entran correos autorizados, activos, Superadmin/Dirección y con su sessionVersion vigente', () => {
    expect(mayUseConnector(jorge, ALLOW)).toBe(true);
    expect(mayUseConnector(jorge, ALLOW, 3)).toBe(true);
    expect(mayUseConnector(jorge, ALLOW, 2)).toBe(false); // cerró sesiones en todos lados
    expect(mayUseConnector({ ...jorge, status: 'DISABLED' }, ALLOW)).toBe(false);
    expect(mayUseConnector({ ...jorge, role: ROLES.ADMIN }, ALLOW)).toBe(false);
    expect(mayUseConnector({ ...jorge, role: ROLES.SELLER }, ALLOW)).toBe(false);
    expect(mayUseConnector({ ...jorge, email: 'otro@gmail.com' }, ALLOW)).toBe(false);
    expect(mayUseConnector(jorge, [])).toBe(false); // sin lista, nadie
    expect(mayUseConnector(null, ALLOW)).toBe(false);
  });

  it('solo acepta callbacks https de Claude', () => {
    expect(redirectAllowed('https://claude.ai/api/mcp/auth_callback')).toBe(true);
    expect(redirectAllowed('https://claude.com/api/mcp/auth_callback')).toBe(true);
    expect(redirectAllowed('http://claude.ai/cb')).toBe(false);
    expect(redirectAllowed('https://claude.ai.evil.com/cb')).toBe(false);
    expect(redirectAllowed('https://evil.com/cb')).toBe(false);
    expect(redirectAllowed('no es url')).toBe(false);
  });

  it('PKCE S256', () => {
    const verifier = 'a'.repeat(50);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    expect(pkceOk(verifier, challenge)).toBe(true);
    expect(pkceOk('b'.repeat(50), challenge)).toBe(false);
    expect(pkceOk(undefined, challenge)).toBe(false);
    expect(pkceOk('corto', challenge)).toBe(false);
  });

  it('cada token solo sirve para lo suyo y con su llave', () => {
    const client = signClient(KEY, { ru: ['https://claude.ai/cb'], name: 'Claude' });
    const code = signCode(KEY, { sub: 'u1', ver: 1, cid: clientHash(client), ru: 'https://claude.ai/cb', cc: 'x' });
    const access = signAccess(KEY, { sub: 'u1', ver: 1, email: 'a@b.c', aud: 'https://adoors.com.mx/api/mcp' });
    const refresh = signRefresh(KEY, { sub: 'u1', ver: 1, cid: clientHash(client) });
    expect(verifyClient(KEY, client)?.ru).toEqual(['https://claude.ai/cb']);
    expect(verifyCode(KEY, code)?.sub).toBe('u1');
    expect(verifyAccess(KEY, access)?.email).toBe('a@b.c');
    expect(verifyRefresh(KEY, refresh)?.sub).toBe('u1');
    // tipos cruzados no valen
    expect(verifyAccess(KEY, refresh)).toBeNull();
    expect(verifyAccess(KEY, code)).toBeNull();
    expect(verifyRefresh(KEY, access)).toBeNull();
    expect(verifyClient(KEY, access)).toBeNull();
    // otra llave (p. ej. la de la sesión del panel) no vale
    expect(verifyAccess(mcpKey('y'.repeat(40)), access)).toBeNull();
    expect(verifyAccess(KEY, 'basura')).toBeNull();
  });

  it('metadatos de descubrimiento apuntan al dominio', () => {
    expect(protectedResourceMetadata('https://adoors.com.mx/')).toMatchObject({ resource: 'https://adoors.com.mx/api/mcp', authorization_servers: ['https://adoors.com.mx'] });
    expect(authorizationServerMetadata('https://adoors.com.mx')).toMatchObject({
      issuer: 'https://adoors.com.mx',
      authorization_endpoint: 'https://adoors.com.mx/api/oauth/authorize',
      token_endpoint: 'https://adoors.com.mx/api/oauth/token',
      code_challenge_methods_supported: ['S256'],
    });
  });
});

describe('conector MCP · datos', () => {
  const orden = {
    folio: 'ORD-1', quotePdfKey: 'quotes/x.pdf', coverKey: 'surveys/a.webp',
    client: { businessName: 'Cliente', phone: '6140000000', email: 'c@x.com', address: 'Calle 1' },
    seller: { fullName: 'Marcia', phone: '6141111111' },
    survey: { photoKeys: ['a', 'b'] }, fecha: new Date('2026-12-01T00:00:00Z'),
  };

  it('en listas no salen teléfonos, correos ni archivos', () => {
    const out = JSON.stringify(forList([orden]));
    expect(out).not.toMatch(/6140000000|6141111111|c@x\.com|quotes\/|surveys\/|photoKeys/);
    expect(out).toContain('Cliente');
    expect(out).toContain('Calle 1');
    expect(out).toContain('2026-12-01T00:00:00.000Z');
  });

  it('en la ficha sí sale el teléfono, pero nunca archivos', () => {
    const out = JSON.stringify(forDetail(orden));
    expect(out).toContain('6140000000');
    expect(out).toContain('c@x.com');
    expect(out).not.toMatch(/quotes\/|surveys\/|photoKeys/);
  });

  it('las 11 consultas, todas de solo lectura y con esquema cerrado', () => {
    expect(TOOLS.map((t) => t.name).sort()).toEqual([
      'buscar_cliente', 'buscar_ordenes', 'cobranza', 'desempeno_vendedores', 'detalle_orden', 'instalaciones',
      'pipeline_actual', 'reporte_semanal', 'resumen_ventas', 'seguimiento_mantenimiento', 'utilidad',
    ]);
    for (const t of toolList()) {
      expect(t.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
      expect(t.inputSchema.additionalProperties).toBe(false);
    }
  });

  it('ninguna consulta llama a un método que escribe', () => {
    const writes = /\.(save|insert|update|delete|remove|softDelete|create|put[A-Z]|set[A-Z]|add[A-Z]|contact\(|undo|sendQuote|changeStage)\b/;
    for (const t of TOOLS) expect(t.run.toString()).not.toMatch(writes);
  });
});

describe('conector MCP · protocolo', () => {
  const actor = { id: 'u1', role: ROLES.DIRECTOR, email: 'jorgeaacostaf@gmail.com' };
  const calls: string[] = [];
  const log = (tool: string, _a: unknown, _ms: number, outcome: string) => calls.push(`${tool}:${outcome}`);
  const services = async () =>
    ({ dashboards: { sellers: async () => [{ fullName: 'Marcia', phone: '614' }] }, ds: { query: async () => [] } }) as never;

  it('initialize negocia versión y anuncia herramientas', async () => {
    const r = await handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }, actor, services, log);
    expect(r?.result).toMatchObject({ protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 'adoors' } });
    const r2 = await handleRpc({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, actor, services, log);
    expect((r2?.result as { protocolVersion: string }).protocolVersion).toBe('2025-06-18');
  });

  it('las notificaciones no llevan respuesta', async () => {
    expect(await handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, actor, services, log)).toBeNull();
  });

  it('tools/list y tools/call (resultado sin teléfonos y con registro)', async () => {
    const list = await handleRpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, actor, services, log);
    expect((list?.result as { tools: unknown[] }).tools).toHaveLength(11);
    const call = await handleRpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'desempeno_vendedores', arguments: {} } }, actor, services, log);
    const text = (call?.result as { content: Array<{ text: string }> }).content[0].text;
    expect(text).toContain('Marcia');
    expect(text).not.toContain('614');
    expect(calls).toContain('desempeno_vendedores:ok');
  });

  it('errores de captura vuelven como texto para Claude; consulta desconocida es error JSON-RPC', async () => {
    const bad = await handleRpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'resumen_ventas', arguments: { desde: '01/12/2026' } } }, actor, services, log);
    expect(bad?.result).toMatchObject({ isError: true });
    expect(JSON.stringify(bad)).toContain('AAAA-MM-DD');
    const unknown = await handleRpc({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'borrar_todo' } }, actor, services, log);
    expect(unknown?.error?.code).toBe(-32602);
  });
});
