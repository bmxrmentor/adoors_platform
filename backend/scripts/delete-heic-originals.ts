/**
 * Borra de S3 los .heic originales que ya se reemplazaron por JPG (ver heic-to-jpg-keys.ts).
 * Solo borra un .heic si su .jpg existe en el bucket. Sin --apply solo lista. IRREVERSIBLE.
 *
 *   NODE_ENV=prod pnpm exec ts-node -r tsconfig-paths/register scripts/delete-heic-originals.ts migration-data/export.json.files.json [--apply]
 */
import { readFileSync } from 'fs';
import { ConfigService } from '@nestjs/config';
import { ConfigModule } from '@nestjs/config';
import { S3Storage } from '../src/files/s3.storage';

ConfigModule.forRoot({ envFilePath: `.${process.env.NODE_ENV || 'local'}.env` });

const main = async () => {
  const [listFile, ...flags] = process.argv.slice(2);
  if (!listFile) throw new Error('Uso: delete-heic-originals.ts <export.json.files.json> [--apply]');
  const apply = flags.includes('--apply');
  const keys: string[] = (JSON.parse(readFileSync(listFile, 'utf8')) as { targetKey: string }[])
    .map((e) => e.targetKey)
    .filter((k) => /\.heic$/i.test(k));

  const cfg = new ConfigService();
  const need = (k: string) => cfg.get<string>(k) || (() => { throw new Error(`Falta ${k}`); })();
  const s3 = new S3Storage({ region: need('AWS_REGION'), bucket: need('AWS_S3_BUCKET'), accessKeyId: need('AWS_ACCESS_KEY_ID'), secretAccessKey: need('AWS_SECRET_ACCESS_KEY') });
  console.log(`Bucket: ${need('AWS_S3_BUCKET')} · ${keys.length} .heic en la lista`);

  const safe: string[] = [];
  const unsafe: string[] = [];
  for (const k of keys) {
    const jpg = await s3.head(k.replace(/\.heic$/i, '.jpg'));
    const heic = await s3.head(k);
    if (!heic) continue; // ya no está
    (jpg && jpg.sizeBytes > 0 ? safe : unsafe).push(k);
  }
  console.log(`Con su JPG en el bucket (se pueden borrar): ${safe.length} · sin JPG (NO se tocan): ${unsafe.length}`);
  unsafe.slice(0, 5).forEach((k) => console.log('  ✗', k));
  if (!apply) return console.log('ENSAYO: no se borró nada. Repite con --apply.');

  for (const k of safe) await s3.remove(k);
  const left = (await Promise.all(safe.map((k) => s3.head(k)))).filter(Boolean).length;
  console.log(`✓ Borrados ${safe.length - left} .heic. Quedan ${left}.`);
};

main().catch((e) => { console.error(`\n✗ ${e.message}`); process.exit(1); });
