export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '');

export function getAuthHeaders(role = 'doctor', userId = null) {
  const resolvedId = userId || (role === 'patient' ? 'demo_patient' : 'demo_doctor');
  return {
    'X-User-Role': role,
    'X-User-Id': resolvedId,
  };
}

export async function apiRequest(path, { method = 'GET', body = null, role = 'doctor', userId = null, isForm = false } = {}) {
  const headers = {
    ...getAuthHeaders(role, userId),
  };
  if (!isForm && body !== null) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === null ? undefined : isForm ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errData = await response.json();
      detail = errData.detail || detail;
    } catch {
      // keep default message
    }
    throw new Error(detail);
  }
  return response.json();
}
