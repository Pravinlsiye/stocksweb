import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";

function jsonForPrompt(value) {
  return JSON.stringify(value, null, 2).slice(0, 16000);
}

export default function AgentPromptPanel(props) {
  const state = props.state;
  const [copyStatus, setCopyStatus] = createSignal("");
  const [answerCopyStatus, setAnswerCopyStatus] = createSignal("");
  const [editablePrompt, setEditablePrompt] = createSignal("");
  let chatMessagesElement;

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

  createEffect(() => setEditablePrompt(prompt()));

  createEffect(() => {
    const messages = state.activeChat()?.messages || [];
    if (!messages.length || !chatMessagesElement) return;
    window.requestAnimationFrame(() => {
      chatMessagesElement.scrollTop = chatMessagesElement.scrollHeight;
    });
  });

  onMount(() => {
    if (state.geminiKey().trim() && state.geminiModels().length === 0) {
      state.loadGeminiModels();
    }
  });

  const selectedGeminiModel = createMemo(() =>
    state.geminiModels().find((model) => model.id === state.geminiModel()),
  );

  const estimatedPromptTokens = createMemo(() =>
    Math.max(1, Math.ceil(editablePrompt().length / 4)),
  );
  const inputLimit = createMemo(() => selectedGeminiModel()?.inputTokenLimit || 0);
  const contextRemaining = createMemo(() => {
    if (!inputLimit()) return null;
    const consumed = state.geminiUsage().promptTokens || estimatedPromptTokens();
    return Math.max(0, inputLimit() - consumed);
  });

  function formatTokens(value) {
    if (!Number.isFinite(value)) return "–";
    return value.toLocaleString("en-IN");
  }

  async function copyText(text, statusSetter) {
    try {
      await navigator.clipboard.writeText(text);
      statusSetter("Copied");
      window.setTimeout(() => statusSetter(""), 1800);
    } catch {
      statusSetter("Copy failed");
    }
  }

  function shortModelDescription(model) {
    if (!model?.description) return "";
    const words = model.description.replace(/\s+/g, " ").trim().split(" ");
    return words.length <= 14 ? words.join(" ") : `${words.slice(0, 14).join(" ")}...`;
  }

  function formatChatTime(value) {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? ""
      : date.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  async function sendMessage(event) {
    event?.preventDefault();
    await state.sendChatMessage();
  }

  return (
    <section class="ai-panel agent-prompt-panel" aria-labelledby="agentPromptTitle">
      <div class="section-heading compact">
        <div>
          <p class="section-kicker">Agent AI · Gemini optional</p>
          <h2 id="agentPromptTitle">Stock response agent</h2>
        </div>
        <button
          class="button secondary-button copy-button"
          type="button"
          onClick={() => copyText(editablePrompt(), setCopyStatus)}
        >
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
        <div class="ai-control-stack">
          <div class="usage-grid" aria-label="Gemini token usage">
            <div class="usage-card">
              <span>Last request</span>
              <strong>{formatTokens(state.geminiUsage().totalTokens)}</strong>
              <small>{formatTokens(state.geminiUsage().promptTokens)} in · {formatTokens(state.geminiUsage().responseTokens)} out</small>
            </div>
            <div class="usage-card">
              <span>Session used</span>
              <strong>{formatTokens(state.geminiSessionUsage().totalTokens)}</strong>
              <small>{state.geminiSessionUsage().requests} request{state.geminiSessionUsage().requests === 1 ? "" : "s"}</small>
            </div>
            <div class="usage-card">
              <span>Context remaining</span>
              <strong>{contextRemaining() === null ? "Unknown" : formatTokens(contextRemaining())}</strong>
              <small>{inputLimit() ? `of ${formatTokens(inputLimit())} input tokens` : "Model limit unavailable"}</small>
            </div>
          </div>
          <div class="usage-actions ai-usage-actions">
            <span class="key-note">
              Token counts come from Gemini responses. Context remaining is an estimate.
            </span>
            <div class="usage-action-buttons">
              <button
                class="button text-button usage-reset"
                type="button"
                onClick={state.resetGeminiSessionUsage}
              >
                Reset usage
              </button>
              <button
                class="button secondary-button ai-refresh-button"
                type="button"
                disabled={state.geminiModelsLoading() || !state.geminiKey().trim()}
                onClick={state.loadGeminiModels}
              >
                {state.geminiModelsLoading() ? "Loading..." : "Refresh models"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="chat-shell">
        <aside class="chat-history">
          <div class="chat-history-header">
            <span>Chats</span>
            <button class="button secondary-button chat-new-button" type="button" onClick={state.newChat}>
              New chat
            </button>
          </div>
          <div class="chat-history-list">
            <For
              each={state.chats()}
              fallback={<div class="chat-history-empty">No saved chats.</div>}
            >
              {(chat) => (
                <button
                  class={`chat-history-item ${state.activeChatId() === chat.id ? "active" : ""}`}
                  type="button"
                  onClick={() => state.setActiveChatId(chat.id)}
                >
                  <span class="chat-history-title">{chat.title}</span>
                  <span class="chat-history-time">{formatChatTime(chat.updatedAt)}</span>
                </button>
              )}
            </For>
          </div>
        </aside>

        <div class="chat-workspace">
          <div class="chat-workspace-header">
            <div>
              <span class="chat-context-label">Context</span>
              <strong>
                {state.activeChat()
                  ? state.activeChat().title
                  : "New chat"}
              </strong>
              <div class="chat-context-chips">
                <span>{state.symbol() || "No stock"}</span>
                <span>{state.analysisType() || "No analysis"}</span>
              </div>
            </div>
            <Show when={state.activeChat()}>
              <button
                class="button text-button chat-delete-button"
                type="button"
                onClick={() => state.deleteChat(state.activeChatId())}
              >
                Delete chat
              </button>
            </Show>
          </div>

          <div class="chat-messages" ref={chatMessagesElement}>
            <Show
              when={state.activeChat()?.messages.length}
              fallback={
                <div class="chat-empty">
                  <span class="empty-mark" aria-hidden="true">—</span>
                  <p>Start a new chat to discuss this stock response.</p>
                </div>
              }
            >
              <For each={state.activeChat()?.messages || []}>
                {(message) => (
                  <article class={`chat-message ${message.role}`}>
                    <div class="chat-message-header">
                      <strong>{message.role === "user" ? "You" : "Gemini"}</strong>
                      <div class="chat-message-actions">
                        <span>{formatChatTime(message.createdAt)}</span>
                        <button
                          class="chat-message-copy"
                          type="button"
                          onClick={() => copyText(message.text, setAnswerCopyStatus)}
                        >
                          {answerCopyStatus() || "Copy"}
                        </button>
                        <button
                          class="chat-message-delete"
                          type="button"
                          onClick={() => state.deleteMessage(state.activeChatId(), message.id)}
                          aria-label="Delete message"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <p>{message.text}</p>
                    <Show when={message.sources?.length}>
                      <div class="ai-sources">
                        <h4>Sources</h4>
                        <ul>
                          <For each={message.sources}>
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
                )}
              </For>
            </Show>
          </div>

          <form class="chat-composer" onSubmit={sendMessage}>
            <textarea
              rows="3"
              value={state.chatInput()}
              onInput={(event) => state.setChatInput(event.currentTarget.value)}
              placeholder={
                state.activeChat()
                  ? "Continue this analysis..."
                  : "Start a new analysis chat..."
              }
              disabled={!state.geminiKey().trim()}
            />
            <div class="chat-composer-actions">
              <span class={`hint ${state.geminiStatusTone()}`}>{state.geminiStatus()}</span>
              <button
                class="button primary-button"
                type="submit"
                disabled={
                  state.geminiGenerating()
                  || !state.geminiKey().trim()
                  || !state.chatInput().trim()
                  || !state.jobResults().length
                }
              >
                {state.geminiGenerating() ? "Generating..." : "Send"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <details class="prompt-details">
        <summary>View or copy stock context prompt</summary>
        <label class="agent-prompt-label" for="agentPrompt">Prompt context</label>
        <textarea
          id="agentPrompt"
          class="agent-prompt"
          rows="10"
          value={editablePrompt()}
          onInput={(event) => setEditablePrompt(event.currentTarget.value)}
        />
      </details>
    </section>
  );
}
