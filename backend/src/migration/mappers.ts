import { ROLE_PRIORITY, ROLES } from '../constants/roles';
import {
  CONTACT_MEDIUM, DOCUMENT_CATEGORY, PAYMENT_METHOD, PAYMENT_REPORT_STATUS, PROSPECT_CHANNEL, PROSPECT_ORIGIN, REJECTION_REASON,
} from '../constants/orders';
import { USER_STATUS } from '../constants/users';
import { orderProfit } from '../orders/utils/profit';
import { fromLegacyStatus } from '../orders/utils/order-lifecycle';
import { equipmentOf, fromLegacyServiceType, measurementsOf } from '../surveys/utils/survey-equipment';
import { roundMoney } from '../utils/money';
import { LegacyExport, LegacyOrden } from './legacy';

/** Buckets de Supabase Storage y dónde caen sus archivos en S3. */
export type LegacyBucket = 'evidencias' | 'documentos_cotizaciones' | 'catalogos_digitales' | 'cotizaciones-clientes';

/** `evidencias` conserva su ruta (`levantamientos/<orden>/…`, `evidencias/<orden>/…`, `abonos/<orden>/…`); los demás llevan prefijo. */
const TARGET_PREFIX: Record<LegacyBucket, string> = {
  evidencias: '',
  documentos_cotizaciones: 'order-quotes/',
  catalogos_digitales: 'documents/',
  'cotizaciones-clientes': 'client-quotes/',
};

export interface FileRef {
  bucket: LegacyBucket;
  sourcePath: string;
  targetKey: string;
}

export interface Warn {
  table: string;
  id: string;
  message: string;
}

/** Acumula los archivos referenciados (sin repetir) y las advertencias. */
export class Collector {
  readonly files = new Map<string, FileRef>();
  readonly warnings: Warn[] = [];

  warn(table: string, id: string, message: string) {
    this.warnings.push({ table, id, message });
  }

  /**
   * Convierte una URL de Supabase o una ruta en la clave de destino. Acepta `…/object/public/<bucket>/<ruta>`,
   * `…/object/sign/…` o una ruta suelta. Rutas del sitio (`/docs/…`) y URLs ajenas devuelven `null`.
   */
  key(value: string | null | undefined, bucket: LegacyBucket, where: { table: string; id: string }): string | null {
    const v = (value ?? '').trim();
    if (!v) return null;
    let path: string;
    if (/^https?:\/\//i.test(v)) {
      const marker = `/${bucket}/`;
      const idx = v.indexOf(marker);
      if (idx === -1) {
        this.warn(where.table, where.id, `URL ajena al bucket ${bucket}, no se migra: ${v.slice(0, 80)}`);
        return null;
      }
      path = decodeURIComponent(v.slice(idx + marker.length).split('?')[0] ?? '');
    } else if (v.startsWith('/')) {
      // Archivo propio del sitio (p. ej. /docs/guia-de-uso-adoors.pdf): se queda en el frontend
      return null;
    } else {
      path = v;
    }
    const targetKey = `${TARGET_PREFIX[bucket]}${path}`;
    this.files.set(`${bucket}:${path}`, { bucket, sourcePath: path, targetKey });
    return targetKey;
  }

  keys(values: Array<string | null | undefined> | null | undefined, bucket: LegacyBucket, where: { table: string; id: string }): string[] {
    return (values ?? []).map((v) => this.key(v, bucket, where)).filter((k): k is string => k !== null);
  }
}

const date = (v: string | null | undefined): Date | null => (v ? new Date(v) : null);
const text = (v: string | null | undefined): string | null => {
  const t = (v ?? '').trim();
  return t === '' ? null : t;
};
const money = (v: unknown): number => roundMoney(v);
const moneyOrNull = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : roundMoney(v));

