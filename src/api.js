export async function apiRequest(key, path, options = {}) {
  const response = await fetch(`https://api.y2ksaas.com${path}`, {
    ...options,
    headers: {
      "X-API-Key": key,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const detail = body?.detail
      ? (typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail))
      : text;
    const error = new Error(detail || `HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return body;
}
