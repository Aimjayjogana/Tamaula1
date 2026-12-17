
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

  // An expired or invalid session: sign the person out cleanly instead of
  // leaving them on a dashboard where every action fails.
  if (
    res.status === 401 &&
    token &&
    !cleanPath.startsWith('/auth/login')
  ) {
    localStorage.removeItem('tamaula_token');
    localStorage.removeItem('tamaula_user');
    window.dispatchEvent(new Event('tamaula-auth-change'));

    if (!window.location.pathname.startsWith('/login')) {
      window.location.assign('/login');
    }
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


// Only follow payment links that really point to Paystack's checkout.
// This stops a tampered response from sending someone to a fake payment page.
export function goToPayment(url) {
  let parsed;

  try {
    parsed = new URL(url);
  } catch {
    throw new Error('The payment link was not valid. Please try again.');
  }

  const trusted =
    parsed.protocol === 'https:' &&
    (parsed.hostname === 'checkout.paystack.com' ||
      parsed.hostname.endsWith('.paystack.com'));

  if (!trusted) {
    throw new Error('The payment link was not recognised, so it was not opened.');
  }

  window.location.href = parsed.toString();
}

// Full URL of an API path (used for links that the browser opens directly).
export const apiUrl = path => `${API}${path.startsWith('/') ? path : `/${path}`}`;
