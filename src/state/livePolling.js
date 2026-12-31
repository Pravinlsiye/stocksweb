import { createSignal } from "solid-js";
import { assign, createActor, createMachine, fromPromise, waitFor } from "xstate";

const changeInterval = assign({ seconds: ({ event }) => event.seconds });
const hidden = () => typeof document !== "undefined" && document.hidden;
const pauses = [
  { guard: hidden, target: "hidden" },
  { guard: ({ context }) => context.seconds === 0, target: "manual" },
  { guard: ({ context }) => context.closed, target: "closed" },
];

export function createLivePolling({ seconds, request, onReport, onError, clock }) {
  const machine = createMachine({
    initial: "idle",
    context: { seconds, closed: false, params: null, error: "", lastSuccess: "" },
    on: {
      LEAVE: ".idle",
      RESET: {
        target: ".idle",
        actions: assign({ closed: false, params: null, error: "", lastSuccess: "" }),
      },
      REFRESH: {
        target: ".loading",
        reenter: true,
        actions: assign({ params: ({ event }) => event.params }),
      },
      RESUME: ".resume",
      INTERVAL: { target: ".schedule", actions: changeInterval },
      VISIBILITY: { guard: hidden, target: ".hidden" },
    },
    states: {
      idle: {
        on: {
          INTERVAL: { actions: changeInterval },
          VISIBILITY: {},
        },
      },
      loading: {
        on: { INTERVAL: { actions: changeInterval } },
        invoke: {
          id: "request",
          src: fromPromise(({ signal, input }) => request(signal, input)),
          input: ({ context }) => context.params,
          onDone: {
            target: "schedule",
            actions: [
              assign({
                closed: ({ event }) => event.output.market_open === false,
                error: "",
                lastSuccess: () => new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour12: false }),
              }),
              ({ event }) => onReport(event.output),
            ],
          },
          onError: {
            target: "schedule",
            actions: [
              assign({ error: ({ event }) => event.error?.message || "Network error", closed: false }),
              ({ event }) => onError?.(event.error),
            ],
          },
        },
      },
      schedule: {
        always: [...pauses, { target: "waiting" }],
      },
      waiting: { after: { cadence: "loading" } },
      manual: { on: { INTERVAL: { target: "resume", actions: changeInterval } } },
      hidden: { on: { VISIBILITY: "resume" } },
      closed: {},
      resume: { always: [...pauses, { target: "loading" }] },
    },
  }, { delays: { cadence: ({ context }) => context.seconds * 1000 } });

  const actor = createActor(machine, clock ? { clock } : {});
  const [snapshot, setSnapshot] = createSignal(actor.getSnapshot());
  actor.subscribe(setSnapshot);
  actor.start();
  const visibility = () => actor.send({ type: "VISIBILITY" });
  globalThis.document?.addEventListener("visibilitychange", visibility);

  async function refresh(params = null) {
    actor.send({ type: "REFRESH", params });
    const current = actor.getSnapshot().children.request;
    if (!current) return false;
    const next = await waitFor(actor, (state) => state.children.request !== current);
    return !next.matches("idle") && !next.matches("loading") && !next.context.error;
  }

  return {
    refresh,
    resume: () => actor.send({ type: "RESUME" }),
    leave: () => actor.send({ type: "LEAVE" }),
    reset: () => actor.send({ type: "RESET" }),
    interval: () => snapshot().context.seconds,
    setInterval: (value) => actor.send({
      type: "INTERVAL", seconds: Number.isFinite(value) && value >= 0 ? value : seconds,
    }),
    running: () => snapshot().matches("loading"),
    paused: () => ({ manual: "manual", hidden: "tab-hidden", closed: "market-closed" })[snapshot().value] || "",
    error: () => snapshot().context.error,
    lastSuccess: () => snapshot().context.lastSuccess,
    dispose() {
      globalThis.document?.removeEventListener("visibilitychange", visibility);
      actor.send({ type: "LEAVE" });
      actor.stop();
    },
  };
}
