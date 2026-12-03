/** Forma de las filas exportadas de Supabase (plataforma anterior). Solo lo que usa la migración. */

export interface LegacyAuthUser {
  id: string;
  email: string | null;
  /** Opcional: viene de `hashes.json` (ver `applyHashes`). Sin él, el usuario entra por invitación (plan B). */
  encrypted_password?: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  banned_until: string | null;
  deleted_at: string | null;
}
export interface LegacyPerfil { id: string; nombre_completo: string | null; telefono: string | null; creado_en: string }
export interface LegacyRol { user_id: string; role: string }
export interface LegacyCliente {
  id: string; nombre_razon_social: string; telefono: string | null; correo: string | null;
  direccion_completa: string | null; vendedor_asignado: string | null; creado_en: string;
}
export interface LegacyOrden {
  id: string; folio: string; cliente_id: string; vendedor_id: string | null; instalador_id: string | null;
  servicio_requerido: string; tipo_servicio: string | null; estatus: string;
  monto_cotizado: number | string | null; anticipo: number | string | null;
  comision_vendedor: number | string | null; comision_pagada: boolean; origen_prospecto: string | null;
  is_merik: boolean; es_garantia: boolean; notas: string | null; notas_asignacion: string | null;
  notas_instalador: string | null; url_cotizacion_pdf: string | null;
  motivo_rechazo: string | null; nota_rechazo: string | null;
  fecha_cotizacion: string | null; fecha_aprobada: string | null; fecha_cambio_etapa: string | null;
  fecha_terminada: string | null; fecha_cobrada: string | null; fecha_programada: string | null; hora_llegada: string | null;
  costo_materiales: number | string | null; costo_mano_obra: number | string | null; comision_venta: number | string | null;
  costos_registrados: boolean; utilidad_bruta: number | string | null;
  creado_en: string; actualizado_en: string;
  /** Reporte Semanal (SQL 0036 de Lovable, 2026-11-25): pueden faltar en exportaciones viejas. */
  canal_origen?: string | null; ultimo_contacto?: string | null;
}
export interface LegacyContacto {
  id: string; orden_id: string; usuario_id: string | null; usuario_nombre: string | null;
  medio: string; nota: string | null; creado_en: string;
}
export interface LegacyLevantamiento {
  id: string; orden_id: string; tipos_equipo: string[] | null; tipo_equipo: string | null; tipo_piso: string | null;
  medidas: unknown; ancho_vano: string | null; alto_vano: string | null;
  ancho_vano_m: number | string | null; alto_vano_m: number | string | null;
  notas_vendedor: string | null; fotos_urls: string[] | null; editado_por_admin: boolean;
  creado_por: string | null; creado_en: string;
}
export interface LegacyEvidencia {
  id: string; orden_id: string; instalador_id: string | null; foto_evidencia_url: string | null;
  fotos_urls: string[] | null; fotos_antes: string[] | null; comentarios_cierre: string | null; fecha_completada: string;
}
export interface LegacyAbono {
  id: string; orden_id: string; monto: number | string; metodo: string; nota: string | null;
  comprobante_path: string | null; reportado_por: string | null; reportado_por_nombre: string | null;
  estatus: string; motivo_rechazo: string | null; revisado_por: string | null; revisado_en: string | null; creado_en: string;
}
export interface LegacyCatalogo {
  id: string; titulo: string; descripcion: string | null; archivo_path: string; url_publica: string | null;
  creado_por: string | null; creado_en: string; categoria: string | null; nombre_archivo: string | null;
  tamano_bytes: number | string | null; subido_por_nombre: string | null;
}
export interface LegacyCotizacion { id: string; cliente_id: string; nombre_archivo: string; archivo_path: string; fecha_creacion: string }
export interface LegacyHistorial {
  id: string; accion: string; orden_id: string | null; folio: string | null;
  detalle: Record<string, unknown> | null; usuario_id: string | null; creado_en: string;
}

export interface LegacyExport {
  auth_users: LegacyAuthUser[];
  perfiles: LegacyPerfil[];
  usuario_roles: LegacyRol[];
  clientes: LegacyCliente[];
  ordenes: LegacyOrden[];
  levantamientos: LegacyLevantamiento[];
  evidencias_instalacion: LegacyEvidencia[];
  abonos_reportados: LegacyAbono[];
  catalogos: LegacyCatalogo[];
  cotizaciones: LegacyCotizacion[];
  historial_actividad: LegacyHistorial[];
  /** Opcional: solo existe en las exportaciones desde el 2026-11-25 (no está en `EXPORT_TABLES`). */
  contactos_prospecto?: LegacyContacto[];
}

export const EXPORT_TABLES: Array<keyof LegacyExport> = [
  'auth_users', 'perfiles', 'usuario_roles', 'clientes', 'ordenes', 'levantamientos',
  'evidencias_instalacion', 'abonos_reportados', 'catalogos', 'cotizaciones', 'historial_actividad',
];

/** Lee el texto del SQL Editor / Run SQL: JSON crudo, "Copy JSON" (`[ { "col": … } ]`) o CSV de una celda. */
const readJson = (text: string): unknown => {
  let raw = text.trim();
  if (raw.startsWith('"') || /^[a-z_]+\r?\n/i.test(raw)) {
    // CSV: primera línea = nombre de la columna; el resto, una celda entre comillas
    raw = raw.slice(raw.indexOf('\n') + 1).trim();
    if (raw.startsWith('"') && raw.endsWith('"')) raw = raw.slice(1, -1).replace(/""/g, '"');
  }
  return JSON.parse(raw);
};

/** Quita los envoltorios: `[ { export: {…} } ]`, `{ export: {…} }`. */
const unwrap = (data: unknown): any => {
  let v: any = Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object' && !Array.isArray(data[0]) ? data[0] : data;
  if (v && !Array.isArray(v) && typeof v === 'object' && 'export' in v) v = v.export;
  return v;
};

/** Valida que estén todas las tablas. */
export const parseExport = (text: string): LegacyExport => {
  const root = unwrap(readJson(text));
  const missing = EXPORT_TABLES.filter((t) => !Array.isArray(root?.[t]));
  if (missing.length) throw new Error(`Faltan tablas en la exportación: ${missing.join(', ')}`);
  return root as LegacyExport;
};

export interface LegacyHash { id: string; encrypted_password: string | null }

/** Lee `hashes.json` (Run SQL de `supabase-hashes.sql`): lista de `{ id, encrypted_password }`. */
export const parseHashes = (text: string): LegacyHash[] => {
  const raw = readJson(text) as any;
  const first = Array.isArray(raw) ? raw[0] : raw;
  // lista directa de { id, … } o Copy JSON: [ { hashes: [...] } ]
  const list = Array.isArray(raw) && raw.every((h) => typeof h?.id === 'string') ? raw : Array.isArray(first?.hashes) ? first.hashes : null;
  if (!list || list.some((h: any) => !h || typeof h.id !== 'string')) {
    throw new Error('hashes: se esperaba una lista de { id, encrypted_password }');
  }
  return list;
};

/** Pega los hashes a los usuarios por `id`. Devuelve cuántos usuarios recibieron uno. */
export const applyHashes = (src: LegacyExport, hashes: LegacyHash[]): number => {
  const byId = new Map(hashes.map((h) => [h.id, h.encrypted_password]));
  let n = 0;
  for (const u of src.auth_users) {
    if (byId.has(u.id)) { u.encrypted_password = byId.get(u.id) ?? null; n++; }
  }
  return n;
};
