import { For, Show } from "solid-js";
import { directionTone, isNum, num, pct, tone } from "../../utils/format.js";
import {
  Kv,
  Levels,
  Metric,
  Pane,
  PathChart,
  WindowList,
} from "./ReportPrimitives.jsx";

export function PatternReport(props) {
  const d = props.data;
  const chartSeries = () => {
    const list = [
      { label: "Recent 3M", points: d.path?.recent_3m, color: "var(--chart-primary)", primary: true },
      { label: "All-time", points: d.path?.all_time, color: "var(--chart-secondary)", dashed: true },
    ];
    if (d.today?.path && Object.keys(d.today.path).length > 1) {
      list.unshift({
        label: `Today (${d.today.slot})`,
        points: d.today.path,
        color: "var(--chart-live)",
        primary: true,
      });
    }
    return list;
  };

  return (
    <>
      <Show when={d.today}>
        <div class={`verdict ${directionTone(d.today?.verdict)}`}>
          <div class="verdict-metrics">
            <Metric label={`Today at ${d.today?.slot}`} value={pct(d.today?.chg_pct)} tone={tone(d.today?.chg_pct)} />
            <Show when={isNum(d.today?.pattern_pct)}>
              <Metric label="3M typical" value={pct(d.today.pattern_pct)} />
            </Show>
            <Show when={isNum(d.today?.delta_pct)}>
              <Metric label="Delta vs pattern" value={pct(d.today.delta_pct)} tone={tone(d.today.delta_pct)} />
            </Show>
            <Show when={d.today?.verdict}>
              <Metric label="Session pace" value={d.today.verdict} tone={directionTone(d.today.verdict)} />
            </Show>
          </div>
          <div class="verdict-end">
            <div class="verdict-date">{d.today?.date || ""}</div>
            <div class="small muted">
              Open {num(d.today?.open)} to {num(d.today?.close)}
            </div>
          </div>
        </div>
      </Show>

      <div class="decision-strip">
        <div>
          <span>Sessions</span>
          <strong>{d.historical_sessions || d.stats?.all_time?.n || "-"}</strong>
        </div>
        <div>
          <span>Avg trough</span>
          <strong>{d.path_low ? `${d.path_low.time} (${pct(d.path_low.cum_pct, 2)})` : "-"}</strong>
        </div>
        <div>
          <span>Avg peak</span>
          <strong>{d.path_high ? `${d.path_high.time} (${pct(d.path_high.cum_pct, 2)})` : "-"}</strong>
        </div>
        <div>
          <span>Timing zones</span>
          <strong>{d.buy_zone_count ?? 0} buy / {d.sell_zone_count ?? 0} sell</strong>
        </div>
      </div>

      <div class="report-columns two-col">
        <Pane title={`${d.day} historical win rate`}>
          <table>
            <thead>
              <tr>
                <th>Sample</th>
                <th>N</th>
                <th>Win rate</th>
                <th>Avg</th>
                <th>Best</th>
                <th>Worst</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Recent 3M</td>
                <td>{d.stats?.recent_3m?.n ?? "-"}</td>
                <td>{isNum(d.stats?.recent_3m?.win_pct) ? `${d.stats.recent_3m.win_pct}%` : "-"}</td>
                <td class={tone(d.stats?.recent_3m?.avg_pct)}>{pct(d.stats?.recent_3m?.avg_pct, 3)}</td>
                <td class="up">{pct(d.stats?.recent_3m?.best_pct)}</td>
                <td class="down">{pct(d.stats?.recent_3m?.worst_pct)}</td>
              </tr>
              <tr>
                <td>All-time</td>
                <td>{d.stats?.all_time?.n ?? "-"}</td>
                <td>{isNum(d.stats?.all_time?.win_pct) ? `${d.stats.all_time.win_pct}%` : "-"}</td>
                <td class={tone(d.stats?.all_time?.avg_pct)}>{pct(d.stats?.all_time?.avg_pct, 3)}</td>
                <td class="up">{pct(d.stats?.all_time?.best_pct)}</td>
                <td class="down">{pct(d.stats?.all_time?.worst_pct)}</td>
              </tr>
            </tbody>
          </table>
          <WindowList label="Buy dips" items={d.buy_windows || []} tone="buy" />
          <WindowList label="Sell peaks" items={d.sell_windows || []} tone="sell" />
        </Pane>

        <Pane title="Average cumulative intraday curve">
          <PathChart series={chartSeries()} basePrice={d.today?.open} />
        </Pane>
      </div>
    </>
  );
}

