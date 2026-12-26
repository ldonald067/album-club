import assert from "node:assert/strict";
import test from "node:test";
import { pageTurner, PAUSE_HOLD_MINUTES } from "../lib/day-over.js";

const MINUTE = 60000;

test("a playing record is never cut off", () => {
  const turn = pageTurner();
  for (let m = 0; m < 180; m++)
    assert.equal(turn("playing", m * MINUTE), false);
});

test("a stop turns the page, but the gap between two tracks does not", () => {
  const turn = pageTurner();
  assert.equal(turn("playing", 0), false);
  assert.equal(turn("stopped", 3000), false);
  assert.equal(turn("playing", 6000), false);
  assert.equal(turn("stopped", 9000), false);
  assert.equal(turn("stopped", 12000), true);
});

test("a pause holds the page for a while, not for good", () => {
  const turn = pageTurner();
  const hold = PAUSE_HOLD_MINUTES * MINUTE;
  assert.equal(turn("paused", 0), false);
  assert.equal(turn("paused", hold - 1), false);
  assert.equal(turn("paused", hold), true);
});

test("playing again starts the next pause afresh", () => {
  const turn = pageTurner();
  const hold = PAUSE_HOLD_MINUTES * MINUTE;
  turn("paused", 0);
  assert.equal(turn("playing", hold - 1), false);
  assert.equal(turn("paused", hold), false);
  assert.equal(turn("paused", hold * 2), true);
});

test("a laptop asleep through the pause turns the page when it wakes", () => {
  const turn = pageTurner();
  turn("paused", 0);
  assert.equal(turn("paused", 20 * 60 * MINUTE), true);
});
