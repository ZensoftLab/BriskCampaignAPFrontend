import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const SESSION_KEY = 'brisk-auth-session';

export async function sendSmsMessage({ to, message }) {
  let token = '';
  try { token = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}').token || ''; } catch { /* Let the API report an invalid session. */ }
  const response = await fetch(apiUrl('/api/sms/send'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ to, message }) });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) notifyAuthExpired();
  if (!response.ok) {
    const error = new Error(result.error || 'SMS could not be sent.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export async function sendSmsBulk({ recipients = [], getMessage, batchSize = 5 }) {
  const sent = [];
  const failed = [];
  for (let index = 0; index < recipients.length; index += batchSize) {
    const batch = recipients.slice(index, index + batchSize);
    const results = await Promise.allSettled(batch.map(customer => sendSmsMessage({
      to: customer.phone || customer.whatsapp,
      message: getMessage(customer)
    })));
    results.forEach((result, resultIndex) => {
      const customer = batch[resultIndex];
      if (result.status === 'fulfilled') sent.push(customer);
      else failed.push({ customer, error: result.reason });
    });
    if (failed.some(item => item.error?.status === 401)) break;
  }
  return { sent, failed };
}
