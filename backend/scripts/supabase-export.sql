-- Exporta TODO lo que necesita la migración en UNA sola celda JSON.
-- Córrelo en el SQL Editor de Supabase (adoors) y descarga el resultado (CSV o JSON).
--
-- Córrelo en Lovable Cloud → Database → Run SQL y guarda "Copy JSON" como backend/migration-data/export.json.
-- NO incluye contraseñas (van aparte en supabase-hashes.sql). Aun así: no lo pegues en chats ni lo commitees.
select jsonb_build_object(
  'exportedAt', now(),
  'auth_users', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'email', email,
      'created_at', created_at, 'last_sign_in_at', last_sign_in_at,
      'banned_until', banned_until, 'deleted_at', deleted_at)), '[]'::jsonb)
    from auth.users),
  'perfiles',               (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.perfiles t),
  'usuario_roles',          (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.usuario_roles t),
  'clientes',               (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.clientes t),
  'ordenes',                (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.ordenes t),
  'levantamientos',         (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.levantamientos t),
  'evidencias_instalacion', (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.evidencias_instalacion t),
  'abonos_reportados',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.abonos_reportados t),
  'catalogos',              (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.catalogos t),
  'cotizaciones',           (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.cotizaciones t),
  'historial_actividad',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.historial_actividad t),
  -- Solo se guardan (la migración no las usa): costos_orden está en desuso y contactos_prospecto es del Reporte Semanal
  -- (sistema anterior, 2026-11-24). Así sus datos no se pierden al apagar Lovable.
  'costos_orden',           (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.costos_orden t),
  'contactos_prospecto',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.contactos_prospecto t)
) as export;
