export class ApiError extends Error {
  status: number;
  details: Array<{ field: string; message: string }> | null;

  constructor(status: number, message: string, details: Array<{ field: string; message: string }> | null = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method: init.method ?? 'GET',
    headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let details: Array<{ field: string; message: string }> | null = null;
    try {
      const payload = await response.json();
      message = payload.error ?? message;
      details = Array.isArray(payload.details) ? payload.details : null;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(response.status, message, details);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  dashboard: () => request<any>('/api/dashboard'),

  students: () => request<{ students: any[]; total: number }>('/api/students'),
  createStudent: (body: unknown) => request<{ student: any }>('/api/students', { method: 'POST', body }),
  updateStudent: (id: string, body: unknown) => request<{ student: any }>(`/api/students/${id}`, { method: 'PUT', body }),
  deleteStudent: (id: string) => request<{ ok: true }>(`/api/students/${id}`, { method: 'DELETE' }),
  importStudents: (csv: string) => request<any>('/api/students/import', { method: 'POST', body: { csv } }),

  halls: () => request<{ halls: any[] }>('/api/halls'),
  createHall: (body: unknown) => request<{ hall: any }>('/api/halls', { method: 'POST', body }),
  updateHall: (id: string, body: unknown) => request<{ hall: any }>(`/api/halls/${id}`, { method: 'PUT', body }),
  deleteHall: (id: string) => request<{ ok: true }>(`/api/halls/${id}`, { method: 'DELETE' }),
  setBlockedSeats: (id: string, positions: Array<{ row: number; col: number }>) =>
    request<{ hall: any }>(`/api/halls/${id}/blocked`, { method: 'PUT', body: { positions } }),

  exams: () => request<{ examinations: any[]; total: number }>('/api/exams'),
  exam: (id: string) => request<any>(`/api/exams/${id}`),
  createExam: (body: unknown) => request<{ examination: any; autoRegistered: number }>('/api/exams', { method: 'POST', body }),
  updateExam: (id: string, body: unknown) =>
    request<{ examination: any; allocationCleared: boolean }>(`/api/exams/${id}`, { method: 'PUT', body }),
  deleteExam: (id: string) => request<{ ok: true }>(`/api/exams/${id}`, { method: 'DELETE' }),
  addRegistrations: (id: string, body: { studentIds?: string[]; auto?: boolean }) =>
    request<{ registered: number; added: number }>(`/api/exams/${id}/registrations`, { method: 'POST', body }),
  removeRegistration: (examId: string, studentId: string) =>
    request<{ registered: number }>(`/api/exams/${examId}/registrations/${studentId}`, { method: 'DELETE' }),
  clearRegistrations: (id: string) => request<{ registered: number }>(`/api/exams/${id}/registrations`, { method: 'DELETE' }),

  allocate: (id: string, body: { separationMode?: string; seatSpacing?: number } = {}) =>
    request<{ report: any; allocations: any[]; unallocated: any[] }>(`/api/exams/${id}/allocate`, { method: 'POST', body }),
  allocation: (id: string) => request<any>(`/api/exams/${id}/allocation`),
  clearAllocation: (id: string) => request<{ ok: true }>(`/api/exams/${id}/allocation`, { method: 'DELETE' }),
  seating: (examId: string, hallId: string) => request<any>(`/api/exams/${examId}/seating?hallId=${hallId}`),

  duties: (examId: string) => request<{ plan: any }>(`/api/exams/${examId}/duties`),
  assignDuties: (examId: string) => request<{ plan: any }>(`/api/exams/${examId}/duties/assign`, { method: 'POST', body: {} }),
  clearDuties: (examId: string) => request<{ plan: any }>(`/api/exams/${examId}/duties`, { method: 'DELETE' }),
  manualDuty: (examId: string, hallId: string, invigilatorId: string) =>
    request<{ plan: any }>(`/api/exams/${examId}/duties/manual`, { method: 'POST', body: { hallId, invigilatorId } }),

  invigilators: () => request<{ invigilators: any[]; total: number; available: number; totalDuties: number }>('/api/invigilators'),
  createInvigilator: (body: unknown) => request<{ invigilator: any }>('/api/invigilators', { method: 'POST', body }),
  updateInvigilator: (id: string, body: unknown) => request<{ invigilator: any }>(`/api/invigilators/${id}`, { method: 'PUT', body }),
  deleteInvigilator: (id: string) => request<{ ok: true }>(`/api/invigilators/${id}`, { method: 'DELETE' }),
  addUnavailability: (id: string, body: unknown) =>
    request<{ unavailability: any[] }>(`/api/invigilators/${id}/unavailability`, { method: 'POST', body }),
  removeUnavailability: (id: string, slotId: string) =>
    request<{ unavailability: any[] }>(`/api/invigilators/${id}/unavailability/${slotId}`, { method: 'DELETE' }),

  reports: () => request<{ reports: any[]; types: Array<{ type: string; label: string }> }>('/api/reports'),

  aiStatus: () => request<any>('/api/ai/status'),
  insights: () => request<{ insights: any[]; mode: string }>('/api/ai/insights'),
  chat: (messages: Array<{ role: string; content: string }>) =>
    request<{ reply: string; mode: string; model: string; notice?: string }>('/api/ai/chat', {
      method: 'POST',
      body: { messages },
    }),

  settings: () => request<any>('/api/settings'),
  updateSettings: (body: unknown) => request<any>('/api/settings', { method: 'PUT', body }),
  loadDemo: () => request<any>('/api/settings/demo/load', { method: 'POST', body: {} }),
  clearDemo: () => request<any>('/api/settings/demo', { method: 'DELETE' }),
  eraseAll: () => request<any>('/api/settings/data', { method: 'DELETE', body: { confirm: 'DELETE ALL DATA' } }),
};

/** Triggers a browser download for a generated PDF (server sets Content-Disposition). */
export function downloadPdf(type: string, params: { examId?: string; hallId?: string }) {
  const query = new URLSearchParams();
  if (params.examId) query.set('examId', params.examId);
  if (params.hallId) query.set('hallId', params.hallId);
  const link = document.createElement('a');
  link.href = `/api/reports/pdf/${type}?${query.toString()}`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}
