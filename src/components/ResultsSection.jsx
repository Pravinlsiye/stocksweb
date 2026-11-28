import { Show } from "solid-js";
import JobReports from "./JobReports";
import AgentPromptPanel from "./AgentPromptPanel";

export default function ResultsSection(props) {
  const state = props.state;
  return (
    <section class="results-section">
      <div class="section-heading">
        <div>
          <p class="section-kicker">Output</p>
          <h2>Results</h2>
        </div>
      </div>
      <Show
        when={state.jobResults().length || state.jobError()}
        fallback={
          <div class="results-empty">
            <div class="empty-state">
              <span class="empty-mark" aria-hidden="true">—</span>
              <p>Run an analysis to view the result.</p>
            </div>
          </div>
        }
      >
        <JobReports results={state.jobResults()} error={state.jobError()} />
        <Show when={state.jobResults().length}>
          <AgentPromptPanel state={state} />
        </Show>
      </Show>
    </section>
  );
}
