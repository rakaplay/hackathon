export function getToken() {
  return localStorage.getItem('token') || '';
}

export function setToken(token) {
  if (token) localStorage.setItem('token', token);
  else localStorage.removeItem('token');
}

export async function api(path, { anonymous = false, ...opts } = {}) {
  const headers = { ...(opts.headers || {}) };
  const token = getToken();
  if (token && !anonymous) headers['Authorization'] = `Bearer ${token}`;
  if (!(opts.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, { ...opts, headers });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const err = await res.json();
      if (typeof err.detail === 'string') detail = err.detail;
      else if (Array.isArray(err.detail)) detail = 'Проверь заполнение полей формы.';
    } catch {
      // ignore non-JSON errors
    }
    const error = new Error(detail);
    error.status = res.status;
    throw error;
  }
  return res.json();
}
