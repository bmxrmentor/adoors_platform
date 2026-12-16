import { McpActor, ToolDef, ToolInputError, toolByName, toolList } from './tools';
import { ReadonlyServices } from './readonly';

/**
 * Protocolo MCP (transporte Streamable HTTP, sin estado) a mano: initialize, tools/list, tools/call y ping.
 * Sin SDK para no agregar dependencias; el protocolo es JSON-RPC 2.0 simple.
 */

export const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
export const SERVER_INFO = { name: 'adoors', title: 'Adoors (solo lectura)', version: '1.0.0' };
export const INSTRUCTIONS =
  'Datos de la plataforma de Adoors (puertas y accesos automáticos, Chihuahua). Solo lectura. Montos en MXN tal como se capturan, sin separar IVA. ' +
  'Las fechas de negocio son de Ciudad de México. Para totales usa resumen_ventas o utilidad; para una orden concreta, detalle_orden con su folio. ' +
  'Los teléfonos de clientes solo aparecen en la ficha de un cliente u orden.';

interface RpcRequest { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any> }
type RpcResponse = { jsonrpc: '2.0'; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const ok = (id: RpcRequest['id'], result: unknown): RpcResponse => ({ jsonrpc: '2.0', id: id ?? null, result });
const err = (id: RpcRequest['id'], code: number, message: string): RpcResponse => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export interface CallLog { (tool: string, args: unknown, ms: number, outcome: 'ok' | 'input' | 'error'): void }

/** Una petición JSON-RPC. Las notificaciones (sin id) no llevan respuesta: devuelve null. */
export const handleRpc = async (
  req: RpcRequest,
  actor: McpActor,
  services: () => Promise<ReadonlyServices>,
  log: CallLog,
): Promise<RpcResponse | null> => {
  if (!req || req.jsonrpc !== '2.0' || typeof req.method !== 'string') return err(req?.id, -32600, 'Petición inválida');
  const isNotification = req.id === undefined;
  if (isNotification) return null; // notifications/initialized, cancelled, etc.

  switch (req.method) {
    case 'initialize': {
      const asked = req.params?.protocolVersion;
      return ok(req.id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return ok(req.id, {});
    case 'tools/list':
      return ok(req.id, { tools: toolList() });
    case 'tools/call': {
      const tool: ToolDef | undefined = toolByName.get(req.params?.name);
      if (!tool) return err(req.id, -32602, `Consulta desconocida: ${req.params?.name}`);
      const args = req.params?.arguments && typeof req.params.arguments === 'object' ? req.params.arguments : {};
      const started = Date.now();
      try {
        const data = await tool.run(await services(), args, actor);
        log(tool.name, args, Date.now() - started, 'ok');
        return ok(req.id, { content: [{ type: 'text', text: JSON.stringify(data) }], isError: false });
      } catch (e) {
        const input = e instanceof ToolInputError || (e as { status?: number })?.status === 400 || (e as { status?: number })?.status === 404;
        log(tool.name, args, Date.now() - started, input ? 'input' : 'error');
        const message = input && e instanceof Error ? e.message : 'No se pudo hacer la consulta. Intenta de nuevo en un momento.';
        return ok(req.id, { content: [{ type: 'text', text: message }], isError: true });
      }
    }
    default:
      return err(req.id, -32601, `Método no soportado: ${req.method}`);
  }
};
