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
const customerDate = value => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(Date.UTC(1899, 11, 30) + value * 86400000);
  const text = String(value).trim();
  const dayFirst = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dayFirst) return new Date(Number(dayFirst[3]), Number(dayFirst[2]) - 1, Number(dayFirst[1]));
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
};
export const calculatedUsedMonths = customer => {
  const date = customerDate(customer.Joining_Date ?? customer.created ?? customer.Created ?? customer.connectionStartDate);
  if (!date) return Number(customer.usedMonths ?? customer['Used Months'] ?? 0) || 0;
  const today = new Date();
  let months = (today.getFullYear() - date.getFullYear()) * 12 + today.getMonth() - date.getMonth();
  if (today.getDate() < date.getDate()) months -= 1;
  return Math.max(0, months);
};
const usedMonths = customer => calculatedUsedMonths(customer);

export function audienceFor(customers, audience, { birthdayMonth = new Date().getMonth() } = {}) {
  const value = String(audience || '');
  return customers.filter(customer => {
    const status = customer.status ?? customer.Status;
    const zone = customer.zone ?? customer.Zone ?? customer.area ?? customer.Area;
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
    if (value.startsWith('Used Year: ')) { const year = Number(value.match(/\d+/)?.[0] || 0); const months = usedMonths(customer); return months >= year * 12 && months < (year + 1) * 12; }
    if (value.startsWith('Area: ') || value.startsWith('Zone: ')) return String(zone || '').trim().toLowerCase() === value.slice(value.indexOf(':') + 1).trim().toLowerCase();
    if (value.startsWith('Package: ')) return String(customer.package ?? customer.Package ?? '') === value.slice(9);
    if (value.startsWith('MBPS: ')) return numericPackage(customer) === Number(value.match(/\d+/)?.[0] || 0);
    if (value.startsWith('Status: ')) return status === value.slice(8);
    if (CITIES.includes(value)) return zone === value;
    return value === 'Custom segment' ? false : true;
  });
}

const CITIES = ['Mirpur', 'Uttara', 'Dhanmondi', 'Mohammadpur', 'Gulshan'];
