import { test } from "node:test";
import assert from "node:assert/strict";
import { answerLocal, emptyStore } from "../lib/local-api.js";
import { VIBES } from "../lib/albums.js";

const today = "2026-12-10";
const call = (store, method, url, body) =>
  answerLocal(store, method, url, body, { today, aired: null });

test("an empty club answers in the server's shapes", () => {
  const s = emptyStore();
  assert.deepEqual(call(s, "GET", "/api/rate").body, {
    distribution: Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [i + 1, 0]),
    ),
    total: 0,
    average: 0,
  });
  assert.deepEqual(call(s, "GET", "/api/vibe").body, {
    distribution: {},
    total: 0,
  });
  assert.deepEqual(call(s, "GET", "/api/playlist").body, {
    yes: 0,
    no: 0,
    total: 0,
  });
  assert.deepEqual(call(s, "GET", "/api/matchup?type=versus").body, {
    a: 0,
    b: 0,
    total: 0,
  });
  assert.deepEqual(call(s, "GET", "/api/guess?type=heardle").body, {
    stats: { totalPlayers: 0, totalSolved: 0, attemptDist: {} },
  });
  assert.deepEqual(call(s, "GET", "/api/soundtrack").body, {
    game: 0,
    film: 0,
    tv: 0,
    total: 0,
  });
  assert.deepEqual(call(s, "GET", "/api/stats").body, {
    totalRatings: 0,
    avgRating: 0,
    albumsRated: 0,
    topVibes: [],
    totalPuzzlePlayed: 0,
    totalPuzzleSolved: 0,
  });
});

test("a vote is counted, and only on its own day", () => {
  const s = emptyStore();
  assert.equal(call(s, "POST", "/api/rate", { rating: 8 }).body.total, 1);
  assert.equal(call(s, "GET", "/api/rate").body.average, 8);
  assert.equal(call(s, "GET", "/api/rate?key=2026-12-09").body.total, 0);
  assert.equal(call(s, "GET", "/api/rate?key=2026-12-10").body.total, 1);

  const label = VIBES[0].label;
  assert.deepEqual(
    call(s, "POST", "/api/vibe", { vibes: [label, label] }).body,
    { distribution: { [label]: 1 }, total: 1 },
  );
  assert.equal(
    call(s, "POST", "/api/matchup", { type: "taste", pick: "b" }).body.b,
    1,
  );
  assert.equal(call(s, "GET", "/api/matchup?type=versus").body.total, 0);
  assert.equal(call(s, "POST", "/api/playlist", { vote: true }).body.yes, 1);
  assert.equal(
    call(s, "POST", "/api/soundtrack", { pick: "film" }).body.film,
    1,
  );
  assert.deepEqual(call(s, "GET", "/api/soundtrack/history").body, {
    days: { [today]: { game: 0, film: 1, tv: 0, total: 1 } },
  });
});

test("a guess is filed under its game and day", () => {
  const s = emptyStore();
  const { body } = call(s, "POST", "/api/guess", {
    type: "puzzle",
    attempts: 2,
    solved: true,
  });
  assert.deepEqual(body.stats, {
    totalPlayers: 1,
    totalSolved: 1,
    attemptDist: { 2: 1 },
  });
  assert.equal(s.guesses[0].puzzle_key, `puzzle-${today}`);
  assert.equal(
    call(s, "GET", "/api/guess?type=cover").body.stats.totalPlayers,
    0,
  );
  assert.equal(call(s, "GET", "/api/stats").body.totalPuzzleSolved, 1);
});

test("bad input is refused as the server refuses it, and stores nothing", () => {
  const s = emptyStore();
  assert.equal(call(s, "POST", "/api/rate", { rating: 11 }).status, 400);
  assert.equal(
    call(s, "POST", "/api/vibe", { vibes: ["Not a vibe"] }).status,
    400,
  );
  assert.equal(
    call(s, "POST", "/api/matchup", { type: "versus", pick: "C" }).status,
    400,
  );
  assert.equal(call(s, "GET", "/api/guess?type=nope").status, 400);
  assert.equal(call(s, "GET", "/api/backup").status, 404);
  assert.deepEqual(s, emptyStore());
});

test("the cue sheet's days never run past today", () => {
  const aired = [
    { date: "2026-12-08", title: "A" },
    { date: "2026-12-10", title: "B" },
    { date: "2026-12-11", title: "C" },
  ];
  const { body } = answerLocal(
    emptyStore(),
    "GET",
    "/api/soundtrack/days?since=2026-12-09",
    null,
    { today, aired },
  );
  assert.deepEqual(
    body.days.map((d) => d.title),
    ["B"],
  );
});
