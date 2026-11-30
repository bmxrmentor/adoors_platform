/**
 * Descarga los archivos de Storage de la plataforma anterior a una carpeta de tu computadora.
 * Se ejecuta en el NAVEGADOR (Chrome/Edge), dentro de la app de Lovable ya abierta y con sesión
 * iniciada con un usuario ADMIN. No modifica el proyecto de Lovable ni escribe nada en Supabase:
 * solo pide URLs firmadas de lectura con tu propia sesión.
 *
 * Uso: ver specs/migracion-desde-lovable.md §06 paso 7.
 * Es reanudable: si se corta, vuelve a correrlo y salta lo que ya existe en la carpeta.
 */
(() => {
  const PUBLISHABLE_KEY = 'sb_publishable_QUMPHs4HVPEyAKuSh2QBaQ_P3cJpTii'; // llave pública (la misma que el navegador ya usa)
  const tokenKey = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
  if (!tokenKey) return alert('No hay sesión de Supabase en esta pestaña. Inicia sesión como ADMIN y vuelve a pegar el script.');
  const ref = tokenKey.slice(3, -'-auth-token'.length);
  const BASE = `https://${ref}.supabase.co`;
  const session = JSON.parse(localStorage.getItem(tokenKey));
  const headers = { apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' };

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:99999;top:12px;right:12px;background:#fff;color:#000;border:2px solid #2D438F;padding:12px;font:14px sans-serif;max-width:340px';
  box.innerHTML = '<b>Descarga de archivos</b><br>1) Elige storage.json<br><input type="file" id="adf" accept=".json"><br><br>2) <button id="adb">Elegir carpeta y descargar</button><pre id="adl" style="white-space:pre-wrap;max-height:200px;overflow:auto"></pre>';
  document.body.appendChild(box);
  const log = (t) => { const el = box.querySelector('#adl'); el.textContent = t; };

  const findArray = (v) => Array.isArray(v) ? (v.length && v[0] && !('bucket' in v[0]) ? findArray(Object.values(v[0])[0]) : v)
    : v && typeof v === 'object' ? findArray(Object.values(v)[0]) : [];

  box.querySelector('#adb').onclick = async () => {
    const f = box.querySelector('#adf').files[0];
    if (!f) return log('Primero elige storage.json');
    const files = findArray(JSON.parse(await f.text()));
    const root = await window.showDirectoryPicker({ mode: 'readwrite' });
    let done = 0, skipped = 0; const failed = [];

    const dirFor = async (bucket, name) => {
      let d = await root.getDirectoryHandle(bucket, { create: true });
      const parts = name.split('/'); const file = parts.pop();
      for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
      return { d, file };
    };
    const exists = async (d, file, size) => {
      try { const h = await d.getFileHandle(file); return (await h.getFile()).size === size; } catch { return false; }
    };

    const byBucket = {};
    files.forEach((x) => (byBucket[x.bucket] ||= []).push(x));
    for (const [bucket, list] of Object.entries(byBucket)) {
      for (let i = 0; i < list.length; i += 40) {
        const chunk = list.slice(i, i + 40);
        const res = await fetch(`${BASE}/storage/v1/object/sign/${bucket}`, {
          method: 'POST', headers, body: JSON.stringify({ expiresIn: 3600, paths: chunk.map((c) => c.name) }),
        });
        const signed = await res.json();
        if (!Array.isArray(signed)) { chunk.forEach((c) => failed.push(`${bucket}/${c.name}: ${JSON.stringify(signed)}`)); continue; }
        await Promise.all(signed.map(async (s, k) => {
          const c = chunk[k];
          try {
            if (s.error || !s.signedURL) throw new Error(s.error || 'sin URL firmada');
            const { d, file } = await dirFor(bucket, c.name);
            if (await exists(d, file, c.size)) { skipped++; return; }
            const r = await fetch(`${BASE}/storage/v1${s.signedURL}`);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const w = await (await d.getFileHandle(file, { create: true })).createWritable();
            await r.body.pipeTo(w);
            done++;
          } catch (e) { failed.push(`${bucket}/${c.name}: ${e.message}`); }
        }));
        log(`${bucket}: ${Math.min(i + 40, list.length)}/${list.length}\nDescargados ${done} · ya estaban ${skipped} · fallidos ${failed.length}`);
      }
    }
    log(`LISTO. Descargados ${done} · ya estaban ${skipped} · fallidos ${failed.length} de ${files.length}\n` + failed.slice(0, 20).join('\n'));
    console.log('Fallidos:', failed);
  };
})();
