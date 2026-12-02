#!/usr/bin/env python3
"""
Convierte a JPG las fotos .heic de la migración (los navegadores que no son Safari no las muestran).
Solo macOS (usa `sips`). Lee la lista que escribió la migración y deja los JPG con la misma ruta que su clave.

  python3 scripts/convert-heic.py migration-data/export.json.files.json migration-data/files migration-data/jpg

Después: subirlos y cambiar las claves con `scripts/heic-to-jpg-keys.ts <carpeta-jpg> --apply`, y borrar los .heic
de S3 con `scripts/delete-heic-originals.ts` (ver specs/despliegue-y-corte.md §08).
"""
import json, os, subprocess, sys

if len(sys.argv) != 4:
    sys.exit(__doc__)
listing, files_dir, out_dir = sys.argv[1:]

entries = [e for e in json.load(open(listing)) if e['targetKey'].lower().endswith('.heic')]
ok, bad = 0, []
for e in entries:
    src = os.path.join(files_dir, e['bucket'], e['sourcePath'])
    dst = os.path.join(out_dir, e['targetKey'][:-5] + '.jpg')
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    r = subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', '1600', src, '--out', dst], capture_output=True)
    if r.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 0:
        with open(dst, 'rb') as f:
            if f.read(3) == b'\xff\xd8\xff':
                ok += 1
                continue
    bad.append(src)
print(f'HEIC en la lista: {len(entries)} · convertidas: {ok} · fallidas: {len(bad)}')
for b in bad[:10]:
    print('  ✗', b)
sys.exit(1 if bad else 0)
