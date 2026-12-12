import { apiUrl } from '../config';

const token = () => { try { return JSON.parse(localStorage.getItem('brisk-auth-session') || 'null')?.token || ''; } catch { return ''; } };
async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}`, ...(options.headers || {}) } });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Password change request failed.');
  return result;
}
export const sendPasswordChangeOtp = () => request('/api/account/password/otp', { method: 'POST' }).then(result => result.data);
export const verifyPasswordChangeOtp = otp => request('/api/account/password/otp/verify', { method: 'POST', body: JSON.stringify({ otp }) }).then(result => result.data);
export const changePassword = values => request('/api/account/password', { method: 'PATCH', body: JSON.stringify(values) }).then(result => result.data);
export const changePasswordDirect = values => request('/api/account/password/direct', { method: 'PATCH', body: JSON.stringify(values) }).then(result => result.data);
export const loadAccount = () => request('/api/auth/me').then(result => result.user);
export const updateAccount = values => request('/api/account', { method: 'PATCH', body: JSON.stringify(values) }).then(result => result.user);
