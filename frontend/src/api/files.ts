import api from './api';

export type FilePurpose = 'PAYMENT_RECEIPT' | 'DOCUMENT' | 'CLIENT_QUOTE' | 'SURVEY_PHOTO' | 'EVIDENCE_PHOTO' | 'ORDER_QUOTE';

export type UploadInstructions = { method: 'POST_FORM' | 'PUT'; uploadUrl: string; fields: Record<string, string> };

export default {
  sign(body: { purpose: FilePurpose; ownerId: string; mime: string; category?: string }) {
    return api.post<{ key: string; upload: UploadInstructions; maxBytes: number }>('/files/sign', body);
  },
  url(key: string) {
    return api.get<{ url: string; expiresInSeconds: number }>('/files/url', { params: { key } });
  },
};
