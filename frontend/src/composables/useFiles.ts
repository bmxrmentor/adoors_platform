import filesApi, { type FilePurpose } from '@/api/files';
import { ALLOWED_MIME, compressToWebp } from '@/utils/image';

export interface UploadInput {
  file: File;
  purpose: FilePurpose;
  /** Orden (comprobantes), usuario (documentos) o cliente (cotizaciones) */
  ownerId: string;
  category?: string;
  /** 0–100 mientras sube */
  onProgress?: (percent: number) => void;
}

/** XHR (y no fetch) porque es lo que reporta el avance de la subida. */
const send = (method: string, url: string, body: XMLHttpRequestBodyInit, headers: Record<string, string>, onProgress?: (p: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('No se pudo subir el archivo. Intenta de nuevo.')));
    xhr.onerror = () => reject(new Error('No se pudo subir el archivo. Revisa tu conexión e intenta de nuevo.'));
    xhr.send(body);
  });

/**
 * Sube un archivo directo al almacenamiento (el archivo no pasa por Nest): pide la firma, sube y devuelve la
 * CLAVE que se guarda en el registro. Las fotos se comprimen a WebP antes de salir del navegador.
 */
export const uploadFile = async ({ file, purpose, ownerId, category, onProgress }: UploadInput): Promise<{ key: string; file: File }> => {
  const prepared = ['PAYMENT_RECEIPT', 'SURVEY_PHOTO', 'EVIDENCE_PHOTO'].includes(purpose) ? await compressToWebp(file) : file;
  if (!ALLOWED_MIME.includes(prepared.type)) throw new Error('Ese tipo de archivo no está permitido. Usa PDF o una foto (JPG, PNG o WebP).');
  const { data } = await filesApi.sign({ purpose, ownerId, mime: prepared.type, category });
  if (prepared.size > data.maxBytes) throw new Error(`El archivo pesa demasiado (máximo ${Math.round(data.maxBytes / 1024 / 1024)} MB).`);

  const { method, uploadUrl, fields } = data.upload;
  if (method === 'POST_FORM') {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.append(k, v));
    form.append('file', prepared); // S3 exige que el archivo sea el último campo
    await send('POST', uploadUrl, form, {}, onProgress);
  } else {
    await send('PUT', uploadUrl, prepared, { ...fields, 'X-Requested-With': 'adoors' }, onProgress);
  }
  return { key: data.key, file: prepared };
};

/**
 * Abre un archivo en otra pestaña con una URL firmada de 5 minutos. La pestaña se abre antes de pedir la URL
 * para que el navegador no la bloquee como ventana emergente.
 */
export const openFile = async (key: string): Promise<void> => {
  const tab = window.open('', '_blank');
  if (tab) tab.opener = null;
  try {
    const { data } = await filesApi.url(key);
    if (tab) tab.location.href = data.url;
    else window.location.href = data.url;
  } catch (e) {
    tab?.close();
    throw e;
  }
};
