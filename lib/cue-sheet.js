import { cleanLine } from "./scoring.js";
import { getClubCall } from "./soundtrack-corner.js";

/* The old cue sheet. Until 2026-12-27 Soundtrack Corner asked whether each
   day's album belonged in a game, a film or on TV, and kept every answer as
   aotd_soundtrack_<date>. The corner now has scenes to fill instead
   (lib/scoring.js) and writes no more of these, but they are the visitor's own
   history, so they are still read and shown. Never delete or rename the keys
   (CLAUDE.md).

   A date alone does not say which album aired, and the schedule is server-only,
   so the albums come from GET /api/soundtrack/days. */

export const CUE_PICKS = ["game", "film", "tv"];

const CUE_PREFIX = "aotd_soundtrack_";
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Every cue this browser has cast, newest first: [{ date, pick }]. A value
    that is not one of the three picks is skipped, never guessed at. Storage
    that throws (site data blocked, or the server render) reads as none. */
export function readStoredCues(storage) {
  const cues = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(CUE_PREFIX)) continue;
      const date = key.slice(CUE_PREFIX.length);
      const pick = storage.getItem(key);
      if (DATE_KEY.test(date) && CUE_PICKS.includes(pick)) {
        cues.push({ date, pick });
      }
    }
  } catch {
    return [];
  }
  return cues.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Each stored cue with the album that aired that day and the club's call on
    it, newest first. A day the server did not name — before the schedule's
    record began — is left out rather than given a guessed album. */
export function resolveCues(cues, albumsByDate) {
  return cues
    .filter(({ date }) => albumsByDate[date])
    .map(({ date, pick }) => {
      const album = albumsByDate[date];
      return { date, pick, album, club: getClubCall(album)?.pick || null };
    });
}

/** The shelves: every resolved cue filed under the medium it was cast for */
export function buildShelves(resolved) {
  const shelves = Object.fromEntries(CUE_PICKS.map((pick) => [pick, []]));
  for (const cue of resolved) shelves[cue.pick].push(cue);
  return shelves;
}

/* A line the visitor wrote on a day the club made no call, kept as
   aotd_cue_pitch_<date>. Read only now, like the cues, and only ever rendered
   as React text. */

const PITCH_PREFIX = "aotd_cue_pitch_";

/** Every pitch this browser holds, newest first: [{ date, text }] */
export function readStoredPitches(storage) {
  const pitches = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(PITCH_PREFIX)) continue;
      const date = key.slice(PITCH_PREFIX.length);
      const text = cleanLine(storage.getItem(key));
      if (DATE_KEY.test(date) && text) pitches.push({ date, text });
    }
  } catch {
    return [];
  }
  return pitches.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Each pitch with the album it was written for. As with the cues, a day the
    server did not name is left out rather than given a guessed album. */
export function resolvePitches(pitches, albumsByDate) {
  return pitches
    .filter(({ date }) => albumsByDate[date])
    .map(({ date, text }) => ({ date, text, album: albumsByDate[date] }));
}
