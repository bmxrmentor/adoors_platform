/** Minúsculas y sin acentos: "Dirección" coincide con "direccion". */
export const normalize = (text: string | null | undefined): string =>
  (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** ¿Alguno de los campos contiene la búsqueda? Teléfonos: compara solo dígitos. */
export const matchesSearch = (query: string, fields: Array<string | null | undefined>): boolean => {
  const q = normalize(query).trim();
  if (!q) return true;
  const digits = q.replace(/\D/g, '');
  return fields.some((f) => {
    const n = normalize(f);
    return n.includes(q) || (digits.length >= 3 && n.replace(/\D/g, '').includes(digits));
  });
};
