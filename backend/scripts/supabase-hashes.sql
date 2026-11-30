-- Hashes bcrypt de auth.users, para que nadie tenga que cambiar su contraseña.
-- Córrelo en Lovable Cloud → Database → Run SQL y guarda "Copy JSON" como backend/migration-data/hashes.json.
-- ⚠ Un hash es una credencial: no lo pegues en chats ni lo abras; solo lo lee migrate-from-supabase.ts. Bórralo al terminar.
-- Si Run SQL no permite leer auth.users, no pasa nada: se omite y esos usuarios entran por invitación (plan B).
select coalesce(jsonb_agg(jsonb_build_object('id', id, 'encrypted_password', encrypted_password)), '[]'::jsonb) as hashes
from auth.users;
