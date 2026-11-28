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
    "Act as a strict educational market-analysis reviewer.",
    "Verify the supplied prediction against current market news and the latest available evidence.",
    "Use only reliable recent sources. If evidence is unavailable or conflicting, say so clearly.",
    "Do not invent prices, data, filings, catalysts, news, or certainty.",
    "Keep the complete answer under 120 words.",
    "",
    "Return exactly these three numbered items:",
    "1. TRADE: Answer TRADE or NO TRADE. Add the strongest 1-2 reasons. Include key trigger levels only if needed.",
    "2. PREDICTION CHECK: Answer CORRECT, PARTLY CORRECT, WRONG, or UNVERIFIED. Compare the prediction with current market news and explain whether it is aligned.",
    "3. CRITIQUE: Give only the most important mistake or missing point in the analysis, or answer NONE.",
    "",
    "Be direct and concise. No bullets inside these items. No extra sections, disclaimers, or long explanations.",
    "",
    "Stock-analysis response:",
    jsonForPrompt({
      symbol: state.symbol(),
      analysis_type: state.analysisType(),
      results: state.jobResults(),
    }),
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
                  {model.displayName} · {model.id}
                </option>
              )}
            </For>
          </select>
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
          }
          onClick={() => state.runGeminiPrompt(editablePrompt())}
        >
          {state.geminiGenerating() ? "Generating..." : "Ask Gemini"}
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
