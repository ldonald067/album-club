# Project Status & Handoff

Living snapshot of where the site is and what's next. Start here in a new
session. Last updated: 2026-12-27.

This file holds **current state, open items and standing decisions** only.
How things work lives in the topic docs; what happened and when lives in git
history (`git log`, and this file's own history for the long-form narrative
it used to carry).

## Handoff — read this first (2026-12-27)

**The site is a free static copy on GitHub Pages:
https://ldonald067.github.io/album-club/.** The owner works on it as a hobby,
at no cost. The Railway server at littlealbumclub.net has been offline since
2026-11-03.

**Nothing is in flight.** Checked 2026-12-27: `master` is deployed, the daily
rebuild passes, and there are no open PRs. The site runs by itself.

**The last work was a code, visual and UX audit (2026-12-23).** All of it is
fixed: the eight bugs, the copy that promised a crowd, five bugs a review
found in those fixes, the smaller polish (2026-12-26, with Next.js 16.5.3),
Artist Scramble's bare answer box, and two bugs found while testing that: the
Vintage skin dropping off the home page before the daily rebuild, and broken
pictures for albums with no cover (2026-12-27). A code audit came just
before (2026-12-19/20, `57e66c2..756e8d9`); what that left alone is open
item 8.

**The newest work is Soundtrack Corner (2026-12-27).** The daily game, film or
TV vote is gone. A visitor now soundtracks a made-up project, one album a day
into seven scenes, and the club's writing is folded underneath. How it works
is in `docs/components.md`. What it left:

- **The vote's server half has no caller**: `/api/soundtrack`,
  `soundtrack_votes`, and their part of `lib/local-api.js`. Left alone because
  the Archive's `Room` column still reads the old votes. Clear it out when the
  server comes back, if it does.
