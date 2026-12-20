import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getRoomCue,
  soundtrackDistribution,
  soundtrackHistory,
} from "../lib/tallies.js";

test("the room's cue is the medium most votes picked", () => {
  const split = soundtrackDistribution([
    { pick: "film", count: 3 },
    { pick: "game", count: 1 },
  ]);
  assert.equal(getRoomCue(split), "film");
});

test("one vote is not a room, and a tie names no cue", () => {
  assert.equal(
    getRoomCue(soundtrackDistribution([{ pick: "tv", count: 1 }])),
    null,
  );
  assert.equal(
    getRoomCue(
      soundtrackDistribution([
        { pick: "game", count: 2 },
        { pick: "tv", count: 2 },
      ]),
    ),
    null,
  );
  assert.equal(getRoomCue(undefined), null);
});

test("a day in the cue history reads the same way", () => {
  const history = soundtrackHistory([
    { album_key: "2026-12-01", pick: "game", count: 2 },
    { album_key: "2026-12-01", pick: "tv", count: 1 },
  ]);
  assert.equal(getRoomCue(history["2026-12-01"]), "game");
  assert.equal(getRoomCue(history["2026-12-02"]), null);
});
