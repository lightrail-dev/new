import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL || '';

const TOKEN_KEY = 'teedeux_token';

export async function setToken(token: string | null) {
  if (Platform.OS === 'web') {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } else {
    if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}
export async function getToken(): Promise<string | null> {
  if (Platform.OS === 'web') return window.localStorage.getItem(TOKEN_KEY);
  return await SecureStore.getItemAsync(TOKEN_KEY);
}

export async function apiFetch<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const headers: any = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, { ...opts, headers });
  const text = await res.text();
  let data: any;
  try { data = text ? JSON.parse(text) : {}; } catch { data = text; }
  if (!res.ok) {
    const msg = typeof data === 'object' && data?.detail ? data.detail : `Request failed (${res.status})`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  return data as T;
}

export const api = {
  register: (body: any) => apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: any) => apiFetch('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => apiFetch('/auth/me'),
  createOrderBody: (b: any) => b,

  products: (params?: { category?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.q) qs.set('q', params.q);
    const s = qs.toString();
    return apiFetch(`/products${s ? `?${s}` : ''}`);
  },
  categories: () => apiFetch('/products/categories'),
  product: (id: string) => apiFetch(`/products/${id}`),
  createProduct: (b: any) => apiFetch('/products', { method: 'POST', body: JSON.stringify(b) }),
  updateProduct: (id: string, b: any) => apiFetch(`/products/${id}`, { method: 'PUT', body: JSON.stringify(b) }),
  deleteProduct: (id: string) => apiFetch(`/products/${id}`, { method: 'DELETE' }),

  cart: () => apiFetch('/cart'),
  addToCart: (product_id: string, quantity = 1) => apiFetch('/cart', { method: 'POST', body: JSON.stringify({ product_id, quantity }) }),
  updateCart: (product_id: string, quantity: number) => apiFetch(`/cart/${product_id}`, { method: 'PUT', body: JSON.stringify({ product_id, quantity }) }),
  removeCart: (product_id: string) => apiFetch(`/cart/${product_id}`, { method: 'DELETE' }),

  createOrder: (b: any) => apiFetch('/orders', { method: 'POST', body: JSON.stringify(b) }),
  markPaid: (id: string) => apiFetch(`/orders/${id}/mark_paid`, { method: 'POST' }),
  orders: () => apiFetch('/orders'),
  availableOrders: () => apiFetch('/orders/available'),
  order: (id: string) => apiFetch(`/orders/${id}`),
  acceptOrder: (id: string) => apiFetch(`/orders/${id}/accept`, { method: 'POST' }),
  startShopping: (id: string) => apiFetch(`/orders/${id}/start_shopping`, { method: 'POST' }),
  updateItemStatus: (oid: string, pid: string, status: string, note = '') =>
    apiFetch(`/orders/${oid}/items/${pid}`, { method: 'POST', body: JSON.stringify({ status, note }) }),
  outForDelivery: (id: string) => apiFetch(`/orders/${id}/out_for_delivery`, { method: 'POST' }),
  deliver: (id: string, photo_base64 = '') => apiFetch(`/orders/${id}/deliver`, { method: 'POST', body: JSON.stringify({ photo_base64 }) }),
  reassign: (id: string) => apiFetch(`/orders/${id}/reassign`, { method: 'POST' }),

  updateDriverLocation: (latitude: number, longitude: number) =>
    apiFetch('/driver/location', { method: 'POST', body: JSON.stringify({ latitude, longitude }) }),
  driversLocations: () => apiFetch('/drivers/locations'),

  validatePromo: (code: string) => apiFetch(`/promos/validate?code=${encodeURIComponent(code)}`),
  listPromos: () => apiFetch('/promos'),
  createPromo: (b: any) => apiFetch('/promos', { method: 'POST', body: JSON.stringify(b) }),
  updatePromo: (code: string, b: any) => apiFetch(`/promos/${code}`, { method: 'PUT', body: JSON.stringify(b) }),
  deletePromo: (code: string) => apiFetch(`/promos/${code}`, { method: 'DELETE' }),

  addressAutocomplete: (q: string) => apiFetch(`/addresses/autocomplete?q=${encodeURIComponent(q)}`),

  analytics: () => apiFetch('/analytics/summary'),
};

export const COLORS = {
  surface: '#FAFAF8',
  onSurface: '#1A1A18',
  surfaceSecondary: '#FFFFFF',
  surfaceTertiary: '#F2EFE9',
  onSurfaceTertiary: '#4A4742',
  surfaceInverse: '#282522',
  onSurfaceInverse: '#FFFFFF',
  brand: '#C05C33',
  onBrand: '#FFFFFF',
  brandSecondary: '#3F5C45',
  brandTertiary: '#EEDDCC',
  onBrandTertiary: '#C05C33',
  success: '#3F5C45',
  warning: '#E89B2B',
  error: '#B93A32',
  info: '#4A6E82',
  border: '#E5E2DB',
  borderStrong: '#CFCAC2',
  muted: '#4A4742',
};
