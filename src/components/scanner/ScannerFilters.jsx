import { createSignal, For, Show } from "solid-js";
import { effectiveLookbackMin } from "../../state/scannerFilterUtils.js";
import ScannerViewsBar from "./ScannerViewsBar.jsx";

const fields = [
  ["min1mRs", "Min 1m move (Rs)", "0 (any)"],
  ["minPrice", "Min price (Rs)", "0"],
  ["maxPrice", "Max price (Rs)", "Unlimited"],
  ["minChgPct", "Min |%Chng|", "0%"],
  ["maxChgPct", "Max |%Chng|", "No cap"],
];
const presets = [
  ["1m >= Rs 5", { min1mRs: "5" }],
  ["Rs 2+", { min1mRs: "2" }],
  ["Rs 10+", { min1mRs: "10" }],
  ["Rs 100+", { min1mRs: "100" }],
  ["Rs 100 - Rs 2,500", { minPrice: "100", maxPrice: "2500" }],
  ["Max 9.5% (skip 10% circuit)", { maxChgPct: "9.5" }],
  ["Max 16%", { maxChgPct: "16" }],
  ["All prices & %", { min1mRs: "", minPrice: "50", maxPrice: "", minChgPct: "", maxChgPct: "", onlyActionable: false }],
];

function filterSummary(f) {
  const price = f.maxPrice ? `₹${f.minPrice || 0} to ₹${f.maxPrice}` : `From ₹${f.minPrice || 0}`;
  const change = f.minChgPct || f.maxChgPct ? `, ${f.minChgPct || 0}% to ${f.maxChgPct ? `${f.maxChgPct}%` : "no cap"}` : "";
  const window = effectiveLookbackMin(f.lookbackMin, f.barMin);
  return `${price}${change}, ${f.min1mRs ? `₹${f.min1mRs}+` : "any move"} in ${window}m, ${f.measure}, ${f.direction}`;
}

export default function ScannerFilters(props) {
  const state = props.state;
  const scanner = state.scanner;
  const filters = scanner.scannerFilters;
  const [expanded, setExpanded] = createSignal(false);
  const [draft, setDraft] = createSignal({});
  const discard = () => setDraft({});

  function apply(event) {
    event.preventDefault();
    if (scanner.updateScannerFilters(draft())) discard();
  }

  function applyPreset(patch) {
    if (!scanner.updateScannerFilters(patch)) return;
    const next = { ...draft() };
    for (const key of Object.keys(patch)) delete next[key];
    setDraft(next);
  }

  return (
    <>
      <div class="filter-toolbar">
        <button class="button secondary-button compact-button" type="button" aria-controls="scan-filters"
          aria-expanded={expanded()} onClick={() => setExpanded(!expanded())}>Filters</button>
        <span class="filter-summary muted">{filterSummary(filters())}</span>
        <button class="button compact-button scanner-toggle-btn" type="button" aria-pressed={filters().onlyActionable}
          onClick={() => scanner.updateScannerFilters({ onlyActionable: !filters().onlyActionable })}>
          {filters().onlyActionable ? "Calls only: ON" : "Calls only"}
        </button>
        <Show when={scanner.scannerPreferencesSupported()}>
          <ScannerViewsBar state={state} expanded={expanded()} onSelect={discard} />
        </Show>
      </div>
      <Show when={scanner.scannerPreferencesHint()}>
        <p class="scanner-prefs-hint" role="status">{scanner.scannerPreferencesHint()}</p>
      </Show>
      <form id="scan-filters" class="scanner-filter-bar" hidden={!expanded()} onSubmit={apply}>
        <div class="scanner-filter-grid">
          <For each={fields}>
            {([key, label, placeholder]) => (
              <div class="field">
                <label for={`scan-${key}`}>{label}</label>
                <input id={`scan-${key}`} type="number" min={key === "maxPrice" ? "0.01" : "0"} step="any"
                  inputmode="decimal" placeholder={placeholder} aria-describedby="run-hint"
                  value={draft()[key] ?? filters()[key] ?? ""}
                  onInput={(event) => setDraft({ ...draft(), [key]: event.currentTarget.value })} />
              </div>
            )}
          </For>
        </div>
        <div class="scanner-filter-grid scanner-filter-grid-window">
          <For each={[["lookbackMin", "Lookback (min)", [1, 3, 5, 10, 15]], ["barMin", "Bar size", [1, 2, 5, 15, 30, 60]]]}>
            {([key, label, options]) => (
              <div class="field">
                <label for={`scan-${key}`}>{label}</label>
                <select id={`scan-${key}`} value={String(filters()[key])}
                  onChange={(event) => scanner.updateScannerFilters({ [key]: Number(event.currentTarget.value) })}>
                  <For each={options}>{(opt) => <option value={String(opt)}>{opt} min</option>}</For>
                </select>
              </div>
            )}
          </For>
          <For each={[["measure", "Measure", { net: "Net", big: "Big move" }], ["direction", "Direction", { both: "Both", up: "Up", down: "Down" }]]}>
            {([key, label, choices]) => (
              <div class="field">
                <span class="muted">{label}</span>
                <div class="scanner-measure-toggles" role="group" aria-label={`Surge ${key}`}>
                  <For each={Object.entries(choices)}>
                    {([id, text]) => (
                      <button type="button" class="button compact-button scanner-toggle-btn"
                        aria-pressed={filters()[key] === id} onClick={() => scanner.updateScannerFilters({ [key]: id })}>
                        {text}
                      </button>
                    )}
                  </For>
                </div>
              </div>
            )}
          </For>
        </div>
        <div class="scanner-filter-actions">
          <button type="submit" class="button primary-button compact-button" disabled={!state.connected()}>Apply</button>
          <button type="button" class="button secondary-button compact-button" onClick={() => { discard(); scanner.resetScannerFilters(); }}>Reset</button>
          <span class="muted">Effective window: {effectiveLookbackMin(filters().lookbackMin, filters().barMin)} min</span>
        </div>
        <div class="scanner-presets" role="group" aria-label="Quick filter presets">
          <span class="muted">Presets:</span>
          <For each={presets}>
            {([label, patch]) => (
              <button type="button" class="symbol-chip" onClick={() => applyPreset(patch)}
                aria-pressed={Object.entries(patch).every(([key, value]) => filters()[key] === value)}>
                {label}
              </button>
            )}
          </For>
        </div>
      </form>
    </>
  );
}
