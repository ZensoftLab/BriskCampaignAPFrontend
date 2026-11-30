import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const sessionToken = () => {
  try { return JSON.parse(localStorage.getItem('brisk-auth-session') || 'null')?.token; } catch { return null; }
};

async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionToken()}`, ...(options.headers || {}) }
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) notifyAuthExpired();
  if (!response.ok) throw new Error(result.error || 'Campaign request failed.');
  return result;
}

export async function loadCampaigns() {
  return (await request('/api/campaigns')).campaigns;
}

export async function loadCustomerFilters() {
  return request('/api/customers/filters');
}

export async function createCampaign(campaign) {
  return (await request('/api/campaigns', { method: 'POST', body: JSON.stringify(campaign) })).campaign;
}

export async function updateCampaign(campaign) {
  return (await request(`/api/campaigns/${campaign.id}`, { method: 'PATCH', body: JSON.stringify(campaign) })).campaign;
}

export async function deleteCampaign(campaign) {
  await request(`/api/campaigns/${campaign.id}`, { method: 'DELETE' });
}

const numericPackage = customer => Number(String(customer.package ?? customer.Package ?? '').replace(/[^0-9]/g, '')) || 0;
const ageInYears = customer => {
  const start = customer.connectionStartDate;
  return start ? (Date.now() - new Date(start).getTime()) / (365.25 * 24 * 60 * 60 * 1000) : 0;
};
const usedMonths = customer => Number(customer.usedMonths ?? customer['Used Months'] ?? 0) || 0;

export function audienceFor(customers, audience, { birthdayMonth = new Date().getMonth() } = {}) {
  const value = String(audience || '');
  return customers.filter(customer => {
    const status = customer.status ?? customer.Status;
    const area = customer.area ?? customer.Area;
    if (value === 'Active customers') return status === 'Active';
    if (value === 'Inactive customers') return status !== 'Active';
    if (value === '100 Mbps+ customers') return numericPackage(customer) >= 100;
    if (value === '200 Mbps+ customers') return numericPackage(customer) >= 200;
    if (value === 'Premium customers') return numericPackage(customer) >= 500 || String(customer.package ?? '').toLowerCase().includes('platinum');
    if (/^\d+\+ years customers$/.test(value)) return ageInYears(customer) >= Number(value.match(/^\d+/)[0]);
    if (value === 'Birthday this month') {
      const dob = customer.dateOfBirth ?? customer.DoB;
      return dob && new Date(dob).getMonth() === birthdayMonth;
    }
    if (value.startsWith('Used Month: ')) return usedMonths(customer) === Number(value.match(/\d+/)?.[0] || 0);
    if (value.startsWith('Used Year: ')) return Math.floor(usedMonths(customer) / 12) === Number(value.match(/\d+/)?.[0] || 0);
    if (value.startsWith('Area: ')) return String(area || '').trim().toLowerCase() === value.slice(7).trim().toLowerCase();
    if (value.startsWith('Package: ')) return String(customer.package ?? customer.Package ?? '') === value.slice(9);
    if (value.startsWith('MBPS: ')) return numericPackage(customer) === Number(value.match(/\d+/)?.[0] || 0);
    if (value.startsWith('Status: ')) return status === value.slice(8);
    if (CITIES.includes(value)) return area === value;
    return value === 'Custom segment' ? false : true;
  });
}

const CITIES = ['Mirpur', 'Uttara', 'Dhanmondi', 'Mohammadpur', 'Gulshan'];
