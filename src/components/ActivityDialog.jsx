import { For, Show } from "solid-js";
import { formatDuration, formatJobTime } from "../utils/format";

export default function ActivityDialog(props) {
  const state = props.state;
  let dialog;

  async function openJob(jobId) {
    const loaded = await state.openJob(jobId);
    if (loaded) dialog.close();
  }

  return (
    <dialog
      class="activity-dialog"
      ref={(element) => {
        dialog = element;
        props.onReady?.(element);
      }}
    >
      <section class="activity-sheet">
        <div class="activity-header">
          <div>
            <p class="section-kicker">Activity</p>
            <h2>Recent jobs & queue</h2>
          </div>
          <div class="activity-actions">
            <button class="button secondary-button jobs-refresh" type="button" onClick={state.refreshJobs}>
              Refresh
            </button>
            <button class="close-button" type="button" aria-label="Close activity" onClick={() => dialog.close()}>
              ×
            </button>
          </div>
        </div>
        <div class="jobs-list">
          <Show
            when={state.jobs().length}
            fallback={<div class="jobs-empty">No recent jobs.</div>}
          >
            <For each={state.jobs()}>
              {(job) => (
                <button class={`job-row ${job.status}`} type="button" onClick={() => openJob(job.id)}>
                  <span class="job-status">
                    <span class={`job-status-dot ${job.status}`} aria-hidden="true" />
                    {job.status === "queued"
                      ? "Queued"
                      : job.status === "running"
                        ? "Running"
                        : job.status === "succeeded"
                          ? "Succeeded"
                          : "Failed"}
                  </span>
                  <span class="job-main">
                    <strong>{job.symbol}</strong>
                    <span class="muted">{job.type}</span>
                  </span>
                  <span class="job-time">
                    {formatJobTime(job)}
                    <Show when={job.duration_seconds !== null && job.duration_seconds !== undefined}>
                      <span class="job-duration">{formatDuration(job.duration_seconds)}</span>
                    </Show>
                  </span>
                </button>
              )}
            </For>
          </Show>
        </div>
      </section>
    </dialog>
  );
}
