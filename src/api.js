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
    cache: "no-store",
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

export const PREFERRED_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.1-pro-preview",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-4-argon",
  "gemini-4-carbon",
  "gemini-4-neon",
];

export const DEFAULT_GEMINI_MODEL = PREFERRED_GEMINI_MODELS[0];

const GEMINI_VERIFIED_CACHE_STORAGE = "gemini.verifiedModelsCache.v1";
const GEMINI_VERIFIED_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const GEMINI_MAX_MODEL_PAGES = 5;
const GEMINI_PROBE_CONCURRENCY = 3;

const EXCLUDED_GEMINI_MODEL_IDS = new Set([
  "gemini-3-pro-preview",
  "gemini-3.1-flash-lite-preview",
  "gemini-3.5-flash",
  "gemini-3.7-flash",
]);

const NON_CHAT_GEMINI_MODEL_PATTERN =
  /(?:^|-)(?:tts|live|audio|native-audio|transcribe|translate|image|imagen|nano-banana|omni|genie|lyria|veo|robotics|computer-use|embedding|decision|deep-research|antigravity|customtools|exp)(?:$|-)/i;

const RETIRED_DESCRIPTION_PATTERN =
  /\b(?:deprecated|shut\s*down|discontinued|no longer available)\b/i;

export function normalizeGeminiModelId(nameOrId) {
  return String(nameOrId || "").trim().replace(/^models\//, "");
}

export function isSupportedGeminiModelId(nameOrId) {
  const id = normalizeGeminiModelId(nameOrId);
  if (!id) return false;
  if (EXCLUDED_GEMINI_MODEL_IDS.has(id.toLowerCase())) return false;
  if (/-latest$/i.test(id)) return false;

  const versionMatch = /^gemini-(\d+)(?:\.(\d+))?-/i.exec(id);
  if (!versionMatch) return false;

  const major = Number(versionMatch[1]);
  if (!Number.isFinite(major) || major < 3) return false;

  if (NON_CHAT_GEMINI_MODEL_PATTERN.test(id)) return false;
  return true;
}

export function isSupportedGeminiChatModel(model) {
  if (!model || typeof model !== "object") return false;
  if (!model.supportedGenerationMethods?.includes("generateContent")) {
    return false;
  }
  const id = normalizeGeminiModelId(model.name || model.id);
  if (!isSupportedGeminiModelId(id)) return false;
  if (RETIRED_DESCRIPTION_PATTERN.test(model.description || "")) {
    return false;
  }
  return true;
}

function parseModelVersionTuple(id) {
  const match = /^gemini-(\d+)(?:\.(\d+))?/i.exec(id);
  if (!match) return [0, 0];
  return [Number(match[1]) || 0, Number(match[2]) || 0];
}

export function compareGeminiModels(left, right) {
  const leftRank = PREFERRED_GEMINI_MODELS.indexOf(left.id);
  const rightRank = PREFERRED_GEMINI_MODELS.indexOf(right.id);
  if (leftRank !== -1 || rightRank !== -1) {
    if (leftRank === -1) return 1;
    if (rightRank === -1) return -1;
    return leftRank - rightRank;
  }

  const [leftMajor, leftMinor] = parseModelVersionTuple(left.id);
  const [rightMajor, rightMinor] = parseModelVersionTuple(right.id);
  if (leftMajor !== rightMajor) return rightMajor - leftMajor;
  if (leftMinor !== rightMinor) return rightMinor - leftMinor;
  return left.id.localeCompare(right.id);
}

export function filterSupportedGeminiModels(rawModels = []) {
  const seen = new Set();
  const normalized = [];

  for (const model of rawModels) {
    if (!isSupportedGeminiChatModel(model)) continue;
    const id = normalizeGeminiModelId(model.name || model.id);
    if (seen.has(id)) continue;
    seen.add(id);
    normalized.push({
      id,
      name: model.name || `models/${id}`,
      displayName: model.displayName || id,
      description: model.description || "",
      inputTokenLimit: model.inputTokenLimit
        ? Number(model.inputTokenLimit)
        : null,
      outputTokenLimit: model.outputTokenLimit
        ? Number(model.outputTokenLimit)
        : null,
    });
  }

  return normalized.sort(compareGeminiModels);
}

function hashKeyFingerprint(key) {
  const input = `stocksweb-gemini:${key}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function readVerifiedModelsCache(key) {
  try {
    const raw = globalThis.localStorage?.getItem(GEMINI_VERIFIED_CACHE_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.fingerprint !== hashKeyFingerprint(key)) return null;
    if (
      typeof parsed.checkedAt !== "number"
      || Date.now() - parsed.checkedAt > GEMINI_VERIFIED_CACHE_TTL_MS
    ) {
      return null;
    }
    return {
      verifiedIds: Array.isArray(parsed.verifiedIds) ? parsed.verifiedIds : [],
      unavailableIds: Array.isArray(parsed.unavailableIds) ? parsed.unavailableIds : [],
    };
  } catch {
    return null;
  }
}

function writeVerifiedModelsCache(key, verifiedIds, unavailableIds) {
  try {
    globalThis.localStorage?.setItem(
      GEMINI_VERIFIED_CACHE_STORAGE,
      JSON.stringify({
        fingerprint: hashKeyFingerprint(key),
        checkedAt: Date.now(),
        verifiedIds: [...new Set(verifiedIds)],
        unavailableIds: [...new Set(unavailableIds)],
      }),
    );
  } catch {
    // Storage may be unavailable in private or restricted browser contexts.
  }
}

export function markGeminiModelUnavailable(key, modelId) {
  const id = normalizeGeminiModelId(modelId);
  if (!key || !id) return;
  const existing = readVerifiedModelsCache(key) || {
    verifiedIds: [],
    unavailableIds: [],
  };
  writeVerifiedModelsCache(
    key,
    existing.verifiedIds.filter((item) => item !== id),
    [...existing.unavailableIds, id],
  );
}

export function isInvalidGeminiApiKeyError(error) {
  const message = String(error?.message || "");
  return (
    error?.status === 401
    || /api key not valid|invalid api key|api_key_invalid|unauthenticated|pass a valid api key/i.test(
      message,
    )
  );
}

export function isGeminiModelUnavailableError(error) {
  if (!error) return false;
  if (isInvalidGeminiApiKeyError(error)) return false;

  const status = Number(error.status || 0);
  const message = String(error.message || "");

  if (status === 404) return true;
  if (status === 429) {
    return /\blimit:\s*0\b|\bquota[^.\n]*\b0\b/i.test(message);
  }
  if (status === 400 || status === 403) {
    return /no longer available|not available|deprecated|shut\s*down|discontinued|not supported|not found|is not enabled|access.*limited|allowlist|whitelist|permission/i.test(
      message,
    );
  }
  return /no longer available to new users|model .* is deprecated|model .* not found/i.test(
    message,
  );
}

export function isGoogleSearchUnsupportedError(error) {
  if (!error) return false;
  const status = Number(error.status || 0);
  const message = String(error.message || "");
  if (status !== 400 && status !== 403 && status !== 429) return false;
  return /google_search|search_grounding|grounding with google search|search tool|generate_content_search_request|tool.*search.*not supported|search.*not available/i.test(
    message,
  );
}

async function probeGeminiModel(key, modelId, requestFn = geminiRequest) {
  try {
    await requestFn(key, `/models/${encodeURIComponent(modelId)}:generateContent`, {
      method: "POST",
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "ok" }] }],
        generationConfig: {
          maxOutputTokens: 64,
        },
      }),
    });
    return { id: modelId, supported: true };
  } catch (error) {
    if (isInvalidGeminiApiKeyError(error)) {
      throw error;
    }
    if (isGeminiModelUnavailableError(error)) {
      return { id: modelId, supported: false, reason: error.message };
    }
    // Transient throttling (429 with non-zero quota) or 5xx keeps the model selectable.
    return { id: modelId, supported: true, transientError: error.message };
  }
}

export async function verifyGeminiModels(key, candidateModels, options = {}) {
  const {
    forceVerify = false,
    requestFn = geminiRequest,
    concurrency = GEMINI_PROBE_CONCURRENCY,
  } = options;

  if (!candidateModels.length) return [];

  const cached = !forceVerify ? readVerifiedModelsCache(key) : null;
  const verifiedSet = new Set(cached?.verifiedIds || []);
  const unavailableSet = new Set(cached?.unavailableIds || []);

  const toProbe = candidateModels.filter(
    (model) => forceVerify || (!verifiedSet.has(model.id) && !unavailableSet.has(model.id)),
  );

  if (toProbe.length > 0) {
    if (forceVerify) {
      verifiedSet.clear();
      unavailableSet.clear();
    }

    let cursor = 0;
    const workerCount = Math.max(1, Math.min(concurrency, toProbe.length));
    const workers = Array.from({ length: workerCount }, async () => {
      while (cursor < toProbe.length) {
        const current = toProbe[cursor];
        cursor += 1;
        const result = await probeGeminiModel(key, current.id, requestFn);
        if (result.supported) {
          verifiedSet.add(current.id);
          unavailableSet.delete(current.id);
        } else {
          unavailableSet.add(current.id);
          verifiedSet.delete(current.id);
        }
      }
    });

    await Promise.all(workers);
    writeVerifiedModelsCache(key, [...verifiedSet], [...unavailableSet]);
  }

  return candidateModels.filter(
    (model) => verifiedSet.has(model.id) && !unavailableSet.has(model.id),
  );
}

export async function listGeminiModels(key, options = {}) {
  const {
    verify = true,
    forceVerify = false,
    requestFn = geminiRequest,
  } = options;

  const rawModels = [];
  let pageToken = "";

  for (let page = 0; page < GEMINI_MAX_MODEL_PAGES; page += 1) {
    const query = pageToken
      ? `/models?pageSize=100&pageToken=${encodeURIComponent(pageToken)}`
      : "/models?pageSize=100";
    const body = await requestFn(key, query);
    if (Array.isArray(body?.models)) {
      rawModels.push(...body.models);
    }
    if (!body?.nextPageToken) break;
    pageToken = body.nextPageToken;
  }

  const candidates = filterSupportedGeminiModels(rawModels);
  if (!verify) return candidates;
  return verifyGeminiModels(key, candidates, { forceVerify, requestFn });
}

export function buildGeminiContents(prompt, history = []) {
  const normalized = [];

  for (const message of history) {
    const text = String(message?.text || "").trim();
    if (!text) continue;
    const role = message.role === "assistant" || message.role === "model" ? "model" : "user";
    const previous = normalized[normalized.length - 1];
    if (previous && previous.role === role) {
      previous.parts.push({ text });
    } else {
      normalized.push({ role, parts: [{ text }] });
    }
  }

  const promptText = String(prompt || "").trim();
  if (promptText) {
    const previous = normalized[normalized.length - 1];
    if (previous && previous.role === "user") {
      previous.parts.push({ text: promptText });
    } else {
      normalized.push({ role: "user", parts: [{ text: promptText }] });
    }
  }

  return normalized;
}

export function extractGeminiAnswer(response) {
  return (response?.candidates || [])
    .flatMap((candidate) =>
      (candidate.content?.parts || [])
        .filter((part) => part && !part.thought && typeof part.text === "string")
        .map((part) => part.text.trim())
        .filter(Boolean),
    )
    .join("\n\n")
    .trim();
}

export function extractGeminiSources(response) {
  const sources = [];
  const addSource = (uri, title) => {
    if (!uri || sources.some((source) => source.uri === uri)) return;
    sources.push({ title: title || uri, uri });
  };

  for (const candidate of response?.candidates || []) {
    for (const chunk of candidate.groundingMetadata?.groundingChunks || []) {
      const web = chunk?.web;
      addSource(web?.uri, web?.title);
    }
    for (const citation of candidate.citationMetadata?.citationSources || []) {
      addSource(citation?.uri, citation?.title);
    }
    for (const part of candidate.content?.parts || []) {
      if (part?.thought) continue;
      for (const annotation of part?.annotations || []) {
        if (annotation?.url) {
          addSource(annotation.url, annotation.title);
        }
      }
    }
  }

  return sources;
}

export async function generateGeminiContent(key, model, prompt, history = [], options = {}) {
  const { requestFn = geminiRequest } = options;
  const modelId = normalizeGeminiModelId(model);
  const contents = buildGeminiContents(prompt, history);
  const endpoint = `/models/${encodeURIComponent(modelId)}:generateContent`;

  const basePayload = {
    contents,
    generationConfig: {
      maxOutputTokens: 2048,
    },
  };

  try {
    return await requestFn(key, endpoint, {
      method: "POST",
      body: JSON.stringify({
        ...basePayload,
        tools: [{ google_search: {} }],
      }),
    });
  } catch (error) {
    if (!isGoogleSearchUnsupportedError(error)) {
      throw error;
    }
    const fallbackResponse = await requestFn(key, endpoint, {
      method: "POST",
      body: JSON.stringify(basePayload),
    });
    return {
      ...fallbackResponse,
      groundingFallback: true,
    };
  }
}
