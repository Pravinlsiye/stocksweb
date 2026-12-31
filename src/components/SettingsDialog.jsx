import { createSignal, Show } from "solid-js";
import { formatBuildVersionLine } from "../appVersion.js";
import { DEFAULT_AGENT_PROMPT_SUFFIX } from "../state/storage.js";

export default function SettingsDialog(props) {
  const state = props.state;
  let dialog;
  const [suffixDraft, setSuffixDraft] = createSignal(state.gemini.promptSuffix());
  const [suffixStatus, setSuffixStatus] = createSignal("");
  const [suffixStatusTone, setSuffixStatusTone] = createSignal("");

  async function connect(event) {
    const connected = await state.connect(event);
    if (connected) dialog.close();
  }

  function savePromptSuffix() {
    if (!suffixDraft().trim()) {
      setSuffixStatus("Enter prompt instructions.");
      setSuffixStatusTone("bad");
      return;
    }
    state.gemini.setPromptSuffix(suffixDraft());
    setSuffixStatus("Prompt saved.");
    setSuffixStatusTone("ok");
  }

  function resetPromptSuffix() {
    setSuffixDraft(DEFAULT_AGENT_PROMPT_SUFFIX);
    state.gemini.resetPromptSuffix();
    setSuffixStatus("Default prompt restored.");
    setSuffixStatusTone("ok");
  }

  return (
    <dialog
      class="settings-dialog" aria-labelledby="settings-title"
      onClick={(event) => {
        if (event.target === dialog) dialog.close();
      }}
      ref={(element) => {
        dialog = element;
        props.onReady?.(element);
      }}
    >
      <form class="settings-sheet" onSubmit={connect}>
        <div class="settings-header">
          <h2 id="settings-title">Workspace settings</h2>
          <button
            class="close-button"
            type="button"
            aria-label="Close settings"
            onClick={() => dialog.close()}
          >
            Close
          </button>
        </div>
        <div class="settings-content">
          <button class="button secondary-button" type="button" onClick={state.cycleTheme}>
            Theme: {{ auto: "Auto", light: "Light", dark: "Dark" }[state.theme()]}
          </button>
          <section class="settings-section" aria-labelledby="stocksApiSettingsTitle">
            <h3 id="stocksApiSettingsTitle">Stocks API</h3>
            <div class="field endpoint-field">
              <label for="apiEndpoint">API endpoint</label>
              <input
                id="apiEndpoint" aria-describedby="settings-hint"
                aria-invalid={state.settingsHintTone() === "bad" && !state.endpoint().trim()}
                type="url"
                value={state.endpoint()}
                onInput={(event) => state.setEndpoint(event.currentTarget.value)}
                autocomplete="url"
                placeholder="https://api.y2ksaas.com"
              />
            </div>
            <div class="field">
              <label for="apiKey">Stocks API key</label>
              <div class="secret-control">
                <input
                  id="apiKey" aria-describedby="settings-hint"
                  aria-invalid={state.settingsHintTone() === "bad" && Boolean(state.endpoint().trim())}
                  type={state.showKey() ? "text" : "password"}
                  value={state.key()}
                  onInput={(event) => state.setKey(event.currentTarget.value)}
                  autocomplete="current-password"
                  placeholder="Enter X-API-Key"
                />
                <button
                  class="show-key-button"
                  type="button"
                  onClick={() => state.setShowKey((value) => !value)}
                >
                  {state.showKey() ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <p class="key-note">Stored locally in this browser for automatic connection.</p>
            <div id="settings-hint" class={`settings-feedback hint ${state.settingsHintTone()}`} role="status">{state.settingsHint()}</div>
          </section>

          <section class="settings-section" aria-labelledby="geminiSettingsTitle">
            <h3 id="geminiSettingsTitle">Gemini assistant</h3>
            <div class="field">
              <label for="geminiApiKey">
                Gemini API key <span class="optional-label">(optional)</span>
              </label>
              <div class="secret-control">
                <input
                  id="geminiApiKey"
                  type={state.gemini.showGeminiKey() ? "text" : "password"}
                  value={state.gemini.geminiKey()}
                  onInput={(event) => state.gemini.setGeminiKey(event.currentTarget.value)}
                  autocomplete="off"
                  placeholder="Enter Google AI Studio key"
                />
                <button
                  class="show-key-button"
                  type="button"
                  onClick={() => state.gemini.setShowGeminiKey((value) => !value)}
                >
                  {state.gemini.showGeminiKey() ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <button
              class="button secondary-button settings-model-button"
              type="button"
              disabled={state.gemini.geminiModelsLoading() || !state.gemini.geminiKey().trim()}
              onClick={() => state.gemini.loadGeminiModels({ forceVerify: true })}
            >
              {state.gemini.geminiModelsLoading() ? "Checking supported models..." : "Verify Gemini models"}
            </button>
            <p class="key-note">Gemini key and model selection stay in this browser.</p>
            <Show when={state.gemini.geminiStatus()}>
              <div class={`settings-feedback hint ${state.gemini.geminiStatusTone()}`} role="status">
                {state.gemini.geminiStatus()}
              </div>
            </Show>
          </section>

          <section class="settings-section" aria-labelledby="promptSettingsTitle">
            <h3 id="promptSettingsTitle">Agent review instructions</h3>
            <div class="field prompt-suffix-field">
              <label for="promptSuffix">Instructions added to every review</label>
              <textarea
                id="promptSuffix"
                aria-describedby="suffix-feedback"
                class="prompt-suffix"
                rows="8"
                value={suffixDraft()}
                onInput={(event) => setSuffixDraft(event.currentTarget.value)}
                placeholder="Instructions appended to every agent review prompt"
              />
              <div class="prompt-suffix-actions">
                <button class="button text-button" type="button" onClick={resetPromptSuffix}>
                  Reset default
                </button>
                <button class="button secondary-button prompt-save-button" type="button" onClick={savePromptSuffix}>
                  Save instructions
                </button>
              </div>
              <div id="suffix-feedback" class={`hint ${suffixStatusTone()}`} role="status">{suffixStatus()}</div>
            </div>
          </section>
        </div>
        <p class="muted small settings-version-line">
          {formatBuildVersionLine(state.apiBuildLabel(), state.apiScannerSchemaVersion())}
        </p>
        <div class="settings-footer">
          <button class="button text-button" type="button" onClick={state.disconnect}>
            Disconnect
          </button>
          <button class="button primary-button" type="submit">
            Save & connect
          </button>
        </div>
      </form>
    </dialog>
  );
}
