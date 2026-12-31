import assert from "node:assert/strict";
import test from "node:test";
import { SimulatedClock } from "xstate";
import { createLivePolling } from "../src/state/livePolling.js";

function setup(t) {
  const clock = new SimulatedClock();
  const requests = [];
  const reports = [];
  const poll = createLivePolling({
    clock, seconds: 5,
    request: (signal, params) => new Promise((resolve, reject) => {
      requests.push({ signal, params, resolve, reject });
    }),
    onReport: (report) => reports.push(report),
  });
  t.after(() => poll.dispose());
  return { clock, poll, requests, reports };
}

test("replacement and leave cancel the actor and discard late responses", async (t) => {
  const { poll, requests, reports, clock } = setup(t);
  const first = poll.refresh("A");
  const second = poll.refresh("B");
  assert.equal(requests[0].signal.aborted, true);
  requests[0].resolve({ symbol: "A" });
  assert.equal(await first, false);
  assert.equal(poll.running(), true);
  poll.leave();
  requests[1].resolve({ symbol: "B" });
  assert.equal(await second, false);
  assert.deepEqual(reports, []);
  clock.increment(60000);
  assert.equal(requests.length, 2);
});

test("polling waits for completion, retries failures and stops on disposal", async (t) => {
  const { poll, requests, clock } = setup(t);
  const first = poll.refresh("A");
  clock.increment(60000);
  assert.equal(requests.length, 1);
  requests[0].reject(new Error("offline"));
  assert.equal(await first, false);
  assert.equal(poll.error(), "offline");
  clock.increment(4999);
  assert.equal(requests.length, 1);
  clock.increment(1);
  assert.equal(requests[1].params, "A");
  poll.dispose();
  assert.equal(requests[1].signal.aborted, true);
  clock.increment(60000);
  assert.equal(requests.length, 2);
});

test("manual and closed pauses survive leaving and returning to a mode", async (t) => {
  const { poll, requests, clock } = setup(t);
  poll.setInterval(0);
  const first = poll.refresh();
  requests[0].resolve({ market_open: true });
  await first;
  poll.leave();
  poll.resume();
  assert.equal(poll.paused(), "manual");
  poll.setInterval(5);
  assert.equal(poll.running(), true);
  const check = poll.refresh();
  requests.at(-1).resolve({ market_open: false });
  await check;
  poll.leave();
  poll.resume();
  clock.increment(60000);
  assert.equal(poll.paused(), "market-closed");
  assert.equal(requests.length, 3);
});

test("visibility changes cancel hidden work and resume only active modes", async (t) => {
  const doc = new EventTarget();
  globalThis.document = doc;
  t.after(() => { delete globalThis.document; });
  const { poll, requests } = setup(t);
  const first = poll.refresh();
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  await first;
  assert.equal(poll.paused(), "tab-hidden");
  assert.equal(requests[0].signal.aborted, true);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests.length, 2);
  poll.leave();
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests.length, 2);
});
