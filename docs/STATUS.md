# Project Status & Handoff

Living snapshot of where the site is and what's next. Start here in a new
session. Last updated: 2026-12-20.

This file holds **current state, open items and standing decisions** only.
How things work lives in the topic docs; what happened and when lives in git
history (`git log`, and this file's own history for the long-form narrative
it used to carry).

## Handoff — read this first (2026-12-10)

**The site is a free static copy on GitHub Pages now:
https://ldonald067.github.io/album-club/.** The owner ended Claude Pro and
the Railway hosting in November. They still want to work on the site as a
hobby, at no cost. Commit `9fa6172` converted it, and it went live on
2026-12-10. That day the deployed page loaded today's album with no console
errors, no failed requests and no broken images. Day files were served.
Nothing is in flight: no open PRs, no uncommitted work, and `master` is
deployed.

**How it works.** Details are in `docs/restart.md` → the static copy.

- **Deploys.** Pushing to `master` runs `.github/workflows/pages.yml`
  ("Static copy"). The same workflow rebuilds daily at 00:07 UTC, and it can
  be run by hand. It sits beside the existing "Build" CI.
  - Check a deploy with `gh run list`, then load the URL.
  - `/api/health` and Railway are gone.
- **No server.** `lib/local-api.js` patches `window.fetch` and answers every
  `/api/…` call inside the browser, from that visitor's own votes. The votes
  are kept in localStorage under `aotd_local_votes`.
  - It uses the server's tally code, which is now shared in `lib/tallies.js`.
  - Community gates (two or more voters) never open. The Stats tab says its
    numbers are the visitor's own.
- **Days.** The HTML is baked at build time. Each build also writes
  `days/<date>.json` for 120 days ahead (through 2027-04-09 as of the first
  build), plus `aired.json`. `app/StaticDay.js` moves the page on to the
  visitor's UTC day.
- **The build.** `npm run build-static` (`scripts/build-static.mjs`) runs in a
  scratch copy of the repo and changes nothing in the checkout except `out/`.
  In that copy it:
  - deletes `app/api`;
  - swaps `force-dynamic` for `force-static`;
  - builds with `STATIC_EXPORT=1` (`next.config.mjs` adds `output: "export"`
    and the `/album-club` basePath).
- **The server build is unchanged.** `npm run build` still builds the Railway
  site, so `docs/restart.md` still brings that back.

**Rules for new code, so both builds keep working:**

- Load a file from `public/` (an image src, a script src, a fetch) through
  `withBase()` from `lib/base-path.js`. A bare `"/x.svg"` breaks under
  `/album-club/`. Links and `router.push` add the base path by themselves.
- A new `/api/` route needs a matching branch in `answerLocal()` in
  `lib/local-api.js`, plus a test in `test/local-api.test.mjs`. Without one,
  the static copy answers 404. Client calls must start with `/api/`.
- Page data comes from `dayProps()` in `lib/page-props.js`. Both the server
  page and the day files use it. eval-site checks its `playsWholeAlbum` and
  `albumSong` props there. Tab titles live in `app/section-copy.js`.
- For anything touching pages, assets or the API, also try the static copy:
  - Build it with `BASE_PATH=/album-club npm run build-static`.
  - Serve it with the `static` entry in `.claude/launch.json` and open
    http://localhost:4173/album-club/.
  - The usual `npm test && npm run build` (plus `eval-site` for data) still
    applies.

**Known, accepted:**

- On a new UTC day, until that day's build has run, a visitor gets one React
  #418 hydration warning in the console. Parts of the page, the marquee for
  one, compute from the clock as they render. React redraws the page and it
  works. Removing the warning would mean auditing every `new Date()` in
  ForumPage's render.
- The day files reveal upcoming albums to anyone who reads them.
- GitHub turns the daily cron off after 60 days without a commit. The 120
  days of files cover the gap. Re-enable it under Actions → Static copy.

**Workflow actions are current (2026-12-10, `4719518`).** They are on
their Node 24 majors:

- `checkout@v7` and `setup-node@v7`;
- `upload-pages-artifact@v5`, with `include-hidden-files: true`, because v4 on
  drops dotfiles such as `out/.nojekyll`;
