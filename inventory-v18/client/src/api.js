import axios from 'axios';

// Local dev: empty (Vite proxies /api). Production: set VITE_API_URL to the server URL, e.g. https://my-api.onrender.com
export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const api = axios.create({ baseURL: `${API_BASE}/api` });
api.interceptors.request.use((c) => { const t = localStorage.getItem('token'); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
api.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && localStorage.getItem('token')) { localStorage.removeItem('token'); window.dispatchEvent(new Event('auth:expired')); }
  return Promise.reject(e);
});
export const errMsg = (e) => e.response?.data?.message || e.message || 'Something went wrong';
export default api;
