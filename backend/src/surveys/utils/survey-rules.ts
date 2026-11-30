import { SERVICE_TYPE } from '../../constants/orders';
import { SurveyMeasurement } from '../entities/survey.entity';
import { isCompleteMeasurement, needsMeasurements } from './survey-equipment';

export const MSG_NO_EQUIPMENT = 'Agrega al menos un equipo o pieza.';
export const MSG_NO_MEASUREMENTS = 'Agrega al menos una medida con ancho y alto.';
export const MSG_PARTIAL_MEASUREMENT = 'Cada medida necesita ancho y alto.';

/** Qué le falta al levantamiento según el tipo de servicio, o `null` si está bien. Accesorios no llevan medidas. */
export const surveyIssue = (serviceType: SERVICE_TYPE, equipmentTypes: string[], measurements: SurveyMeasurement[]): string | null => {
  if (!equipmentTypes.some((e) => e.trim())) return MSG_NO_EQUIPMENT;
  if (!needsMeasurements(serviceType)) return null;
  if (measurements.some((m) => (m.width.trim() || m.height.trim()) && !isCompleteMeasurement(m))) return MSG_PARTIAL_MEASUREMENT;
  if (!measurements.some(isCompleteMeasurement)) return MSG_NO_MEASUREMENTS;
  return null;
};

/** Limpia lo capturado: sin espacios sobrantes ni medidas vacías; accesorios se guardan sin medidas. */
export const cleanSurvey = (serviceType: SERVICE_TYPE, equipmentTypes: string[], measurements: SurveyMeasurement[]) => ({
  equipmentTypes: equipmentTypes.map((e) => e.trim()).filter(Boolean),
  measurements: needsMeasurements(serviceType)
    ? measurements.map((m) => ({ width: m.width.trim(), height: m.height.trim(), equipment: (m.equipment ?? '').trim() })).filter((m) => m.width || m.height)
    : [],
});