- `deploy-pages@v5`;
- `upload-artifact@v7`, in the backup job.

Both the "Static copy" and the "Build" runs passed with no annotations, and
the site, `/stats/`, the day files and Webamp all answered 200 afterwards.
The backup job is manual-only and needs the Railway server, so its bump is
untested. Its only change was the artifact action's version.

**Open items for this phase:** none are required. The site runs by itself.

- **The full-album refetch is done and applied (2026-12-10/11).**
  - Day 4 searched the last 57 albums and kept 20 picks. Ten more were
    wrong, and rules now turn them down: a non-stop version, game
    playthroughs ("playthrough", "FC", osu!), drums only, added cassette
    songs, plus four by id.
  - Before applying, the audit found five ids that no longer play
    embedded: four October picks and _Loveless_'s stored video. The player
    API's `onError 150` confirmed each one, and they are in `TURNED_DOWN`.
    The searches that followed replaced _Loveless_ and _Music for 18
    Musicians_. _Currents_, _Rise and Fall of a Midwest Princess_ and
    _Screamadelica_ have no video now.
  - 147 albums took a new `youtubeId`, and 184 videos are now whole albums
    or sessions. 45 of the next 122 days play a whole album, up from 12.
    The Heardle and Taste Test picks are reshuffled from 2026-12-13.
- **13 near misses were watched and applied (2026-12-12).** That makes
  197 whole-album videos. The Heardle and Taste Test picks reshuffle again
  from 12-14.
  - Of 255 near misses, 145 belong to albums that already play whole. Most
    of the rest say in their titles what they are: a reaction, a review, a
    live show.
  - 13 uploads were titled only "Artist – Album", had the right length,
    and had tracklists that read right where they had one. The owner
    watched each, and all 13 are in `REVIEWED_PICKS` in
    `scripts/fetch-youtube-ids.mjs`:
    - Alvvays, _Blue Rev_ `HhAR8w1MbI0`
    - Clazziquai, _Instant Pig_ `lQahGt7xilY`
    - Dijon, _Baby_ `w47H_7EHoSI`
    - Jay-Z, _The Blueprint_ `W4av5-lYzww`
    - Kendrick Lamar, _Mr. Morale_ `nhWwLKKhp24`
    - Massive Attack, _Blue Lines_ `g9ZM8epuA1c`
    - Miles Davis, _Bitches Brew_ `SFlXRcVnEHE`
    - Miles Davis, _Kind of Blue_ `M9tpfzTBeq0`
    - NewJeans, _Get Up_ `I5A5PXeYUEc`
    - Oneohtrix Point Never, _R Plus Seven_ `jWXs80yTUik`
    - Steve Roach, _Structures from Silence_ `jzaYQzbCCy8`
    - The Microphones, _The Glow Pt. 2_ `9Sgq8l1m9W0`
    - Macintosh Plus, _Floral Shoppe_ `qkrnOpd-ykY`
- **_Floral Shoppe_'s facts are right. Its uploads are of other
  editions.**
  - In MusicBrainz, the original 2011 release has 11 songs in 47.7
    minutes, and two of them are untitled (later named 月 and 海底).
  - The 2012 cassette and the 2017 vinyl also have 11 songs, but run 42–43
    minutes. They have ピコ and 外ギン Aviation in place of the two untitled
    songs.
  - Every upload found is one of the later editions. The owner approved
    `qkrnOpd-ykY`, the 2012 cassette edition at 43:04. It also has 11
    songs, so the rings still match.

**Still offline:** littlealbumclub.net and the Railway project. The final
database copy is local, dated 10-31; its GitHub artifact expires on
2027-01-29. The backup job's schedule is off. Coming back to a real server
starts at `docs/restart.md`.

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

**What still needs a person rather than code:**

1. **One phone check** (open item 2). On an iPhone and an Android phone:
   - **Blind Taste Test.**
   - **A song day:** press Play; tap near the gold band — on a phone any tap
     on the grooves should play the song, not spin the record; tap the arm
     without moving it and the song should carry on where it was; drag the
     arm with a finger and watch the platter keep turning. Also a whole-album
     day and a single.
   - **A pattern day** (a picture disc, a zoetrope, a spiral): tap the record
     and watch it spin.
   - **Dead Air** (`/dead-air`): start the game in the frame; Full screen and
     Esc on Android (iOS Safari should offer Play in New Tab instead); in
     Safari, check a save made in the frame shows on a direct visit.