const REJECTION: Record<string, REJECTION_REASON> = {
  precio: REJECTION_REASON.PRICE,
  despues: REJECTION_REASON.LATER,
  fechas: REJECTION_REASON.DATES,
  otro_proveedor: REJECTION_REASON.OTHER_SUPPLIER,
  falla_nuestra: REJECTION_REASON.OUR_FAULT,
  sin_respuesta: REJECTION_REASON.NO_RESPONSE,
  otro: REJECTION_REASON.OTHER,
};
const METHOD: Record<string, PAYMENT_METHOD> = {
  Efectivo: PAYMENT_METHOD.CASH, Transferencia: PAYMENT_METHOD.TRANSFER, Tarjeta: PAYMENT_METHOD.CARD,
  Cheque: PAYMENT_METHOD.CHECK, Otro: PAYMENT_METHOD.OTHER,
};
const REPORT_STATUS: Record<string, PAYMENT_REPORT_STATUS> = {
  pendiente: PAYMENT_REPORT_STATUS.PENDING, confirmado: PAYMENT_REPORT_STATUS.CONFIRMED, rechazado: PAYMENT_REPORT_STATUS.REJECTED,
};
const CATEGORY: Record<string, DOCUMENT_CATEGORY> = {
  'Catálogos': DOCUMENT_CATEGORY.CATALOGS, 'Guías y manuales': DOCUMENT_CATEGORY.GUIDES,
  'Precios y fichas técnicas': DOCUMENT_CATEGORY.PRICES, Otros: DOCUMENT_CATEGORY.OTHER,
};
const CHANNEL: Record<string, PROSPECT_CHANNEL> = {
  anuncio: PROSPECT_CHANNEL.AD, rescate: PROSPECT_CHANNEL.RESCUE, referido: PROSPECT_CHANNEL.REFERRAL, propio: PROSPECT_CHANNEL.OWN,
};
const MEDIUM: Record<string, CONTACT_MEDIUM> = {
  llamada: CONTACT_MEDIUM.CALL, whatsapp: CONTACT_MEDIUM.WHATSAPP, visita: CONTACT_MEDIUM.VISIT, correo: CONTACT_MEDIUM.EMAIL, otro: CONTACT_MEDIUM.OTHER,
};

/** `canal_origen` → canal (vacío = sin canal; desconocido = aviso y sin canal). */
export const channelOf = (o: Pick<LegacyOrden, 'id' | 'folio' | 'canal_origen'>, c: Collector): PROSPECT_CHANNEL | null => {
  const raw = text(o.canal_origen)?.toLowerCase();
  if (!raw) return null;
  if (!CHANNEL[raw]) c.warn('orders', o.id, `${o.folio}: canal desconocido "${o.canal_origen}", queda sin canal`);
  return CHANNEL[raw] ?? null;
};

const LEGACY_ROLE: Record<string, ROLES> = {
  director: ROLES.DIRECTOR, admin: ROLES.ADMIN, vendedor: ROLES.SELLER, instalador: ROLES.INSTALLER,
};

// ───────────── usuarios ─────────────

export interface DoubleRole {
  email: string;
  roles: ROLES[];
  chosen: ROLES;
}

/** Rol forzado por correo (`--role correo=ROL`): p. ej. SUPERADMIN, que en Lovable no existe. */
export type RoleOverrides = Record<string, ROLES>;

export const mapUsers = (src: LegacyExport, c: Collector, now = new Date(), overrides: RoleOverrides = {}) => {
  const perfiles = new Map(src.perfiles.map((p) => [p.id, p]));
  const rolesByUser = new Map<string, ROLES[]>();
  for (const r of src.usuario_roles) {
    const role = LEGACY_ROLE[r.role];
    if (!role) {
      c.warn('usuario_roles', r.user_id, `Rol desconocido "${r.role}"`);
      continue;
    }
    rolesByUser.set(r.user_id, [...(rolesByUser.get(r.user_id) ?? []), role]);
  }

  const doubleRoles: DoubleRole[] = [];
  const emails = new Set<string>();
  const rows = [];
  for (const u of src.auth_users) {
    const email = (u.email ?? '').trim().toLowerCase();
    if (!email) { c.warn('users', u.id, 'Sin correo: no se migra'); continue; }
    if (u.deleted_at) { c.warn('users', u.id, `${email} está borrado en Supabase: no se migra`); continue; }
    if (emails.has(email)) { c.warn('users', u.id, `Correo duplicado ${email}: no se migra`); continue; }
    const roles = [...new Set(rolesByUser.get(u.id) ?? [])];
    if (!roles.length) { c.warn('users', u.id, `${email} no tiene rol: no se migra`); continue; }
    const forced = overrides[email];
    const chosen = forced ?? ROLE_PRIORITY.find((r) => roles.includes(r))!;
    if (roles.length > 1) doubleRoles.push({ email, roles, chosen });

    const perfil = perfiles.get(u.id);
    const phone = text(perfil?.telefono);
    if (phone && phone.length > 20) c.warn('users', u.id, `Teléfono demasiado largo, se omite: ${phone}`);
    // Solo bcrypt ($2a/$2b/$2y). Sin hash válido → plan B: queda sin contraseña y el Admin lo invita
    const hash = text(u.encrypted_password);
    const validHash = hash && /^\$2[aby]\$/.test(hash) ? hash : null;
    if (!validHash) c.warn('users', u.id, `${email}: sin contraseña migrada; hay que invitarlo desde Personal (plan B)`);
    const banned = !!u.banned_until && new Date(u.banned_until) > now;
    emails.add(email);
    rows.push({
      id: u.id,
      email,
      // bcrypt de Supabase se conserva tal cual: entran con la contraseña de siempre
      passwordHash: validHash,
      role: chosen,
      status: banned ? USER_STATUS.DISABLED : USER_STATUS.ACTIVE,
      fullName: text(perfil?.nombre_completo) ?? email.split('@')[0]!,
      phone: phone && phone.length <= 20 ? phone : null,
      lastLoginAt: date(u.last_sign_in_at),
      createdAt: new Date(u.created_at),
      updatedAt: new Date(u.created_at),
    });
  }
  for (const email of Object.keys(overrides)) {
    if (!emails.has(email)) c.warn('users', email, `--role ${email}: ese correo no se migró; el rol forzado no se aplicó`);
  }
  return { rows, doubleRoles };
};

