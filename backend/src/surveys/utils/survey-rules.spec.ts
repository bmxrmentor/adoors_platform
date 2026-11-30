import { SERVICE_TYPE } from '../../constants/orders';
import { MSG_NO_EQUIPMENT, MSG_NO_MEASUREMENTS, MSG_PARTIAL_MEASUREMENT, cleanSurvey, surveyIssue } from './survey-rules';

const m = (width: string, height: string, equipment = '') => ({ width, height, equipment });

describe('reglas del levantamiento', () => {
  it('pide al menos un equipo', () => {
    expect(surveyIssue(SERVICE_TYPE.EQUIPMENT_SALE, [], [m('3', '2')])).toBe(MSG_NO_EQUIPMENT);
    expect(surveyIssue(SERVICE_TYPE.EQUIPMENT_SALE, ['  '], [m('3', '2')])).toBe(MSG_NO_EQUIPMENT);
  });
  it('equipo y mantenimiento piden una medida completa; texto libre vale ("2 m 50")', () => {
    expect(surveyIssue(SERVICE_TYPE.EQUIPMENT_SALE, ['Puerta'], [])).toBe(MSG_NO_MEASUREMENTS);
    expect(surveyIssue(SERVICE_TYPE.MAINTENANCE, ['Puerta'], [m('', '')])).toBe(MSG_NO_MEASUREMENTS);
    expect(surveyIssue(SERVICE_TYPE.EQUIPMENT_SALE, ['Puerta'], [m('3.20', '2 m 50')])).toBeNull();
  });
  it('una medida a medias es error aunque haya otra completa', () => {
    expect(surveyIssue(SERVICE_TYPE.EQUIPMENT_SALE, ['Puerta'], [m('3', '2'), m('3', '')])).toBe(MSG_PARTIAL_MEASUREMENT);
  });
  it('accesorios no llevan medidas', () => {
    expect(surveyIssue(SERVICE_TYPE.ACCESSORIES_SALE, ['2 × Control remoto'], [])).toBeNull();
    expect(cleanSurvey(SERVICE_TYPE.ACCESSORIES_SALE, ['2 × Control remoto'], [m('3', '2')]).measurements).toEqual([]);
  });
  it('limpia espacios y descarta filas vacías', () => {
    expect(cleanSurvey(SERVICE_TYPE.EQUIPMENT_SALE, [' Puerta ', ''], [m(' 3 ', ' 2 ', ' A '), m('', '')])).toEqual({
      equipmentTypes: ['Puerta'],
      measurements: [m('3', '2', 'A')],
    });
  });
});
