import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const SESSION_KEY = 'brisk-auth-session';

export async function sendWhatsAppMessage({ to, message, imageData, templateParameters, useTemplate }) {
  let token = '';
  try { token = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}').token || ''; } catch { /* Use the API response if the session is malformed. */ }
  const response = await fetch(apiUrl('/api/whatsapp/send'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ to, message, imageData, templateParameters, useTemplate }) });
  const result = await response.json().catch(() => ({}));
  const isAuthenticationError = response.status === 401
    && ['Authentication is required.', 'Your session has expired. Please log in again.'].includes(result.error);
  if (isAuthenticationError) notifyAuthExpired();
  if (!response.ok) {
    const error = new Error(result.error || 'WhatsApp message could not be sent');
    error.status = response.status;
    error.upstreamStatus = result.upstreamStatus;
    error.isAuthenticationError = isAuthenticationError;
    throw error;
  }
  return result;
}
