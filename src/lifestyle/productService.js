import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const token = () => {
  try { return JSON.parse(localStorage.getItem('brisk-auth-session') || 'null')?.token; } catch { return null; }
};

async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}), ...(options.headers || {}) }
  });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) notifyAuthExpired();
  if (!response.ok) throw new Error(result.error || 'Product request failed.');
  return result;
}

export async function loadProducts() {
  return (await request('/api/products')).products || [];
}

export async function createProduct(product) {
  return (await request('/api/products', { method: 'POST', body: JSON.stringify(product) })).product;
}

export async function updateProduct(product) {
  return (await request(`/api/products/${encodeURIComponent(product.id || product.productId)}`, { method: 'PATCH', body: JSON.stringify(product) })).product;
}

export async function deleteProduct(product) {
  await request(`/api/products/${encodeURIComponent(product.id || product.productId)}`, { method: 'DELETE' });
}
