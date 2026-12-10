import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const sessionToken = () => {
  try { return JSON.parse(localStorage.getItem('brisk-auth-session') || 'null')?.token || ''; } catch { return ''; }
};

async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken()}`, ...(options.headers || {}) } });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) notifyAuthExpired();
  if (!response.ok) throw new Error(result.error || 'Delivery request failed.');
  return result;
}

export async function loadDeliveries() { return (await request('/api/deliveries')).deliveries || []; }
export async function loadDeliverymanAccount() { return (await request('/api/auth/me')).user; }
export async function updateDeliverymanAccount(values) { return (await request('/api/deliveryman-portal/account', { method: 'PATCH', body: JSON.stringify(values) })).user; }
export async function sendDeliverymanPasswordOtp() { return (await request('/api/deliveryman-portal/password/otp', { method: 'POST' })).data; }
export async function verifyDeliverymanPasswordOtp(otp) { return (await request('/api/deliveryman-portal/password/otp/verify', { method: 'POST', body: JSON.stringify({ otp }) })).data; }
export async function changeDeliverymanPassword(values) { return (await request('/api/deliveryman-portal/password', { method: 'PATCH', body: JSON.stringify(values) })).data; }
const normalizeDeliveryman = person => ({ ...person, recordId: person.id, id: person.employeeId || person.id, employeeId: person.employeeId || person.id });
export async function loadDeliverymen() { return ((await request('/api/deliverymen')).deliverymen || []).map(normalizeDeliveryman); }
export async function createDeliveryman(values) { return normalizeDeliveryman((await request('/api/deliverymen', { method: 'POST', body: JSON.stringify(values) })).deliveryman); }
export async function updateDeliveryman(deliveryman, values) { return normalizeDeliveryman((await request(`/api/deliverymen/${deliveryman.recordId || deliveryman.id}`, { method: 'PATCH', body: JSON.stringify(values) })).deliveryman); }
export async function deleteDeliveryman(deliveryman) { await request(`/api/deliverymen/${deliveryman.recordId || deliveryman.id}`, { method: 'DELETE' }); }
export async function createDelivery(claimId) { return (await request('/api/deliveries', { method: 'POST', body: JSON.stringify({ claimId }) })).delivery; }
export async function updateDelivery(delivery, changes) { return (await request(`/api/deliveries/${delivery.id}`, { method: 'PATCH', body: JSON.stringify(changes) })).delivery; }
export async function deleteDelivery(delivery) { await request(`/api/deliveries/${delivery.id}`, { method: 'DELETE' }); }
export async function deleteDeliveries(ids) { return request('/api/deliveries/bulk', { method: 'DELETE', body: JSON.stringify({ ids }) }); }
export async function assignDelivery(values) { return (await request('/api/deliveries/assign', { method: 'POST', body: JSON.stringify(values) })).delivery; }
export async function completeDelivery(delivery, values = {}) { return (await request(`/api/deliveries/${delivery.id}/complete`, { method: 'POST', body: JSON.stringify(values) })).data; }
export async function sendDeliveryOtp(delivery) { return (await request(`/api/deliveries/${delivery.id}/otp/send`, { method: 'POST' })).data; }
export async function verifyDeliveryOtp(delivery, otp) { return (await request(`/api/deliveries/${delivery.id}/otp/verify`, { method: 'POST', body: JSON.stringify({ otp }) })).data; }
