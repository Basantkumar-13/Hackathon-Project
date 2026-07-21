const API_BASE = 'http://localhost:8000/api';

interface RequestOptions {
  method?: string;
  body?: any;
  headers?: Record<string, string>;
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const token = localStorage.getItem('opsmind_token');
  const headers: Record<string, string> = {
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    method: options.method || 'GET',
    headers,
  };

  if (options.body) {
    if (options.body instanceof FormData) {
      config.body = options.body;
    } else {
      headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(options.body);
    }
  }

  const response = await fetch(`${API_BASE}${endpoint}`, config);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(error.detail || `HTTP ${response.status}`);
  }

  return response.json();
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<any>('/auth/login', { method: 'POST', body: { email, password } }),
    register: (data: any) =>
      request<any>('/auth/register', { method: 'POST', body: data }),
    me: () => request<any>('/auth/me'),
  },

  documents: {
    upload: (file: File, category?: string, department?: string) => {
      const formData = new FormData();
      formData.append('file', file);
      const params = new URLSearchParams();
      if (category) params.append('category', category);
      if (department) params.append('department', department);
      const query = params.toString() ? `?${params.toString()}` : '';
      return request<any>(`/documents/upload${query}`, { method: 'POST', body: formData });
    },
    list: (page = 1, pageSize = 20) =>
      request<any>(`/documents/?page=${page}&page_size=${pageSize}`),
    get: (id: number) => request<any>(`/documents/${id}`),
    getEntities: (id: number) => request<any>(`/documents/${id}/entities`),
    delete: (id: number) => request<any>(`/documents/${id}`, { method: 'DELETE' }),
    reprocess: (id: number) => request<any>(`/documents/${id}/reprocess`, { method: 'POST' }),
  },

  knowledgeGraph: {
    get: (params?: Record<string, string>) => {
      const query = params ? `?${new URLSearchParams(params).toString()}` : '';
      return request<any>(`/knowledge-graph/${query}`);
    },
    getNeighbors: (nodeId: number, depth = 1, documentId?: number) => {
      const docQuery = documentId ? `&document_id=${documentId}` : '';
      return request<any>(`/knowledge-graph/node/${nodeId}/neighbors?depth=${depth}${docQuery}`);
    },
    getNodeTypes: () => request<any>('/knowledge-graph/node-types'),
    getRelationshipTypes: () => request<any>('/knowledge-graph/relationship-types'),
    getNodeSummary: (nodeId: number) => request<any>(`/knowledge-graph/node/${nodeId}/summary`),
  },

  copilot: {
    query: (data: { query: string; include_graph?: boolean; include_tribal?: boolean; context_filters?: Record<string, any> }) =>
      request<any>('/copilot/query', { method: 'POST', body: data }),
    history: () => request<any>('/copilot/history'),
  },

  compliance: {
    check: () => request<any>('/compliance/check', { method: 'POST' }),
    summary: () => request<any>('/compliance/summary'),
  },

  incidents: {
    create: (data: any) => request<any>('/incidents/', { method: 'POST', body: data }),
    list: (skip = 0, limit = 50) => request<any>(`/incidents/?skip=${skip}&limit=${limit}`),
    findSimilar: (id: number) => request<any>(`/incidents/${id}/similar`),
    rca: (data: any) => request<any>('/incidents/rca', { method: 'POST', body: data }),
  },

  memory: {
    addOperational: (data: any) => request<any>('/memory/operational', { method: 'POST', body: data }),
    listOperational: () => request<any>('/memory/operational'),
    searchOperational: (q: string) => request<any>(`/memory/operational/search?q=${encodeURIComponent(q)}`),
    addTribal: (data: any) => request<any>('/memory/tribal', { method: 'POST', body: data }),
    listTribal: () => request<any>('/memory/tribal'),
    searchTribal: (q: string) => request<any>(`/memory/tribal/search?q=${encodeURIComponent(q)}`),
  },

  analytics: {
    summary: () => request<any>('/analytics/summary'),
    freshness: () => request<any>('/analytics/knowledge-freshness'),
    conflicts: () => request<any>('/analytics/version-conflicts'),
    impact: (data: any) => request<any>('/analytics/impact-simulation', { method: 'POST', body: data }),
    timeline: (equipmentId: string) => request<any>(`/analytics/timeline/${equipmentId}`),
  },

  health: () => request<any>('/health'),
};
