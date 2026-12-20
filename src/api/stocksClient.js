const DEFAULT_STOCKS_API_URL = "https://api.y2ksaas.com";
const STOCKS_ENDPOINT_STORAGE = "stocksapi.endpoint";

export function getStocksApiBaseUrl() {
  try {
    const stored = globalThis.localStorage?.getItem(STOCKS_ENDPOINT_STORAGE);
    if (stored?.trim()) return stored.trim().replace(/\/+$/, "");
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
  return (import.meta.env?.VITE_STOCKS_API_URL || DEFAULT_STOCKS_API_URL).replace(/\/+$/, "");
}

export async function apiRequest(key, path, options = {}) {
  const { baseUrl, ...fetchOptions } = options;
  const response = await fetch(`${baseUrl || getStocksApiBaseUrl()}${path}`, {
    cache: "no-store",
    ...fetchOptions,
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
