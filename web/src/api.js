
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
    const error = new Error(
      data?.message || `Request failed with status ${res.status}.`
    );

    // Keep the HTTP status and server payload so screens can react to
    // things like { subscriptionRequired: true } (HTTP 402).
    error.status = res.status;
    error.data = data;

    throw error;
  }

  return data;
}


// Download a file (for example a PDF receipt) from a protected endpoint.
export async function downloadFile(path, filename) {
  const token = localStorage.getItem('tamaula_token');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  const res = await fetch(`${API}${cleanPath}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });

  if (!res.ok) {
    let message = `Download failed (${res.status}).`;

    try {
      const data = await res.json();
      if (data?.message) message = data.message;
    } catch {
      // Keep the default message.
    }

    throw new Error(message);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
