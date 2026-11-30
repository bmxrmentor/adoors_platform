/** Importar un contacto del celular al capturar un cliente. Todo se procesa en el navegador. */

export interface PickedContact { name: string; phone: string; email: string; company: string }

/** Teléfono a 10 dígitos de México cuando se puede (quita +52, 521, espacios y guiones); otra longitud se conserva. */
export function normalizePhone(raw: string): string {
  const d = (raw ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('521')) return d.slice(3);
  if (d.length === 12 && d.startsWith('52')) return d.slice(2);
  return d.length ? d : (raw ?? '').trim();
}

const unescapeVcard = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

/** Lee solo el primer contacto de un .vcf. `count` dice cuántos traía, para avisar. */
export function parseVcard(text: string): (PickedContact & { count: number }) | null {
  const parts = text.replace(/\r\n[ \t]/g, '').split(/BEGIN:VCARD/i);
  const block = parts[1];
  if (!block) return null;
  let fn = '', n = '', org = '', email = '';
  const tels: { value: string; cell: boolean }[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (/^END:VCARD/i.test(line)) break;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i).toUpperCase();
    const value = line.slice(i + 1);
    const key = (head.split(';')[0] ?? '').replace(/^ITEM\d+\./, '');
    if (key === 'FN') fn = unescapeVcard(value);
    else if (key === 'N') n = value.split(';').slice(0, 2).reverse().map(unescapeVcard).filter(Boolean).join(' ');
    else if (key === 'ORG') org = unescapeVcard(value.split(';')[0] ?? '');
    else if (key === 'EMAIL' && !email) email = unescapeVcard(value);
    else if (key === 'TEL') tels.push({ value: unescapeVcard(value.replace(/^tel:/i, '')), cell: /CELL|IPHONE|MOBILE/.test(head) });
  }
  const tel = tels.find((t) => t.cell) ?? tels[0];
  const name = fn || n;
  if (!name && !tel && !email) return null;
  return { name, phone: tel ? normalizePhone(tel.value) : '', email, company: org, count: parts.length - 1 };
}

interface ContactsManager { select: (props: string[], opts?: { multiple?: boolean }) => Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>> }

/** Chrome en Android abre la agenda del celular; iPhone y escritorio no. */
export const canPickContacts = () =>
  typeof navigator !== 'undefined' && 'contacts' in navigator && typeof window !== 'undefined' && 'ContactsManager' in window;

export async function pickPhoneContact(): Promise<PickedContact | null> {
  const mgr = (navigator as unknown as { contacts: ContactsManager }).contacts;
  const [c] = await mgr.select(['name', 'tel', 'email'], { multiple: false });
  if (!c) return null;
  return { name: (c.name?.[0] ?? '').trim(), phone: normalizePhone(c.tel?.[0] ?? ''), email: (c.email?.[0] ?? '').trim(), company: '' };
}
