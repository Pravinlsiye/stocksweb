export function createApi(getConfig) {
  return async function api(path, options = {}) {
    const { url, key } = getConfig();
    const response = await fetch(url.replace(/\/+$/, "") + path, {
      ...options,
      headers: { "X-API-Key": key, "Content-Type": "application/json" },
    });
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = null; }
    if (!response.ok) {
      const detail = body && body.detail ? (typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail)) : text;
      const error = new Error(detail || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return body;
  };
}
