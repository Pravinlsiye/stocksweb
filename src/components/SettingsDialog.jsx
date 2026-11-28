import { Show } from "solid-js";

export default function SettingsDialog(props) {
  const state = props.state;
  let dialog;

  async function connect(event) {
    const connected = await state.connect(event);
    if (connected) dialog.close();
  }

  return (
    <dialog
      class="settings-dialog"
      ref={(element) => {
        dialog = element;
        props.onReady?.(element);
      }}
    >
      <form class="settings-sheet" onSubmit={connect}>
        <div class="settings-header">
          <div>
            <p class="section-kicker">Workspace</p>
            <h2>Settings</h2>
          </div>
          <button class="close-button" type="button" aria-label="Close settings" onClick={() => dialog.close()}>
            ×
          </button>
        </div>
        <div class="settings-content">
          <div class="endpoint-row">
            <span>API endpoint</span>
            <code>api.y2ksaas.com</code>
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
                placeholder="Enter API key"
              />
              <button class="show-key-button" type="button" onClick={() => state.setShowKey((value) => !value)}>
                {state.showKey() ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <p class="key-note">The Stocks API key is stored in local storage on this browser for automatic connection.</p>
          <div class="field">
            <label for="geminiApiKey">Gemini API key <span class="optional-label">(optional)</span></label>
            <div class="secret-control">
              <input
                id="geminiApiKey"
                type={state.showGeminiKey() ? "text" : "password"}
                value={state.geminiKey()}
                onInput={(event) => state.setGeminiKey(event.currentTarget.value)}
                autocomplete="off"
                placeholder="Enter Google AI Studio key"
              />
              <button class="show-key-button" type="button" onClick={() => state.setShowGeminiKey((value) => !value)}>
                {state.showGeminiKey() ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <button
            class="button secondary-button settings-model-button"
            type="button"
            disabled={state.geminiModelsLoading() || !state.geminiKey().trim()}
            onClick={state.loadGeminiModels}
          >
            {state.geminiModelsLoading() ? "Loading..." : "Load available models"}
          </button>
          <p class="key-note">Gemini is optional. Its key and selected model are stored in local storage on this browser.</p>
          <div class={`settings-feedback hint ${state.settingsHintTone()}`}>{state.settingsHint()}</div>
          <Show when={state.geminiStatus()}>
            <div class={`settings-feedback hint ${state.geminiStatusTone()}`}>{state.geminiStatus()}</div>
          </Show>
        </div>
        <div class="settings-footer">
          <button class="button text-button" type="button" onClick={state.disconnect}>Disconnect</button>
          <button class="button primary-button" type="submit">Connect</button>
        </div>
      </form>
    </dialog>
  );
}
