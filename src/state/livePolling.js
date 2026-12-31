import { createSignal } from "solid-js";
import { assign, createActor, createMachine, fromPromise, waitFor } from "xstate";

const changeInterval = assign({ seconds: ({ event }) => event.seconds });
const hidden = () => typeof document !== "undefined" && document.hidden;
const pauses = [
  { guard: hidden, target: "hidden" },
  { guard: ({ context }) => context.seconds === 0, target: "manual" },
  { guard: ({ context }) => context.report?.market_open === false, target: "closed" },
];
const pauseReasons = { manual: "manual", hidden: "tab-hidden", closed: "market-closed" };
const empty = { params: undefined, report: null, error: "", lastSuccess: "" };

export function createLivePolling({ seconds, request, onReport, onError, clock }) {
  const machine = createMachine({
    initial: "idle",
    context: { seconds, ...empty },
    on: {
      LEAVE: ".idle",
      RESET: { target: ".idle", actions: assign(empty) },
      REFRESH: {
        target: ".refresh",
        actions: assign({ params: ({ event }) => event.params }),
      },
      INTERVAL: { target: ".schedule", actions: changeInterval },
      VISIBILITY: { guard: hidden, target: ".hidden" },
    },
    states: {
      idle: {
        on: {
          RESUME: { guard: ({ context }) => context.params !== undefined, target: "resume" },
          INTERVAL: { actions: changeInterval },
          VISIBILITY: {},
        },
      },
      // An explicit refresh can check a closed market or a manually paused feed.
      refresh: { always: [{ guard: hidden, target: "hidden" }, { target: "loading" }] },
      loading: {
        on: { INTERVAL: { actions: changeInterval } },
        invoke: {
          id: "request",
          src: fromPromise(async ({ signal, input }) => {
            const report = await request(signal, input);
            if (typeof report?.market_open !== "boolean") {
              throw new Error("The API returned an invalid market snapshot.");
            }
            return report;
          }),
          input: ({ context }) => context.params,
          onDone: {
            target: "schedule",
            actions: [
              ({ context, event }) => onReport?.(event.output, context.report),
              assign({
                report: ({ event }) => event.output,
                error: "",
                lastSuccess: () => new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour12: false }),
              }),
            ],
          },
          onError: {
            target: "schedule",
            actions: [
              assign({ error: ({ event }) => event.error?.message || "Network error" }),
              ({ context, event }) => onError?.(event.error, context.report),
            ],
          },
        },
      },
      schedule: { always: [...pauses, { target: "waiting" }] },
      waiting: { after: { cadence: "loading" } },
      manual: { on: { INTERVAL: { target: "resume", actions: changeInterval } } },
      hidden: { on: { VISIBILITY: "resume" } },
      closed: {},
      resume: { always: [...pauses, { target: "loading" }] },
    },
  }, { delays: { cadence: ({ context }) => context.seconds * 1000 } });

  const actor = createActor(machine, clock ? { clock } : {});
  const [snapshot, setSnapshot] = createSignal(actor.getSnapshot());
  const subscription = actor.subscribe(setSnapshot);
  actor.start();
  const visibility = () => actor.send({ type: "VISIBILITY" });
  const doc = globalThis.document;
  doc?.addEventListener("visibilitychange", visibility);

  async function refresh(params = null) {
    if (actor.getSnapshot().status !== "active") return false;
    actor.send({ type: "REFRESH", params });
    const current = actor.getSnapshot().children.request;
    if (!current) return false;
    await waitFor(actor, (state) => state.children.request !== current);
    return current.getSnapshot().status === "done";
  }

  return {
    refresh,
    params: () => snapshot().context.params,
    report: () => snapshot().context.report,
    resume: () => actor.send({ type: "RESUME" }),
    leave: () => actor.send({ type: "LEAVE" }),
    reset: () => actor.send({ type: "RESET" }),
    interval: () => snapshot().context.seconds,
    setInterval: (value) => actor.send({
      type: "INTERVAL", seconds: Number.isFinite(value) && value >= 0 ? value : seconds,
    }),
    running: () => snapshot().matches("loading"),
    paused: () => pauseReasons[snapshot().value] || "",
    error: () => snapshot().context.error,
    lastSuccess: () => snapshot().context.lastSuccess,
    dispose() {
      doc?.removeEventListener("visibilitychange", visibility);
      actor.send({ type: "LEAVE" });
      subscription.unsubscribe();
      actor.stop();
    },
  };
}
