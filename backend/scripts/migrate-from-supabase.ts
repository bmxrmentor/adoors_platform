/**
 * Migra la exportación de Supabase (scripts/supabase-export.sql) a la base de Adoors.
 *
 *   pnpm m:run                                              # esquema vacío
 *   pnpm migrate:supabase migration-data/export.json [--hashes migration-data/hashes.json]          # ENSAYO: hace todo y revierte
 *   pnpm migrate:supabase migration-data/export.json [--hashes migration-data/hashes.json] --apply  # corrida real
 * Roles que no existen en Lovable (p. ej. SUPERADMIN): --role admin@adoors.com=SUPERADMIN (se puede repetir).
 * Sin --hashes (o con un hash que no sea bcrypt) esos usuarios quedan sin contraseña y se invitan desde Personal.
 *
 * Todo ocurre en UNA transacción: si algo falla no queda nada a medias. Sin --apply siempre se revierte.
 * Escribe `<export>.report.json` y `<export>.files.json` (los archivos de Storage por copiar a S3).
 */
import { readFileSync, writeFileSync } from 'fs';
import { AppDS } from '../src/config/data.source';
import { ROLES } from '../src/constants/roles';
import { applyHashes, parseExport, parseHashes } from '../src/migration/legacy';
import { formatReport, runMigration } from '../src/migration/run';

class DryRun extends Error {}

const main = async () => {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) {
    console.error('Uso: pnpm migrate:supabase <export.json|csv> [--hashes <hashes.json>] [--apply]');
    process.exit(1);
  }
  const apply = flags.includes('--apply');
  const data = parseExport(readFileSync(file, 'utf8'));
  const overrides: Record<string, ROLES> = {};
  flags.forEach((f, i) => {
    if (f !== '--role') return;
    const [email, role] = (flags[i + 1] ?? '').split('=');
    if (!email || !(role in ROLES)) throw new Error(`--role espera correo=ROL (${Object.keys(ROLES).join(', ')}): ${flags[i + 1] ?? ''}`);
    overrides[email.trim().toLowerCase()] = role as ROLES;
  });
  const hi = flags.indexOf('--hashes');
  if (hi >= 0) {
    const hf = flags[hi + 1];
    if (!hf) throw new Error('--hashes necesita la ruta del archivo');
    console.log(`Hashes aplicados a ${applyHashes(data, parseHashes(readFileSync(hf, 'utf8')))} de ${data.auth_users.length} usuarios`);
  }

  await AppDS.initialize();
  let report;
  try {
    await AppDS.transaction(async (m) => {
      report = await runMigration(m, data, new Date(), overrides);
      if (!apply) throw new DryRun();
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  } finally {
    await AppDS.destroy();
  }

  console.log(formatReport(report));
  writeFileSync(`${file}.report.json`, JSON.stringify(report, null, 2));
  writeFileSync(`${file}.files.json`, JSON.stringify(report.files, null, 2));
  console.log(apply ? '\n✓ MIGRACIÓN APLICADA' : '\nENSAYO terminado: no se guardó nada. Repite con --apply para aplicar.');
};

main().catch((e) => {
  console.error(`\n✗ ${e.message}`);
  process.exit(1);
});
