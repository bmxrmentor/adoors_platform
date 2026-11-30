import { SERVICE_TYPE } from '../../constants/orders';
import {
  equipmentOf,
  fromLegacyServiceType,
  isCompleteMeasurement,
  measurementsOf,
  needsMeasurements,
  pieceToText,
  textToPiece,
} from './survey-equipment';

describe('levantamiento heredado', () => {
  it('usa tipos_equipo y, si está vacío, la columna vieja', () => {
    expect(equipmentOf({ tipos_equipo: ['Puerta seccional'] })).toEqual(['Puerta seccional']);
    expect(equipmentOf({ tipos_equipo: [], tipo_equipo: 'Cortina' })).toEqual(['Cortina']);
    expect(equipmentOf({ tipos_equipo: [], tipo_piso: 'Concreto' })).toEqual(['Concreto']);
    expect(equipmentOf(null)).toEqual([]);
  });

  it('medidas: lista nueva, y si no hay, ancho/alto antiguos', () => {
    expect(measurementsOf({ medidas: [{ ancho: '3', alto: '2.5', equipo: 'A' }] })).toEqual([
      { width: '3', height: '2.5', equipment: 'A' },
    ]);
    expect(measurementsOf({ medidas: [], ancho_vano: '4', alto_vano: '3' })).toEqual([{ width: '4', height: '3', equipment: '' }]);
    expect(measurementsOf({ medidas: [], ancho_vano_m: 5, alto_vano_m: null })).toEqual([{ width: '5', height: '', equipment: '' }]);
    expect(measurementsOf({ medidas: [{ ancho: '', alto: '', equipo: 'x' }] })).toEqual([]);
  });

  it('una medida está completa con ancho y alto', () => {
    expect(isCompleteMeasurement({ width: '3', height: '2', equipment: '' })).toBe(true);
    expect(isCompleteMeasurement({ width: '3', height: ' ', equipment: '' })).toBe(false);
  });
});

describe('accesorios', () => {
  it('no llevan medidas de vano', () => {
    expect(needsMeasurements(SERVICE_TYPE.ACCESSORIES_SALE)).toBe(false);
    expect(needsMeasurements(SERVICE_TYPE.EQUIPMENT_SALE)).toBe(true);
    expect(needsMeasurements(SERVICE_TYPE.MAINTENANCE)).toBe(true);
  });

  it('pieza ↔ texto "2 × Control remoto"', () => {
    expect(pieceToText({ piece: ' Control remoto ', quantity: '2' })).toBe('2 × Control remoto');
    expect(pieceToText({ piece: 'Sensor', quantity: '0' })).toBe('1 × Sensor');
    expect(textToPiece('3 × Fotocelda')).toEqual({ quantity: '3', piece: 'Fotocelda' });
    expect(textToPiece('Motor')).toEqual({ quantity: '1', piece: 'Motor' });
  });

  it('el tipo de servicio de texto libre pasa al enum', () => {
    expect(fromLegacyServiceType('Venta de Accesorios / Refacciones')).toBe(SERVICE_TYPE.ACCESSORIES_SALE);
    expect(fromLegacyServiceType('Mantenimiento / Reparación')).toBe(SERVICE_TYPE.MAINTENANCE);
    expect(fromLegacyServiceType('Venta de Equipo')).toBe(SERVICE_TYPE.EQUIPMENT_SALE);
    expect(fromLegacyServiceType(null)).toBe(SERVICE_TYPE.EQUIPMENT_SALE);
  });
});
