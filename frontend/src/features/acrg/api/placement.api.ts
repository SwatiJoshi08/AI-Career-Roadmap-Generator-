import { apiClient } from '../../../lib/http/apiClient';

export const placementApi = {
  getAnalytics: async () => {
    const res = await apiClient.get('/placement/analytics');
    return res.data;
  },
  getInsights: async () => {
    const res = await apiClient.get('/placement/insights');
    return res.data;
  },
  getStudents: async (params: {
    search?: string;
    targetRole?: string;
    roadmapStatus?: string;
    readinessBand?: string;
    mentorApprovalStatus?: string;
    sortBy?: string;
    sortOrder?: string;
    page?: number;
    limit?: number;
  }) => {
    const res = await apiClient.get('/placement/students', { params });
    return res.data;
  },
  getStudentDetail: async (id: string) => {
    const res = await apiClient.get(`/placement/students/${id}`);
    return res.data;
  },
  getReports: async () => {
    const res = await apiClient.get('/placement/reports');
    return res.data;
  },
  exportReport: async (
    payload: {
      format: 'csv' | 'json';
      anonymized?: boolean;
      columns?: string[];
      filters?: Record<string, any>;
    },
    idempotencyKey: string
  ) => {
    const res = await apiClient.post('/placement/reports/export', payload, {
      headers: { 'x-idempotency-key': idempotencyKey },
    });
    return res.data;
  },
  shareReport: async (payload: {
    reportId: string;
    sharedWithEmail?: string;
    expiresInHours?: number;
  }) => {
    const res = await apiClient.post('/placement/reports/share', payload);
    return res.data;
  },
  downloadReport: async (id: string) => {
    const res = await apiClient.get(`/placement/reports/${id}/download`, { responseType: 'blob' });
    return res.data;
  },
  deleteReport: async (id: string) => {
    const res = await apiClient.delete(`/placement/reports/${id}`);
    return res.data;
  },
  revokeShare: async (token: string) => {
    const res = await apiClient.post(`/placement/reports/shared/${token}/revoke`, {});
    return res.data;
  },
  getAuthorizedUsers: async () => {
    const res = await apiClient.get('/placement/authorized-users');
    return res.data;
  },
};
