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
  const response = await fetch(`${getStocksApiBaseUrl()}${path}`, {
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

async function geminiRequest(key, path, options = {}) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-goog-api-key": key,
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
    const detail =
      body?.error?.message ||
      body?.detail ||
      text ||
      `HTTP ${response.status}`;
    const error = new Error(
      typeof detail === "string" ? detail : JSON.stringify(detail),
    );
    error.status = response.status;
    throw error;
  }

  return body;
}

export async function listGeminiModels(key) {
  const body = await geminiRequest(key, "/models?pageSize=100");
  return (body.models || [])
    .filter((model) =>
      model.supportedGenerationMethods?.includes("generateContent"),
    )
    .map((model) => ({
      id: model.name.replace(/^models\//, ""),
      name: model.name,
      displayName: model.displayName || model.name.replace(/^models\//, ""),
      description: model.description || "",
      inputTokenLimit: model.inputTokenLimit
        ? Number(model.inputTokenLimit)
        : null,
      outputTokenLimit: model.outputTokenLimit
        ? Number(model.outputTokenLimit)
        : null,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

export async function generateGeminiContent(key, model, prompt, history = []) {
  const modelId = model.replace(/^models\//, "");
  const contents = [
    ...history.map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.text }],
    })),
    {
      role: "user",
      parts: [{ text: prompt }],
    },
  ];
  return geminiRequest(key, `/models/${encodeURIComponent(modelId)}:generateContent`, {
    method: "POST",
    body: JSON.stringify({
      contents,
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 220,
      },
      tools: [{ google_search: {} }],
    }),
  });
}
