import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

/* Every aotd_* localStorage key the site reads or writes, spelled as the
   source spells it (a trailing _ is a prefix the date or album completes).
   Renaming a key discards every visitor's history for it, and on a fresh
   profile that looks exactly like working (CLAUDE.md), so a key spelled
   anywhere that is not on this list fails here, and so does a listed key
   that nothing spells any more. Add a genuinely new key; never rename one. */
const KNOWN = [
  "aotd_", // ForumPage: the prefix a stats pass walks, and aotd_${game}_<date>
  "aotd_album_view",
  "aotd_away_seen",
  "aotd_cover_",
  "aotd_cue_pitch_",
  "aotd_draft_cover_",
  "aotd_draft_guess_",
  "aotd_draft_heardle_",
  "aotd_draft_lyric_",
  "aotd_draft_scramble_",
  "aotd_draft_vibes_",
  "aotd_full_plays",
  "aotd_guess_",
  "aotd_heardle_",
  "aotd_last_visit",
  "aotd_local_votes",
  "aotd_lyric_",
  "aotd_milestones_celebrated",
  "aotd_needle",
  "aotd_playlist_",
  "aotd_projects",
  "aotd_rated_",
  "aotd_runout_seen",
  "aotd_scramble_",
  "aotd_soundtrack_",
  "aotd_streak",
  "aotd_taste_",
  "aotd_theme",
  "aotd_versus_",
  "aotd_vibed_",
  "aotd_vinyl_spins",
  "aotd_visit_count",
  "aotd_welcome_back_dismissed",
];

function spelledKeys() {
  const keys = new Set();
  for (const dir of ["app", "lib"]) {
    for (const file of fs.readdirSync(dir, { recursive: true })) {
      if (!file.endsWith(".js")) continue;
      const source = fs.readFileSync(path.join(dir, file), "utf8");
      for (const match of source.matchAll(/["'`](aotd_[a-z0-9_]*)/g)) {
        keys.add(match[1]);
      }
    }
  }
  return keys;
}

test("every aotd_ storage key in the source is a known one", () => {
  const unknown = [...spelledKeys()].filter((key) => !KNOWN.includes(key));
  assert.deepEqual(
    unknown,
    [],
    `New storage key spelling(s): ${unknown.join(", ")}. A typo of a known key loses data silently; a real new key goes on the KNOWN list.`,
  );
});

test("no known aotd_ storage key has gone missing", () => {
  const spelled = spelledKeys();
  const missing = KNOWN.filter((key) => !spelled.has(key));
  assert.deepEqual(
    missing,
    [],
    `No longer spelled anywhere: ${missing.join(", ")}. If it was renamed, every visitor just lost that history.`,
  );
});
