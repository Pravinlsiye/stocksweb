import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";

function jsonForPrompt(value) {
  return JSON.stringify(value, null, 2).slice(0, 16000);
}

export default function AgentPromptPanel(props) {
  const state = props.state;
  const [copyStatus, setCopyStatus] = createSignal("");
  const [answerCopyStatus, setAnswerCopyStatus] = createSignal("");
  const [editablePrompt, setEditablePrompt] = createSignal("");

  const prompt = createMemo(() => [
    "Stock-analysis response:",
    jsonForPrompt({
      symbol: state.symbol(),
      analysis_type: state.analysisType(),
      results: state.jobResults(),
    }),
    "",
    "Prompt instructions:",
    state.promptSuffix(),
  ].join("\n"));

  createEffect(() => {
    setEditablePrompt(prompt());
  });

  onMount(() => {
    if (state.geminiKey().trim() && state.geminiModels().length === 0) {
      state.loadGeminiModels();
    }
  });

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(editablePrompt());
      setCopyStatus("Copied");
      window.setTimeout(() => setCopyStatus(""), 1800);
    } catch {
      setCopyStatus("Copy failed");
    }
  }

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(state.geminiAnswer());
      setAnswerCopyStatus("Copied");
      window.setTimeout(() => setAnswerCopyStatus(""), 1800);
    } catch {
      setAnswerCopyStatus("Copy failed");
    }
  }

  const selectedGeminiModel = createMemo(() =>
    state.geminiModels().find((model) => model.id === state.geminiModel()),
  );

  const estimatedPromptTokens = createMemo(() =>
    Math.max(1, Math.ceil(editablePrompt().length / 4)),
  );

  const inputLimit = createMemo(() => selectedGeminiModel()?.inputTokenLimit || 0);
  const outputLimit = createMemo(() => selectedGeminiModel()?.outputTokenLimit || 0);
  const contextRemaining = createMemo(() => {
    if (!inputLimit()) return null;
    const actualPrompt = state.geminiUsage().promptTokens;
    const consumed = actualPrompt || estimatedPromptTokens();
    return Math.max(0, inputLimit() - consumed);
  });

  function formatTokens(value) {
    if (!Number.isFinite(value)) return "–";
    return value.toLocaleString("en-IN");
  }

  function shortModelDescription(model) {
    if (!model?.description) return "";
    const words = model.description.replace(/\s+/g, " ").trim().split(" ");
    return words.length <= 14
      ? words.join(" ")
      : `${words.slice(0, 14).join(" ")}...`;
  }

  return (
    <section class="ai-panel agent-prompt-panel" aria-labelledby="agentPromptTitle">
      <div class="section-heading compact">
        <div>
          <p class="section-kicker">Agent AI · Gemini optional</p>
          <h2 id="agentPromptTitle">Stock response agent</h2>
        </div>
        <button class="button secondary-button copy-button" type="button" onClick={copyPrompt}>
          {copyStatus() || "Copy prompt"}
        </button>
      </div>

      <div class="ai-toolbar">
        <div class="field ai-model-field">
          <label for="geminiModel">Gemini model</label>
          <select
            id="geminiModel"
            value={state.geminiModel()}
            disabled={state.geminiModelsLoading() || state.geminiModels().length === 0}
            onChange={(event) => state.setGeminiModel(event.currentTarget.value)}
          >
            <For each={state.geminiModels()}>
              {(model) => (
                <option value={model.id} title={model.description}>
                  {model.displayName} · {model.id} — {shortModelDescription(model)}
                </option>
              )}
            </For>
          </select>
          <Show when={selectedGeminiModel()?.description}>
            <p class="ai-model-description">
              {shortModelDescription(selectedGeminiModel())}
            </p>
          </Show>
        </div>

        <div class="usage-grid" aria-label="Gemini token usage">
          <div class="usage-card">
            <span>Last request</span>
            <strong>
              {formatTokens(state.geminiUsage().totalTokens)}
            </strong>
            <small>
              {formatTokens(state.geminiUsage().promptTokens)} in · {formatTokens(state.geminiUsage().responseTokens)} out
            </small>
          </div>
          <div class="usage-card">
            <span>Session used</span>
            <strong>
              {formatTokens(state.geminiSessionUsage().totalTokens)}
            </strong>
            <small>
              {state.geminiSessionUsage().requests} request{state.geminiSessionUsage().requests === 1 ? "" : "s"}
            </small>
          </div>
          <div class="usage-card">
            <span>Context remaining</span>
            <strong>
              {contextRemaining() === null ? "Unknown" : formatTokens(contextRemaining())}
            </strong>
            <small>
              {inputLimit()
                ? `of ${formatTokens(inputLimit())} input tokens`
                : "Model limit unavailable"}
            </small>
          </div>
          <div class="usage-card">
            <span>Account quota</span>
            <strong>Not exposed</strong>
            <small>Check Google AI Studio for billing and daily limits</small>
          </div>
        </div>
        <div class="usage-actions">
          <span class="key-note">
            Token counts come from Gemini responses. "Context remaining" is an estimate based on the selected model input limit.
          </span>
          <button
            class="button text-button usage-reset"
            type="button"
            onClick={state.resetGeminiSessionUsage}
          >
            Reset session usage
          </button>
        </div>
        <button
          class="button secondary-button ai-refresh-button"
          type="button"
          disabled={state.geminiModelsLoading() || !state.geminiKey().trim()}
          onClick={state.loadGeminiModels}
        >
          {state.geminiModelsLoading() ? "Loading..." : "Refresh models"}
        </button>
      </div>

      <label class="agent-prompt-label" for="agentPrompt">Prompt to paste into an agent chat</label>
      <textarea
        id="agentPrompt"
        class="agent-prompt"
        rows="12"
        value={editablePrompt()}
        onInput={(event) => setEditablePrompt(event.currentTarget.value)}
      />
      <p class="key-note">
        Includes the selected stock, analysis type, and full latest job response. Paste into an agent that can search recent market news.
      </p>

      <div class="ai-actions">
        <div class={`hint ${state.geminiStatusTone()}`}>{state.geminiStatus()}</div>
        <button
          class="button primary-button"
          type="button"
          disabled={
            state.geminiGenerating()
            || state.geminiModelsLoading()
            || !state.geminiKey().trim()
            || !state.jobResults().length
          }
          onClick={() => state.runGeminiPrompt(editablePrompt())}
        >
          {state.geminiGenerating()
            ? "Generating..."
            : state.jobResults().length
              ? "Ask Gemini"
              : "Run analysis first"}
        </button>
      </div>

      <Show when={state.geminiAnswer()}>
        <article class="ai-answer">
          <div class="ai-answer-heading">
            <h3>Gemini response</h3>
            <button class="button secondary-button copy-button" type="button" onClick={copyAnswer}>
              {answerCopyStatus() || "Copy response"}
            </button>
          </div>
          <p>{state.geminiAnswer()}</p>
          <Show when={state.geminiSources().length}>
            <div class="ai-sources">
              <h4>Sources</h4>
              <ul>
                <For each={state.geminiSources()}>
                  {(source) => (
                    <li>
                      <a href={source.uri} target="_blank" rel="noopener noreferrer">
                        {source.title}
                      </a>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>
        </article>
      </Show>
    </section>
  );
}
