import { For, Show } from "solid-js";

export default function AiPanel(props) {
  const state = props.state;
  return (
    <section class="ai-panel" aria-labelledby="aiTitle">
      <div class="section-heading compact">
        <div>
          <p class="section-kicker">Gemini</p>
          <h2 id="aiTitle">Ask about this response</h2>
        </div>
        <span class="ai-model">{state.geminiModel()}</span>
      </div>
      <form class="ai-form" onSubmit={state.askGemini}>
        <label for="aiQuestion">Your question</label>
        <textarea
          id="aiQuestion"
          rows="4"
          value={state.aiQuestion()}
          onInput={(event) => state.setAiQuestion(event.currentTarget.value)}
          placeholder="What latest news could move this stock, and what confirmation should I watch?"
        />
        <div class="ai-actions">
          <span class="key-note">Gemini may search recent news and uses the stock response as context. It is not financial advice.</span>
          <button class="button primary-button" type="submit" disabled={state.aiLoading()}>
            {state.aiLoading() ? "Asking..." : "Ask Gemini"}
          </button>
        </div>
      </form>
      <Show when={state.aiError()}>
        <div class="error-box">{state.aiError()}</div>
      </Show>
      <Show when={state.aiAnswer()}>
        <article class="ai-answer">
          <h3>Gemini view</h3>
          <p>{state.aiAnswer()}</p>
          <Show when={state.aiSources().length}>
            <div class="ai-sources">
              <h4>Sources</h4>
              <ul>
                <For each={state.aiSources()}>
                  {(source) => (
                    <li>
                      <a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}</a>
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
