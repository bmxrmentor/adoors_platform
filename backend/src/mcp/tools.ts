import { ORDER_STATUS, STAGE_LIMIT_DAYS } from '../constants/orders';
import { ROLES } from '../constants/roles';
import { forDetail, forList } from './redact';
import { ReadonlyServices } from './readonly';

/**
 * Consultas del conector (solo lectura). Cada una reutiliza el mismo servicio que la pantalla equivalente
 * del panel, para que Claude dé exactamente los mismos números que Jorge ve. Nada aquí escribe.
 */

export interface McpActor { id: string; role: ROLES; email: string }

type Args = Record<string, unknown>;
type Handler = (s: ReadonlyServices, args: Args, actor: McpActor) => Promise<unknown>;

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties: false };
  run: Handler;
}

export const ETAPAS: Record<string, string> = {
  NEW_CONTACT: 'Nuevo contacto', WAITING_QUOTE: 'Esperando cotización', QUOTE_SENT: 'Cotización enviada', APPROVED: 'Aprobada',
  ON_ROUTE: 'En ruta / proceso', INSTALLED: 'Instalado', TO_COLLECT: 'Por cobrar', PAID: 'Pagado', CANCELLED: 'Cancelada', REJECTED: 'Cotización rechazada',
};
const ETAPA_POR_NOMBRE = new Map(Object.entries(ETAPAS).flatMap(([k, v]) => [[k.toLowerCase(), k], [v.toLowerCase(), k]]));

const str = (v: unknown, max = 120): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const fecha = (v: unknown): string | undefined => {
  const s = str(v, 10);
  if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new ToolInputError('Las fechas van como AAAA-MM-DD (por ejemplo 2026-12-01).');
  return s;
};
const limite = (v: unknown, def = 20, max = 50) => Math.min(Math.max(Number(v) || def, 1), max);
const etapa = (v: unknown): ORDER_STATUS | undefined => {
  const s = str(v);
  if (!s) return undefined;
  const k = ETAPA_POR_NOMBRE.get(s.toLowerCase());
  if (!k) throw new ToolInputError(`Etapa desconocida. Usa una de: ${Object.values(ETAPAS).join(', ')}.`);
  return k as ORDER_STATUS;
};

/** Error del usuario de la consulta (se le devuelve a Claude como texto, no como falla del servidor). */
export class ToolInputError extends Error {}

const periodoProps = {
  desde: { type: 'string', description: 'Fecha inicial AAAA-MM-DD. Si no se da, desde el día 1 del mes actual.' },
  hasta: { type: 'string', description: 'Fecha final AAAA-MM-DD (incluida). Si no se da, hoy.' },
};

/** Busca un vendedor por nombre (parcial, sin acentos/mayúsculas) y devuelve su id. */
const vendedorId = async (s: ReadonlyServices, nombre: string | undefined) => {
  if (!nombre) return undefined;
  const rows: Array<{ id: string; fullName: string }> = await s.ds.query(
    `SELECT id, "fullName" FROM users WHERE "deletedAt" IS NULL AND role <> 'INSTALLER' AND LOWER("fullName") LIKE LOWER($1) ORDER BY "fullName" LIMIT 5`,
    [`%${nombre}%`],
  );
  if (!rows.length) throw new ToolInputError(`No encontré ningún vendedor que se llame "${nombre}".`);
  if (rows.length > 1) throw new ToolInputError(`Hay varios vendedores con "${nombre}": ${rows.map((r) => r.fullName).join(', ')}. Sé más específico.`);
  return rows[0].id;
};

/** Vista corta de una orden para listas (sin contacto ni archivos). */
const ordenCorta = (o: Record<string, any>) => ({
  folio: o.folio,
  cliente: o.client?.businessName ?? null,
  etapa: ETAPAS[o.status] ?? o.status,
  tipo: o.serviceType,
  servicio: o.requiredService,
  montoCotizado: o.quotedAmount ?? null,
  anticipo: o.downPayment ?? null,
  saldo: o.balance ?? null,
  vendedor: o.seller?.fullName ?? null,
  instalador: o.installer?.fullName ?? null,
  canal: o.prospectChannel ?? null,
  creada: o.createdAt,
  cotizacionEnviada: o.quoteSentAt ?? null,
  aprobada: o.approvedAt ?? null,
  instalacionProgramada: o.scheduledAt ?? null,
  terminada: o.completedAt ?? null,
  cobrada: o.paidAt ?? null,
  ultimoContacto: o.lastContactAt ?? null,
});

