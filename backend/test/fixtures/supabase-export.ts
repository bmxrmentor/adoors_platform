import { LegacyExport } from '../../src/migration/legacy';

const SB = 'https://abc.supabase.co/storage/v1/object/public';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const USERS = { director: id(1), admin: id(2), seller: id(3), installer: id(4), doble: id(5), banned: id(6), sinRol: id(7) };
export const HASH = '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';

/** Una exportación realista y pequeña, con los casos raros que hay en producción. */
export const buildExport = (): LegacyExport => ({
  auth_users: [
    { id: USERS.director, email: 'Director@Adoors.mx', encrypted_password: HASH, created_at: '2026-01-05T10:00:00Z', last_sign_in_at: '2026-11-20T09:00:00Z', banned_until: null, deleted_at: null },
    { id: USERS.admin, email: 'admin@adoors.mx', encrypted_password: HASH, created_at: '2026-01-06T10:00:00Z', last_sign_in_at: null, banned_until: null, deleted_at: null },
    { id: USERS.seller, email: 'marcia@adoors.mx', encrypted_password: HASH, created_at: '2026-02-01T10:00:00Z', last_sign_in_at: null, banned_until: null, deleted_at: null },
    { id: USERS.installer, email: 'jorge@adoors.mx', encrypted_password: HASH, created_at: '2026-02-02T10:00:00Z', last_sign_in_at: null, banned_until: null, deleted_at: null },
    { id: USERS.doble, email: 'doble@adoors.mx', encrypted_password: HASH, created_at: '2026-02-03T10:00:00Z', last_sign_in_at: null, banned_until: null, deleted_at: null },
    { id: USERS.banned, email: 'baja@adoors.mx', encrypted_password: HASH, created_at: '2026-02-04T10:00:00Z', last_sign_in_at: null, banned_until: '2099-01-01T00:00:00Z', deleted_at: null },
    { id: USERS.sinRol, email: 'sinrol@adoors.mx', encrypted_password: HASH, created_at: '2026-02-05T10:00:00Z', last_sign_in_at: null, banned_until: null, deleted_at: null },
  ],
  perfiles: [
    { id: USERS.director, nombre_completo: 'Dirección Adoors', telefono: null, creado_en: '2026-01-05T10:00:00Z' },
    { id: USERS.seller, nombre_completo: 'Marcia Gómez', telefono: '614 123 4567', creado_en: '2026-02-01T10:00:00Z' },
    { id: USERS.installer, nombre_completo: 'Jorge Ruiz', telefono: null, creado_en: '2026-02-02T10:00:00Z' },
  ],
  usuario_roles: [
    { user_id: USERS.director, role: 'director' },
    { user_id: USERS.admin, role: 'admin' },
    { user_id: USERS.seller, role: 'vendedor' },
    { user_id: USERS.installer, role: 'instalador' },
    { user_id: USERS.doble, role: 'vendedor' },
    { user_id: USERS.doble, role: 'admin' },
    { user_id: USERS.banned, role: 'instalador' },
  ],
  clientes: [
    { id: id(100), nombre_razon_social: 'Safran Cabin', telefono: '614 215 3702', correo: 'compras@safran.mx', direccion_completa: 'Av. Industrial 100, Chihuahua', vendedor_asignado: USERS.seller, creado_en: '2026-03-01T10:00:00Z' },
    { id: id(101), nombre_razon_social: 'Ruba', telefono: null, correo: null, direccion_completa: null, vendedor_asignado: id(999), creado_en: '2026-03-02T10:00:00Z' },
  ],
  ordenes: [
    {
      id: id(200), folio: 'ORD-261101-A1B2', cliente_id: id(100), vendedor_id: USERS.seller, instalador_id: USERS.installer,
      servicio_requerido: 'Puerta seccional 4×3', tipo_servicio: 'Venta de Equipo', estatus: 'pagado',
      monto_cotizado: '20000.00', anticipo: '20000', comision_vendedor: '800.00', comision_pagada: true, origen_prospecto: 'Propio',
      is_merik: true, es_garantia: false, notas: 'Entregar por la mañana', notas_asignacion: null, notas_instalador: 'Pedir acceso en caseta',
      url_cotizacion_pdf: `${SB}/documentos_cotizaciones/ORD-261101-A1B2/1730000000000.pdf`,
      motivo_rechazo: null, nota_rechazo: null,
      fecha_cotizacion: '2026-11-02T10:00:00Z', fecha_aprobada: '2026-11-05T10:00:00Z', fecha_cambio_etapa: '2026-11-18T10:00:00Z',
      fecha_terminada: '2026-11-15T10:00:00Z', fecha_cobrada: '2026-11-18T10:00:00Z', fecha_programada: '2026-11-12T16:00:00Z', hora_llegada: '2026-11-12T16:20:00Z',
      costo_materiales: '8000', costo_mano_obra: '3000', comision_venta: '800', costos_registrados: true, utilidad_bruta: '8200',
      creado_en: '2026-11-01T12:00:00Z', actualizado_en: '2026-11-18T10:00:00Z',

      canal_origen: 'propio', ultimo_contacto: '2026-11-20T10:00:00Z',
    },
    {
      id: id(201), folio: 'ORD-261102-C3D4', cliente_id: id(100), vendedor_id: USERS.seller, instalador_id: null,
      servicio_requerido: 'Cortina', tipo_servicio: 'Mantenimiento / Reparación', estatus: 'por_asignar',
      monto_cotizado: 3500, anticipo: null, comision_vendedor: null, comision_pagada: false, origen_prospecto: 'Empresa',
      is_merik: false, es_garantia: false, notas: null, notas_asignacion: null, notas_instalador: null, url_cotizacion_pdf: null,
      motivo_rechazo: null, nota_rechazo: null, fecha_cotizacion: '2026-11-03T10:00:00Z', fecha_aprobada: '2026-11-04T10:00:00Z', fecha_cambio_etapa: '2026-11-04T10:00:00Z',
      fecha_terminada: null, fecha_cobrada: null, fecha_programada: null, hora_llegada: null,
      costo_materiales: 0, costo_mano_obra: 0, comision_venta: 0, costos_registrados: false, utilidad_bruta: 3500,
      creado_en: '2026-11-02T12:00:00Z', actualizado_en: '2026-11-04T10:00:00Z',
    },
    {
      id: id(202), folio: 'ORD-261103-E5F6', cliente_id: id(101), vendedor_id: null, instalador_id: id(998),
      servicio_requerido: 'Por definir en levantamiento', tipo_servicio: null, estatus: 'rechazada',
      monto_cotizado: 12000, anticipo: 0, comision_vendedor: null, comision_pagada: false, origen_prospecto: null,
      is_merik: false, es_garantia: false, notas: null, notas_asignacion: null, notas_instalador: null, url_cotizacion_pdf: 'https://otro-sitio.com/x.pdf',
      motivo_rechazo: 'precio', nota_rechazo: 'Lo vieron caro', fecha_cotizacion: null, fecha_aprobada: null, fecha_cambio_etapa: '2026-11-10T10:00:00Z',
      fecha_terminada: null, fecha_cobrada: null, fecha_programada: null, hora_llegada: null,
      costo_materiales: 0, costo_mano_obra: 0, comision_venta: 0, costos_registrados: false, utilidad_bruta: 12000,
      creado_en: '2026-11-03T12:00:00Z', actualizado_en: '2026-11-10T10:00:00Z',

      canal_origen: 'Anuncio', ultimo_contacto: null,
    },
    {
      id: id(203), folio: 'ORD-261104-HUER', cliente_id: id(555), vendedor_id: null, instalador_id: null,
      servicio_requerido: 'Orden huérfana', tipo_servicio: null, estatus: 'nuevo_contacto',
      monto_cotizado: null, anticipo: null, comision_vendedor: null, comision_pagada: false, origen_prospecto: null,
      is_merik: false, es_garantia: false, notas: null, notas_asignacion: null, notas_instalador: null, url_cotizacion_pdf: null,
      motivo_rechazo: null, nota_rechazo: null, fecha_cotizacion: null, fecha_aprobada: null, fecha_cambio_etapa: null,
      fecha_terminada: null, fecha_cobrada: null, fecha_programada: null, hora_llegada: null,
      costo_materiales: 0, costo_mano_obra: 0, comision_venta: 0, costos_registrados: false, utilidad_bruta: 0,
      creado_en: '2026-11-04T12:00:00Z', actualizado_en: '2026-11-04T12:00:00Z',
    },
  ],
  levantamientos: [
    // Formato nuevo
    { id: id(300), orden_id: id(200), tipos_equipo: ['Puerta seccional'], tipo_equipo: 'Puerta seccional', tipo_piso: null, medidas: [{ ancho: '4', alto: '3', equipo: 'Puerta seccional' }], ancho_vano: '4', alto_vano: '3', ancho_vano_m: null, alto_vano_m: null, notas_vendedor: 'Piso de concreto', fotos_urls: ['levantamientos/' + id(200) + '/a.webp'], editado_por_admin: true, creado_por: USERS.seller, creado_en: '2026-11-01T13:00:00Z' },
    // Formato viejo (columnas en desuso)
    { id: id(301), orden_id: id(201), tipos_equipo: [], tipo_equipo: null, tipo_piso: 'Cortina enrollable', medidas: [], ancho_vano: null, alto_vano: null, ancho_vano_m: '5.00', alto_vano_m: '2.50', notas_vendedor: null, fotos_urls: [], editado_por_admin: false, creado_por: null, creado_en: '2026-11-02T13:00:00Z' },
  ],
  evidencias_instalacion: [
    { id: id(400), orden_id: id(200), instalador_id: USERS.installer, foto_evidencia_url: 'evidencias/' + id(200) + '/vieja.jpg', fotos_urls: ['evidencias/' + id(200) + '/1.webp', `${SB}/evidencias/evidencias/${id(200)}/2.webp?token=x`], fotos_antes: ['evidencias/' + id(200) + '/antes.webp'], comentarios_cierre: 'Todo listo', fecha_completada: '2026-11-15T10:00:00Z' },
    // Solo la columna vieja
    { id: id(401), orden_id: id(201), instalador_id: null, foto_evidencia_url: 'evidencias/' + id(201) + '/solo.jpg', fotos_urls: [], fotos_antes: [], comentarios_cierre: null, fecha_completada: '2026-11-16T10:00:00Z' },
  ],
  abonos_reportados: [
    { id: id(500), orden_id: id(200), monto: '5000.00', metodo: 'Transferencia', nota: 'Primer abono', comprobante_path: 'abonos/' + id(200) + '/c.webp', reportado_por: USERS.seller, reportado_por_nombre: 'Marcia Gómez', estatus: 'confirmado', motivo_rechazo: null, revisado_por: USERS.admin, revisado_en: '2026-11-06T10:00:00Z', creado_en: '2026-11-05T12:00:00Z' },
  ],
  catalogos: [
    { id: id(600), titulo: 'Catálogo 2026', descripcion: null, archivo_path: 'abc.pdf', url_publica: `${SB}/catalogos_digitales/abc.pdf`, creado_por: USERS.admin, creado_en: '2026-05-01T10:00:00Z', categoria: 'Precios y fichas técnicas', nombre_archivo: 'catalogo.pdf', tamano_bytes: '123456', subido_por_nombre: 'Admin' },
    { id: id(601), titulo: 'Guía de uso', descripcion: null, archivo_path: '/docs/guia-de-uso-adoors.pdf', url_publica: '/docs/guia-de-uso-adoors.pdf', creado_por: null, creado_en: '2026-05-02T10:00:00Z', categoria: null, nombre_archivo: null, tamano_bytes: null, subido_por_nombre: null },
  ],
  cotizaciones: [
    { id: id(700), cliente_id: id(100), nombre_archivo: 'Cotización Safran.pdf', archivo_path: id(100) + '/q1.pdf', fecha_creacion: '2026-06-01T10:00:00Z' },
  ],
  // Reporte Semanal (desde el 2026-11-25): uno válido, uno de una orden que no se migra y uno con medio desconocido
  contactos_prospecto: [
    { id: id(900), orden_id: id(200), usuario_id: USERS.seller, usuario_nombre: 'Vendedor Uno', medio: 'whatsapp', nota: 'Le marco el viernes', creado_en: '2026-11-26T17:00:00Z' },
    { id: id(901), orden_id: id(203), usuario_id: null, usuario_nombre: null, medio: 'llamada', nota: null, creado_en: '2026-11-26T17:00:00Z' },
    { id: id(902), orden_id: id(202), usuario_id: id(998), usuario_nombre: 'Ya no está', medio: 'telegrama', nota: '  ', creado_en: '2026-11-27T17:00:00Z' },
  ],
  historial_actividad: [
    { id: id(800), accion: 'Estructura de costos actualizada', orden_id: id(200), folio: 'ORD-261101-A1B2', detalle: { materiales: 8000 }, usuario_id: USERS.admin, creado_en: '2026-11-17T10:00:00Z' },
    { id: id(801), accion: 'Orden creada', orden_id: null, folio: null, detalle: null, usuario_id: null, creado_en: '2026-11-01T10:00:00Z' },
  ],
});

/** Igual que lo descarga el SQL Editor: encabezado + una celda con las comillas duplicadas. */
export const asCsv = (data: LegacyExport) => `export\n"${JSON.stringify({ exportedAt: '2026-11-23', ...data }).replace(/"/g, '""')}"\n`;
