
const BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000';

const API = `${BASE_URL.replace(/\/+$/, '')}${
  BASE_URL.replace(/\/+$/, '').endsWith('/api') ? '' : '/api'
}`;

export async function api(path, options = {}) {
  const token = localStorage.getItem('tamaula_token');

  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  // JSON requests need Content-Type.
  // FormData must allow the browser to set its own boundary.
  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  let res;

  try {
    res = await fetch(`${API}${cleanPath}`, {
      ...options,
      headers
    });
  } catch (error) {
    throw new Error(
      'Unable to connect to TAMAULA server. Please check your internet connection or server availability.'
    );
  }

  const contentType = res.headers.get('content-type') || '';

  let data;

  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => null);
  } else {
    const text = await res.text().catch(() => '');
    data = {
      message: text || `Server returned an unexpected response (${res.status}).`
    };
  }

  if (!res.ok) {
    throw new Error(
      data?.message || `Request failed with status ${res.status}.`
    );
  }

  return data;
}