2. **The catalog's remainder** (open item 1):
   - Six entries need the owner's ruling. Ask them; don't decide. A rename
     or removal has to come before the entry airs: Ravi Shankar (aired
     2026-11-25), Lofi Girl 2027-05-12, jinsang 2027-06-14, Boiler Room:
     Berlin 2027-07-23, Four Tet 2027-10-03, Liniker 2027-12-14.
   - The _Wolf's Rain_ album facts describe OST 2 instead of the entry's
     OST 1.

**The one open action that needs a human rather than code: nobody has put
the link anywhere** (open item 4). Re-measured 2026-10-20, the site's
activity is exactly what it was on 2026-08-22.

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
docs.

1. **Catalog identity — audited and ruled on (2026-09-27), a remainder to
   confirm.** `npm run audit-catalog` (method and its pitfalls in
   `docs/album-data.md`). The rulings are standing decisions below; the
   metadata ones are: _Weightless_ is a single (fine under the mixes ruling)
   and _Madvillainy_ stays 2004, the official release, though MusicBrainz
   dates the 2002 leak. A year fix does not break recorded days; a rename or
   removal does. Still open, none urgent:
   - **The 33 "real but unconfirmed" were worked through on 2026-10-22.**
     25 are confirmed, each with its source in the audit's `DECIDED` map,
     alongside the four sessions confirmed on 10-07. Eight could not be
     confirmed. The owner ruled on one: _Cercle: Nina Kraviz at Château de
     Fontainebleau_ is renamed _Cercle: Nina Kraviz at Tour Eiffel_ (2018),
     her documented Cercle set, and it has that set's cover back. It is
     confirmed now and airs 10-26. On 10-30 they ruled on a second:
     _KEXP Live Sessions: Khruangbin_ is the 2025-11-19 session, re-dated from
     2019, and carries KEXP's own full performance (`0PsOJ_fRckg`). What
     happens to the other six is **the owner's call**. Each could be renamed or
     removed, and since none of them has aired, neither would break a recorded
     day:
     - _Essential Mix: Four Tet_ (2022): he has Essential Mixes from 2010,
       2015 (with Jamie xx), 2018 and 2026, but none from 2022.
     - _Boiler Room: Berlin_: a city's night, with no performer to tie it to.
     - _jinsang — everything perfect is already here_: that title is claire
       rousay's 2022 album. Jinsang's 2018 album is _in flight_.
     - _Ravi Shankar — Midnight Ragas_, _Liniker — Mãe_ and _Lofi Girl —
       Jazz Vibes_: no release by that name under that artist, in MusicBrainz
       or Apple's catalog.
   - **Covers: 21 of the 37 wore someone else's record** (list and method in
     `docs/album-data.md` → "Catalog identity").
     - 11 now carry their own cover.
     - 10 lost their cover and went into `NO_COVER`: six sessions and
       broadcasts, and the four releases that could not be found. Nina
       Kraviz's came back with the rename, which leaves 9.
     - _Cercle: Solomun at Théâtre Antique_ is now dated 2018, from Cercle's
       dated announcement.
     - **Every cover was then checked (also 10-22).** 22 more belonged to
       someone else's record, and four were dead links:
       - 13 were replaced, among them _MAYHEM_ (it had _Chromatica_), _SIMBI_,
         _GOLLIWOG_ (it had Yo-Yo Ma) and _Debí Tirar Más Fotos_ (it had a
         piano covers album).
       - 13 mood mixes lost art that named somebody else's record.
       - `NO_COVER` now has 23 entries.
       - `fetch-covers` no longer takes Apple's first search result on
         trust.
       - The new `npm run audit-covers` fails on a dead cover. Method and
         rules are in `docs/album-data.md` → "Catalog identity".
     - **Found and not fixed:** `lib/album-facts.json` matched _Wolf's Rain
       O.S.T._ (2003) to **O.S.T. 2** (2004, 23 tracks), so its track count
       and runtime describe the wrong record. Its cover is now OST 1's.

   Adding albums is unblocked. Add each for a reason; a new 2026 release
   should get a set air date or the yearly shuffle may not reach it while it
   is new. Later ideas from the catalog reviewer: per-game eligibility instead
   of one `recognizable` flag; distinct artists in Artist Scramble; measure
   "the next 30 days are ready" rather than every field for every entry.

