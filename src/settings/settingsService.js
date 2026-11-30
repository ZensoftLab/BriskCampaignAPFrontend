import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const SESSION_KEY = 'brisk-auth-session';
const token = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || '{}').token || ''; } catch { return ''; } };

async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), { ...options, headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}), ...(options.headers || {}) } });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) notifyAuthExpired();
  if (!response.ok) throw new Error(result.error || 'Settings request failed.');
  return result;
}

export async function loadMessagingSettings() { return (await request('/api/settings/messaging')).settings; }
export async function updateMessagingSettings(settings) { return (await request('/api/settings/messaging', { method: 'PATCH', body: JSON.stringify(settings) })).settings; }
