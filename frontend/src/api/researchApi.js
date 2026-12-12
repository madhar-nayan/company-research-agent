import apiClient, { AUTH_TOKEN_KEY } from './axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * Extracts a clean error message from an Axios error object.
 */
export const extractApiError = (error, fallback = 'Request failed. Please try again.') => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.response?.status === 404) {
    return 'Research API endpoint is not implemented on the backend yet (404).';
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
};

/**
 * Registers a new user account.
 */
export const registerUser = async ({ name, email, password }) => {
  const { data } = await apiClient.post('/auth/register', {
    name,
    email,
    password,
  });
  return data?.data || data;
};

/**
 * Authenticates a user and returns JWT + user profile.
 */
export const loginUser = async ({ email, password }) => {
  const { data } = await apiClient.post('/auth/login', {
    email,
    password,
  });
  return data?.data || data;
};

/**
 * Fetches the currently authenticated user profile.
 */
export const getCurrentUser = async () => {
  const { data } = await apiClient.get('/auth/me');
  return data?.data?.user || null;
};

/**
 * Checks backend server and MongoDB health status.
 */
export const getHealthStatus = async () => {
  const { data } = await apiClient.get('/health');
  return data;
};

/**
 * Fetches dashboard aggregate counts from /api/research/history.
 */
export const getResearchStats = async () => {
  const { data } = await apiClient.get('/research/history', {
    params: { limit: 1 },
  });
  return data?.data?.stats || { total: 0, b2b: 0, b2c: 0, both: 0 };
};

/**
 * Fetches company research history reports with optional query params.
 */
export const getResearchReports = async (params = {}) => {
  const { data } = await apiClient.get('/research/history', { params });
  return data?.data || { reports: [], stats: { total: 0, b2b: 0, b2c: 0, both: 0 } };
};

/**
 * Starts AI research for a single company.
 */
export const researchSingleCompany = async ({ companyName, website }) => {
  const { data } = await apiClient.post('/research', {
    companyName,
    website: website || undefined,
  });
  return data?.data || data;
};

/**
 * Streams per-company batch research progress (NDJSON) from POST /api/research/batch?stream=true.
 * Accepts either a File object (multipart/form-data) or an array of { companyName, website }.
 */
export const researchBatchCompanies = async ({ file, companies, onEvent }) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const fetchOptions = {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  };

  if (file) {
    const formData = new FormData();
    formData.append('file', file);
    fetchOptions.body = formData;
  } else {
    fetchOptions.headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify({ companies });
  }

  const response = await fetch(`${API_BASE_URL}/research/batch?stream=true`, fetchOptions);

  if (!response.ok) {
    let errorMsg = `Batch request failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.message) errorMsg = errJson.message;
    } catch {
      // Ignore JSON parse fallback
    }
    throw new Error(errorMsg);
  }

  if (!response.body) {
    const json = await response.json();
    return json?.data || json;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalDonePayload = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const event = JSON.parse(trimmed);
      if (typeof onEvent === 'function') {
        onEvent(event);
      }
      if (event.type === 'done') {
        finalDonePayload = event;
      }
    }
  }

  if (buffer.trim()) {
    const event = JSON.parse(buffer.trim());
    if (typeof onEvent === 'function') {
      onEvent(event);
    }
    if (event.type === 'done') {
      finalDonePayload = event;
    }
  }

  return finalDonePayload;
};

/**
 * Deletes a saved research report by ID.
 */
export const deleteResearchReport = async (reportId) => {
  const { data } = await apiClient.delete(`/research/${reportId}`);
  return data?.data || data;
};

/**
 * Returns the backend export URL for a saved report (pdf | csv | json).
 */
export const getReportExportUrl = (reportId, format) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const baseUrl = `${API_BASE_URL}/export/${reportId}/${format}`;
  return token ? `${baseUrl}?token=${encodeURIComponent(token)}` : baseUrl;
};

/**
 * Fetches non-sensitive WhatsApp integration status ('live' or 'simulator').
 */
export const getWhatsAppStatus = async () => {
  const { data } = await apiClient.get('/whatsapp/status');
  return data?.data || { configured: false, mode: 'simulator' };
};

/**
 * Sends (or simulates) a company research summary to a WhatsApp number.
 */
export const sendWhatsAppReport = async (payload) => {
  const { data } = await apiClient.post('/whatsapp/send', payload);
  return data?.data || data;
};

/**
 * Triggers POST /api/whatsapp/webhook in simulator mode with a company name.
 */
export const simulateWhatsAppWebhook = async ({ from, companyName }) => {
  const { data } = await apiClient.post('/whatsapp/webhook', {
    simulator: true,
    from,
    companyName,
  });
  return data?.data || data;
};

