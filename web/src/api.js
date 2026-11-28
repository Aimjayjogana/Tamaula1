
const API =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export async function api(path, options = {}) {
  const token = localStorage.getItem('tamaula_token');

  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  // JSON requests need Content-Type.
  // FormData requests must let the browser set the boundary automatically.
  if (!isFormData && options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API}${path}`, {
    ...options,
    headers
  });

  const data = await res.json().catch(() => ({
    message: 'Unexpected server response'
  }));

  if (!res.ok) {
    throw new Error(data.message || 'Request failed');
  }

  return data;
}