// ───────────── clientes y órdenes ─────────────

export const mapClients = (src: LegacyExport, userIds: Set<string>, c: Collector) =>
  src.clientes.map((cl) => {
    if (cl.vendedor_asignado && !userIds.has(cl.vendedor_asignado)) {
      c.warn('clients', cl.id, 'Vendedor asignado no migrado: queda sin vendedor');
    }
    return {
      id: cl.id,
      businessName: cl.nombre_razon_social.trim(),
      phone: text(cl.telefono)?.slice(0, 30) ?? null,
      email: text(cl.correo)?.slice(0, 160) ?? null,
      address: text(cl.direccion_completa),
      seller: cl.vendedor_asignado && userIds.has(cl.vendedor_asignado) ? { id: cl.vendedor_asignado } : null,
      createdAt: new Date(cl.creado_en),
      updatedAt: new Date(cl.creado_en),
    };
  });

export const mapOrders = (src: LegacyExport, userIds: Set<string>, clientIds: Set<string>, c: Collector) => {
  const orders = [];
  const costs = [];
  const mismatches: Array<{ folio: string; legacy: number; computed: number }> = [];
  const skipped = new Set<string>();

  for (const o of src.ordenes) {
    if (!clientIds.has(o.cliente_id)) {
      c.warn('orders', o.id, `${o.folio}: su cliente no existe, la orden no se migra`);
      skipped.add(o.id);
      continue;
    }
    const keepUser = (id: string | null, label: string) => {
      if (!id) return null;
      if (userIds.has(id)) return { id };
      c.warn('orders', o.id, `${o.folio}: ${label} no migrado, queda sin asignar`);
      return null;
    };
    const status = fromLegacyStatus(o.estatus);
    if (o.estatus === 'por_levantamiento' || o.estatus === 'por_asignar') {
      c.warn('orders', o.id, `${o.folio}: etapa ${o.estatus} normalizada a ${status}`);
    }
    const origin = o.origen_prospecto === 'Empresa' ? PROSPECT_ORIGIN.COMPANY : PROSPECT_ORIGIN.OWN;
    const reason = o.motivo_rechazo ? REJECTION[o.motivo_rechazo] : undefined;
    if (o.motivo_rechazo && !reason) c.warn('orders', o.id, `Motivo de rechazo desconocido "${o.motivo_rechazo}"`);

    orders.push({
      id: o.id,
      folio: o.folio,
      client: { id: o.cliente_id },
      seller: keepUser(o.vendedor_id, 'vendedor'),
      installer: keepUser(o.instalador_id, 'instalador'),
      requiredService: o.servicio_requerido,
      serviceType: fromLegacyServiceType(o.tipo_servicio),
      status,
      quotedAmount: moneyOrNull(o.monto_cotizado),
      downPayment: money(o.anticipo),
      sellerCommission: moneyOrNull(o.comision_vendedor),
      commissionPaid: !!o.comision_pagada,
      prospectOrigin: origin,
      isMerik: !!o.is_merik,
      isWarranty: !!o.es_garantia,
      notes: text(o.notas),
      assignmentNotes: text(o.notas_asignacion),
      installerNotes: text(o.notas_instalador),
      quotePdfKey: c.key(o.url_cotizacion_pdf, 'documentos_cotizaciones', { table: 'orders', id: o.id }),
      rejectionReason: reason ?? null,
      rejectionNote: text(o.nota_rechazo),
      quoteSentAt: date(o.fecha_cotizacion),
      prospectChannel: channelOf(o, c),
      lastContactAt: date(o.ultimo_contacto),
      // Se conservan las fechas reales; NO se recalculan con applyStageDates
      approvedAt: date(o.fecha_aprobada),
      stageChangedAt: date(o.fecha_cambio_etapa),
      completedAt: date(o.fecha_terminada),
      paidAt: date(o.fecha_cobrada),
      scheduledAt: date(o.fecha_programada),
      arrivedAt: date(o.hora_llegada),
      createdAt: new Date(o.creado_en),
      updatedAt: new Date(o.actualizado_en),
    });

    const hasCostValues = [o.costo_materiales, o.costo_mano_obra, o.comision_venta].some((v) => Number(v ?? 0) !== 0);
    if (o.costos_registrados) {
      costs.push({
        order: { id: o.id },
        materials: money(o.costo_materiales),
        labor: money(o.costo_mano_obra),
        commission: money(o.comision_venta),
        recordedBy: null,
        createdAt: new Date(o.actualizado_en),
        updatedAt: new Date(o.actualizado_en),
      });
      // La utilidad calculada debe coincidir con `utilidad_bruta` del origen
      if (o.utilidad_bruta !== null && o.utilidad_bruta !== undefined) {
        const computed = orderProfit(o.monto_cotizado, o.costo_materiales, o.costo_mano_obra, o.comision_venta).profit;
        if (Math.abs(computed - Number(o.utilidad_bruta)) > 0.005) {
          mismatches.push({ folio: o.folio, legacy: Number(o.utilidad_bruta), computed });
        }
      }
    } else if (hasCostValues) {
      c.warn('order_costs', o.id, `${o.folio}: tiene costos en cero-registro (costos_registrados=false) y no se migran`);
    }
  }
  return { orders, costs, mismatches, skipped };
};

