import api from './api';
import type { ServiceType } from '@/utils/labels';

export interface Measurement { width: string; height: string; equipment: string }

export interface Survey {
  id: string;
  equipmentTypes: string[];
  measurements: Measurement[];
  sellerNotes: string | null;
  photoKeys: string[];
  editedByAdmin: boolean;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SurveyResponse { serviceType: ServiceType; survey: Survey | null }

export interface SurveyInput {
  serviceType?: ServiceType;
  equipmentTypes: string[];
  measurements: Measurement[];
  sellerNotes?: string;
  photoKeys: string[];
}

export default {
  get(orderId: string) {
    return api.get<SurveyResponse>(`/orders/${orderId}/survey`);
  },
  save(orderId: string, body: SurveyInput) {
    return api.put<SurveyResponse>(`/orders/${orderId}/survey`, body);
  },
};
