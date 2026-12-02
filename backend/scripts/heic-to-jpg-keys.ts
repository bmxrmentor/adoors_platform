/**
 * Las fotos migradas de Lovable en .heic no se ven fuera de Safari. Este script sube a S3 su versión JPG
 * (convertida antes con `sips`, ver spec migracion-desde-lovable) y cambia las claves en `installation_evidence`.
 * No borra los .heic de S3: si algo sale mal basta con volver a poner las claves originales.
 *
 *   NODE_ENV=prod pnpm ts-node -r tsconfig-paths/register scripts/heic-to-jpg-keys.ts <carpeta-jpg>            # ENSAYO
 *   NODE_ENV=prod pnpm ts-node -r tsconfig-paths/register scripts/heic-to-jpg-keys.ts <carpeta-jpg> --apply    # real
 *
 * <carpeta-jpg> contiene los JPG con la misma ruta que su clave (`evidencias/<orden>/<archivo>.jpg`).
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { ConfigService } from '@nestjs/config';
import { AppDS } from '../src/config/data.source';
import { S3Storage } from '../src/files/s3.storage';

const main = async () => {
  const [dir, ...flags] = process.argv.slice(2);
  if (!dir) throw new Error('Uso: heic-to-jpg-keys.ts <carpeta-jpg> [--apply]');
  const apply = flags.includes('--apply');

  await AppDS.initialize();
  try {
    const rows: { id: string; photoKeys: string[]; beforePhotoKeys: string[] }[] = await AppDS.query(
      `select id, "photoKeys", "beforePhotoKeys" from installation_evidence
       where exists (select 1 from unnest("photoKeys" || "beforePhotoKeys") k where k ilike '%.heic')`,
    );
    const heic = [...new Set(rows.flatMap((r) => [...r.photoKeys, ...r.beforePhotoKeys]).filter((k) => /\.heic$/i.test(k)))];
    const jpgOf = (k: string) => k.replace(/\.heic$/i, '.jpg');
    const missing = heic.filter((k) => !existsSync(join(dir, jpgOf(k))));
    console.log(`${rows.length} filas con HEIC · ${heic.length} claves distintas · faltan en disco: ${missing.length}`);
    if (missing.length) throw new Error(`Falta el JPG de: ${missing.slice(0, 3).join(', ')}…`);
    if (!apply) return console.log('ENSAYO: no se subió ni cambió nada. Repite con --apply.');

    const cfg = new ConfigService();
    const need = (k: string) => cfg.get<string>(k) || process.env[k] || (() => { throw new Error(`Falta ${k}`); })();
    const s3 = new S3Storage({ region: need('AWS_REGION'), bucket: need('AWS_S3_BUCKET'), accessKeyId: need('AWS_ACCESS_KEY_ID'), secretAccessKey: need('AWS_SECRET_ACCESS_KEY') });

    // 1) Subir y verificar cada JPG antes de tocar la base
    for (const k of heic) {
      const body = readFileSync(join(dir, jpgOf(k)));
      await s3.put({ key: jpgOf(k), body, mime: 'image/jpeg' });
      if ((await s3.head(jpgOf(k)))?.sizeBytes !== body.length) throw new Error(`Tamaño distinto en S3: ${jpgOf(k)}`);
    }
    console.log(`✓ ${heic.length} JPG subidos y verificados en S3`);

    // 2) Cambiar las claves en una sola transacción
    await AppDS.transaction(async (m) => {
      for (const r of rows) {
        const fix = (a: string[]) => a.map((k) => (/\.heic$/i.test(k) ? jpgOf(k) : k));
        await m.query(`update installation_evidence set "photoKeys" = $1, "beforePhotoKeys" = $2 where id = $3`, [fix(r.photoKeys), fix(r.beforePhotoKeys), r.id]);
      }
      const [{ n }] = await m.query(`select count(*)::int n from installation_evidence where exists (select 1 from unnest("photoKeys" || "beforePhotoKeys") k where k ilike '%.heic')`);
      if (n !== 0) throw new Error(`Quedaron ${n} filas con .heic: se revierte`);
    });
    console.log(`✓ ${rows.length} filas actualizadas. Los .heic originales siguen en S3.`);
  } finally {
    await AppDS.destroy();
  }
};

main().catch((e) => { console.error(`\n✗ ${e.message}`); process.exit(1); });