// ───────────── hijos de la orden ─────────────

export const mapSurveys = (src: LegacyExport, orderIds: Set<string>, userIds: Set<string>, c: Collector) =>
  src.levantamientos.flatMap((l) => {
    if (!orderIds.has(l.orden_id)) { c.warn('surveys', l.id, 'Su orden no se migró: se omite'); return []; }
    return [{
      id: l.id,
      order: { id: l.orden_id },
      equipmentTypes: equipmentOf(l),
      measurements: measurementsOf(l),
      sellerNotes: text(l.notas_vendedor),
      photoKeys: c.keys(l.fotos_urls, 'evidencias', { table: 'surveys', id: l.id }),
      editedByAdmin: !!l.editado_por_admin,
      createdBy: l.creado_por && userIds.has(l.creado_por) ? { id: l.creado_por } : null,
      createdAt: new Date(l.creado_en),
      updatedAt: new Date(l.creado_en),
    }];
  });

export const mapEvidence = (src: LegacyExport, orderIds: Set<string>, userIds: Set<string>, c: Collector) =>
  src.evidencias_instalacion.flatMap((e) => {
    if (!orderIds.has(e.orden_id)) { c.warn('installation_evidence', e.id, 'Su orden no se migró: se omite'); return []; }
    const where = { table: 'installation_evidence', id: e.id };
    // `fotos_urls` manda; `foto_evidencia_url` es la columna vieja de una sola foto
    const after = e.fotos_urls?.length ? e.fotos_urls : e.foto_evidencia_url ? [e.foto_evidencia_url] : [];
    return [{
      id: e.id,
      order: { id: e.orden_id },
      installer: e.instalador_id && userIds.has(e.instalador_id) ? { id: e.instalador_id } : null,
      photoKeys: c.keys(after, 'evidencias', where),
      beforePhotoKeys: c.keys(e.fotos_antes, 'evidencias', where),
      closingComments: text(e.comentarios_cierre),
      completedAt: new Date(e.fecha_completada),
      createdAt: new Date(e.fecha_completada),
      updatedAt: new Date(e.fecha_completada),
    }];
  });

