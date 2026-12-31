import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";
import { readStoredValue, writeStoredValue } from "../state/storage.js";

const CHAT_COLLAPSED_STORAGE = "stocksweb.chatCollapsed";

export default function AgentPromptPanel(props) {
  const state = props.state;
  const [collapsed, setCollapsed] = createSignal(readStoredValue(CHAT_COLLAPSED_STORAGE) !== "0");
  const [copyStatus, setCopyStatus] = createSignal("");
  const [copiedMessageId, setCopiedMessageId] = createSignal("");
  const [editablePrompt, setEditablePrompt] = createSignal("");
  let chatMessagesElement;

  const prompt = createMemo(() => state.gemini.buildStockPrompt());

  createEffect(() => setEditablePrompt(prompt()));

  createEffect(() => {
    const messages = state.gemini.activeChat()?.messages || [];
    if (!messages.length || !chatMessagesElement) return;
    window.requestAnimationFrame(() => {
      chatMessagesElement.scrollTop = chatMessagesElement.scrollHeight;
    });
  });

  onMount(() => {
    if (state.gemini.geminiKey().trim() && state.gemini.geminiModels().length === 0) {
      state.gemini.loadGeminiModels();
    }
  });

  const selectedGeminiModel = createMemo(() =>
    state.gemini.geminiModels().find((model) => model.id === state.gemini.geminiModel()),
  );

  const estimatedPromptTokens = createMemo(() =>
    Math.max(1, Math.ceil(editablePrompt().length / 4)),
  );
  const inputLimit = createMemo(() => selectedGeminiModel()?.inputTokenLimit || 0);
  const contextRemaining = createMemo(() => {
    if (!inputLimit()) return null;
    const consumed = state.gemini.geminiUsage().promptTokens || estimatedPromptTokens();
    return Math.max(0, inputLimit() - consumed);
  });

  function formatTokens(value) {
    if (!Number.isFinite(value)) return "-";
    return value.toLocaleString("en-IN");
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(editablePrompt());
      setCopyStatus("Copied");
      window.setTimeout(() => setCopyStatus(""), 1800);
    } catch {
      setCopyStatus("Copy failed");
    }
  }

  async function copyMessageText(messageId, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(messageId);
      window.setTimeout(() => {
        if (copiedMessageId() === messageId) setCopiedMessageId("");
      }, 1800);
    } catch {
      setCopiedMessageId("");
    }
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
    await state.gemini.sendChatMessage();
  }

  function handleComposerKeyDown(event) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!state.gemini.geminiGenerating() && state.gemini.geminiKey().trim() && state.gemini.chatInput().trim() && state.hasActiveOutput()) {
        void state.gemini.sendChatMessage();
      }
    }
  }

  function toggleCollapsed() {
    const next = !collapsed();
    setCollapsed(next);
    writeStoredValue(CHAT_COLLAPSED_STORAGE, next ? "1" : "0");
  }

  return (
    <section class={`ai-panel agent-prompt-panel ${collapsed() ? "collapsed" : ""}`} aria-labelledby="agentPromptTitle">
      <div class="ai-panel-head">
        <div>
          <h2 id="agentPromptTitle">Gemini review</h2>
          <p class="panel-subcopy">
            {state.hasActiveOutput() ? `Reviews ${state.gemini.contextSymbol()} ${state.gemini.contextType()}` : "Run a report to start a review."}
          </p>
        </div>
        <div class="ai-panel-actions">
          <button
            class="button secondary-button compact-button"
            type="button"
            aria-expanded={!collapsed()}
            onClick={toggleCollapsed}
          >
            {collapsed() ? "Show chat" : "Hide chat"}
          </button>
          <Show when={!collapsed()}>
            <button
              class="button secondary-button copy-button"
              type="button"
              onClick={copyPrompt}
            >
              {copyStatus() || "Copy prompt JSON"}
            </button>
          </Show>
        </div>
      </div>
      <Show when={!collapsed()}>

      <div class="usage-strip" aria-label="Gemini token usage">
        <div class="usage-cell">
          <span>Last turn</span>
          <strong>{formatTokens(state.gemini.geminiUsage().totalTokens)}</strong>
          <small>
            {formatTokens(state.gemini.geminiUsage().promptTokens)} in / {formatTokens(state.gemini.geminiUsage().responseTokens)} out
          </small>
        </div>
        <div class="usage-cell">
          <span>Session total</span>
          <strong>{formatTokens(state.gemini.geminiSessionUsage().totalTokens)}</strong>
          <small>
            {state.gemini.geminiSessionUsage().requests} request{state.gemini.geminiSessionUsage().requests === 1 ? "" : "s"}
          </small>
        </div>
        <div class="usage-cell">
          <span>Context budget</span>
          <strong>{contextRemaining() === null ? "Unknown" : formatTokens(contextRemaining())}</strong>
          <small>{inputLimit() ? `of ${formatTokens(inputLimit())}` : "model limit unlisted"}</small>
        </div>
      </div>

      <div class="chat-shell">
        <aside class="chat-history">
          <div class="chat-history-header">
            <span>Threads</span>
            <button class="button secondary-button chat-new-button" type="button" onClick={state.gemini.newChat}>
              New
            </button>
          </div>
          <div class="chat-history-list">
            <For
              each={state.gemini.chats()}
              fallback={<div class="chat-history-empty">No saved threads.</div>}
            >
              {(chat) => (
                <button
                  class={`chat-history-item ${state.gemini.activeChatId() === chat.id ? "active" : ""}`}
                  type="button"
                  onClick={() => state.gemini.setActiveChatId(chat.id)}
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
              <strong>
                {state.gemini.activeChat() ? state.gemini.activeChat().title : "New review thread"}
              </strong>
              <div class="chat-context-chips">
                <span>{state.gemini.contextSymbol() || "Market"}</span>
                <span>{state.gemini.contextType()}</span>
              </div>
            </div>
            <Show when={state.gemini.activeChat()}>
              <div class="chat-header-actions">
                <button
                  class="button text-button chat-delete-button"
                  type="button"
                  onClick={() => state.gemini.deleteChat(state.gemini.activeChatId())}
                >
                  Delete thread
                </button>
              </div>
            </Show>
          </div>

          <div
            class="chat-messages"
            ref={chatMessagesElement}
            tabindex="0"
            role="log"
            aria-label="Chat messages"
          >
            <Show
              when={state.gemini.activeChat()?.messages.length}
              fallback={
                <div class="chat-empty">
                  <p class="empty-title">Ask for a second opinion</p>
                  <p>Run an analysis, then ask Gemini to verify catalysts, news, or invalidation levels.</p>
                </div>
              }
            >
              <For each={state.gemini.activeChat()?.messages || []}>
                {(message) => (
                  <article class={`chat-message ${message.role}`}>
                    <div class="chat-message-header">
                      <strong>{message.role === "user" ? "You" : "Gemini"}</strong>
                      <div class="chat-message-actions">
                        <span>{formatChatTime(message.createdAt)}</span>
                        <button
                          class="chat-message-copy"
                          type="button"
                          onClick={() => copyMessageText(message.id, message.text)}
                        >
                          {copiedMessageId() === message.id ? "Copied" : "Copy"}
                        </button>
                        <button
                          class="chat-message-delete"
                          type="button"
                          onClick={() => state.gemini.deleteMessage(state.gemini.activeChatId(), message.id)}
                          aria-label="Delete message"
                        >
                          Remove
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
            <div class="composer-toolbar">
              <select
                class="composer-model"
                aria-label="Gemini model"
                value={state.gemini.geminiModel()}
                disabled={state.gemini.geminiModelsLoading() || state.gemini.geminiModels().length === 0}
                onChange={(event) => state.gemini.setGeminiModel(event.currentTarget.value)}
              >
                <Show
                  when={state.gemini.geminiModels().length > 0}
                  fallback={
                    <option value="">
                      {state.gemini.geminiModelsLoading()
                        ? "Checking supported models..."
                        : state.gemini.geminiKey().trim()
                          ? "Click Verify to check models"
                          : "Add Gemini key in Settings"}
                    </option>
                  }
                >
                  <For each={state.gemini.geminiModels()}>
                    {(model) => (
                      <option value={model.id}>
                        {model.displayName && model.displayName !== model.id
                          ? `${model.displayName} (${model.id})`
                          : model.id}
                      </option>
                    )}
                  </For>
                </Show>
              </select>
              <button
                class="chat-mini-action"
                type="button"
                disabled={state.gemini.geminiModelsLoading() || !state.gemini.geminiKey().trim()}
                onClick={() => state.gemini.loadGeminiModels({ forceVerify: true })}
              >
                {state.gemini.geminiModelsLoading() ? "Checking..." : "Verify"}
              </button>
              <button
                class="chat-mini-action"
                type="button"
                onClick={state.gemini.resetGeminiSessionUsage}
              >
                Reset usage
              </button>
            </div>
            <textarea
              rows="3"
              aria-label="Message Gemini"
              value={state.gemini.chatInput()}
              onKeyDown={handleComposerKeyDown}
              onInput={(event) => state.gemini.setChatInput(event.currentTarget.value)}
              placeholder={
                state.gemini.activeChat()
                  ? "Follow up on this analysis (Ctrl+Enter to send)..."
                  : "Ask Gemini to critique this call against live news (Ctrl+Enter to send)..."
              }
              disabled={!state.gemini.geminiKey().trim()}
            />
            <div class="chat-composer-actions">
              <span role="status" class={`hint ${state.gemini.geminiStatusTone()}`}>{state.gemini.geminiStatus()}</span>
              <button
                class="button primary-button"
                type="submit"
                disabled={
                  state.gemini.geminiGenerating()
                  || !state.gemini.geminiKey().trim()
                  || !state.gemini.chatInput().trim()
                  || !state.hasActiveOutput()
                }
              >
                {state.gemini.geminiGenerating() ? "Generating..." : "Send"}
              </button>
            </div>
          </form>
        </div>
      </div>
      </Show>
    </section>
  );
}