export function PredictReport(props) {
  const d = props.data;
  const outlook = d.outlook;
  const prev = d.prev_session || {};
  const cat = d.category || {};

  return (
    <>
      <Show
        when={outlook}
        fallback={
          <div class="verdict">
            <Metric label={`${d.target_day} ${d.target_date || ""}`} value="Insufficient matching history" />
          </div>
        }
      >
        <div class={`verdict ${directionTone(outlook.direction)}`}>
          <div class="verdict-metrics">
            <Metric label={`${d.target_day} outlook`} value={outlook.direction} tone={directionTone(outlook.direction)} />
            <Metric label="Confidence" value={outlook.confidence} />
            <Metric label="Up rate" value={`${outlook.up_rate_pct}%`} />
            <Metric label="Z-score" value={`${outlook.z > 0 ? "+" : ""}${outlook.z}`} />
          </div>
          <div class="verdict-end">
            <div class="verdict-date">Target: {d.target_date || d.target_day}</div>
            <div class="muted small">
              {outlook.basis === "recent_3m" ? "Recent 3M" : "All-time"} (N={outlook.n})
            </div>
            <div class="muted small">
              Avg move {pct(outlook.avg_chg_pct, 3)}, gap {pct(outlook.avg_gap_pct, 3)}
            </div>
          </div>
        </div>
      </Show>

      <Show when={(d.notes || []).length}>
        <ul class="notes">
          <For each={d.notes}>{(note) => <li>{note}</li>}</For>
        </ul>
      </Show>

      <div class="report-columns two-col">
        <Pane title={`Lead-in session (${prev.actual_day || prev.day || "Prev"} ${prev.date || ""})`}>
          <Kv
            rows={[
              ["Open / Close", `${num(prev.open)} / ${num(prev.close)}`],
              ["High / Low", `${num(prev.high)} / ${num(prev.low)}`],
              ["Session move", pct(prev.chg_pct)],
              ["Range", `${num(prev.range_pts)} pts`],
              ["Regime bucket", cat.label || "-"],
            ]}
          />
          <Show when={cat.all_time || cat.recent_3m}>
            <table>
              <thead>
                <tr>
                  <th>Regime sample</th>
                  <th>N</th>
                  <th>Avg gap</th>
                  <th>Up rate</th>
                  <th>Avg move</th>
                </tr>
              </thead>
              <tbody>
                <Show when={cat.recent_3m}>
                  <tr>
                    <td>Recent 3M</td>
                    <td>{cat.recent_3m.n}</td>
                    <td class={tone(cat.recent_3m.avg_gap_pct)}>{pct(cat.recent_3m.avg_gap_pct, 2)}</td>
                    <td>{cat.recent_3m.up_rate_pct}%</td>
                    <td class={tone(cat.recent_3m.avg_chg_pct)}>{pct(cat.recent_3m.avg_chg_pct, 2)}</td>
                  </tr>
                </Show>
                <Show when={cat.all_time}>
                  <tr>
                    <td>All-time</td>
                    <td>{cat.all_time.n}</td>
                    <td class={tone(cat.all_time.avg_gap_pct)}>{pct(cat.all_time.avg_gap_pct, 2)}</td>
                    <td>{cat.all_time.up_rate_pct}%</td>
                    <td class={tone(cat.all_time.avg_chg_pct)}>{pct(cat.all_time.avg_chg_pct, 2)}</td>
                  </tr>
                </Show>
              </tbody>
            </table>
          </Show>
        </Pane>

        <Pane title={`${d.target_day} pivot levels & expected curve`}>
          <Levels pivots={d.pivots} price={prev.close} />
          <Show when={d.path && Object.keys(d.path).length > 1}>
            <div class="spaced-chart">
              <PathChart
                series={[
                  {
                    label: `Recent ${d.target_day} avg`,
                    points: d.path,
                    color: "var(--chart-primary)",
                    primary: true,
                  },
                ]}
                basePrice={prev.close}
              />
            </div>
          </Show>
        </Pane>
      </div>

      <Show when={(d.recent_pairs || []).length}>
        <div class="report-columns one-col">
          <Pane title={`Recent ${prev.day || "prev"} to ${d.target_day} session pairs (last 90 days)`} wide>
            <table>
              <thead>
                <tr>
                  <th>Lead date</th>
                  <th>Lead chg</th>
                  <th>Lead close</th>
                  <th>Next open</th>
                  <th>Gap</th>
                  <th>Next close</th>
                  <th>{d.target_day} chg</th>
                  <th>Range</th>
                </tr>
              </thead>
              <tbody>
                <For each={d.recent_pairs}>
                  {(pair) => (
                    <tr>
                      <td>{pair.prev_date}</td>
                      <td class={tone(pair.prev_chg_pct)}>{pct(pair.prev_chg_pct)}</td>
                      <td>{num(pair.prev_close)}</td>
                      <td>{num(pair.next_open)}</td>
                      <td class={tone(pair.gap_pct)}>{pct(pair.gap_pct)}</td>
                      <td>{num(pair.next_close)}</td>
                      <td class={tone(pair.next_chg_pct)}>{pct(pair.next_chg_pct)}</td>
                      <td>{pct(pair.next_range_pct)}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </Pane>
        </div>
      </Show>
    </>
  );
}

export function RefreshReport(props) {
  const d = props.data;
  const rows = [
    ["Updated symbols", String((d.updated || []).length)],
    ["Already current", String((d.unchanged || []).length)],
    ["Failed symbols", String((d.failed || []).length)],
  ];
  if (typeof d.duplicates_healed === "number") {
    rows.push(["Duplicate rows healed", String(d.duplicates_healed)]);
  }
  if (typeof d.verified_duplicate_free === "boolean") {
    rows.push(["CSV duplicate check", d.verified_duplicate_free ? "Clean (0 duplicates)" : "Check failed symbols"]);
  }
  return (
    <div class="report-columns one-col">
      <Pane title={`CSV sync summary (${d.scope || "ALL"})`} wide>
        <Kv rows={rows} />
      </Pane>
    </div>
  );
}
