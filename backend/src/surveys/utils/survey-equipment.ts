import { SERVICE_TYPE } from '../../constants/orders';
import { SurveyMeasurement } from '../entities/survey.entity';

/** Forma de un levantamiento de la plataforma anterior (columnas viejas y nuevas). */
export interface LegacySurvey {
  tipos_equipo?: string[] | null;
  tipo_equipo?: string | null;
  tipo_piso?: string | null;
  medidas?: unknown;
  ancho_vano?: string | null;
  alto_vano?: string | null;
  ancho_vano_m?: number | string | null;
  alto_vano_m?: number | string | null;
}

/** Equipos del levantamiento; usa la columna antigua si la nueva está vacía (migración de datos). */
export const equipmentOf = (survey: LegacySurvey | null | undefined): string[] => {
  if (!survey) return [];
  const list = (survey.tipos_equipo ?? []).filter(Boolean);
  if (list.length) return list;
  const legacy = survey.tipo_equipo ?? survey.tipo_piso;
  return legacy ? [legacy] : [];
};

/** Medidas del levantamiento; usa ancho/alto antiguos si la lista está vacía (migración de datos). */
export const measurementsOf = (survey: LegacySurvey | null | undefined): SurveyMeasurement[] => {
  if (!survey) return [];
  const raw = Array.isArray(survey.medidas) ? survey.medidas : [];
  const list = raw
    .map((m) => {
      const o = (m ?? {}) as Record<string, unknown>;
      return { width: String(o['ancho'] ?? ''), height: String(o['alto'] ?? ''), equipment: String(o['equipo'] ?? '') };
    })
    .filter((m) => m.width.trim() || m.height.trim());
  if (list.length) return list;
  const width = survey.ancho_vano ?? (survey.ancho_vano_m != null ? String(survey.ancho_vano_m) : '');
  const height = survey.alto_vano ?? (survey.alto_vano_m != null ? String(survey.alto_vano_m) : '');
  return width || height ? [{ width, height, equipment: '' }] : [];
};

export const isCompleteMeasurement = (m: SurveyMeasurement): boolean => m.width.trim() !== '' && m.height.trim() !== '';

/** Accesorios y refacciones no llevan medidas de vano. */
export const needsMeasurements = (serviceType: SERVICE_TYPE): boolean => serviceType !== SERVICE_TYPE.ACCESSORIES_SALE;

/** Pieza de una venta de accesorios: se guarda en `equipmentTypes` como "2 × Control remoto". */
export interface AccessoryPiece {
  piece: string;
  quantity: string;
}

export const pieceToText = (p: AccessoryPiece): string => {
  const n = Number(p.quantity) > 0 ? Math.round(Number(p.quantity)) : 1;
  return `${n} × ${p.piece.trim()}`;
};

export const textToPiece = (text: string): AccessoryPiece => {
  const m = /^(\d+)\s*×\s*(.+)$/.exec(text.trim());
  return m ? { quantity: m[1] ?? '1', piece: m[2] ?? '' } : { quantity: '1', piece: text.trim() };
};

/** Tipos de servicio de la plataforma anterior (texto libre) → enum. */
export const fromLegacyServiceType = (value: string | null | undefined): SERVICE_TYPE => {
  switch (value) {
    case 'Venta de Accesorios / Refacciones':
      return SERVICE_TYPE.ACCESSORIES_SALE;
    case 'Mantenimiento / Reparación':
      return SERVICE_TYPE.MAINTENANCE;
    default:
      return SERVICE_TYPE.EQUIPMENT_SALE;
  }
};
