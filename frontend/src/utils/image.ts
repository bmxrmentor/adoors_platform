/** Lado mayor máximo de una foto de comprobante antes de subirla (suficiente para leer un ticket). */
export const MAX_IMAGE_SIDE = 1600;
export const WEBP_QUALITY = 0.82;

/** Tamaño que cabe en `max` por lado, sin deformar ni agrandar. */
export const fitWithin = (width: number, height: number, max = MAX_IMAGE_SIDE): { width: number; height: number } => {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

/** Tipos que el servidor acepta (se valida otra vez por firma de bytes). */
export const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

/**
 * Comprime una foto a WebP en el navegador. Si el navegador no puede (formato raro, sin canvas), devuelve el
 * original: la subida sigue siendo válida mientras sea uno de los tipos permitidos.
 */
export const compressToWebp = async (file: File): Promise<File> => {
  if (!file.type.startsWith('image/') || file.type === 'image/webp') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', WEBP_QUALITY));
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
  } catch {
    return file;
  }
};