2. **A phone check only a person can do.** The dates to use are in "Where to
   pick up" above.
   - **Tap through the Blind Taste Test on an iPhone and an Android phone.**
     "Playing" and the one-minute "heard" timer now start only when YouTube
     reports PLAYING, and the button stays tappable until then, so a blocked
     first play can be retried with a real tap. Verified on desktop with a
     simulated block; automation cannot produce a real phone tap.
     `docs/components.md` → "Blind Taste Test players are lazy".
   - **The turntable on a real phone.** Verified in a 375px emulation
     (centred, no sideways scroll, plays, needle drops) and with a mouse;
     a finger dragging the arm has not been tried on a device.
   - **Dead Air on a phone and in Safari (2026-10-18).** Full screen with a
     real tap (the pane cannot grant it), iOS Safari's Play in New Tab, a
     save shared between the frame and a direct visit in Safari, and a 360px
     phone, whose 314px frame is under the 323px the game was tested at.
   - **An arm held past the run-out** should stay held until playback
     starts. Not browser-checked — it needs a whole-album day and a
     seven-second hold.

3. **Album audio: the full-album refetch (started 2026-10-20) was applied
   on 2026-12-11** — see the handoff at the top. What follows is how it
   ran, kept for the next time videos die and the routine runs again.
   Most stored videos are one song, not the whole album (details in
   `docs/album-data.md`), so most days have no video and wear a pattern
   instead of the turntable. `scripts/fetch-youtube-ids.mjs` is rewritten:
   it searches the whole catalog for full albums and keeps one only if its
   title and length check out (`lib/youtube-match.js`, tested). It never
   edits the catalog — every search, pick and rejection is logged in
   `scripts/youtube-refetch.json`, how it works is in `docs/album-data.md`.
   The key is in `.env` and works (this item once said it was blocked on
   one). The free tier's 100 searches a day make it about four days of runs;
   `npm run fetch-youtube-ids -- --plan` shows what is left. **Run
   `npm run fetch-youtube-ids` once a day** and commit the log. When nothing
   is left:
   - read `--near-misses`, and approve any in `REVIEWED_PICKS` only after
     watching it;
   - write the candidate with `--candidate <file>` and audit it with
     `npm run audit-youtube-ids -- --albums <file>`;
   - copy it over `lib/albums.json`, re-record with
     `npm run audit-youtube-ids -- --record` and read every placement it
     prints;
   - run `npm run pin-schedule` and commit `lib/schedule.json` with it: an
     album gaining an id changes the catalog fingerprint and reshuffles
     future Heardle and Taste Test picks.

4. **There is no audience yet, and that governs what is worth building.**
   `GET /api/stats` reported **one rating, one puzzle play and zero vibes** on
   2026-08-22, and exactly the same on 2026-10-20, two months and ~30
   feature commits later (judge pageviews by GoatCounter). Every community
   gate holds back below two participants, correctly, so the cue vote's room
   split, the Archive's Room column and "what the club is hearing" all render
   nothing. **The bar for the next community feature is not "is it good" but
   "who is in the room".** Solo-working features still pay off. **What would
   move it is not code:** submitting the sitemap and putting the link in
   front of anyone needs a human with the accounts.

5. **Shared layout — measure before building (raised 2026-09-09).** Every tab
   route renders the whole `ForumPage`, so a tab change remounts the banner,
   nav and every piece of shell state, and a `loading.js` would flash the whole
   page. Moving the shell into a shared App Router layout is the right
   long-term shape and a large refactor. What is **not** yet known is what a
   cold tab click costs a real visitor. Measure that on a real device first;
   build only if it is felt.

6. **Deferred by decision — community gates count rows, not people.** Neither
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
- **Soundtrack Corner's cue vote sits above the pitch cards**, with a "just
  read the pitches" skip link. `eval-site` fails if the order is reversed.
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
