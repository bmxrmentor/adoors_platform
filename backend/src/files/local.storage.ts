import { createHmac, timingSafeEqual } from 'crypto';
import { promises as fs } from 'fs';
import { dirname, join, resolve } from 'path';
import { assertSafeKey, FileStorage, UploadInstructions } from './file-storage';

const sign = (secret: string, payload: string) => createHmac('sha256', secret).update(payload).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Disco local para desarrollo y e2e (`FILE_DRIVER=local`). Imita a S3: las URLs de subida y de lectura van
 * firmadas (HMAC) y vencen, así el resto del código no distingue el driver.
 */
export class LocalStorage implements FileStorage {
  readonly provider = 'LOCAL' as const;
  private readonly root: string;

  constructor(root = 'uploads', private readonly secret = 'local-dev-secret') {
    this.root = resolve(root);
  }

  private path(key: string) {
    return join(this.root, assertSafeKey(key));
  }

  async createUpload(input: { key: string; mime: string; maxBytes: number }): Promise<UploadInstructions> {
    const exp = Date.now() + 15 * 60_000;
    const sig = sign(this.secret, `up|${input.key}|${exp}|${input.maxBytes}|${input.mime}`);
    const q = new URLSearchParams({ exp: String(exp), max: String(input.maxBytes), mime: input.mime, sig });
    return { method: 'PUT', uploadUrl: `/api/files/local/${encodeURIComponent(assertSafeKey(input.key))}?${q}`, fields: { 'Content-Type': input.mime } };
  }

  /** ¿La firma de subida es válida y vigente? (la usa el controlador local) */
  verifyUpload(key: string, q: { exp?: string; max?: string; mime?: string; sig?: string }): { maxBytes: number } | null {
    if (!q.exp || !q.max || !q.mime || !q.sig || Number(q.exp) < Date.now()) return null;
    return same(sign(this.secret, `up|${key}|${q.exp}|${q.max}|${q.mime}`), q.sig) ? { maxBytes: Number(q.max) } : null;
  }

  verifyRead(key: string, q: { exp?: string; mime?: string; sig?: string }): boolean {
    if (!q.exp || !q.sig || Number(q.exp) < Date.now()) return false;
    return same(sign(this.secret, `get|${key}|${q.exp}|${q.mime ?? ''}`), q.sig);
  }

  async put(input: { key: string; body: Buffer; mime?: string }) {
    const p = this.path(input.key);
    await fs.mkdir(dirname(p), { recursive: true });
    await fs.writeFile(p, input.body);
  }

  async head(key: string) {
    try {
      return { sizeBytes: (await fs.stat(this.path(key))).size, contentType: null };
    } catch {
      return null;
    }
  }

  async readStart(key: string, bytes: number) {
    const h = await fs.open(this.path(key), 'r');
    try {
      const buf = Buffer.alloc(bytes);
      const { bytesRead } = await h.read(buf, 0, bytes, 0);
      return buf.subarray(0, bytesRead);
    } finally {
      await h.close();
    }
  }

  async read(key: string): Promise<Buffer> {
    return fs.readFile(this.path(key));
  }

  async signedUrl(input: { key: string; mime?: string; ttlSeconds?: number }) {
    const exp = Date.now() + (input.ttlSeconds ?? 300) * 1000;
    const mime = input.mime ?? '';
    const q = new URLSearchParams({ exp: String(exp), mime, sig: sign(this.secret, `get|${input.key}|${exp}|${mime}`) });
    return `/api/files/local/${encodeURIComponent(assertSafeKey(input.key))}?${q}`;
  }

  async remove(key: string) {
    await fs.rm(this.path(key), { force: true });
  }
}
