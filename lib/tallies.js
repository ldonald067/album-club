/* What each API route answers, built from the grouped rows its query returns.

   Shared by the two places that answer those routes: lib/db.js, from SQLite on
   a server, and lib/local-api.js, from this browser's own votes when the site
   is a static copy with no server (docs/restart.md → the static copy). One
   copy of the shapes, so the page cannot tell which of them answered. Every
   `rows` argument is what the matching GROUP BY in lib/db.js returns. */

/** rows: { rating, count } */
export function ratingDistribution(rows) {
  const distribution = {};
  for (let i = 1; i <= 10; i++) distribution[i] = 0;
  for (const row of rows) distribution[row.rating] = row.count;

  const total = Object.values(distribution).reduce((a, b) => a + b, 0);
  const avg =
    total > 0
      ? rows.reduce((sum, r) => sum + r.rating * r.count, 0) / total
      : 0;

  return { distribution, total, average: Math.round(avg * 10) / 10 };
}

/** rows: { vibe, count }, most counted first */
export function vibeDistribution(rows) {
  const distribution = {};
  let total = 0;
  for (const row of rows) {
    distribution[row.vibe] = row.count;
    total += row.count;
  }
  return { distribution, total };
}

/** rows: { vote: 0 | 1, count } */
export function playlistDistribution(rows) {
  let yes = 0,
    no = 0;
  for (const row of rows) {
    if (row.vote === 1) yes = row.count;
    else no = row.count;
  }
  return { yes, no, total: yes + no };
}

/** rows: { attempts, solved: 0 | 1, count } */
export function guessStats(rows) {
  let totalPlayers = 0;
  let totalSolved = 0;
  const attemptDist = {};

  for (const row of rows) {
    totalPlayers += row.count;
    if (row.solved) {
      totalSolved += row.count;
      attemptDist[row.attempts] = (attemptDist[row.attempts] || 0) + row.count;
    }
  }

  return { totalPlayers, totalSolved, attemptDist };
}

/** rows: { pick: "A" | "B", count } */
export function matchupDistribution(rows) {
  let a = 0,
    b = 0;
  for (const row of rows) {
    if (row.pick === "A") a = row.count;
    else b = row.count;
  }
  return { a, b, total: a + b };
}

/** rows: { pick: "game" | "film" | "tv", count } */
export function soundtrackDistribution(rows) {
  const counts = { game: 0, film: 0, tv: 0 };
  for (const row of rows) {
    if (row.pick in counts) counts[row.pick] = row.count;
  }
  return { ...counts, total: counts.game + counts.film + counts.tv };
}

/** rows: { album_key, pick, count } — each day's cue split, keyed by date */
export function soundtrackHistory(rows) {
  const history = {};
  for (const row of rows) {
    if (!history[row.album_key]) {
      history[row.album_key] = { game: 0, film: 0, tv: 0, total: 0 };
    }
    if (row.pick in history[row.album_key]) {
      history[row.album_key][row.pick] = row.count;
      history[row.album_key].total += row.count;
    }
  }
  return history;
}

/** The room's cue for one day's split (soundtrackDistribution, or an entry of
    soundtrackHistory), or null on a tie or under two votes. Two is the floor
    Album vs Album and Vibe settled on: one row is one row, and calling it "the
    room" would be the zero-traffic lie those two already fixed. */
export function getRoomCue(split) {
  if (!split || split.total < 2) return null;
  const ranked = ["game", "film", "tv"].sort((a, b) => split[b] - split[a]);
  return split[ranked[0]] === split[ranked[1]] ? null : ranked[0];
}

/** The stats board, from its four aggregate queries' results. */
export function siteStats({ ratingRow, albumsRated, topVibes, puzzleRow }) {
  return {
    totalRatings: ratingRow.totalRatings,
    avgRating: ratingRow.avgRating
      ? Math.round(ratingRow.avgRating * 10) / 10
      : 0,
    albumsRated: albumsRated.count,
    topVibes,
    totalPuzzlePlayed: puzzleRow.totalPlayed,
    totalPuzzleSolved: puzzleRow.totalSolved || 0,
  };
}
