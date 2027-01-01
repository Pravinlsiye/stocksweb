import { createEffect, createSignal, on, Show } from "solid-js";
import { num } from "../../utils/format.js";

export default function PositionEditor(props) {
  const monitor = props.monitor;
  const [editing, setEditing] = createSignal(false);
  const [side, setSide] = createSignal("LONG");
  const [entry, setEntry] = createSignal("");
  const [qty, setQty] = createSignal("100");
  const ltp = () => monitor.monitorData().micro.ltp;
  const position = () => monitor.monitorData().position_advisor;

  // A fresh quote is not a change to the user's draft.
  createEffect(on(monitor.activeTrackedPosition, (tracked) => {
    setSide(tracked?.side || "LONG");
    setEntry(String(tracked?.entry_price ?? ltp() ?? ""));
    setQty(String(tracked?.quantity ?? 100));
  }));

  async function submit(event) {
    event.preventDefault();
    if (await monitor.trackPosition(side(), Number(entry()), Number(qty()))) setEditing(false);
  }

  return (
    <section class="position-editor" aria-label="Position tracking">
      <div class="quick-track-buttons">
        <Show when={position()} fallback={
          <>
            <button type="button" class="button secondary-button compact-button" disabled={!(ltp() > 0)}
              onClick={() => monitor.trackPosition("LONG", ltp(), Number(qty()) || 100)}>
              Track Long @ ₹{num(ltp())}
            </button>
            <button type="button" class="button secondary-button compact-button" disabled={!(ltp() > 0)}
              onClick={() => monitor.trackPosition("SHORT", ltp(), Number(qty()) || 100)}>
              Track Short @ ₹{num(ltp())}
            </button>
          </>
        }>
          <button type="button" class="button secondary-button compact-button" aria-expanded={editing()}
            onClick={() => setEditing(!editing())}>{editing() ? "Hide editor" : "Edit position"}</button>
          <button type="button" class="button secondary-button compact-button"
            onClick={() => { setEditing(false); void monitor.clearTrackedPosition(); }}>Stop tracking</button>
        </Show>
        <span class="muted small">Tracking only. No orders are placed.</span>
      </div>
      <Show when={!position() || editing()}>
        <form class="position-form" onSubmit={submit}>
          <div class="field">
            <label for="posSide">Side</label>
            <select id="posSide" value={side()} onChange={(event) => setSide(event.currentTarget.value)}>
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
            </select>
          </div>
          <div class="field">
            <label for="posEntry">Entry (₹)</label>
            <input id="posEntry" type="number" required min="0.01" step="0.01" inputmode="decimal"
              value={entry()} onInput={(event) => setEntry(event.currentTarget.value)} />
          </div>
          <div class="field">
            <label for="posQty">Qty</label>
            <input id="posQty" type="number" required min="1" max="1000000" step="1" inputmode="numeric"
              value={qty()} onInput={(event) => setQty(event.currentTarget.value)} />
          </div>
          <button type="submit" class="button primary-button compact-button">{position() ? "Update" : "Set"}</button>
        </form>
      </Show>
    </section>
  );
}
