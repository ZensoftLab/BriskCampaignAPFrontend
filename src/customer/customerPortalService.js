import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const token = () => { try { return JSON.parse(localStorage.getItem('brisk-auth-session') || 'null')?.token || ''; } catch { return ''; } };
async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}`, ...(options.headers || {}) } });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) notifyAuthExpired();
  if (!response.ok) throw new Error(result.error || result.details || `Customer portal request failed (${response.status}).`);
  return result;
}
export const loadCustomerPortal = () => request('/api/customer-portal');
export const updateCustomerAccount = values => request('/api/customer-portal/account', { method: 'PATCH', body: JSON.stringify(values) });