- **Framed, the daily guess-the-film game, plays inside the corner** (the
  owner's call, 2026-12-27; see Standing decisions). Its owners have not been
  asked. If they refuse frames one day, swap the frame for a plain link.
- **Fifteen titles of 24 have pictures instead of emojis** (Crew of the
  Unremarkable, 2026-12-28; Soft Serve and Postal Route Nine, 2026-12-29;
  Grandma Drives Stick, The Eighth Chosen One, Both Maps Are Wrong, Late Fees,
  Moss Kingdom, Maple Close, Keeper of the Far Side, Soup of the Day and
  "Big Lake, Small Boat", 2026-12-30; Nine Miles to Water, Overdue and
  Regional Finals, 2026-12-31; the owner's call). They are offered first, and
  the pictures stay once an album is placed (2026-12-30). The rest wait on the
  owner; how to add a set is in
  `docs/components.md` → Scene pictures.
- **An idea the owner has seen and not asked for:** a scene that moves, pixel
  art with the album playing under it. Only 67 of the 120 days from 2026-12-27
  had a video that plays, so it can only ever be an extra.

**If the owner has no task in mind,** the open pieces that need no server are
item 8 (code), item 1 (needs their ruling; the first deadline is 2027-05-12)
and item 2 (needs their phone).

**How it works.** Details are in `docs/restart.md` → the static copy.

- **Deploys.** Pushing to `master` runs `.github/workflows/pages.yml`
  ("Static copy"). The same workflow rebuilds daily at 00:07 UTC (GitHub often
  starts it hours late), and it can be run by hand.
  - Check a deploy with `gh run list`, then load the URL.
  - **It does not wait for the "Build" workflow**, which runs lint, tests,
    `eval-site` and the server build. A push that fails those still deploys,
    so the local checks are the gate.
- **No server.** `lib/local-api.js` patches `window.fetch` and answers every
  `/api/…` call inside the browser, from that visitor's own votes. The votes
  are kept in localStorage under `aotd_local_votes`.
  - It uses the server's tally code, shared in `lib/tallies.js`.
  - Community gates (two or more voters) never open. The Stats tab says its
    numbers are the visitor's own.
- **Days.** The HTML is baked at build time. Each build also writes
  `days/<date>.json` for 120 days ahead, plus `aired.json`.
  `app/StaticDay.js` moves the page on to the visitor's UTC day.
- **The build.** `npm run build-static` (`scripts/build-static.mjs`) runs in a
  scratch copy of the repo and changes nothing in the checkout except `out/`.
  In that copy it:
  - deletes `app/api`;
  - swaps `force-dynamic` for `force-static`;
  - builds with `STATIC_EXPORT=1` (`next.config.mjs` adds `output: "export"`
    and the `/album-club` basePath);
  - renames each social card to `opengraph-image.png`, because Pages types a
    file by its extension.
- **The server build is unchanged.** `npm run build` still builds the Railway
  site, so `docs/restart.md` still brings that back.

**Rules for new code, so both builds keep working:**

- Load a file from `public/` (an image src, a script src, a fetch) through
  `withBase()` from `lib/base-path.js`. A bare `"/x.svg"` breaks under
  `/album-club/`. Links and `router.push` add the base path by themselves.
- Call an `/api/` route through `loadJson()` or `postJson()` in
  `lib/safe-fetch.js`. Both throw on a refusal, and `postJson` throws with the
  server's own message.
- A new `/api/` route needs a matching branch in `answerLocal()` in
  `lib/local-api.js`, plus a test in `test/local-api.test.mjs`. Without one,
  the static copy answers 404. Client calls must start with `/api/`.
- A new `aotd_*` storage key goes on the `KNOWN` list in
  `test/storage-keys.test.mjs`, or the tests fail. Never rename one.
- A callback prop called from an effect goes through `useEffectEvent`, as in
  `app/AlbumPlayback.js`. Lint fails on a ref written during render.
- Copy that mentions other voters has to be true on the static copy too, where
  there never are any: gate it on a second vote, or read `STATIC_COPY` from
  `lib/static-copy.js`.
- Album titles and guesses are compared through `lib/guess-match.js`, never
  with a bare `toLowerCase()`.
- Page data comes from `dayProps()` in `lib/page-props.js`. Both the server
  page and the day files use it. eval-site checks its `playsWholeAlbum` and
  `albumSong` props there. Tab titles live in `app/section-copy.js`.
- For anything touching pages, assets or the API, also try the static copy:
  - Build it with `BASE_PATH=/album-club npm run build-static`.
  - Serve it with the `static` entry in `.claude/launch.json` and open
    http://localhost:4173/album-club/.
  - The usual `npm run lint && npm test && npm run build` (plus `eval-site`
    for data) still applies.
  - To see a day other than today, such as one with a video, shift the clock:
    `docs/gotchas.md` → "Verifying with browser automation".

**Known, accepted:**

- On a new UTC day, until that day's build has run, a visitor gets one React
  #418 hydration warning in the console. Parts of the page, the marquee for
  one, compute from the clock as they render. React redraws the page and it
  works. Removing the warning would mean auditing every `new Date()` in
  ForumPage's render.
- The day files reveal upcoming albums to anyone who reads them.
- GitHub turns the daily cron off after 60 days without a commit. The 120
  days of files cover the gap. Re-enable it under Actions → Static copy.
- `npm run lint` passes with warnings, all `react-hooks/set-state-in-effect`.
  They are deliberate; the reason is in `eslint.config.mjs`.

**Still offline:** littlealbumclub.net and the Railway project. The final
database copy is local, dated 10-31; its GitHub artifact expires on
2027-01-29. The backup job's schedule is off, and its last action bump
(`4719518`) is untested because it needs the server. Coming back to a real
server starts at `docs/restart.md`.

## Standing guidance

**The record, as it stands** (how it works in `docs/components.md` → "The
record on the deck"). Every day's record does something, and nothing it does
claims more than is known — the owner's rules:

- **Whole-album video** (the audit's `FULL_ALBUM` and `FULL_SESSION`
  verdicts, `lib/full-album-videos.json`): the arm sweeps every song ring,
  then the run-out and "heard all the way through".
- **One song the audit placed for certain** (`lib/song-videos.json`,
  `lib/place-song.js`): the arm plays only that song's band, lit gold and
  named. Most one-song videos are the title track; the rules and the unplaced
  list are in `docs/album-data.md`.
- **Any other video**: a single — no song rings, the arm crosses the whole
  groove. No run-out or award on a song or a single: the needle lifts and the
  platter winds down.
- **No video**: no deck; the record wears a pattern by date (zoetrope, spiral
  or picture disc, `lib/record-art.js`), half out of its sleeve. Most days of
  the year still are, after the refetch was applied on 2026-12-11.
- **Re-record after any `youtubeId`, title or track-count change:**
  `npm run audit-youtube-ids -- --record` rewrites both lists and prints every
  placement to read before committing; `eval-site` fails when they go stale
  and prints the current split of stored videos. _Live at Pompeii_ stays off
  the album list (`PART_AFTER_REVIEW`).

**Keep each chat under ~300k tokens of context.** The owner is on the Pro
plan and was hitting the 5-hour limit too soon: every message re-reads the
whole context, and one session at ~400k had used 43% of a fresh 5-hour window.
A new chat here starts at ~60k. Check the size with the ccd `get_usage` tool;
at ~300k, write the handoff here, commit, push, and start a new chat. Keep
context lean on the way: this file first, files read by range, page text over
screenshots, and a `pattern` or `limit` on `read_console_messages`.

**Several Claude sessions share this folder's working tree.** Broad staging
(`git add -A`, `.`, `-u`, `git commit -a`) is blocked by a hook, so stage
files by name and read `git status` first. The rules are in `CLAUDE.md` →
Workflow; for long parallel work, use a worktree (verified to install, test
and build cleanly).

**Five things a new session will get wrong without warning:**

1. **Measure colour, never read it.** Four separate contrast "findings" were
   measurement artefacts — gradients, opacity, a frozen animation timeline,
   translucent backgrounds. `docs/gotchas.md` → "Verifying colour".
2. **Never hardcode a colour.** Backgrounds and text resolve through
   `--surface-*` / `--text-*` tokens; `eval-site` fails on a raw light hex.
   `docs/skins.md`.
3. **Verify by outcome.** `eval-site` guardrails have repeatedly caught what
   careful reading missed. Run it, and add a guardrail when you fix a class of
   bug rather than just the instance.
4. **Do not write content for records you do not know.** Wrong data costs more
   than missing data.
5. **The verification tool lies too.** A scripted tab-close skips `pagehide`;
   Chrome refuses fullscreen to a synthesized click; resource timing cannot see
   RSC fetches; a hidden pane clamps timers and can return blank screenshots; a
   scripted click is not a media gesture on mobile; desktop Chrome plays what
   a phone would block, so simulate the block — and YouTube's `seekTo` starts
   a cued clip by itself. A lazy image added after load can read as
   unloaded in the pane until a screenshot paints it (the cue sheet's
   covers, 10-22). `docs/gotchas.md` → "Verifying with browser
   automation" and "Process".

## What this is

Album Of The Day Club — a retro-2004-forum daily-album site. Since 2026-12-10
it is a free static copy on GitHub Pages,
https://ldonald067.github.io/album-club/; the Railway site at
littlealbumclub.net has been offline since 2026-11-03 (`docs/restart.md`).
Next.js 16 + React 19; the server build adds SQLite (better-sqlite3, WAL). No
auth, anonymous, localStorage for client state. Seven tab routes render one
client component, `app/ForumPage.js`; see `CLAUDE.md` for the map and
`docs/` for the deep dives.

## Everyday commands

```bash
npm run dev                 # local dev
npm run build               # must pass before pushing
npm run lint                # eslint-config-next; errors fail CI
BASE_PATH=/album-club npm run build-static  # the GitHub Pages copy, into out/
node scripts/serve-static.mjs /album-club   # serve out/ at localhost:4173/album-club/
npm test                    # node:test — rotation, sampler, guess validation
npm run eval-site           # whole-site quality/guardrail pass
npm run pin-schedule        # after ANY catalog/lyrics edit
npm run audit-catalog       # read-only catalog identity audit, ~5 min
npm run audit-covers        # every cover loads; whose record each URL names, ~1 min
npm run audit-youtube-ids   # read-only video-id audit, ~4 min
npm run soundtrack-corner-report  # corner coverage + air-date queue + generator floor
```

**Every edit to `lib/albums.json` or `lib/lyrics.json` needs
`npm run pin-schedule` and `lib/schedule.json` committed with it**
(`docs/album-data.md` → "The pinned schedule").

Deploy = push to `master`. That publishes the GitHub Pages copy (the
"Static copy" workflow): verify with `gh run list` and by loading the page.
CI (`.github/workflows/build.yml`, Node 22) runs `npm run lint`, `npm test`,
`npm run eval-site`, then `npm run build`.

## Open items

Only what is still open. Completed work lives in git history and the topic
docs. Code comments and `docs/restart.md` cite items 1, 3 and 6 by number, so
add new ones at the end.

1. **Catalog identity — six entries need the owner's ruling.** Ask; don't
   decide. No release by that name could be tied to that artist, in MusicBrainz
   or Apple's catalog (`npm run audit-catalog`; method, covers and pitfalls in
   `docs/album-data.md` → "Catalog identity"). Each could be renamed or
   removed, best before it airs:
   - _Lofi Girl — Jazz Vibes_, 2027-05-12.
   - _Ravi Shankar — Midnight Ragas_, next on 2027-05-25. **It already aired
     on 2026-11-25**, so a rename or removal also has to fix that recorded day
     in `lib/schedule.json`; `eval-site` names it.
   - _jinsang — everything perfect is already here_, 2027-06-14: that title is
     claire rousay's 2022 album. Jinsang's 2018 album is _in flight_.
   - _Boiler Room: Berlin_, 2027-07-23: a city's night, with no performer to
     tie it to.
   - _Essential Mix: Four Tet_ (2022), 2027-10-03: he has Essential Mixes from
     2010, 2015 (with Jamie xx), 2018 and 2026, but none from 2022.
   - _Liniker — Mãe_, 2027-12-14.

   **Found and not fixed:** `lib/album-facts.json` matched _Wolf's Rain
   O.S.T._ (2003) to **O.S.T. 2** (2004, 23 tracks), so its track count and
   runtime describe the wrong record. Its cover is OST 1's.

   Already ruled: _Weightless_ is a single (fine under the mixes ruling), and
   _Madvillainy_ stays 2004, the official release, though MusicBrainz dates
   the 2002 leak. A year fix does not break recorded days.

   Adding albums is unblocked. Add each for a reason; a new release should get
   a set air date or the yearly shuffle may not reach it while it is new. Later
   ideas from the catalog reviewer: per-game eligibility instead of one
   `recognizable` flag; distinct artists in Artist Scramble; measure "the next
   30 days are ready" rather than every field for every entry.

2. **A phone check only a person can do**, on an iPhone and an Android phone.
   - **Blind Taste Test, any day.** "Playing" and the one-minute "heard" timer
     start only when YouTube reports PLAYING, and the button stays tappable
     until then, so a blocked first play can be retried with a real tap.
     Verified on desktop with a simulated block; automation cannot produce a
     real phone tap. `docs/components.md` → "Blind Taste Test players are
     lazy".
   - **Heardle** (12-24): "1s" should be a full second of sound, on the first
     tap or a second one, and the video must not open full screen.
   - **A song day** (2027-01-05, 01-21, 01-30): press Play; tap near the gold
     band — on a phone any tap on the grooves should play the song, not spin
     the record; tap the arm without moving it and the song should carry on
     where it was; drag the arm with a finger and watch the platter keep
     turning.
   - **A whole-album day** (12-27, 12-28, 12-30): the same, plus an arm held
     past the run-out for seven seconds should stay held until playback
     starts. **A single** is 2027-01-06.
   - **A pattern day** (picture disc 12-23, zoetrope 12-24, spiral 12-25): tap
     the record and watch it spin.
   - **Dead Air** (`/dead-air`): start the game in the frame; Full screen and
     Esc on Android with a real tap (iOS Safari should offer Play in New Tab
     instead); and a 360px phone, whose 314px frame is under the 323px the
     game was tested at. The frame and a direct visit keep separate saves, as
     expected since 2026-12-10 (`docs/components.md` → Dead Air).

   After a catalog or video edit those dates move. `days/<date>.json` on the
   site has each day's `album.youtubeId`, `playsWholeAlbum` and `albumSong`.

3. **Album audio — the full-album refetch is done (applied 2026-12-11/12).**
   Nothing is left to run. Videos die, so when `npm run audit-youtube-ids`
   finds gone ones, this is the routine; how it works is in
   `docs/album-data.md`, and the key is in `.env`.
   - `npm run fetch-youtube-ids -- --plan` shows what is left to search. Run
     `npm run fetch-youtube-ids` once a day (the free tier is 100 searches)
     and commit the log, `scripts/youtube-refetch.json`.
   - Read `--near-misses`. Add one to `REVIEWED_PICKS` only after the owner
     has watched it.
   - Write the candidate with `--candidate <file>` and audit it with
     `npm run audit-youtube-ids -- --albums <file>`. An id that no longer
     plays embedded goes in `TURNED_DOWN` (`lib/youtube-match.js`).
   - Copy it over `lib/albums.json`, re-record with
     `npm run audit-youtube-ids -- --record` and read every placement it
     prints.
   - Run `npm run pin-schedule` and commit `lib/schedule.json` with it: an
     album gaining or losing an id changes the catalog fingerprint and
     reshuffles future Heardle and Taste Test picks.

   Two results that look like mistakes and are not:
   - _Floral Shoppe_'s facts describe the 2011 original (11 songs, 47.7
     minutes), and its video is the 2012 cassette edition (11 songs, 43:04),
     which the owner approved. Every upload found is a later edition.
   - _Currents_ and _Screamadelica_ have no video. The picks found for them
     stopped playing embedded, and the search that followed found no other.

4. **There is no audience yet, and that governs what is worth building.** On
   Railway, `GET /api/stats` reported one rating, one puzzle play and zero
   vibes on 2026-08-22, and exactly the same on 2026-10-20. The static copy
   cannot count votes at all, so GoatCounter's pageviews are the only measure
   now. Solo-working features still pay off. **What would move it is not
   code:** submitting the sitemap and putting the link in front of anyone
   needs a human with the accounts.

5. **Shared layout — measure before building (raised 2026-09-09).** Every tab
   route renders the whole `ForumPage`, so a tab change remounts the banner,
   nav and every piece of shell state, and a `loading.js` would flash the whole
   page. Moving the shell into a shared App Router layout is the right
   long-term shape and a large refactor. What is **not** yet known is what a
   cold tab click costs a real visitor. Measure that on a real device first;
   build only if it is felt.

6. **Deferred by decision — community gates count rows, not people** (the
   server build only; the static copy has one voter). Neither
   `matchup_votes` nor `vibes` has a voter column or uniqueness constraint, and
   `checkDailyLimit` allows several submissions per IP per day, so one person
   can produce several rows (two tabs opened before voting, a retry, cleared
   storage, a second device) and open a "second voter" gate alone. A proper fix
   is a schema change and migration for a cosmetic misfire. **Revisit if
   traffic grows.** The cheap partial fix is in (2026-09-30): all six votes
   re-read their stored vote at submit (`lib/stored-vote.js`), so a second
   tab shows the first tab's vote instead of casting another. Still open by
   design: cleared storage, a second device, and two tabs clicking in the
   same instant.

7. **The record — what is left, if wanted.** Everything built is in
   `docs/components.md` → "The record on the deck".
   - **Real song boundaries.** Only the track count is known, so the rings
     are evenly spaced and the needle cannot say which song it is on.
     MusicBrainz has each track's length; with it the rings would sit where
     songs really change and a needle dropped on a ring would start that
     song. Needs a check that the video plays the release's running order
     (the Hayley Williams bootleg did not).
   - **Skip:** anything audio-reactive (the YouTube iframe is opaque to Web
     Audio — the Club Player's spectrum was costume for this reason), another
     flip (the Runout Groove is one), and 45 rpm for EPs (only 3 entries).
   - The Hayley Williams "full album" (`bVQ-J6J44Ts`) was removed as an
     unofficial upload (2026-09-30). If a fetch ever offers that id again, it
     is the same bootleg.

8. **Left from the 2026-12 code audit.** The owner chose to leave these when
   the rest was fixed, so ask before starting one.
   - **Raw text colours.** `CLAUDE.md` says every text colour resolves through
     a token, but `globals.css` still has bare `color: #fff` and `#bbb` on
     dark bars, and `eval-site` checks only light backgrounds. List them:
     `awk '/VINTAGE SKIN — opt-in/{exit} /^ *color: *#/{print NR": "$0}' app/globals.css`.
     Either add a text-on-dark token and measure the pixels in both skins, or
     narrow the rule to what is enforced.
   - **Saved state read in effects** (the lint warnings).
     `useSyncExternalStore` is React's own shape for it. A refactor across
     every activity, with no visible change.
   - **Small leftovers, harmless:** `--bg-sidebar` and `--text-muted-inline`
     are defined and never used; two `typeof window` checks in
     `app/ForumPage.js` guard code that only runs in the browser; a few
     `lib/` exports are used only inside their own file.
   - **Splitting `app/ForumPage.js`: recommended against.** It is very large,
     but `eval-site` reads its source as text in dozens of places, so moving
     code breaks guards. If it is ever done, move one game at a time and point
     its guards at the new file in the same commit.

9. **Should a failed "Build" stop a deploy?** Today it does not (see
   "Deploys" above). Running lint, tests and `eval-site` inside
   `.github/workflows/pages.yml` would close that. The cost is that a daily
   rebuild could then fail on a check, and the site would run on its day files
   until someone looked. Not raised with the owner before 2026-12-22.

## Standing decisions — do not "fix" these

- **No new community features (owner, 2026-10-21).** Design for one person
  using the site alone. The room-gated pieces already built stay as they
  are; nothing new waits on a second visitor.
- **No sharing, permanently (2026-08-25).** Not a backlog item and not a
  trade-off to revisit when traffic arrives. The rule and its boundary (the
  Open Graph card stays) are in `CLAUDE.md`; `eval-site` enforces it. **An
  activity that ends without a share button is finished, not unfinished.**
- **Dead Air is framed, not built here (2026-10-18).** The owner's own game,
  in its own repo and deploy; album-club gives it a tab and a frame and
  nothing else. It is not a seventh activity under the over-featured rule
  below. Change the game in `dead-air`, never by copying code in.
- **Mixes and playlists belong in the catalog (2026-09-27).** Not every entry
  has to be a released album — DJ sets, sessions, mood playlists and singles
  are fine, including mixes named after a real record ("Geogaddi Ambient
  Mix", "Vespertine Chill Mix", recorded in `audit-catalog`'s `DECIDED` map).
  What is not fine is an entry with nothing real behind it. `audit-catalog`
  reports these as `MOOD_COMPILATION` without failing; do not "clean them
  up".
- **The site is over-featured, not under-featured (2026-07-28).** Genre Bingo
  was removed and a designed replacement was cut. The bar for a seventh
  activity is that it beats improving the six that exist. Parked ideas from the
  2026-07 review — "Predict the Crowd", "Divisive Meter", Streak Freeze, "The
  Verdict" — all need a room (open item 4). Never: a freeform shoutbox or real
  leaderboards.
- **The Club Player is not coming back (2026-09-03).** A 2004 media-player view
  of the hero was built and deleted: it could not play on most days, over half
  its height was scenery, and it replaced real cover art with an emoji.
  Playback lives in the hero (`app/AlbumPlayback.js`); Webamp is the retro
  view. Reasoning in `docs/components.md`.
- **Soundtrack Corner is something to make, not something to read
  (2026-12-27).** The scene board comes first and the club's notes stay folded
  under it; `eval-site` fails otherwise. An album cannot be moved once it is
  placed, and a missed day costs nothing. Both are the owner's yes, not
  oversights.
- **Framed is embedded, Share button and all (2026-12-27).** The owner was told
  that its terms do not mention embedding, that it carries ads, and that a round
  ends on a result grid with a Share button, and said to embed it anyway. That
  button belongs to Framed. The no-sharing rule still stands for everything the
  site builds itself, so this is not a precedent. For sound, the owner wants
  finished work by other people embedded, never music made up in code.
- **Soundtrack Corner's curated pass over the recognizable pool is complete
  (checked 2026-10-20)** — but `recognizable` is a games flag and every
  album airs, so most days still show a generated corner (the report's
  "Generated corners on air" line; since 2026-10-21 its queue lists every
  uncovered album by air date). Two recognizable albums are uncovered on
  purpose: _BTS — Arirang_ and
  _Olivia Rodrigo — You Seem Pretty Sad for a Girl So In Love_. Scene-work
  for an album the author has not heard is invention; they get an honest
  generated corner. **Whoever knows those records should write them; do not
  fill the gap from a press release.** Curating the rest of the catalog is
  the owner's call, not a backlog item. If the corner feels weak, measure the
  rendered output before writing more overrides. Append new generator
  profiles; never edit an existing regex
  (`docs/soundtrack-corner-research.md`).
- **Album facts use consensus across editions**, not earliest, median or
  minimum — each of those produced confident wrong numbers (_Kind of Blue_ at 3
  tracks). `docs/album-data.md`.
- **The Cozy "Full screen" button sits below the fold at common desktop
  sizes.** Moving it above the frame was offered and declined.
- **Two commits share a subject line** (`ae1314c`, `e25fa7b`). Fixing it means
  force-pushing rewritten SHAs onto the branch that auto-deploys production.
  Leave it.
