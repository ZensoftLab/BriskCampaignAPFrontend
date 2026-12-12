import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const token = () => { try { return JSON.parse(localStorage.getItem('brisk-auth-session') || 'null')?.token; } catch { return null; } };
async function request(path, options = {}) { const response = await fetch(apiUrl(path), { ...options, headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}), ...(options.headers || {}) } }); const result = await response.json().catch(() => ({})); if (response.status === 401) notifyAuthExpired(); if (!response.ok) throw new Error(result.error || 'Reward request failed.'); return result; }
export async function loadActiveReward(rewardId) { return (await request(`/api/rewards/active${rewardId ? `?rewardId=${encodeURIComponent(rewardId)}` : ''}`)).reward; }
export async function findRewardCustomer(customerId) { const customer = (await request(`/api/rewards/customer/${encodeURIComponent(customerId)}`)).customer; return { ...customer, customerId: customer.customerId ?? customer['Cust ID'], name: customer.name ?? customer.Name, email: customer.email ?? customer.Email, phone: customer.phone ?? customer.Mobile, zone: customer.zone ?? customer.Zone, area: customer.zone ?? customer.Zone }; }
export async function submitRewardClaim(claim) { return (await request('/api/rewards/claims', { method: 'POST', body: JSON.stringify(claim) })).claim; }
export async function loadRewards() { return (await request('/api/rewards')).rewards; }
export async function createReward(reward) { return (await request('/api/rewards', { method: 'POST', body: JSON.stringify(reward) })).reward; }
export async function updateReward(reward) { return (await request(`/api/rewards/${reward.id}`, { method: 'PATCH', body: JSON.stringify(reward) })).reward; }
export async function deleteReward(reward) { await request(`/api/rewards/${reward.id}`, { method: 'DELETE' }); }
export async function loadRewardTypes() { return (await request('/api/reward-types')).rewardTypes; }
export async function createRewardType(name) { return (await request('/api/reward-types', { method: 'POST', body: JSON.stringify({ name }) })).rewardType; }
export async function updateRewardType(type, name) { return (await request(`/api/reward-types/${type.id}`, { method: 'PATCH', body: JSON.stringify({ name }) })).rewardType; }
export async function deleteRewardType(type) { await request(`/api/reward-types/${type.id}`, { method: 'DELETE' }); }
export async function loadRewardClaims({ rewardId, campaignId, campaignName, status, page, pageSize } = {}) { const params = new URLSearchParams(); if (rewardId) params.set('rewardId', rewardId); if (campaignId) params.set('campaignId', campaignId); if (campaignName) params.set('campaignName', campaignName); if (status) params.set('status', status); if (page) params.set('page', page); if (pageSize) params.set('pageSize', pageSize); const result = await request(`/api/rewards/claims${params.toString() ? `?${params}` : ''}`); return { claims: result.claims || [], meta: result.meta || { page: 1, pageSize: 100, total: result.claims?.length || 0, totalPages: 1 } }; }
export async function updateRewardClaim(claim, status, changes = {}) { return (await request(`/api/rewards/claims/${claim.id}`, { method: 'PATCH', body: JSON.stringify({ ...changes, status }) })).claim; }
export async function deleteRewardClaim(claim) { await request(`/api/rewards/claims/${claim.id}`, { method: 'DELETE' }); }
export async function deleteRewardClaims(ids) { return request('/api/rewards/claims/bulk', { method: 'DELETE', body: JSON.stringify({ ids }) }); }