export const TOOLS: ToolDef[] = [
  {
    name: 'resumen_ventas',
    title: 'Resumen de ventas',
    description:
      'Resumen gerencial del periodo (por omisión, el mes en curso): cotizado, vendido, cobrado, número de ventas, ticket promedio, conversión y desglose ventas/mantenimiento. Son los mismos números del "Resumen Gerencial" del panel. Montos en MXN tal como se capturan (sin separar IVA).',
    inputSchema: { type: 'object', properties: periodoProps, additionalProperties: false },
    run: async (s, a) => forList(await s.dashboards.overview(fecha(a.desde), fecha(a.hasta))),
  },
  {
    name: 'pipeline_actual',
    title: 'Pipeline actual',
    description: 'Cuántas órdenes y cuánto dinero cotizado hay hoy en cada etapa, y qué órdenes llevan más días de los permitidos en su etapa (estancadas).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async (s, _a, actor) => {
      const { items } = await s.orders.board({}, actor as never);
      const etapas = Object.keys(ETAPAS).map((k) => {
        const en = (items as any[]).filter((o) => o.status === k);
        return { etapa: ETAPAS[k], ordenes: en.length, montoCotizado: Math.round(en.reduce((t, o) => t + (Number(o.quotedAmount) || 0), 0) * 100) / 100 };
      });
      const { items: late } = await s.orders.stalled();
      const estancadas = (late as any[]).slice(0, 30).map((o) => ({
        ...ordenCorta(o),
        diasEnEtapa: o.stalledDays ?? null,
        limiteDias: STAGE_LIMIT_DAYS[o.status as ORDER_STATUS] ?? null,
      }));
      return forList({ etapas, estancadas, totalEstancadas: late.length });
    },
  },
  {
    name: 'buscar_ordenes',
    title: 'Buscar órdenes',
    description:
      'Busca órdenes por texto (folio, cliente o dirección), etapa y/o vendedor. Devuelve hasta 50, las más recientes primero, sin teléfonos. Para ver todo de una orden usa detalle_orden con su folio.',
    inputSchema: {
      type: 'object',
      properties: {
        texto: { type: 'string', description: 'Folio, nombre del cliente o parte de la dirección.' },
        etapa: { type: 'string', description: `Una de: ${Object.values(ETAPAS).join(', ')}.` },
        vendedor: { type: 'string', description: 'Nombre (o parte) del vendedor.' },
        limite: { type: 'number', description: 'Máximo de resultados (1-50, por omisión 20).' },
      },
      additionalProperties: false,
    },
    run: async (s, a, actor) => {
      const res = await s.orders.list({ q: str(a.texto), status: etapa(a.etapa), sellerId: await vendedorId(s, str(a.vendedor)), limit: limite(a.limite), page: 1 }, actor as never);
      return forList({ total: res.total, mostradas: res.items.length, ordenes: (res.items as any[]).map(ordenCorta) });
    },
  },
  {
    name: 'detalle_orden',
    title: 'Detalle de una orden',
    description:
      'Todo de una orden por su folio (ej. ORD-261204-7b74): cliente con teléfono, etapa y fechas, montos, costos y utilidad, abonos, levantamiento, notas, contactos de seguimiento e historial de cambios.',
    inputSchema: { type: 'object', properties: { folio: { type: 'string', description: 'Folio de la orden, ej. ORD-261204-7b74.' } }, required: ['folio'], additionalProperties: false },
    run: async (s, a, actor) => {
      const folio = str(a.folio, 40);
      if (!folio) throw new ToolInputError('Falta el folio.');
      const [row] = await s.ds.query(`SELECT id FROM orders WHERE LOWER(folio) = LOWER($1) LIMIT 1`, [folio]);
      if (!row) throw new ToolInputError(`No existe la orden ${folio}.`);
      const id = row.id as string;
      const [orden, contactos, costos, historial, abonos, levantamiento] = await Promise.all([
        s.orders.get(id, actor as never),
        s.orders.contacts(id, actor as never),
        s.finance.getCosts(id),
        s.activity.forOrder(id),
        s.ds.query(
          `SELECT amount AS monto, method AS metodo, status AS estado, note AS nota, "reportedByName" AS "reportadoPor", "createdAt" AS fecha, "rejectionReason" AS "motivoRechazo"
             FROM payment_reports WHERE "orderId" = $1 ORDER BY "createdAt" DESC`,
          [id],
        ),
        s.ds.query(
          `SELECT "equipmentTypes" AS equipos, measurements AS medidas, "sellerNotes" AS notas, cardinality("photoKeys") AS fotos, "createdAt" AS fecha
             FROM surveys WHERE "orderId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
          [id],
        ),
      ]);
      return forDetail({
        orden: { ...orden, etapa: ETAPAS[(orden as any).status] ?? (orden as any).status },
        costosYUtilidad: costos,
        abonos,
        levantamiento: levantamiento[0] ?? null,
        contactos: contactos.items,
        historial: (historial as any[]).slice(0, 40),
      });
    },
  },
  {
    name: 'desempeno_vendedores',
    title: 'Desempeño de vendedores',
    description: 'Por vendedor, en el mes en curso: prospectos, cotizado, ventas cerradas, venta pagada, avance contra la meta mensual y comisiones. Igual al "Panel de Vendedores" del panel.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async (s) => forList(await s.dashboards.sellers()),
  },
  {
    name: 'reporte_semanal',
    title: 'Reporte semanal',
    description: 'El Reporte Semanal del panel: prospectos nuevos, cotizaciones, cierres, pérdidas con motivo y prospectos sin contacto, por semana y opcionalmente por vendedor.',
    inputSchema: {
      type: 'object',
      properties: {
        semana: { type: 'string', description: 'Cualquier día de la semana a consultar, AAAA-MM-DD. Por omisión, la semana actual.' },
        vendedor: { type: 'string', description: 'Nombre (o parte) del vendedor. Por omisión, todos.' },
      },
      additionalProperties: false,
    },
    run: async (s, a) => forList(await s.dashboards.weekly(fecha(a.semana), await vendedorId(s, str(a.vendedor)))),
  },
  {
    name: 'cobranza',
    title: 'Cobranza',
    description: 'Órdenes en ruta, instaladas, por cobrar y pagadas con su saldo pendiente, más los abonos reportados que esperan confirmación. Opcional: filtrar por etapa o texto.',
    inputSchema: {
      type: 'object',
      properties: {
        etapa: { type: 'string', description: 'En ruta / proceso, Instalado, Por cobrar o Pagado.' },
        texto: { type: 'string', description: 'Folio o nombre del cliente.' },
      },
      additionalProperties: false,
    },
    run: async (s, a) => {
      const cobranza = await s.collections.collections({ status: etapa(a.etapa), q: str(a.texto) } as never);
      const pendientes = await s.ds.query(
        `SELECT o.folio, c."businessName" AS cliente, p.amount AS monto, p.method AS metodo, p."reportedByName" AS "reportadoPor", p."createdAt" AS fecha
           FROM payment_reports p JOIN orders o ON o.id = p."orderId" JOIN clients c ON c.id = o."clientId"
          WHERE p.status = 'PENDING' ORDER BY p."createdAt" DESC LIMIT 50`,
      );
      return forList({ cobranza, abonosPorConfirmar: pendientes });
    },
  },
  {
    name: 'utilidad',
    title: 'Utilidad y finanzas',
    description: 'Dashboard financiero del periodo (por omisión, el mes en curso): vendido, costos (materiales, mano de obra, comisiones), utilidad y margen, serie por mes y ventas sin costos capturados.',
    inputSchema: { type: 'object', properties: periodoProps, additionalProperties: false },
    run: async (s, a) => forList(await s.finance.director(fecha(a.desde), fecha(a.hasta))),
  },
  {
    name: 'instalaciones',
    title: 'Instalaciones',
    description: 'Agenda de instalaciones programadas de los próximos días (por omisión 14) y el rendimiento de cada instalador (terminadas, tiempos). Igual a "Rendimiento Técnico".',
    inputSchema: { type: 'object', properties: { dias: { type: 'number', description: 'Días hacia adelante (1-60, por omisión 14).' } }, additionalProperties: false },
    run: async (s, a) => {
      const dias = limite(a.dias, 14, 60);
      const agenda = await s.ds.query(
        `SELECT o.folio, c."businessName" AS cliente, o.status, o."scheduledAt" AS programada, o."requiredService" AS servicio, i."fullName" AS instalador
           FROM orders o JOIN clients c ON c.id = o."clientId" LEFT JOIN users i ON i.id = o."installerId"
          WHERE o."scheduledAt" >= now() - interval '1 day' AND o."scheduledAt" < now() + ($1 || ' days')::interval
            AND o.status IN ('APPROVED', 'ON_ROUTE')
          ORDER BY o."scheduledAt" ASC LIMIT 100`,
        [String(dias)],
      );
      return forList({
        agenda: (agenda as any[]).map((r) => ({ ...r, etapa: ETAPAS[r.status] ?? r.status, status: undefined })),
        rendimiento: await s.dashboards.installers(),
      });
    },
  },
  {
    name: 'buscar_cliente',
    title: 'Buscar cliente',
    description:
      'Busca un cliente por nombre, teléfono o dirección. Si hay un solo resultado devuelve su ficha completa (con teléfono y correo) y su historial de órdenes; si hay varios, solo la lista de nombres para elegir.',
    inputSchema: { type: 'object', properties: { texto: { type: 'string', description: 'Nombre, teléfono o parte de la dirección.' } }, required: ['texto'], additionalProperties: false },
    run: async (s, a, actor) => {
      const q = str(a.texto);
      if (!q) throw new ToolInputError('Escribe un nombre, teléfono o dirección.');
      const res = await s.clients.list({ q, limit: 10, page: 1 } as never, actor as never);
      const items = res.items as any[];
      if (!items.length) return { encontrados: 0 };
      if (items.length > 1) {
        return forList({ encontrados: res.total, aviso: 'Hay varios clientes; pide uno más específico para ver su ficha.', clientes: items.map((c) => ({ nombre: c.businessName, direccion: c.address ?? null, vendedor: c.seller?.fullName ?? null })) });
      }
      const cliente = items[0];
      const ordenes = await s.orders.list({ clientId: cliente.id, limit: 50, page: 1 }, actor as never);
      return forDetail({ cliente, ordenes: (ordenes.items as any[]).map(ordenCorta) });
    },
  },
  {
    name: 'seguimiento_mantenimiento',
    title: 'Seguimiento a 6 meses',
    description: 'Clientes que ya cumplieron el tiempo desde su instalación y toca ofrecerles mantenimiento preventivo (pendientes), o el historial de los ya contactados.',
    inputSchema: {
      type: 'object',
      properties: { vista: { type: 'string', enum: ['pendientes', 'historial'], description: 'Por omisión, pendientes.' } },
      additionalProperties: false,
    },
    run: async (s, a, actor) =>
      forList(await s.maintenance.list({ tab: a.vista === 'historial' ? 'HISTORY' : 'PENDING', page: 1, limit: 50 } as never, actor as never)),
  },
];

export const toolByName = new Map(TOOLS.map((t) => [t.name, t]));

/** Lo que se publica en tools/list (sin la función). Todas marcadas como solo lectura. */
export const toolList = () =>
  TOOLS.map(({ name, title, description, inputSchema }) => ({
    name, title, description, inputSchema,
    annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }));
