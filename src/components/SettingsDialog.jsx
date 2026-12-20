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
      class="settings-dialog"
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
          <h2>Workspace settings</h2>
          <button
            class="close-button"
            type="button"
            aria-label="Close settings"
            onClick={() => dialog.close()}
          >
            x
          </button>
        </div>
        <div class="settings-content">
          <div class="field endpoint-field">
            <label for="apiEndpoint">API endpoint</label>
            <input
              id="apiEndpoint"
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
                id="apiKey"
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
          <div class="field prompt-suffix-field">
            <label for="promptSuffix">Agent review instructions</label>
            <textarea
              id="promptSuffix"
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
            <Show when={suffixStatus()}>
              <div class={`hint ${suffixStatusTone()}`}>{suffixStatus()}</div>
            </Show>
          </div>
          <Show when={state.settingsHint()}>
            <div class={`settings-feedback hint ${state.settingsHintTone()}`}>{state.settingsHint()}</div>
          </Show>
          <Show when={state.gemini.geminiStatus()}>
            <div class={`settings-feedback hint ${state.gemini.geminiStatusTone()}`}>{state.gemini.geminiStatus()}</div>
          </Show>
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
