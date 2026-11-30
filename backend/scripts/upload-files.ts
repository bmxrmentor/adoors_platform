/**
 * Sube a S3 los archivos de Storage de la plataforma anterior que la migración referencia.
 *
 *   pnpm upload:files migration-data/export.json.files.json migration-data/files          # ENSAYO: solo lista
 *   pnpm upload:files migration-data/export.json.files.json migration-data/files --apply  # sube
 *
 * Usa AWS_* de `.local.env`. Es reanudable: salta lo que ya está en el bucket con el mismo tamaño.
 * Al final verifica cada archivo con HEAD. No sube los archivos huérfanos (los que ningún registro referencia).
 */
import { readFileSync, statSync, existsSync } from 'fs';
import { join } from 'path';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { mimeFromKey } from '../src/files/file-storage';
import { S3Storage } from '../src/files/s3.storage';

ConfigModule.forRoot({ envFilePath: `.${process.env.NODE_ENV || 'local'}.env` });

interface Entry { bucket: string; sourcePath: string; targetKey: string }

const main = async () => {
  const [listFile, dir, ...flags] = process.argv.slice(2);
  if (!listFile || !dir) {
    console.error('Uso: pnpm upload:files <export.json.files.json> <carpeta files/> [--apply]');
    process.exit(1);
  }
  const apply = flags.includes('--apply');
  const entries: Entry[] = JSON.parse(readFileSync(listFile, 'utf8'));

  // 1) Todo debe existir en disco con tamaño > 0 antes de tocar S3
  const missing = entries.filter((e) => {
    const p = join(dir, e.bucket, e.sourcePath);
    return !existsSync(p) || statSync(p).size === 0;
  });
  if (missing.length) throw new Error(`Faltan ${missing.length} archivos en ${dir}: ${missing.slice(0, 3).map((m) => m.sourcePath).join(', ')}…`);
  const totalMb = entries.reduce((s, e) => s + statSync(join(dir, e.bucket, e.sourcePath)).size, 0) / 1024 / 1024;
  console.log(`${entries.length} archivos (${totalMb.toFixed(0)} MB) listos en disco.`);
  if (!apply) {
    console.log('ENSAYO: no se subió nada. Repite con --apply.');
    return;
  }

  const cfg = new ConfigService();
  const need = (k: string) => cfg.get<string>(k) || (() => { throw new Error(`Falta ${k} en .${process.env.NODE_ENV || 'local'}.env`); })();
  const s3 = new S3Storage({ region: need('AWS_REGION'), bucket: need('AWS_S3_BUCKET'), accessKeyId: need('AWS_ACCESS_KEY_ID'), secretAccessKey: need('AWS_SECRET_ACCESS_KEY') });

  let uploaded = 0, skipped = 0;
  const failed: string[] = [];
  const queue = [...entries];
  const worker = async () => {
    for (let e = queue.shift(); e; e = queue.shift()) {
      try {
        const path = join(dir, e.bucket, e.sourcePath);
        const size = statSync(path).size;
        if ((await s3.head(e.targetKey))?.sizeBytes === size) { skipped++; continue; }
        await s3.put({ key: e.targetKey, body: readFileSync(path), mime: mimeFromKey(e.targetKey) });
        if ((await s3.head(e.targetKey))?.sizeBytes !== size) throw new Error('el tamaño en S3 no coincide');
        uploaded++;
      } catch (err: any) {
        failed.push(`${e.targetKey}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  console.log(`Subidos ${uploaded} · ya estaban ${skipped} · fallidos ${failed.length} de ${entries.length}`);
  failed.slice(0, 20).forEach((f) => console.log('  ✗', f));
  if (failed.length) process.exit(1);
  console.log('✓ Todos los archivos están en el bucket con el tamaño correcto.');
};

main().catch((e) => { console.error(`\n✗ ${e.message}`); process.exit(1); });
