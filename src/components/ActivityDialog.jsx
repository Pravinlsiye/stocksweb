import { For, Show } from "solid-js";
import { formatDuration, formatJobTime } from "../utils/format";

function statusLabel({ status, error }) {
  if (error === "cancelled by user") return "Cancelled";
  if (status === "queued") return "Queued";
  if (status === "running") return "Running";
  if (status === "succeeded") return "Succeeded";
  return "Failed";
}

export default function ActivityDialog(props) {
  const state = props.state;
  let dialog;

  async function openJob(jobId) {
    const loaded = await state.openJob(jobId);
    if (loaded) dialog.close();
  }

  return (
    <dialog
      class="activity-dialog" aria-labelledby="activity-title"
      onClick={(event) => {
        if (event.target === dialog) dialog.close();
      }}
      ref={(element) => {
        dialog = element;
        props.onReady?.(element);
      }}
    >
      <section class="activity-sheet">
        <div class="activity-header">
          <h2 id="activity-title">Recent jobs & queue</h2>
          <div class="activity-actions">
            <button
              class="button secondary-button jobs-refresh"
              type="button"
              onClick={() => state.refreshJobs()}
            >
              Refresh
            </button>
            <button
              class="close-button"
              type="button"
              aria-label="Close queue"
              onClick={() => dialog.close()}
            >
              Close
            </button>
          </div>
        </div>
        <div class="jobs-list">
          <Show when={state.jobsError()}>
            <p class="error-box" role="alert">{state.jobsError()}</p>
          </Show>
          <Show
            when={state.jobs().length}
            fallback={<Show when={!state.jobsError()}><div class="jobs-empty">No recent jobs recorded yet.</div></Show>}
          >
            <For each={state.jobs()}>
              {(job) => (
                <div class={`job-row-wrap ${job.status}`}>
                  <button
                    class="job-row"
                    disabled={job.error === "cancelled by user"}
                    type="button"
                    onClick={() => openJob(job.id)}
                  >
                    <span class="job-status">
                      <span class={`job-status-dot ${job.status}`} aria-hidden="true" />
                      {statusLabel(job)}
                    </span>
                    <span class="job-main">
                      <strong>{job.symbol}</strong>
                      <span class="muted">
                        {job.type}
                        {job.status === "running" && job.progress?.total > 0
                          ? ` (${job.progress.completed}/${job.progress.total} | ${job.progress.percent ?? 0}%)`
                          : ""}
                      </span>
                    </span>
                    <span class="job-time">
                      {formatJobTime(job)}
                      <Show when={job.duration_seconds !== null && job.duration_seconds !== undefined}>
                        <span class="job-duration">{formatDuration(job.duration_seconds)}</span>
                      </Show>
                    </span>
                  </button>
                  <Show when={job.status !== "running"}>
                    <button
                      class="job-remove-button"
                      type="button"
                      title={job.status === "queued" ? "Cancel queued job" : "Remove from history"}
                      aria-label={job.status === "queued" ? "Cancel queued job" : "Remove job"}
                      onClick={() => state.removeJob(job.id)}
                    >
                      {job.status === "queued" ? "Cancel" : "Clear"}
                    </button>
                  </Show>
                </div>
              )}
            </For>
          </Show>
        </div>
      </section>
    </dialog>
  );
}
