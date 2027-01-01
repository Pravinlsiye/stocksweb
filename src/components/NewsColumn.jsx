import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { apiRequest } from "../api/stocksClient.js";
import { readStoredValue, writeStoredValue } from "../state/storage.js";
import { formatNewsTime } from "./newsFormat.js";

const NEWS_COLLAPSED_STORAGE = "stocksweb.newsCollapsed";

export default function NewsColumn(props) {
  const state = props.state;
  const [items, setItems] = createSignal([]);
  const [status, setStatus] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [collapsed, setCollapsed] = createSignal(readStoredValue(NEWS_COLLAPSED_STORAGE) === "1");
  const ticker = createMemo(() => String(props.symbol || "").trim().toUpperCase());
  createEffect(() => {
    const symbol = ticker();
    if (!symbol || !state.connected()) {
      setItems([]);
      setLoading(false);
      setStatus(symbol ? "Connect to load news." : "");
      return;
    }
    setItems([]);
    setLoading(true);
    setStatus("");
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => controller.abort());
    apiRequest(state.apiKey(), `/news/${encodeURIComponent(symbol)}`, { signal })
      .then((body) => {
        if (signal.aborted) return;
        setItems(Array.isArray(body?.items) ? body.items : []);
        const failed = Object.values(body?.sources || {}).filter((source) => source?.error).length;
        setStatus(failed ? "Some news sources did not respond." : "");
      })
      .catch((error) => {
        if (signal.aborted) return;
        setItems([]);
        setStatus(error?.message || "News unavailable.");
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
  });

  function toggle() {
    const next = !collapsed();
    setCollapsed(next);
    writeStoredValue(NEWS_COLLAPSED_STORAGE, next ? "1" : "");
  }

  return (
    <aside class={`news-column ${collapsed() ? "collapsed" : ""}`} aria-label="Stock news">
      <div class="news-column-head">
        <Show when={!collapsed()}>
          <div>
            <h2>News</h2>
            <p class="panel-subcopy">{props.symbol || "No symbol"}</p>
          </div>
        </Show>
        <button
          class="button secondary-button compact-button"
          type="button"
          aria-expanded={!collapsed()}
          onClick={toggle}
        >
          {collapsed() ? "News" : "Hide"}
        </button>
      </div>
      <Show when={!collapsed()}>
        <div class="news-column-body">
          <Show when={loading()}>
            <p class="muted small">Loading headlines...</p>
          </Show>
          <Show when={status()}>
            <p class="muted small">{status()}</p>
          </Show>
          <Show
            when={!loading() && items().length}
            fallback={<Show when={!loading() && !status()}><p class="muted small">No recent headlines.</p></Show>}
          >
            <ul class="news-list">
              <For each={items()}>
                {(item) => (
                  <li>
                    <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
                    <span class="muted small">
                      {item.source || "News"}
                      {item.published_at ? ` · ${formatNewsTime(item.published_at)}` : ""}
                    </span>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </div>
      </Show>
    </aside>
  );
}
