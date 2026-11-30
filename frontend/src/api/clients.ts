import api from './api';

const resource = '/clients';

export interface ClientRow {
  id: string;
  businessName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  seller: { id: string; fullName: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClientList {
  items: ClientRow[];
  total: number;
  page: number;
  limit: number;
}

export interface ClientInput {
  businessName: string;
  phone?: string;
  email?: string;
  address?: string;
  sellerId?: string;
}

export default {
  list(params: { q?: string; sellerId?: string; page?: number; limit?: number } = {}) {
    return api.get<ClientList>(resource, { params });
  },
  get(id: string) {
    return api.get<ClientRow>(`${resource}/${id}`);
  },
  create(payload: ClientInput) {
    return api.post<ClientRow>(resource, payload);
  },
  update(id: string, payload: Partial<ClientInput>) {
    return api.patch<ClientRow>(`${resource}/${id}`, payload);
  },
};
