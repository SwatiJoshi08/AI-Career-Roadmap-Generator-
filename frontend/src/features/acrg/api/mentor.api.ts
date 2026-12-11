import { apiClient } from '../../../lib/http/apiClient';

export const mentorApi = {
  getDashboard: async () => {
    const res = await apiClient.get('/mentor/dashboard');
    return res.data;
  },
  getQueue: async (params: { status?: string; search?: string; page?: number; limit?: number }) => {
    const res = await apiClient.get('/mentor/queue', { params });
    return res.data;
  },
  getUpdateDetail: async (id: string) => {
    const res = await apiClient.get(`/mentor/updates/${id}`);
    return res.data;
  },
  reviewUpdate: async (
    id: string,
    payload: { decision: 'approve' | 'request_changes'; feedback: string; completeMilestone?: boolean }
  ) => {
    const res = await apiClient.post(`/mentor/updates/${id}/review`, payload);
    return res.data;
  },
  getStudents: async (params: { search?: string; page?: number; limit?: number }) => {
    const res = await apiClient.get('/mentor/students', { params });
    return res.data;
  },
  getStudentDetail: async (studentId: string) => {
    const res = await apiClient.get(`/mentor/students/${studentId}`);
    return res.data;
  },
  getHistory: async (params: { page?: number; limit?: number }) => {
    const res = await apiClient.get('/mentor/history', { params });
    return res.data;
  },
  getNotes: async (studentId: string) => {
    const res = await apiClient.get(`/mentor/students/${studentId}/notes`);
    return res.data;
  },
  addNote: async (studentId: string, note: string) => {
    const res = await apiClient.post(`/mentor/students/${studentId}/notes`, { note });
    return res.data;
  },
};
