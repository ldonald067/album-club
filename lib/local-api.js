/* The API, answered inside the browser, for the static copy of the site.

   The static copy (docs/restart.md → the static copy) has no server, so every
   /api/ call the page makes would 404. Rather than teach thirty call sites in
   ForumPage and SoundtrackCorner a second mode, installLocalApi() answers
   them here, in the shapes the real routes answer with (lib/tallies.js is
   shared with lib/db.js), from a store holding only this browser's own
   votes. To the page it is a club whose database has one member in it, which
   is what a site without a server is. Every room-gated feature stays hidden,
   as it does on a server with one visitor.

   answerLocal() is the whole of the logic and is pure apart from the store it
   is handed, so it is tested without a browser (test/local-api.test.mjs). */

import { getTodayKey, VIBES } from "./albums.js";
import {
  validateGuessSubmission,
  VALID_GUESS_TYPES,
} from "./guess-validation.js";
import {
  guessStats,
  matchupDistribution,
  playlistDistribution,
  ratingDistribution,
  siteStats,
  soundtrackDistribution,
  soundtrackHistory,
  vibeDistribution,
} from "./tallies.js";

/* A new key, so nothing that a server-backed visit stored is read as a vote
   here. Never rename it (CLAUDE.md → aotd_* keys). */
export const LOCAL_VOTES_KEY = "aotd_local_votes";

export const emptyStore = () => ({
  ratings: [],
  vibes: [],
  guesses: [],
  playlist: [],
  matchups: [],
  soundtrack: [],
});

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const HISTORY_DAYS = 30; // as app/api/soundtrack/history/route.js
const MATCHUP_TYPES = ["versus", "taste"];
const CUE_PICKS = ["game", "film", "tv"];

/* What SQLite's GROUP BY returns: one row per distinct value of `fields`,
   with a count, most counted first. */
function group(rows, fields) {
  const byKey = new Map();
  for (const row of rows) {
    const id = fields.map((f) => row[f]).join("\u0000");
    const entry = byKey.get(id);
    if (entry) entry.count++;
    else
      byKey.set(id, {
        ...Object.fromEntries(fields.map((f) => [f, row[f]])),
        count: 1,
      });
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count);
}

const where = (rows, field, value) => rows.filter((r) => r[field] === value);
const ok = (body) => ({ status: 200, body });
const bad = (error) => ({ status: 400, body: { error } });

const shiftDays = (key, days) =>
  new Date(Date.parse(`${key}T12:00:00Z`) + days * 86400000)
    .toISOString()
    .slice(0, 10);

/** One API call, answered from `store`, which a POST adds to.
    `url` is a path with its query; `aired` is the static copy's list of
    which album aired on which day (out/aired.json), or null. */
