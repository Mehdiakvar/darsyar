// لایهٔ ارتباط با API
let token = localStorage.getItem('darsyar_token') || null;

export function setToken(t) {
  token = t || null;
  if (t) localStorage.setItem('darsyar_token', t);
  else localStorage.removeItem('darsyar_token');
}
export const hasToken = () => !!token;

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function req(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* بدنهٔ خالی */
  }
  if (!res.ok) throw new ApiError(data?.error || `خطا (${res.status})`, res.status);
  return data;
}

export const api = {
  get: (p) => req(p),
  post: (p, body) => req(p, { method: 'POST', body: body ?? {} }),
  patch: (p, body) => req(p, { method: 'PATCH', body: body ?? {} }),
  del: (p) => req(p, { method: 'DELETE' }),

  // دریافت بایت‌های PDF (آپلودی یا پروکسی‌شده) برای pdf.js
  async pdfData(path) {
    const res = await fetch('/api' + path, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    if (!res.ok) {
      let msg = `دریافت PDF ناموفق (${res.status})`;
      try {
        msg = (await res.json()).error || msg;
      } catch {}
      throw new ApiError(msg, res.status);
    }
    return res.arrayBuffer();
  },
};
