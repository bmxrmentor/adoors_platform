import api from './api';

export type DocumentCategory = 'CATALOGS' | 'GUIDES' | 'PRICES' | 'OTHER';

export interface DocumentRow {
  id: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  fileKey: string;
  fileName: string | null;
  sizeBytes: number | null;
  uploadedByName: string | null;
  createdAt: string;
}

export interface QuoteRow {
  id: string;
  clientId: string;
  fileName: string;
  fileKey: string;
  createdAt: string;
  shareExpiresAt: string | null;
  shared: boolean;
}

export default {
  list(params: { q?: string; category?: DocumentCategory } = {}) {
    return api.get<{ items: DocumentRow[] }>('/documents', { params });
  },
  create(body: { title: string; description?: string; category: DocumentCategory; fileKey: string; fileName: string }) {
    return api.post<DocumentRow>('/documents', body);
  },
  remove(id: string) {
    return api.delete(`/documents/${id}`);
  },
  quotes(clientId: string) {
    return api.get<{ items: QuoteRow[] }>(`/clients/${clientId}/quotes`);
  },
  createQuote(clientId: string, body: { fileKey: string; fileName: string }) {
    return api.post<QuoteRow>(`/clients/${clientId}/quotes`, body);
  },
  removeQuote(id: string) {
    return api.delete(`/quotes/${id}`);
  },
  share(id: string, days?: number) {
    return api.post<{ url: string; expiresAt: string }>(`/quotes/${id}/share`, days ? { days } : {});
  },
};
