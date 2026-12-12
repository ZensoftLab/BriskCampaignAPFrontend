import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const sessionToken = () => {
  try { return JSON.parse(localStorage.getItem('brisk-auth-session') || 'null')?.token; } catch { return null; }
};

async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken()}`,
      ...(options.headers || {})
    }
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) notifyAuthExpired();
  if (!response.ok) throw new Error(result.error || 'Customer request failed.');
  return result;
}

function normalizeCustomer(customer = {}) {
  return {
    ...customer,
    customerId: customer.customerId ?? customer['Cust ID'],
    userId: customer.userId ?? customer.User_ID ?? customer.Username,
    zone: customer.zone ?? customer.Zone ?? customer.Area,
    housing: customer.housing ?? customer.Housing ?? customer.House,
    created: customer.created ?? customer.Joining_Date ?? customer.Created,
    connectionStartDate: customer.Joining_Date ?? customer.connectionStartDate ?? customer.Created,
    name: customer.name ?? customer.Name,
    phone: customer.phone ?? customer.Mobile,
    whatsapp: customer.whatsapp ?? customer.WhatsApp ?? customer.Mobile,
    email: customer.email ?? customer.Email,
    address: customer.address ?? customer.Address ?? customer.Road ?? [customer.Housing ?? customer.House, customer.Zone ?? customer.Area].filter(Boolean).join(', '),
    package: customer.package ?? customer.Package,
    usedMonths: customer.usedMonths ?? customer['Used Months'] ?? 0,
    dateOfBirth: customer.dateOfBirth ?? customer.DoB,
    area: customer.area ?? customer.Zone ?? customer.Area,
    status: customer.status ?? customer.Status,
    duration: customer.duration ?? `${customer['Used Months'] || 0} Months`
  };
}

export async function loadCustomers(options = {}) {
  const query = new URLSearchParams(Object.entries(options).filter(([, value]) => value !== undefined && value !== ''));
  const result = await request(`/api/customers${query.toString() ? `?${query}` : ''}`);
  return { ...result, customers: result.customers.map(normalizeCustomer) };
}

export async function createCustomer(form) {
  return normalizeCustomer((await request('/api/customers', { method: 'POST', body: JSON.stringify(form) })).customer);
}

export async function updateCustomer(customer, form) {
  return normalizeCustomer((await request(`/api/customers/${customer.id}`, { method: 'PATCH', body: JSON.stringify(form) })).customer);
}

export async function deleteCustomer(customer) {
  await request(`/api/customers/${customer.id}`, { method: 'DELETE' });
}

export async function deleteCustomers(customers) {
  return (await request('/api/customers/bulk', {
    method: 'DELETE',
    body: JSON.stringify({ ids: customers.map(customer => customer.id) })
  })).deleted;
}

export async function deleteAllCustomers() {
  return (await request('/api/customers/all', { method: 'DELETE' })).deleted;
}
