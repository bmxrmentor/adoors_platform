/**
 * Reporte Semanal: trae de la exportación del corte el canal, el último contacto y los contactos de Lovable a la base
 * YA migrada (el corte corrió antes de que existieran estas columnas).
 *
 *   pnpm migrate:weekly migration-data/export.json           # ENSAYO: hace todo y revierte
 *   pnpm migrate:weekly migration-data/export.json --apply   # corrida real (se puede repetir: no duplica ni pisa)
 */
import { readFileSync } from 'fs';
import { AppDS } from '../src/config/data.source';
import { parseExport } from '../src/migration/legacy';
import { backfillWeekly, WeeklyBackfillReport } from '../src/migration/weekly-backfill';

class DryRun extends Error {}

const main = async () => {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) {
    console.error('Uso: pnpm migrate:weekly <export.json> [--apply]');
    process.exit(1);
  }
  const apply = flags.includes('--apply');
  const data = parseExport(readFileSync(file, 'utf8'));
  await AppDS.initialize();
  let report: WeeklyBackfillReport | undefined;
  try {
    await AppDS.transaction(async (m) => {
      report = await backfillWeekly(m, data);
      if (!apply) throw new DryRun();
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  } finally {
    await AppDS.destroy();
  }
  const r = report!;
  console.log(`${apply ? 'APLICADO' : 'ENSAYO (sin cambios; agrega --apply)'}`);
  console.log(`Canal llenado en ${r.channels} órdenes · último contacto en ${r.lastContacts} · contactos nuevos ${r.contacts} (ya existían ${r.skippedContacts})`);
  if (!data.contactos_prospecto) console.log('Aviso: la exportación no trae contactos_prospecto (se generó con un supabase-export.sql anterior). Repite la exportación para traerlos.');
  for (const w of r.warnings) console.log(`  ! ${w.table} ${w.id}: ${w.message}`);
};

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
