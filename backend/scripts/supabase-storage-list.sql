-- Lista de archivos de Storage (solo nombres y tamaños; no baja nada).
-- Córrelo en Lovable Cloud → Database → Run SQL y guarda "Copy JSON" en backend/migration-data/storage.json
select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_id, 'name', name,
         'size', (metadata->>'size')::bigint) order by bucket_id, name), '[]'::jsonb) as files
from storage.objects;
