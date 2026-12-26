# Games

5-game daily rotation via `getGameType()` in `albums.js`: `dayOfYear % 5` → `["guess", "cover", "lyric", "heardle", "scramble"]`. Each game draws from the recognizable subset with different seeds to avoid collisions with the featured album.

Which album a game picks comes from `pickRotatingPoolAlbum`, which indexes by **appearance ordinal**, not `dayOfYear` — see `docs/album-data.md`. Current pool sizes are printed by `npm run eval-site` — don't trust a number written here.

## Guess the Album (6 attempts)

Clue-based — starts with 2 clues (genre + decade), reveals progressively on wrong guesses: word count, artist initial, year, artist name. First-time instruction text shown before first guess. Uses `AlbumAutocomplete`.

## Cover Art Challenge (5 attempts)

Blurred cover art, blur decreases per wrong guess (`BLUR_LEVELS`, `[2, 1.5, 1, 0.5, 0]`px — light on purpose). Uses `AlbumAutocomplete`.

## Lyric Fill-in-the-Blank (4 attempts)

Random lyric line from `lyrics.json` with 1-2 words blanked. Hints after wrong guesses: word length, first letter, album title — each one covering **every** blank. Free-text input (not AlbumAutocomplete). Win or lose, the result names the album.

The logic is `lib/lyric-puzzle.js`, tested in `test/lyric-puzzle.test.mjs`. **Which words go is a pure function of the line and the day; keep it that way**, or a half-played round changes under the player. Answers keep the lyric's own spelling and are compared folded, so "corazon" finds "corazón" and an iPhone's curly apostrophe is not a wrong answer.

The two blanks are offset by `1 + (seed % (blankCount - 1))`, which cannot be zero, so they can never land on the same word. A fixed `+7` stride previously collided on any line with exactly 7 blankable words — 4.6% of line/seed pairs — halving the puzzle while still charging the player the same attempts.

## Heardle / Audio Intro (6 attempts)

YouTube audio clips via IFrame API, progressively longer (`[1, 2, 4, 8, 16, 30]`s). The clip's clock starts when YouTube reports `PLAYING`, not at the click (`docs/components.md` → "Blind Taste Test players are lazy"): counted from the click, the first "1s" clip was heard for about 0.6s. Player + timer cleaned up on unmount. Global `window.onYouTubeIframeAPIReady` set/cleared per mount cycle. Uses `AlbumAutocomplete`. Requires `youtubeId` on the album; not all have one.

## Artist Scramble (5 attempts)

Scrambled artist name displayed. Guess the album title. Progressive hints: Genre, Decade, Title starts with, Year. Uses `AlbumAutocomplete`.

## Shared Components

All games use extracted components (see `docs/components.md` for full API). No game ends in a share or copy-result button — that is a standing rule (`CLAUDE.md`), not a gap:

- **`GuessHistory`** — attempt list with correct/wrong styling (all 5 games)
- **`AlbumAutocomplete`** — filterable dropdown (GuessGame, CoverChallenge, HeardleGame; ScrambleGame has its own markup over the same search)

## What a guess costs

`checkAlbumGuess` (`lib/guess-match.js`) decides, for the four games that ask for an album. A title that is not in the catalog, or was already tried, **costs nothing** and says so above the input until the text changes. Lyric Challenge has no list to check against, so only a repeat is free there — and it has its own test for one, `sameTry` (`lib/lyric-puzzle.js`). Titles are compared with the spaces out; a lyric guess must not be, or "every one" blocks "everyone".

Search and matching both ignore accents, case and punctuation: "bjork", "maad city" and "what’s going on" all find their album. `test/guess-match.test.mjs` fails if two catalog titles would then become the same guess.

## Activity Completion Events

Each game's `saveState()` dispatches `window.dispatchEvent(new Event("aotd-activity"))` when `isGameOver === true`. This triggers `checkDone()` in ForumPage to detect daily wrap-up eligibility. See `docs/components.md` for the full event flow.

## Fallbacks

- LyricGame → CoverChallenge (if album has no lyrics in `lyrics.json`)
- HeardleGame → CoverChallenge (if album has no `youtubeId`)
- When falling back, stats save under `cover` type and localStorage uses `aotd_cover_` key
- `checkDone()` handles this by checking all game type keys

## Album vs Album

Daily head-to-head: two past albums shown side by side with cover art. User picks their favorite, community vote split shown as percentage bar after voting. Deterministic daily pairing via `getVersusPair()` (served from the pinned schedule, `lib/daily-picks.js`) using seed `year * 83 + 23` — draws from the full catalog, avoids today's featured album. Posts to `/api/matchup` with `type: "versus"`. State: `aotd_versus_{date}`.

## Blind Taste Test

Two 60-second audio clips from YouTube (no album info visible). User must listen to both before voting is unlocked. After picking, both albums are revealed with cover art + community preference bar. Uses `getTastePair()` (served from the pinned schedule) with seed `year * 97 + 31` — draws from albums with a `youtubeId`. Two `YT.Player` instances, built on first Play rather than on mount, and only one plays at a time; a dead video has its own fallback (`docs/components.md`). Posts to `/api/matchup` with `type: "taste"`. State: `aotd_taste_{date}`.

## State Persistence

Each game saves to localStorage (`aotd_{type}_{todayKey}`) on every guess via `saveState()`. On reload, state is restored without re-animating (animation guards via `justRevealed` booleans). Game results POST to `/api/guess` with `?type=` param for per-game stats tracking.