export const mapPayments = (src: LegacyExport, orderIds: Set<string>, userIds: Set<string>, c: Collector) =>
  src.abonos_reportados.flatMap((a) => {
    if (!orderIds.has(a.orden_id)) { c.warn('payment_reports', a.id, 'Su orden no se migró: se omite'); return []; }
    return [{
      id: a.id,
      order: { id: a.orden_id },
      amount: money(a.monto),
      method: METHOD[a.metodo] ?? PAYMENT_METHOD.OTHER,
      note: text(a.nota),
      receiptKey: c.key(a.comprobante_path, 'evidencias', { table: 'payment_reports', id: a.id }),
      reportedBy: a.reportado_por && userIds.has(a.reportado_por) ? { id: a.reportado_por } : null,
      reportedByName: text(a.reportado_por_nombre)?.slice(0, 120) ?? null,
      status: REPORT_STATUS[a.estatus] ?? PAYMENT_REPORT_STATUS.PENDING,
      rejectionReason: text(a.motivo_rechazo),
      reviewedBy: a.revisado_por && userIds.has(a.revisado_por) ? { id: a.revisado_por } : null,
      reviewedAt: date(a.revisado_en),
      createdAt: new Date(a.creado_en),
      updatedAt: new Date(a.revisado_en ?? a.creado_en),
    }];
  });

// ───────────── documentos y cotizaciones ─────────────

export const mapDocuments = (src: LegacyExport, userIds: Set<string>, c: Collector) =>
  src.catalogos.flatMap((d) => {
    const fileKey = c.key(d.url_publica || d.archivo_path, 'catalogos_digitales', { table: 'documents', id: d.id });
    if (!fileKey) { c.warn('documents', d.id, `"${d.titulo}": archivo del sitio o ajeno, no se migra`); return []; }
    return [{
      id: d.id,
      title: d.titulo.trim().slice(0, 200),
      description: text(d.descripcion),
      category: CATEGORY[d.categoria ?? ''] ?? DOCUMENT_CATEGORY.CATALOGS,
      fileKey,
      fileName: text(d.nombre_archivo),
      sizeBytes: d.tamano_bytes === null || d.tamano_bytes === undefined ? null : Number(d.tamano_bytes),
      uploadedBy: d.creado_por && userIds.has(d.creado_por) ? { id: d.creado_por } : null,
      uploadedByName: text(d.subido_por_nombre)?.slice(0, 120) ?? null,
      createdAt: new Date(d.creado_en),
      updatedAt: new Date(d.creado_en),
    }];
  });

export const mapClientQuotes = (src: LegacyExport, clientIds: Set<string>, c: Collector) =>
  src.cotizaciones.flatMap((q) => {
    if (!clientIds.has(q.cliente_id)) { c.warn('client_quotes', q.id, 'Su cliente no existe: se omite'); return []; }
    const fileKey = c.key(q.archivo_path, 'cotizaciones-clientes', { table: 'client_quotes', id: q.id });
    if (!fileKey) return [];
    return [{
      id: q.id,
      client: { id: q.cliente_id },
      fileName: q.nombre_archivo,
      fileKey,
      createdAt: new Date(q.fecha_creacion),
      updatedAt: new Date(q.fecha_creacion),
    }];
  });

/** `contactos_prospecto` → `prospect_contacts` (los de órdenes migradas; el usuario se conserva por nombre). */
export const mapProspectContacts = (src: LegacyExport, orderIds: Set<string>, userIds: Set<string>, c: Collector) =>
  (src.contactos_prospecto ?? []).flatMap((x) => {
    if (!orderIds.has(x.orden_id)) { c.warn('prospect_contacts', x.id, 'Su orden no se migró: se omite'); return []; }
    const medium = MEDIUM[(x.medio ?? '').toLowerCase()];
    if (!medium) c.warn('prospect_contacts', x.id, `Medio desconocido "${x.medio}": queda como "Otro"`);
    return [{
      id: x.id,
      order: { id: x.orden_id },
      user: x.usuario_id && userIds.has(x.usuario_id) ? { id: x.usuario_id } : null,
      userName: text(x.usuario_nombre)?.slice(0, 120) ?? null,
      medium: medium ?? CONTACT_MEDIUM.OTHER,
      note: text(x.nota),
      createdAt: new Date(x.creado_en),
      updatedAt: new Date(x.creado_en),
    }];
  });

export const mapActivityLog = (src: LegacyExport) =>
  src.historial_actividad.map((h) => ({
    id: h.id,
    action: h.accion.slice(0, 120),
    orderId: h.orden_id,
    folio: text(h.folio)?.slice(0, 24) ?? null,
    detail: h.detalle,
    userId: h.usuario_id,
    createdAt: new Date(h.creado_en),
    updatedAt: new Date(h.creado_en),
  }));
