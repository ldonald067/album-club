import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildShelves,
  readStoredCues,
  readStoredPitches,
  resolveCues,
  resolvePitches,
} from "../lib/cue-sheet.js";
import { FIRST_RECORDED_DAY, getAiredAlbums } from "../lib/daily-picks.js";
import { getTodayKey } from "../lib/albums.js";
import { getClubCall } from "../lib/soundtrack-corner.js";
import { SOUNDTRACK_OVERRIDES } from "../lib/soundtrack-corner-data.js";

function fakeStorage(entries) {
  const keys = Object.keys(entries);
  return {
    length: keys.length,
    key: (i) => keys[i],
    getItem: (key) => entries[key] ?? null,
  };
}

// A hand-written corner and a generated one, as the catalog has them
const CALLED = { artist: "Jay-Z", title: "Reasonable Doubt" };
const UNCALLED = { artist: "Noname", title: "Room 25" };

test("stored cues are read newest first, and nothing malformed gets in", () => {
  const cues = readStoredCues(
    fakeStorage({
      "aotd_soundtrack_2026-10-01": "film",
      "aotd_soundtrack_2026-10-03": "game",
      "aotd_soundtrack_2026-10-02": "tv",
      "aotd_soundtrack_2026-10-04": "radio",
      aotd_soundtrack_yesterday: "film",
      "aotd_rated_2026-10-01": "8",
    }),
  );
  assert.deepEqual(cues, [
    { date: "2026-10-03", pick: "game" },
    { date: "2026-10-02", pick: "tv" },
    { date: "2026-10-01", pick: "film" },
  ]);
});

test("storage that throws reads as no cues", () => {
  const blocked = {
    get length() {
      throw new Error("SecurityError");
    },
  };
  assert.deepEqual(readStoredCues(blocked), []);
});

test("a cue on a day the server did not name is left out, not guessed", () => {
  const resolved = resolveCues(
    [
      { date: "2026-10-02", pick: "tv" },
      { date: "2026-06-01", pick: "film" },
    ],
    { "2026-10-02": CALLED },
  );
  assert.equal(resolved.length, 1);
  assert.equal(resolved[0].album, CALLED);
});

test("each cue carries the club's call, or none, and files on its shelf", () => {
  assert.equal(getClubCall(CALLED).pick, "tv");
  assert.equal(getClubCall(UNCALLED), null);

  const resolved = resolveCues(
    [
      { date: "2026-10-03", pick: "tv" },
      { date: "2026-10-02", pick: "film" },
      { date: "2026-10-01", pick: "game" },
    ],
    { "2026-10-03": CALLED, "2026-10-02": CALLED, "2026-10-01": UNCALLED },
  );
  assert.deepEqual(
    resolved.map((cue) => cue.club),
    ["tv", "tv", null],
  );

  const shelves = buildShelves(resolved);
  assert.deepEqual(
    Object.fromEntries(Object.entries(shelves).map(([k, v]) => [k, v.length])),
    { game: 1, film: 1, tv: 1 },
  );
});

test("aired albums run from the record's first day to today, never beyond", () => {
  const today = getTodayKey();
  const all = getAiredAlbums();
  assert.equal(all[0].date, FIRST_RECORDED_DAY);
  assert.equal(all.at(-1).date, today);
  assert.ok(all.every((day) => day.date <= today && day.artist && day.title));

  // Earlier than the record clamps to it; a later start is honoured
  assert.equal(getAiredAlbums("2020-01-01")[0].date, FIRST_RECORDED_DAY);
  assert.equal(getAiredAlbums(today).length, 1);
});

test("every hand-written corner makes a call the UI can show", () => {
  for (const [key, override] of Object.entries(SOUNDTRACK_OVERRIDES)) {
    const call = override.clubCall;
    assert.ok(["game", "film", "tv"].includes(call?.pick), key);
    assert.ok(call.why && call.why.length <= 120, `${key}: ${call.why}`);
  }
});

test("stored pitches are read newest first, and nothing malformed gets in", () => {
  const pitches = readStoredPitches(
    fakeStorage({
      "aotd_cue_pitch_2026-10-01": "the opening titles",
      "aotd_cue_pitch_2026-10-03": "a heist going wrong",
      "aotd_cue_pitch_2026-10-02": "   ",
      aotd_cue_pitch_today: "a montage",
      "aotd_soundtrack_2026-10-04": "tv",
    }),
  );
  assert.deepEqual(pitches, [
    { date: "2026-10-03", text: "a heist going wrong" },
    { date: "2026-10-01", text: "the opening titles" },
  ]);
  assert.deepEqual(
    readStoredPitches({
      get length() {
        throw new Error("x");
      },
    }),
    [],
  );
});

test("a pitch on a day the server did not name is left out, not guessed", () => {
  const resolved = resolvePitches(
    [
      { date: "2026-10-02", text: "a rooftop chase" },
      { date: "2026-06-01", text: "the end credits" },
    ],
    { "2026-10-02": UNCALLED },
  );
  assert.deepEqual(resolved, [
    { date: "2026-10-02", text: "a rooftop chase", album: UNCALLED },
  ]);
});
