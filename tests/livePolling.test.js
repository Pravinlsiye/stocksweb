import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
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
  requests[1].resolve({ market_open: true, symbol: "A" });
  await setImmediate();
  assert.equal(poll.error(), "");
  assert.equal(poll.report().symbol, "A");
  const lastSuccess = poll.lastSuccess();
  assert.ok(lastSuccess);
  clock.increment(5000);
  requests[2].reject(new Error("timeout"));
  await setImmediate();
  assert.equal(poll.error(), "timeout");
  assert.equal(poll.report().symbol, "A");
  assert.equal(poll.lastSuccess(), lastSuccess);
  clock.increment(5000);
  poll.dispose();
  assert.equal(requests[3].signal.aborted, true);
  clock.increment(60000);
  assert.equal(requests.length, 4);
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
  const retry = poll.refresh();
  requests[3].reject(new Error("offline"));
  assert.equal(await retry, false);
  assert.equal(poll.paused(), "market-closed");
  clock.increment(60000);
  assert.equal(requests.length, 4);
  const reopen = poll.refresh();
  requests[4].resolve({ market_open: true });
  assert.equal(await reopen, true);
  assert.equal(poll.paused(), "");
});

test("visibility changes cancel hidden work and resume only active modes", async (t) => {
  const doc = new EventTarget();
  globalThis.document = doc;
  t.after(() => { delete globalThis.document; });
  const { poll, requests, clock } = setup(t);
  const first = poll.refresh();
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(await first, false);
  assert.equal(poll.paused(), "tab-hidden");
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(await poll.refresh("B"), false);
  clock.increment(60000);
  assert.equal(requests.length, 1);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests.length, 2);
  assert.equal(requests[1].params, "B");
  poll.setInterval(0);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(poll.paused(), "manual");
  poll.leave();
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests.length, 2);
});

test("changing cadence replaces the delay, never the in-flight poll", async (t) => {
  const { poll, requests, clock } = setup(t);
  const first = poll.refresh("A");
  poll.setInterval(10);
  poll.resume();
  requests[0].resolve({ market_open: true });
  assert.equal(await first, true);
  clock.increment(9000);
  poll.setInterval(2);
  clock.increment(1999);
  assert.equal(requests.length, 1);
  clock.increment(1);
  poll.setInterval(0);
  clock.increment(30000);
  assert.equal(requests.length, 2);
  requests[1].resolve({ market_open: true });
  await setImmediate();
  assert.equal(poll.paused(), "manual");
  clock.increment(30000);
  assert.equal(requests.length, 2);
});

test("return retries an interrupted first request, reset and disposal forget it", async (t) => {
  const { poll, requests, reports, clock } = setup(t);
  poll.resume();
  const first = poll.refresh("TCS");
  poll.leave();
  assert.equal(await first, false);
  poll.resume();
  assert.equal(requests[1].params, "TCS");
  requests[1].resolve({ symbol: "TCS", market_open: true });
  await setImmediate();
  requests[0].reject(new Error("late failure"));
  await setImmediate();
  assert.equal(poll.error(), "");
  assert.equal(reports.length, 1);
  const refresh = poll.refresh("TCS");
  poll.reset();
  assert.equal(await refresh, false);
  assert.equal(poll.report(), null);
  assert.equal(poll.lastSuccess(), "");
  poll.resume();
  clock.increment(60000);
  assert.equal(requests.length, 3);
  const pending = poll.refresh("new");
  poll.dispose();
  assert.equal(await pending, false);
  assert.equal(await poll.refresh("late"), false);
  assert.equal(requests.length, 4);
});

test("an invalid successful response becomes a retryable error", async (t) => {
  const { poll, requests, clock } = setup(t);
  const first = poll.refresh("A");
  requests[0].resolve(null);
  assert.equal(await first, false);
  assert.match(poll.error(), /invalid market snapshot/);
  clock.increment(5000);
  assert.equal(requests[1].params, "A");
});