export function answerLocal(store, method, url, body, { today, aired }) {
  const { pathname, searchParams } = new URL(url, "http://local");
  const post = method === "POST";
  const dateParam = searchParams.get("key");
  const day = dateParam && DATE_KEY.test(dateParam) ? dateParam : today;

  switch (pathname) {
    case "/api/rate": {
      if (post) {
        const { rating } = body || {};
        if (!Number.isInteger(rating) || rating < 1 || rating > 10)
          return bad("Rating must be an integer 1-10");
        store.ratings.push({ album_key: today, rating });
      }
      const key = post ? today : day;
      return ok(
        ratingDistribution(
          group(where(store.ratings, "album_key", key), ["rating"]),
        ),
      );
    }
    case "/api/vibe": {
      if (post) {
        const picked = [...new Set(body?.vibes || [])];
        const labels = VIBES.map((v) => v.label);
        if (picked.length === 0 || picked.length > 3)
          return bad("Pick 1-3 vibes");
        if (!picked.every((v) => labels.includes(v)))
          return bad("Invalid vibe");
        for (const vibe of picked) store.vibes.push({ album_key: today, vibe });
      }
      const key = post ? today : day;
      return ok(
        vibeDistribution(group(where(store.vibes, "album_key", key), ["vibe"])),
      );
    }
    case "/api/playlist": {
      if (post) {
        if (typeof body?.vote !== "boolean")
          return bad("Vote must be true or false");
        store.playlist.push({ album_key: today, vote: body.vote ? 1 : 0 });
      }
      return ok(
        playlistDistribution(
          group(where(store.playlist, "album_key", today), ["vote"]),
        ),
      );
    }
    case "/api/matchup": {
      const type = String((post ? body?.type : searchParams.get("type")) || "")
        .trim()
        .toLowerCase();
      if (!MATCHUP_TYPES.includes(type)) return bad("Invalid type");
      const key = `${type}-${today}`;
      if (post) {
        const pick = String(body?.pick || "")
          .trim()
          .toUpperCase();
        if (pick !== "A" && pick !== "B") return bad("Pick must be A or B");
        store.matchups.push({ matchup_key: key, pick });
      }
      return ok(
        matchupDistribution(
          group(where(store.matchups, "matchup_key", key), ["pick"]),
        ),
      );
    }
    case "/api/guess": {
      let type = (searchParams.get("type") || "puzzle").trim().toLowerCase();
      let entry = null;
      if (post) {
        const validation = validateGuessSubmission(body || {});
        if (!validation.ok) return bad(validation.error);
        type = validation.type;
        entry = validation;
      } else if (!VALID_GUESS_TYPES.includes(type)) {
        return bad("Invalid type");
      }
      const key = type === "puzzle" ? `puzzle-${today}` : `${type}-${today}`;
      if (entry)
        store.guesses.push({
          puzzle_key: key,
          attempts: entry.attempts,
          solved: entry.solved ? 1 : 0,
        });
      return ok({
        stats: guessStats(
          group(where(store.guesses, "puzzle_key", key), [
            "attempts",
            "solved",
          ]),
        ),
      });
    }
    case "/api/soundtrack": {
      if (post) {
        const pick = String(body?.pick || "")
          .trim()
          .toLowerCase();
        if (!CUE_PICKS.includes(pick))
          return bad("Pick must be game, film, or tv");
        store.soundtrack.push({ album_key: today, pick });
      }
      return ok(
        soundtrackDistribution(
          group(where(store.soundtrack, "album_key", today), ["pick"]),
        ),
      );
    }
    case "/api/soundtrack/history": {
      const since = shiftDays(today, -HISTORY_DAYS);
      const rows = store.soundtrack.filter((r) => r.album_key >= since);
      return ok({
        days: soundtrackHistory(group(rows, ["album_key", "pick"])),
      });
    }
    case "/api/soundtrack/days": {
      const since = searchParams.get("since");
      if (since !== null && !DATE_KEY.test(since)) return bad("Invalid date");
      // Never a day after today, as the server never names one
      const days = (aired || []).filter(
        (d) => d.date <= today && (!since || d.date >= since),
      );
      return ok({ days });
    }
    case "/api/stats": {
      const ratings = store.ratings;
      const totalRatings = ratings.length;
      const avgRating = totalRatings
        ? ratings.reduce((sum, r) => sum + r.rating, 0) / totalRatings
        : null;
      return ok(
        siteStats({
          ratingRow: { totalRatings, avgRating },
          albumsRated: { count: new Set(ratings.map((r) => r.album_key)).size },
          topVibes: group(store.vibes, ["vibe"]).slice(0, 5),
          puzzleRow: {
            totalPlayed: store.guesses.length,
            totalSolved: store.guesses.filter((g) => g.solved).length,
          },
        }),
      );
    }
    default:
      return { status: 404, body: { error: "Not found" } };
  }
}

function readStore() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_VOTES_KEY) || "null");
    if (saved && typeof saved === "object")
      return { ...emptyStore(), ...saved };
  } catch {
    // Private mode or a mangled value: start empty
  }
  return emptyStore();
}

function writeStore(store) {
  try {
    localStorage.setItem(LOCAL_VOTES_KEY, JSON.stringify(store));
  } catch {
    // Storage full or blocked: the vote still shows for this visit
  }
}

/** Route this page's /api/ calls to answerLocal. Idempotent; a no-op on the
    server. `basePath` is where the static copy is served from. */
export function installLocalApi(basePath = "") {
  if (typeof window === "undefined" || window.__aotdLocalApi) return;
  window.__aotdLocalApi = true;
  const realFetch = window.fetch.bind(window);
  let aired = null;

  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input?.url;
    if (typeof url !== "string" || !url.startsWith("/api/")) {
      return realFetch(input, init);
    }
    const method = (init.method || "GET").toUpperCase();
    if (url.startsWith("/api/soundtrack/days") && aired === null) {
      aired = await realFetch(`${basePath}/aired.json`)
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []);
    }
    let body = null;
    try {
      body = init.body ? JSON.parse(init.body) : null;
    } catch {
      body = null;
    }
    const store = readStore();
    const answer = answerLocal(store, method, url, body, {
      today: getTodayKey(),
      aired,
    });
    if (method === "POST" && answer.status === 200) writeStore(store);
    return new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { "Content-Type": "application/json" },
    });
  };
}
