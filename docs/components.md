# Components & Features

ForumPage.js is a single client component (~5800 lines) containing most of the UI. Shared components are defined at the top of the file, game components in the middle, and the main render at the bottom.

## Routing — one component, seven URLs

Every tab is a real route. `app/sections.js` is the single list of them (key,
path, icon, label) and the nav, the route folders and `app/sitemap.js` all read
it, so adding a tab is one entry there plus a two-line `app/<key>/page.js`.

- `/` → home, `/soundtrack`, `/cozy`, `/dead-air`, `/archive`, `/stats`, `/faq`
- Each `page.js` exports `dynamic = "force-dynamic"`, a `generateMetadata` that
  calls `sectionMetadata(key)`, and a body that renders
  `<SectionPage section={key} />` — both from `app/section-page.js`, where the
  per-tab title and description copy lives.
- Each tab folder also carries a two-line `opengraph-image.js` re-exporting the
  root one. **Image metadata files are not inherited by nested segments** —
  measured: `/archive` shipped a text-only card until that file existed. The
  `dynamic` export has to be declared in each of those files rather than
  re-exported; Next parses route config statically and rejects a re-export.
- An address that is not a tab gets `app/not-found.js`, which links home. The
  static build writes it as `out/404.html`, the file GitHub Pages serves for a
  missing page. Next sends it with every route, so keep it small.
- `SectionPage` also hands `ForumPage` the day's picks — `picks`, `yesterdayAlbum`, `tomorrowAlbum` and, on `/archive` only, `archiveAlbums` — from `getPageData()` in `lib/daily-picks.js`. `ForumPage` puts them in a context and every game reads its album through `useDailyPicks()`. **Never recompute a pick in a component**: that is what let a mid-day deploy change today's contest for anyone who loaded the new bundle. See the pinned schedule in `docs/album-data.md`.
- `ForumPage` takes `section` as a prop. It was `useState("home")` until
  2026-09-08, which is what put the whole site at one address: no tab could be
  linked to or bookmarked, a reload always landed on Home, the back button left
  the site, and a crawler only ever saw the home page.
- The nav items and both `MiniTeaser` rows are `next/link` anchors, so they can
  be opened in a new tab, copied, and followed. The teaser was a `div` with
  `role="button"` and a hand-rolled Enter/Space handler; the link makes all of
  that native.
- **The nav links set `prefetch={false}`, deliberately and explicitly.** An
  earlier note here claimed tab switching cost no network because the links
  prefetched. That was wrong twice over, and the browser's network log says so:
  every page load fired five prefetch requests (one per other tab), each
  returning ~235 bytes against a 54KB document — these routes are
  `force-dynamic` with no loading boundary, so a prefetch has nothing useful to
  fill — and the click then issued its own RSC request anyway. The original
  measurement used `performance.getEntriesByType("resource")`, which does not
  record those requests; CDP does. Turning prefetch off drops one request per
  other tab on every visit and costs the click nothing. Set it explicitly: omitting the prop leaves
  `Link` on its prefetching default. A server render of any tab is ~1.5–5ms, so
  a click is roughly one round trip.
- A `loading.js` would give a click visible feedback, and is **not** the right
  move while every route renders the whole shell — the fallback would replace
  the banner and nav too, flashing the entire page. It becomes reasonable only
  if the shell moves into a shared layout.
- Section titles are real headings. `.panel-header`'s title span is an
  `<h2 className="panel-title">`, `.playlist-question` / `.versus-header` /
  `.taste-header` are `<h2>`, and each FAQ question is an `<h3>`. Before that the
  whole site had two headings, and `/faq`, `/archive` and `/stats` had exactly
  one — the site banner. **Do not add a shared `h2.playlist-question { margin: 0 }`
  reset**: those three carry a deliberate negative margin, and an element+class
  selector outranks it and tears the title bar off the card edge. Only
  `.faq-question`, whose rule sets no margin, needed the default cleared.
  `.yesterday-recap`'s header stays a `role="button"` disclosure and is
  deliberately not a heading — a heading inside a button is flattened into its
  name.

### Rate & Reveal: a room of one

When nobody else has rated (`results.total <= 1`) the result is the visitor's
number, large, and one line — not four stats and a histogram. Given the site's
audience that is the reveal nearly everyone gets, and the full view restated one
number four ways: Average (theirs), Total 1, **Rated Higher Than 0%**, and ten
bars growing in one after another with nine at zero. Same rule Vibe Check
already follows. The full view returns on its own once a second rating exists.

**Every activity follows it now (2026-12-23):** the Playlist Poll, Taste Test
and Soundtrack Corner bars, the "players solved it today" line, the Solve
Distribution chart and the recap's Community figures all wait for a second
voter. `eval-site` checks it. Where a line would promise a crowd that the
static copy can never have, it reads `STATIC_COPY` (`lib/static-copy.js`) and
says something true there instead; the server build keeps its wording.

### The record on the deck

The hero's vinyl reflects playback. `AlbumPlayback` reports `onDeckChange`
("playing" / "paused" / "off") and `ForumPage` drives three classes on the
disc: `on-deck` (out of the sleeve), `turning` (spinning), and the load-time
`vinyl-intro`.

- **33⅓ rpm is real:** `vinylPlay` is 1.8s a revolution.
- **The disc carries a label** — today's cover, on its dark centre. The grooves
  are concentric, so a bare disc looks the same at every angle; the label is
  what makes rotation visible.
- **Speed is ramped, not switched.** Play winds up over 0.5s; Pause and Stop
  spin down over 0.9s by driving the CSS animation's `playbackRate`, so the
  platter neither snaps back to 0° nor freezes mid-turn. `turning` therefore
  lags the reported state by the length of the spin-down.
- **Stop puts it away with the Web Animations API,** from the live transform
  back to none. Removing the animation and `on-deck` in one commit did not
  transition in Chrome — it snapped 40px, measured — which is also why the
  load-time spin became a removable class: while the base rule owned an
  animation, putting the record away replayed it.
- **The disc shows today's tracklist (2026-09-29).** One faint ring between
  each pair of songs, as a real LP's unmodulated land shows them, from the
  track count in `lib/album-facts.json` — looked up in `app/section-page.js`
  and passed as `albumTracks`, so the 85KB facts file never reaches the
  browser. `lib/vinyl-bands.js` builds one radial-gradient layer on
  `.vinyl-bands` using 12" LP proportions (label 34% of the radius, music
  42–95%, track 1 outermost). **Only the count is known, not each song's
  length, so rings are evenly spaced.** No rings at all — never a guess — for
  a missing count, a single track, or more than 20 songs, where rings under a
  pixel apart shimmer into moiré (measured). It replaced three decorative rings
  every album used to carry, which on a real record read as four songs. Two
  measured traps: gradient stops must ascend or the browser clamps every ring
  onto the first (tested now), and at 16% white the rings read as drawn lines
  — `--vinyl-band` is 9%.
- **An anniversary pressing (2026-09-30).** In an album's round-number
  year — the same year-based `isAlbumBirthday` rule as the "turns N this year"
  badge, ~20% of the catalog in 2026 — the disc is coloured vinyl in the
  album's accent colour (`.vinyl-disc.anniversary`, `--vinyl-press` set
  inline), deepened toward black with `color-mix` so the song rings still read.
  Checked across the anniversary colours from the brightest (Drive) to the
  darkest, which stays effectively black — true to that album.
- **The whole sweep only when the video is the whole album (2026-10-07).**
  An arm crossing every song ring, the run-out and "heard all the way
  through" claim the whole record, and most stored videos are one song
  (`docs/album-data.md`). Before this the arm crossed every song ring during
  one track and one song counted as "heard all the way through".
  `section-page.js` now passes `playsWholeAlbum`, looked up
  in `lib/full-album-videos.json` — the audit's `FULL_ALBUM` verdicts, and
  `FULL_SESSION` for a Tiny Desk, Boiler Room or KEXP set played whole, written
  by `npm run audit-youtube-ids -- --record` and keyed on artist, album and
  id, so a changed id loses the sweep rather than inheriting a verdict.
  `eval-site` fails when the list goes stale.
- **Every day with a video gets the deck (2026-10-09)** — the owner's rule:
  if a song or the album plays, the arm plays it. A video that is neither
  the whole album nor a song the audit placed (below) — an unplaced song, a
  film, a clip — is played as a **single**: one unbroken groove, so the
  record carries no song rings that day (`vinylBands` is null) and the arm
  crosses the whole of it, with needle drops anywhere on the grooves. No
  run-out and no award, as on a song day. The rings go rather than the arm
  because nobody knows which band the video is, and an arm crossing the
  album's rings during one track says the whole album is playing — the
  2026-10-07 bug. `eval-site` fails if a single's record draws rings. Days
  without a video keep the plain sleeve: the owner was offered a deck with
  nothing to play and did not choose it. The old in-between — the record
  40px out of its sleeve with no deck (`.has-player`) — is gone.
- **Song days get the turntable too (2026-10-08).** The owner found a deck on
  only the whole-album days "no fun" and chose: one-song days get it, with
  the needle on that song's own groove. `section-page.js` passes `albumSong`
  — `{ track, of, title }` from `lib/song-videos.json`, which the same audit
  `--record` writes only for a song it can place for certain
  (`docs/album-data.md`), and only while `of` is the count the rings are
  drawn from. `AlbumPlayback` keeps working in fractions of its video;
  `ForumPage` maps them onto the band: track k of n is album progress
  (k−1)/n to k/n, so p of the way through the song is (k−1+p)/n
  (`songToAlbum` / `albumToSong` in `lib/tonearm.js`, tested against the lit
  band's radii). On a song day:
  - **The song's band is lit** (`.vinyl-song`, `--vinyl-song`, a layer of
    the disc from `songBandGradient` in `lib/vinyl-bands.js`) and named —
    "track 1 of 12, Teen Age Riot" — in the record's hint and above the
    transport, whose Play and seek bar are labelled with the song, not the
    album.
  - **A click aims at the song, not at the band (2026-10-16).** The band is
    under 5px wide on most song days (3.5px for a twelve-song album on a
    phone's record, measured with the code's own geometry), so a click
    aimed at it mostly missed and spun the record. The target is now the
    band widened to 24px for a mouse and 44px for a finger (`AIM_PX`,
    pointer type from the native event), centred on it and kept on the
    grooves, with the whole song spread across it — outer edge the start,
    inner edge the end (`songTarget` in `lib/tonearm.js`, tested). On a
    phone's 130px record that is all of the grooves. A click off the
    target spins the record, as the label does. A dragged arm moves freely
    and is let down in the band (`songLetGo`, tested). Picked up from the
    rest it goes where a click would. Picked up off the record it moves the
    song by as far as the hand moved it across the target, clamped at the
    song's ends — so a tap that does not move it puts it back where it was.
    From 10-16 to 10-18 it was let down as a click, and since the arm shows
    the song on its thin band, which sits in the middle of the wide target,
    a tap on the arm at 10% of a song jumped it as far as 81% (adversarial
    review, 2026-10-18).
  - **The end of the song is not the end of the record:** no run-out and no
    "heard all the way through" — the needle lifts at the band's inner edge
    and the platter winds down; seven seconds later the record goes back in
    its sleeve and the arm home. A single ends the same way. (Until
    2026-10-13 the record turned on through those seconds in silence, the
    needle parked on the next song's edge.) The run-out is decided in
    `lib/tonearm.js` and tested per kind of day: `recordTurns` (whether the
    platter turns) and `armClasses` (the arm's state classes). `eval-site`
    fails if `ForumPage` tests `"runout"` itself rather than calling them,
    if the award stops being whole-album only, or if `ForumPage` stops
    taking the kind of day — album, song, single, none — from `recordPlays`.
    Each of those checks once read source lines and missed something: only
    the lines that _use_ the kind missed `single = false` (adversarial
    review, 2026-10-13), and a grep for the run-out gate passed with it
    taken off the arm, because two other lines still held it (2026-10-18).
- **A turntable beside the sleeve (2026-10-01).** On turntable days the hero
  shows a silver deck — plinth, a platter with a strobe-dotted rim and a felt
  slipmat in the club's navy and gold, and a tonearm. Play slides the record
  all the way out of the sleeve onto the platter (150px; 100px on phones, so
  the deck fits 375px with the record's edge tucked under the sleeve). The
  owner found the earlier 70px half-out record cramped; the platter is what
  makes the extra space read as a deck waiting for a record rather than a gap.
  `lib/tonearm.js` owns all the geometry in units of the record's radius —
  pivot, arm, headshell, plinth edges, platter — and hands it to the CSS as
  custom properties (`DECK_VARS`, inline on `.album-cover-wrap`), so nothing
  is written down twice. Tested: the plinth holds the platter, parked arm and
  counterweight; the stylus never reaches the sleeve.
- **The tonearm is the progress bar.** Play swings it onto the first song and
  it creeps toward the label as the album plays — a real stylus moves inward
  at a steady rate, so radius is linear in time played. Pause lifts it where
  it is (a bigger shadow, `.lifted`); Stop sends it home. `AlbumPlayback`
  reports `onProgress` (0–1) on every tick, seek, Stop and end; `ForumPage`
  writes it straight to `--arm-angle` on the arm rather than into state,
  because re-rendering every game on the page twice a second to move one arm
  would be the expensive way round.
- **The record is the controls.** `AlbumPlayback` exposes `drop` / `lift` /
  `stop` through `controlRef` (`useImperativeHandle`):
  - **Click the grooves to drop the needle.** The click's distance from the
    spindle is how far through the album it is (`progressAtRadius`). The
    label (inside `LABEL_EDGE`) still runs the spin easter egg, as does any
    click while the record is in its sleeve. Clicking the grooves of a paused
    record plays from there.
  - **Drag the arm.** `.tonearm-grip`, a fingertip-sized target round the
    headshell, is the only part of the arm that takes the pointer
    (`touch-action: none`, or a phone scrolls instead). Picking it up pauses
    the music but not the platter, which keeps turning in the hand and until
    the needle is back down and playing (`armSpin`, 2026-10-16; 4s at most
    if the player never starts); it follows the pointer between its rest and
    the last song; letting go on the record plays from there, letting go
    back on the rest stops. A drag the browser cancels — a phone's system
    gesture, a call — is not a let-go: the arm goes back where it was picked
    up, paused there. Until 2026-10-16 it counted as one, and an arm caught
    off the record pressed Stop, forgetting the needle and the listening. Picked up
    from the rest with the record in its sleeve, it can go straight onto the
    platter to start from that point — `armHeld` keeps it there for the
    moment before YouTube reports PLAYING. So does an arm let go on the
    record whenever the deck has gone off in the meantime — picked up in
    the run-out and held past its seven seconds, it used to swing toward
    its rest and back. Pointer-only by design: the seek bar is the
    keyboard's way to do the same.
  - Reaching for the grip is not hovering the sleeve: a `:has()` rule stops
    the sleeve sliding and the record spinning in it when a hand goes to the
    arm.
- **The end of the album: the run-out (`deck === "runout"`).** The needle
  rides the run-out groove (`RUNOUT_RADIUS`, between the last song and the
  label) for 7s with the record still turning, then the arm goes home and the
  record is put away. If the album was actually heard — at least 90% of its
  length played, measured as how far the player's clock moved between ticks
  (`heardBetween`), so a seek to the end earns nothing and a background tab
  whose timers the browser slows still counts in full — side A's run-out etching appears under the
  artist ("heard all the way through · N albums so far") and the album joins
  `aotd_full_plays`, which "Your Stats" counts. Private to the browser, like
  every other personal stat.
- **The needle is remembered for the day (`aotd_needle`, `lib/needle.js`).**
  Pause, a tab change, closing the page or a phone hiding it saves where the
  needle was, with the seconds heard and the album's length. A reload the
  same day puts the record back on the platter, paused, with the arm at that
  spot, and Play resumes there (via `seekTo`, which starts a cued video by
  itself). Stop and the end forget it. One key, overwritten, so old days never
  pile up. **Measured trap:** the deck effect only slid the record out on
  "playing", so a record that loaded straight into "paused" left the arm
  hovering over an empty platter — "paused" now slides it out too.
- **A pattern on days with nothing to play (2026-10-09).** The owner found
  the plain record on the 266 no-video days a year dull, was shown three
  patterns and chose all of them, taking turns, with the colours changing
  too. `lib/record-art.js` picks one by date — consecutive days never repeat
  a pattern, and with 3 patterns and 7 inks cycling independently a pattern
  comes back in another colour:
  - **Zoetrope** — 24 balls in a ring, each a frame of a bounce. Every spin
    the record already had (greeting, hover, click, flip) runs in 24 steps
    on these days (`.art-zoetrope`, `steps(24)`), so each step carries every
    frame into the next one's place and the balls bounce where they are, as
    a zoetrope picture disc does under a strobe. Measured: every angle a
    clicked record passed through was a multiple of 15°.
  - **Spiral** — an Archimedean spiral, turning smoothly.
  - **Picture disc** — today's cover across the whole record, grooves over
    it, label bare. It gives way to the zoetrope when the cover failed to
    load, or on an anniversary, whose coloured vinyl it would hide.
    The inks are `--vinyl-ink-1` … `7` in `:root`, chosen to read on black;
    `test/record-art.test.mjs` fails if the module could pick an ink with no
    token (it would print black on black) or the step count stops matching
    the frames. The song rings still draw over the pattern. **The record
    rests half out of its sleeve on these days** (`.has-art`, 70px, 50px on
    phones): at the usual 10px overhang only 5 of the 24 balls showed. Never
    on a turntable day. Reduced motion stills it, like every other spin.
- **Room is reserved only on turntable days.** Slid out, the disc covered 35px
  of the title. `.album-display.has-deck` adds a right margin from first
  paint, set server-side from whether the album has a video, so nothing but
  the record and the arm moves, and days without audio keep the plain sleeve
  and their tighter layout. The margin runs to the plinth's right edge, and the
  gap to the details is 40px. On phones the same margin centres the whole
  turntable rather than the sleeve. Below ~800px wide the details wrap under
  the turntable on playable days, as they do on phones.
- A record clicked while on the deck spins where it is (`--spin-shift`)
  rather than jumping back toward the sleeve from under the arm.
- **Four-part selectors on purpose:** the `(hover: none)` rule that stops the
  hover spin on touch screens would otherwise stop a playing record on every
  phone. The click easter egg keeps its `!important` and still wins.
- **Reduced motion:** the site's global rule switches CSS animations off, so the
  disc just sits out of the sleeve while playing — a still "now playing" cue.
  The put-away is a script animation, which that rule cannot reach, so it checks
  the preference itself. The tonearm moves by CSS transition, which the same
  rule zeroes, so it jumps between positions instead of swinging.
- Vintage squares every corner except the disc's, the label's, the song
  rings', the tonearm bearing's and the platter's (the plinth squares off,
  which suits the decade).

### Every YouTube player handles a dead video

A stored id can stop playing at any time — deleted, made private, or blocked
from embedding — so all three players carry an `onError`:

- **Hero (`AlbumPlayback`):** falls back to a YouTube search link.
- **Heardle:** takes the existing Cover Art fallback, with a note that says why.
- **Blind Taste Test:** says plainly that today's test is off. It deliberately
  does **not** swap in a substitute pair: the room's votes are keyed to the day
  (`taste-<date>`), and a visitor on a different pair would pour a different
  contest into the same tally.

Before 2026-09-24 only the hero had one. With 13 dead ids in the catalog, the
Taste Test drew a dead clip on 59 of 365 days of 2026 — stuck on "Loading
audio..." with voting locked, because voting needs both clips heard — and
Heardle landed on a silent clip on 6 of 73 Heardle days. Both error paths were
verified by pointing today's ids at a dead video in a scratch edit: Heardle
handed over to Cover Art, and the Taste Test showed its note with no stuck
buttons and no React errors from the removed player nodes.

### The hidden players must not give the answer away

YouTube titles its iframe with the video's name and leaves it in the tab
order, so a screen reader announced Heardle's answer and both Taste Test
clips. The mount points sit inside an `inert` element, which hides them from
both and does not stop the sound. `playsinline: 1` matters for the same
reason: iOS otherwise opens the video full screen. `eval-site` checks both.

### Blind Taste Test players are lazy

The two YouTube players are created on the **first Play click**, not on mount.
Building them eagerly put two full cross-origin YouTube embeds on the home page
of every visitor — measured on a production build, before any interaction, on a
page that otherwise pulls 212KB — and on most days nobody plays either clip.
`armed` flips on first click and `pendingSideRef` remembers which button was
pressed, so the clip starts by itself from `onReady`. The Play buttons are
therefore enabled before a player exists; they only show "Loading audio..."
once `armed` is true. Verified: 0 iframes on load, 2 after one click, and the
clicked clip auto-plays.

**"Playing" means YouTube says so (2026-09-28).** That auto-play happens from
`onReady`, outside the tap — and phones block sound no tap started. The button
used to say "Playing…", disable itself and start the one-minute "heard" timer
the instant `playVideo()` was called, so a blocked clip showed "Playing" over
silence, could not be tapped again, and was credited as heard. Now
`onClipState` starts the minute and shows "Playing" only on the player's
`PLAYING` state; a pause or stop from anywhere clears it. Until then the button
reads "Starting... tap if silent" and stays enabled: a second tap calls
`playVideo()` inside a real gesture. The players carry `playsinline: 1` so iOS
plays inline. Verified on desktop, including a simulated block (nothing
credited after 73s, second tap plays); **not yet verified on a real phone.**
Heardle works the same way since 2026-12-23, and also pauses a player that
starts when no clip was asked for.

### `useDraft(key, value, setValue, active)`

Day-scoped localStorage draft of an answer that has not been submitted yet.
Restores once on mount, writes on every change, and removes itself the moment
the real record is written or the game ends. Keys are `aotd_draft_<game>_<date>`
and `aotd_draft_vibes_<date>`.

It exists because of the routing change: a half-typed guess and two chosen
vibes were `useState` only, so following the nav — or one of the teaser rows
sitting directly under Vibe Check — threw them away. Submitted work always
survived; this closes the gap for unsubmitted work.

Vibe Check does not use the hook. It already owns a restore effect for the
submitted record, and a second restore racing it would overwrite real votes with
a stale draft, so it reads and writes the draft inline — after the submitted
record has had its say, and validated the same way (1–3 entries, real labels
only; a draft is still untrusted input).

**ForumPage remounts on every tab change now.** Anything in it that is not
persisted resets — the clicked-through tagline, an in-flight vinyl spin. Things
that are day-guarded in localStorage (`updateStreak`, `incrementVisitCount`) are
idempotent and were already safe. The one thing that had to change is
`pageTitleRef`: it holds a borrowed page title while the "now spinning" or
tab-away title is showing, and it never used to be cleared, so the unmount
cleanup would paint the previous tab's title over the one the new route had just
set. `restoreTitle()` clears it on every restore.

### `useResultFocus()`

In `app/use-result-focus.js`. A vote, or a puzzle's last guess, replaces the control that was pressed with the result, and a focused control that leaves the page drops keyboard focus to the top of it. The hook returns `[resultRef, focusResult]`: put the ref and `tabIndex={-1}` on the line that says what happened, and call `focusResult()` when the press succeeds. All six votes and all five puzzles use it. **A new activity that swaps its controls for a result needs it too.** It waits for the result to render, never scrolls, and leaves focus alone if the visitor has moved it.

## Shared Components

Three small shared components eliminate duplication across the core game/activity flows.

**`ShareResultButton` was removed on 2026-08-25 and is not coming back.** It sat in eight places — Share Rating, Share Vibes, five Wordle-style game result grids and Daily Wrap-up's "Share My Day" — copying what the visitor had done to their clipboard. Sharing what someone voted or scored is against the site's rules now; see the non-negotiable in `CLAUDE.md`. If you are looking at an activity that ends without a share button, that is the design.

### `GuessHistory({ guesses, checkFn })`

Renders guess attempt list with correct/wrong styling. `checkFn` defaults to exact title match, but LyricGame passes its own, `fillsBlanks` from `lib/lyric-puzzle.js`.

### `ActivityStatusNote({ children, tone })`

Small inline status callout for authored loading/error/fallback states. Used for game detours and stats empty/error copy so those states feel like part of the site instead of generic placeholders.

### `AlbumAutocomplete({ guesses, currentGuess, onGuessChange, onSubmit, shaking, inputRef, nudge })`

Filterable album dropdown with keyboard navigation. Suggestions come from `searchAlbums` (`lib/guess-match.js`), which ignores accents and punctuation and leaves out titles already guessed. `nudge` is the line shown when a guess was turned away (`docs/games.md` → "What a guess costs"). Used by GuessGame, CoverChallenge and HeardleGame; ScrambleGame renders its own list from the same search. LyricGame uses free-text input instead. Dropdown escapes `.panel` container (panel has no `overflow: hidden`).

## Rate & Reveal UX (`RateReveal`)

After submitting a rating, two contextual badges appear:

### Hot Take Badge

`getHotTake()` compares the user's rating to the community average and returns one of four badges:

- **Hot take** (>=4 difference): "Hot take! You said 9, crowd says 4.2" — fiery orange styling
- **Bigger fan** (you rated higher): "Bigger fan — you went 8 vs the crowd's 5.5"
- **Tough critic** (you rated lower): "Tough critic — you went 3 vs the crowd's 7.2"
- **Crowd pleaser** (within 1 point): "Crowd pleaser — you and the hive mind agree" — green styling

Hidden when `results.total <= 1` (no comparison possible with a single rating).

## Vibe Check UX (`VibeCheck`)

### Vibe Agreement %

After submitting vibes, shows a pill for each selected vibe with the community agreement percentage: "You and 73% felt Melancholy." Rendered between the top vibe narrative and the vibe grid. Only shown when `results.total > 0`.

## Playlist Poll (`PlaylistPoll`)

Binary "add or skip" vote with lock-in animation (500ms pulsing button), confetti on vote, and animated split bar showing yes/no percentages. Posts to `/api/playlist`. After voting, shows streak tracking ("5 adds in a row") and monthly add rate ("8/12 added"). State tracked via `aotd_playlist_{date}` in localStorage. Helper functions: `getPlaylistStreak()` scans backward up to 60 days, `getMonthlyAddRate()` counts current month.

## Cozy Vibes (`CozyVibesSection`, `CozyMini`)

Own nav tab, not a home-page panel — the home page already renders ~25 blocks and a game iframe is the heaviest thing that could go on it. These are the anti-activity (no score, no timer), so they don't compete with the daily loop; a `MiniTeaser` row on home links across, same pattern as Soundtrack Corner.

Games live in the `COZY_GAMES` array. **Adding one is a single entry.**

- `featured: true` → full playable frame. Currently just the self-hosted Night Desk Terrarium at `pixelfun.littlealbumclub.net`. The frame is 700×620 in the normal column (520px tall under 640px viewport), but at viewports ≥1280px the `.cozy-panel` breaks out of the 960px column so the frame widens to **up to 1200×770**. The width is a range, not a constant: it works out to `min(viewport − 94px, 1200px)`, so the band 1280–1293px yields 1186–1199px and only ≥1294px reaches the full 1200. Every value in that range clears the game's collapse threshold, which is `max-width: 1180px` — not 1200 — so the desktop layout holds throughout; verified at 1186px wide, where the game renders three columns with no internal scrolling.

**The height is a budget, and it is the thing most likely to regress.** The game's materials tray scrolls internally once its content outgrows the panel, which puts the last row of materials behind a fold nobody thinks to scroll — the same shape as the bug that made the game's own fullscreen button unreachable. Measured against the live game at 1200px wide, 730px left only **8px** of slack in that tray; 770px measures **48px**, roughly one extra material row. **Re-measure if the game gains materials**: load it at the frame size and compare the last `.tool-group`'s bottom against the `.tool-panel`'s inner edge — `scrollHeight` is useless here, it returns `max(content, box)` and reads as a perfect fit at any headroom. Width table in `cozyfun/docs/EMBEDDING.md`.

- otherwise → itch.io compact card via `embedId`, the number in itch's embed URL (Share → Embed on the game's page), **not** the URL slug. The card only loads the game on click and already opens itch in a new tab, so several cost little.

The shelf and its credit line don't render at all when no card games exist.

Things about the featured embed that should not be "tidied":

- `src` points at `/embed.html`, a ~4.8 KB poster. The site root pulls ~9 MB on load.
- `allow="autoplay; fullscreen"` is required for the ambience audio; without it it fails silently. It also permits fullscreen from inside the frame, which is what lets the game render its own button — but **the site's button below is the primary path**, not the game's. Either way, Esc or the back gesture lands the player back on this tab.
- **No `sandbox` attribute.** Without `allow-same-origin` it would cut the game off from browser storage and silently break saved scenes.
- The **site's own "Full screen" button** (`useFullscreenFrame` and `FullscreenControls`, shared with Dead Air) calls `requestFullscreen()` on the iframe element from the parent page. It exists because the game's own fullscreen button is only reachable in its wide desktop layout: measured at a 700×620 frame, that control sits **535px below the frame's fold**, inside the iframe's own scroll. Relying on it — as this panel briefly did — means most visitors have no fullscreen at all. Don't remove it in favour of the game's.
- **`fullscreenchange` sets the frame's size inline** (`100vw`/`100vh`). This is load-bearing, not belt-and-braces: `.cozy-frame iframe` pins an explicit height, and author styles outrank the UA's sizing for a fullscreen element, so without it the game letterboxes at 620px on a black screen. Inline styles also dodge a specificity race with the ≥1280px breakout rule.
- The "Play in New Tab" link renders under **two** conditions: where `document.fullscreenEnabled` is false (in practice: iOS Safari), **and** after a `requestFullscreen()` call is actually refused (`fullscreenRefused`). It is absent otherwise, because a second open surface is a second live simulation diverging from the same autosave (`cozyfun/docs/EMBEDDING.md` → "One window at a time"). **Both conditions are load-bearing — do not simplify this to the capability check alone.** `fullscreenEnabled` reports permission, not the outcome of a request; dropping the refusal arm restores the silent dead-end an adversarial review already caught once.

## Dead Air (`DeadAirSection`)

Own nav tab since 2026-10-18, the owner's call: a music horror escape room
with its own repo (`dead-air`) and deploy, at `dead-air-2dx.pages.dev` on
Cloudflare Pages since 2026-12-10 (`deadair.littlealbumclub.net` on Railway
before).
**The site only frames it — no game code lives here.** Brief:
`dead-air/docs/ALBUM-CLUB-TAB.md`.

- The frame loads the game itself, not a poster page as Cozy's sandbox needs:
  the whole game, Three.js included, is ~250 kB on the wire.
- Same frame rules as Cozy's featured game, and the same code:
  `allow="autoplay; fullscreen"`, no `sandbox`, `loading="lazy"`, and the
  site's own Full screen button with the new-tab link only where fullscreen is
  missing or refused (`useFullscreenFrame`, `useCanFullscreen`,
  `FullscreenControls`).
- **Dressed as a dead radio set** so a black frame on a cream page reads as
  intended: the game's own charcoal, violet rule and ink, as `--deadair-*`
  tokens in `:root` — the game's palette, so the same in every skin.
- **The copy gives nothing away** — no answers or puzzle hints anywhere public.
  The content note above the frame was checked against the game's audio and
  story text by the dead-air chat (2026-10-17).
- 700×620 in the normal column. From 1280px up the panel breaks out to
  Cozy's width by the same rule (`.deadair-panel` beside `.cozy-panel`), so
  the frame is up to 1200 wide, still 620 tall (owner's ask, 2026-10-29).
  On phones the panel and bezel padding shrink so the frame
  is the viewport less 46px — 329px on a 375px phone. With the desktop padding
  it was 301px, and the game's top bar overflowed it (measured; the game alone
  fits at 327px). In the browser pane's emulation the frame draws a 15px
  classic scrollbar that clips that bar again; a phone overlays its scrollbars.
- The game saves in its own origin's `localStorage` (`dead-air:full:v1`).
  Since the move to `pages.dev` the game is a different site from this one, so
  browsers that partition third-party storage (Chrome, Safari, Firefox) keep
  the frame's save apart from a direct visit's. Until 2026-12-10 the subdomain
  was the same site, and in Chrome the two shared one save.
- **Safari erases the frame's save when it closes** (WebKit keeps a framed
  site's storage in memory only). Seen on the live tab in the iOS 27.2
  simulator, 2026-12-30: a game started in the frame survived leaving the page
  and coming back, and was gone after quitting Safari; the same test on the
  game's own site kept it. So the save note sits above the frame, where it is
  read before starting, and links to the game's own site in every browser:
  desktop Safari has full screen, so it never shows Play in New Tab.

## Margin rails (`app/MarginRails.js`, 2026-10-19)

The empty margins either side of the 960px page, on a window 1380px wide
and 700px tall or more, carry 1990s and 2004 sidebar junk — the owner's
pick from a list of ideas, styled after the Web Design Museum's "Web
Banners in the 90s" and the era's deceptive ad formats, all as parody.

- **Left: a 160×600 poster in two beats,** like an animated GIF banner: a
  clickbait teaser alone for 2.4s ("Hot singles in your area"), then the
  deflating punchline, a fact about the day and a blinking button. Each is
  a notice for one of the club's own tabs, never the tab it hangs beside,
  and one jokes about the disclaimer ("Netscape did not pay for this ad").
  A fake close box sits in its corner.
- **Right:** seven bevelled 88×31 micro-banners (icon square, pixel-type
  line, bold word in a sunken box) — four from the day's facts, three of
  the 1990s parodies (Netscape Then!, Optimised for IE6, GeoCities RIP
  '09…) taking turns; the webring bar; a Windows 98 error box; and the
  disclaimer.
- **The copy writes itself (`lib/margin-rails.js`).** The owner asked not
  to have to keep changing it. Every poster, badge and error box is a frame
  filled from what `SectionPage` already knows about the day — today's
  record and how the turntable plays it, its year, length and track count,
  yesterday's album, tomorrow's genre and decade (no more than the tomorrow
  teaser shows), the catalog's size, the date. A frame whose fact is
  unknown that day steps aside for one that needs nothing. Nothing is
  fetched from elsewhere: a feed is one more thing that can fail or say
  something wrong.
- **Halloween week, 24–31 October, by the date alone:** the poster goes
  orange and black with a jack-o'-lantern carved into the record's label,
  every poster has a Halloween frame, Dead Air has every other day, a badge
  counts down the nights and the error box becomes Boo.exe. Every year.
- **A different costume every week (2026-10-23, the owner's ask).** The
  poster turns over on Mondays (UTC) through eight 2004 ad formats
  (`LOOKS`, `lookFor`): classic, winner (red and yellow, hazard tape, a
  starburst), slime (lime and purple Comic Sans), scan (an XP window with
  a scan bar), jackpot (gold on black, a ring of bulbs, a 777 chip),
  tabloid (newsprint in a coupon's dashed edge), y2k (cyan monospace on
  midnight) and dating (pink italic). Each but classic slaps a sticker on
  the record. Weekly rather than monthly because the copy already changes
  daily, and a month of one look wears out for a daily visitor. Halloween
  week replaces whichever is due.
  - **Each costume sets the poster's own tokens on the aside**
    (`.rail-look-<id>`), so the record and the "Nice try." follow. Like
    Halloween's, the costumes are the same in every skin; only classic
    takes Vintage's silver.
  - **Impact is condensed and nothing else is,** so the costumes write the
    copy in sentence case (y2k keeps capitals, at 20px), at the size whose
    widest fixed word fits the 134px poster.
  - **Measured at 1380px (2026-10-23)** with a 32-character head, a
    150-character fact and "CLAIM NOTHING":
    - every fixed word fits, and every button stays on one line;
    - the sticker stays inside the record's height, clear of both;
    - text contrast is 4.77:1 at the lowest in both skins, from computed
      colours (re-measured 2026-10-28). The first measurement, 5.04:1,
      was taken in the default skin only: in Vintage, every link's navy
      reached the body and fine print, which set no colour of their own,
      and four looks read 1.19–2.72:1 (Halloween's among them, live).
      The poster's lines now take `--rail-poster-ink` themselves.
  - `test/margin-rails.test.mjs` fails if:
    - the look changes on any day but a Monday;
    - a look never airs, or one airs in Halloween week;
    - a look lacks its CSS or a place in the shared `:is()` lists.
- **A 125×125 square a day (2026-10-27, the owner's ask).** The era's
  "button" format, between the webring and the error box, in one of seven
  parodies drawn in CSS (`PROMOS`, `promoFor`, `.rail-promo-<id>`):
  monkey (bop a sliding record → Cozy Vibes), winner (the millionth
  listener → Stats), balloon (a system-tray balloon over a taskbar →
  Home), search (a fake search box with the day's genre typed in →
  Archive), download (the big green button, "0 KB" → FAQ), click
  (flashing CLICK HERE!!! → Soundtrack Corner) and warning (a fake
  security alert in hazard tape → Dead Air).
  - **Our own wording, no logos, nothing copied.** The owner first asked
    for the real 1990s banners from three exhibitions with credit. The
    Web Design Museum says its screenshots belong to their owners, so a
    credit does not grant permission; the owner chose parodies plus a
    credit line instead. The disclaimer ends "Formats after the Web
    Design Museum, Luna Media and Vintage Computing", each a plain
    outbound link to its page (`CREDITS`): the site describing itself,
    not a share button.
  - **One a day by the UTC date,** from all but the one for the tab it
    hangs beside, a step further on each week. On the day it would match
    the poster's tab, the square half the list away stands in. Each
    square is one link; its fake field and button are drawn spans, not
    controls.
    - The first version stepped on to the next square instead, which
      put tomorrow's up a day early: one day in five repeated the day
      before (2026-10-28 audit). Half the list away never does.
    - The weekly step keeps it out of lockstep with the poster: beside
      Home both lists are six long, and the Cozy Vibes square met its
      poster every time it came round.
    - It is not perfectly even, because the poster isn't: two posters
      advertise the FAQ. Beside Stats the FAQ square airs 70 days in two
      years and its stand-in 173; every square gets more than half its
      share.
  - **Only where it fits.** Without it, the badge column at 1380px is
    587–615px: the error box grows with the album's title. The square
    adds 137px, so the tallest column is 752px, 768px with the gap above
    it. It shows on a window 780px tall or more, or once the badges tile
    two to a row (a 1412px window). On a 1380–1411px window under 780px
    tall it stays away rather than push the disclaimer off the screen.
    Where the badges stack and it shows, the anchor grows from 640px to
    760px. The first version used 760px and 740px, measured on a day
    with a short error message; 1380×760–779 cut the disclaimer off on
    a long one (2026-10-28 audit).
  - **The same in every skin,** like the costumes. Its ink is set on the
    spans, not the link: Vintage colours every link navy, which turned
    two squares' text navy on navy until it was measured.
  - **Measured at 1380px (2026-10-27, again 2026-10-28),** all seven, in
    both skins, with animations stopped: nothing leaves the square or overlaps, all 112
    genre values the search field can carry fit, and text contrast is
    5.17:1 at the lowest (white on the green download button).
  - Motion stops within 5s: the record slides three times (4.2s) and
    CLICK HERE flashes five times (4.5s, `step-end`).
- **Parody, on the owner's call (2026-10-18).** The badges name real
  products and the error box and close boxes copy the era's deceptive
  formats. The disclaimer under them owns up to all of it. The fakes are
  harmless: a fake button (`FakeButton`) goes nowhere, shows "Nice try."
  while pressed or focused, and tells a screen reader it is a parody. The
  badges are drawn in CSS, not copied from the museum's images.
- **`test/margin-rails.test.mjs` renders two years of days** from the real
  catalog through every tab and fails on a hole (`undefined`, `NaN`), copy
  too long for the poster, a badge, the square or the error box, a square
  longer than it was measured at, one that never airs beside a tab, gets
  less than half its share, repeats the day before or repeats the
  poster's tab, a frame that never
  fires, a poster for its own tab, tomorrow's title leaking, or a
  Halloween week without its costume and Dead Air billing. Widths were
  measured in the browser (2026-10-19): ten pixel-type and seven bold
  characters a badge; the teaser and punchline at 26px, whose widest fixed
  word ("HALLOWEEN.") fits; an album title's long word breaks
  (`overflow-wrap: anywhere`) rather than leave the poster.
- **A server component, no script.** `SectionPage` renders it and passes it
  to `ForumPage` as `rails`, which puts it first in `<main>`.
- **It hangs off a sticky anchor** at the top of `<main>`, as tall as the
  badge column and giving that height back with a negative margin. So it
  starts below the full-width banner, nav and info bar (fixed positioning
  sat on top of them), rides down the page and stops at the end of
  `<main>`.
- **Both rails grow into the margin (2026-10-21),** from at least the 160px
  poster and 120px column the copy was measured at to 240px, 16px clear of
  the window's edge (measured 1380–1728px). Once the column passes 182px
  the badges tile two to a row instead of stretching: 88×31 was the format,
  and the pixel type blurs scaled. The poster's record grows with it.
- **Off on Cozy Vibes and Dead Air,** whose game frames widen into the
  margins.
- **Motion within WCAG 2.2.2:** after the teaser the button blinks five
  times and the record turns three times, then both stop; the record turns
  again under the pointer. The site-wide reduced-motion rule stills all of
  it and skips the teaser, which is hidden unless its animation shows it.
  The blink uses `step-end`: `test/record-art.test.mjs` fails on any
  `steps(n)` but the zoetrope's, comments included.
- **Class names avoid "ad", "banner", "sponsor" and "skyscraper,"** which ad
  blockers hide.
- **Badges are inert.** A 2004 badge came with "copy this code to link to
  us", and that is a share button (CLAUDE.md).
- Colours are `--rail-*` tokens. The poster and badges have Vintage
  overrides; the Windows grey and the Halloween costume are the same in
  every skin. The poster's record and the error icon are on Vintage's
  round-corner exemption list. Contrast measured from computed colours on
  their solid backgrounds, both skins, every look and the square:
  4.77:1 at the lowest (Vintage's white on teal, re-measured
  2026-10-28).
- **"Skip to main content" skips the rails too.** They come first in
  `<main>`, ten tab stops of parody, so the skip link targets
  `#page-content`, an empty span just after them, instead of `<main>`
  itself (2026-10-28). `<main>` keeps `id="main-content"` as its
  landmark.
- **To see Halloween locally,** fake the server's clock to 24–31 October
  (`docs/gotchas.md`). Expect a hydration warning while you do: the
  marquee picks its message by date in the browser, which still knows the
  real date.

## Album vs Album (`VersusMatchup`)

Daily head-to-head matchup. Shows two album covers side by side with title/artist/year/genre info and "Pick this one" buttons. After voting, shows community vote split as animated percentage bar (blue-A vs pink-B). Confetti on vote. Uses `renderCard(album, side, btn)` helper for DRY card rendering. Pairing seed, endpoint and state key live in `docs/games.md` — don't restate them here.

## Blind Taste Test (`BlindTasteTest`)

Two 60-second mystery audio clips via YouTube IFrame API. Two `YT.Player` instances (`taste-player-a`, `taste-player-b`) — only one plays at a time. Pick buttons disabled until both clips heard (`listenedA && listenedB`). After voting, reveals both albums with cover art + community preference bar + confetti. YouTube API script shared with HeardleGame — checks `window.YT` before loading, chains `onYouTubeIframeAPIReady`. Pairing seed, endpoint and state key live in `docs/games.md` — don't restate them here.

## Skin Picker (`ThemePicker`)

A `<select>` in the info bar switching the default 2004 forum look and the
**Vintage** 1990s-desktop skin. The component is deliberately thin: it sets
`data-theme` on `<html>` and writes `aotd_theme`, and knows nothing about what
the skin changes. All styling lives in one block at the end of `globals.css`.

A pre-paint script in `app/layout.js` applies the saved skin before React
hydrates, so a returning visitor never sees the wrong look flash. That is why
`<html>` carries `suppressHydrationWarning`. The picker puts the skin back if
React has redrawn the document without it (`docs/skins.md`).

**Read `docs/skins.md` before touching any colour.** Every background and text
colour resolves through a `--surface-*` / `--text-*` token, and `eval-site`
fails on a raw light hex.

## Retention Features (localStorage-only, no backend)

### Streak Milestones

`STREAK_MILESTONES` array (3/7/14/30/60/100 days). On first hit: double confetti burst + gold message. On revisit: message only (no re-fire). Celebrated milestones tracked in `aotd_milestones_celebrated` localStorage array. Pre-computed `STREAK_MILESTONES_DESC` (reversed) avoids array copy per effect run.

### Visit Rank Progress Bar

`getVisitRank()` returns `{ label, emoji, count, nextRank, progress }`. Progress bar in info-bar uses `transform: scaleX()` (GPU-composited). 7 tiers: Lurker → Newbie → Regular → Familiar → Enthusiast → Veteran → Legend.

### Welcome-Back Banner

Detects returning users (streak reset after gap). Old streak captured BEFORE `updateStreak()` call (critical — streak data gets overwritten). Shows days away + previous best streak. Dismissed via sessionStorage (`aotd_welcome_back_dismissed`). The greeting is held in a module variable, not only in state: detecting it also moves the streak on to today, so it can be detected once, and the static copy mounts the page twice when its HTML is a day old.

### Midnight

The page reloads at midnight UTC so nothing keyed to the day drifts. **Not while something is playing** — midnight UTC is early evening in America, and the reload cut records off mid-song. While the hero or Webamp plays, `dayOver` takes the activities down (a vote then would be filed under the new day's album) and shows a line with a button to the new album. The page turns over when the music stops, or after 15 minutes on pause (`lib/day-over.js`, tested in `test/day-over.test.mjs`), so a tab left open overnight is never stuck on the old day. Webamp sends no event for a stop, so its status is asked every 3 seconds. A record already paused at midnight does not hold the page; one that is only buffering does — the deck shows both as "paused", so `controlRef.listening()` asks the player.

### NextAlbumCountdown (memo)

Live countdown to midnight UTC. Wrapped in `React.memo()` — owns its own `setInterval(1000)` so parent re-renders don't cascade. Shows `Xh Xm` when >5min, `Xm Xs` in final minutes.

### Personal Stats Summary

`computePersonalStats()` scans all `aotd_*` localStorage keys. Returns `{ ratedCount, avgRating, puzzlesSolved, puzzlesAttempted, fullPlays, favoriteVibe }`. Computed via `useMemo([allDone])` — only recomputes when all activities complete.

### Enhanced Tomorrow Teaser

Shows tomorrow's album emoji + genre + decade (e.g., `🎷 Tomorrow's Album — Jazz · 1960s`). Uses the `tomorrowAlbum` prop — tomorrow is always pinned, so the teaser cannot promise a record that a deploy then swaps.

## Activity Completion Detection

**Event-driven, not polling.** Each activity dispatches `window.dispatchEvent(new Event("aotd-activity"))` on completion:

- Rating submit → after `localStorage.setItem("aotd_rated_...")`
- Vibe submit → after `localStorage.setItem("aotd_vibed_...")`
- Game over → after `saveState()` when `isGameOver === true`

`checkDone()` listens for `aotd-activity` events + 10s fallback poll. `setAllDone` is guarded with `prev === done` check to prevent cascading re-renders through `personalStats` and milestone effects.

## State Management Patterns

- **Per-activity localStorage**: `aotd_rated_{date}`, `aotd_vibed_{date}`, `aotd_{gameType}_{date}`, `aotd_versus_{date}`, `aotd_taste_{date}`
- **Votes re-check at submit** (`lib/stored-vote.js`): every vote reads its `aotd_*` key again before POSTing, so a second tab opened before voting shows the first tab's vote instead of casting a second row. Vibe Check validates the stored record through the same `parseVibeRecord` its restore-on-load uses
- **Streak**: `aotd_streak` → `{ count, lastDate, best }`
- **Visit count**: `aotd_visit_count` (integer string)
- **Milestones**: `aotd_milestones_celebrated` → `[3, 7, 14, ...]`
- **The record on the deck** (`lib/needle.js`): `aotd_needle` →
  `{ day, id, t, heard, d }`, where today's needle was lifted;
  `aotd_full_plays` → `["artist::title", ...]`, albums heard all the way
  through
- **Blocked storage** (`lib/storage-fallback.js`): with site data blocked, reading `localStorage` throws, and one throw in an effect used to replace the site with the error card. ForumPage installs an in-memory stand-in as it loads, so everything works for the visit and is then forgotten. Writes to it succeed, so nothing fails to warn anyone: every tab shows a line saying so, and anything that says "kept in this browser" asks `isTemporary()` first. Full storage is left alone
- **Session state**: `sessionStorage` for welcome-back dismissal (resets per tab)
- **Animation guards**: `justRevealed`/`justSubmitted` booleans prevent re-animating on reload

## Inline album playback (`app/AlbumPlayback.js`)

The album hero plays today's record in place, using the same YouTube IFrame API
as Heardle and Blind Taste Test: play/pause, stop, a clock and a seek bar,
replacing what used to be a "Listen on YouTube" link. Only some albums have a
`youtubeId` (`eval-site` prints how many stored videos there are); without one
it falls back to that link, so the no-audio day is a link rather than a dead
player.

No volume control on purpose — the browser and the OS each have one, and a
third would put a second row back into a hero that was trimmed for taking up
too much space.

**This is what survived the Club Player, removed 2026-09-03.** That was a third
view of the hero styled as a 2004 media player, and it did not earn ~450px:
more than half its height was an equaliser and a spectrum that shaped nothing,
it replaced real cover art with an emoji, and it could not play at all on the
**68% of days** whose album has no video id. Once Webamp existed it was beaten
on looks by the real thing and on substance by the plain album view, so the one
capability nothing else had — playing the record without leaving the page —
moved into the hero and the other ~1,000 lines went. **Do not rebuild it**: the
`View` dropdown is Album / Webamp, and playback belongs where the album is.

## Webamp view (`app/WebampView.js`)

The real thing: `captbaritone/webamp`, Winamp 2 reimplemented for the browser,
MIT licensed (© Jordan Eldredge and contributors). The `View` dropdown offers
Album and Webamp — there is no third option; the Club Player that once sat
between them is gone.

**It cannot play the album of the day, and nothing will make it.** Webamp plays
audio through the Web Audio API, meaning files it can fetch; today's album is a
YouTube video id, and a cross-origin YouTube iframe is opaque to Web Audio. It
opens with an empty playlist and accepts files dragged into it — Webamp's own
native behaviour, and the only honest offer. Album audio plays inline in the
Album view (`app/AlbumPlayback.js`).

**Three things about integrating it that are not obvious:**

- **It attaches to `document.body`** and floats its windows over the page. It
  is a desktop-style overlay, not an inline embed, so `.webamp-host` reserves
  no height — nothing renders inside it. Wrapping it in a panel does not
  contain it.
- **React must never render children into the mount node.** Webamp mutates that
  subtree imperatively; a React child inside it — even a one-line loading
  message — leaves React calling `removeChild` on a node Webamp has replaced,
  which throws `NotFoundError` and takes the whole page to the error boundary.
  That happened on the first attempt.
- **`onClose` has to switch the view back.** Closing Webamp's own window
  otherwise leaves the view selected with nothing on screen.

**It is ~917KB minified against a home page that ships ~190KB of JS**, and
`next/dynamic` was **not** enough: Turbopack prefetches dynamic chunks, so the
295KB chunk went over the wire on the default view for everyone who never
opened it. It is loaded from `/vendor/webamp.bundle.min.js` with a script tag
instead, the same way the YouTube IFrame API is. Verified on a fresh production
visit: nothing under `/vendor` is requested and `window.Webamp` is undefined
until the view is selected; `dispose()` removes it from the body on the way out.

To be exact, since "no bundle cost" was an overclaim: the ~150-line adapter in
`WebampView.js` **is** in the default bundle. Only the library is deferred. That
is a rounding error next to 917KB and not worth another dynamic boundary.

The author notes that "the Winamp name, interface, and sample audio file are
surely property of Nullsoft", which is why this is opt-in rather than the site's
default face.

**The player keeps one look under every skin**, by decision — it already reads
as period costume, so re-chroming it for Vintage would be work with no payoff.
That is why its colours are a separate `--player-*` token family rather than
`--surface-*`, and why `.club-player` joins `.vinyl-disc` in the exemption on
Vintage's blanket `border-radius: 0`. They are still tokens, so a future skin
_can_ reach the player deliberately.

Lives outside `ForumPage.js` against the usual convention: it owns a player
lifecycle and ~300 lines of self-contained chrome. It is on the home path, so
it is imported normally rather than behind `next/dynamic`.

## Soundtrack Corner (`SoundtrackCornerPanel` → `app/SoundtrackCorner.js`)

Its own nav tab (formerly the Chat Booth — the AI chat was removed in July 2026). The page is a thing to make: the visitor soundtracks a made-up film, game or TV show, one album a day (`app/SceneBoard.js`, below). Under that is Framed, a daily guess-the-film game in a frame, and then, folded into one "Read the club's notes" line, is the club's writing on today's album: the intro, the club's call, three pitches, two rotating extra angles, a "listen for" list and a "listen next" row. Loaded with `next/dynamic` so its weight stays off the main chunk — but **server-rendered**, and the `ssr: false` it used to carry is gone. That flag was right while the corner was a hidden tab of the one home page and wrong the moment `/soundtrack` became a route whose purpose is being findable: a crawler was served `Opening Soundtrack Corner...` and nothing else. Removing it costs the home page nothing (measured on a production build: 13 JS requests either side, 215KB → 212KB) because the corner only renders when its own tab is showing, so Home never pulls it regardless — the boundary that keeps the weight out is the dynamic import, not the flag.

The corner arrives through a Suspense boundary, so the initial HTML carries the fallback first and the real markup streams in after it. Anything that executes JavaScript — including Google — gets the full panel; a client that renders no JavaScript at all sees the content present in the document but not swapped in. That is a large improvement on the content being absent entirely, and not the same thing as a fully static render.

**Something to do, not something to read (2026-12-27).** The owner said the corner felt empty and wanted it to be something one person can do alone. Measured, it was one tap (game, film or TV?) and then about 3.3 phone screens of text, and two thirds of the albums only had generated text. So the vote went, and the reading folded away. `eval-site` fails if the notes come before the board or stop being folded.

**The scene board (`app/SceneBoard.js`).** Pick one of three offers, one of each medium, and you get a title, a one-line plot and seven empty scenes. Each day, put that day's album under one of them. The rules are in `lib/scoring.js` and tested in `test/scoring.test.mjs`:

- **One album a day, and it cannot be moved.** That is the whole game: you choose without knowing what tomorrow brings, and the last scenes take whatever comes. Picking a scene shows the cover in it; "Lock it in" makes it final.
- **It counts albums, not days.** Missing a day costs nothing, and nothing expires.
- **The seventh album finishes it.** The page becomes a poster made of the covers, with the track list, until the next project is picked. Then it joins the shelf. A new project started that same day opens with the next day's album.
- **A line about the scene is optional**, at most 120 characters (`NOTE_MAX`), and can only be written or changed on the day the album goes in.
- **The club answers every placement** with one line chosen by the scene's beat (`reactionTo`). The lines are about the choice. None of them claims to know how the record sounds, because nobody checked.
- **Scrapping asks once**, since the albums go with it. The shelf is never touched.

It is all one key, `aotd_projects`: `{ current, shelf }`, each project carrying its own copy of the scenes and the albums in them, so editing or removing a template never changes something a visitor has made. Nothing is sent to a server. Every change re-reads storage first, so two open tabs cannot place two albums on one day, and a browser that refuses the write is told so.

An album is filed under its own date (`album.key`), not the clock, so a page left open past midnight cannot file one under the wrong day.

**The projects (`lib/scoring-projects.js`)** are written by hand, eight per medium. Each has the seven beats once (`open`, `warm`, `uneasy`, `rush`, `low`, `win`, `end`), starting on `open` and finishing on `end`; the test holds that and the lengths. To add one, append it. Never reuse an `id`. The file loads with the corner and must stay off the home page, which imports `lib/scoring.js` only.

**Scene pictures (2026-12-28).** A frame shows the scene's picture if there is one, otherwise its emoji. The picture stays once an album is under it, with the cover tucked into the bottom left corner, and it comes back in the finished track list; without a picture the cover takes the emoji's place. Fifteen titles have them so far, five of each medium: the films Soft Serve, Grandma Drives Stick, Late Fees, Keeper of the Far Side and Nine Miles to Water; the games Postal Route Nine, The Eighth Chosen One, Moss Kingdom, Overdue and Big Lake, Small Boat; and the TV shows Crew of the Unremarkable, Both Maps Are Wrong, Maple Close, Soup of the Day and Regional Finals. `offerProjects` offers the titles in `PICTURED` before the rest until they are made, with their opening scene on the card. To add a set, put seven PNGs in `public/scenes/<id>/`, named by beat (`open.png` to `end.png`), and add the id to `PICTURED`; the test fails if one is missing. They are looked up by id and beat, not copied into the visitor's project, so a board already under way gets them too. Draw at 214 by 134, or 440 by 134 for `end`, which is twice as wide. Keep the joke inside the middle 160 pixels of the width: just above 830px wide, four across shows only the middle 177, and a game's bezel takes 8 more from each side. Leave 10 pixels clear at the top and bottom, because a film's strip of holes and that bezel cover the edge, nothing that matters in the bottom left 65 by 65, where the cover goes, and nothing in the bottom right 25 by 25 either, where the scene's number sits (on a small laptop both come up to 20 pixels further in, so look at a game at 831px wide with albums placed). At 830px and below the frames take the picture's own shape, three across, then two at 640px and below, so nothing is cut off. The owner's brief: hand-placed pixel art in one small palette, a real joke in each, and no people.

**No copy, export or share control on any of it, ever** (CLAUDE.md). A finished poster is the most share-shaped thing on the site, so `eval-site`'s no-sharing guard scans `SceneBoard.js` as well.

**Guess today's film (`app/FramedGame.js`, 2026-12-27).** [Framed](https://framed.wtf/), somebody else's daily game, in a frame under the scene board. Why it is here despite its Share button is in `docs/STATUS.md` → standing decisions. How it is framed:

- **It loads on a press.** Its ads and cookies come with it, so opening the corner does not fetch them.
- **`sandbox` leaves out top navigation**, so an ad inside cannot send the club's page elsewhere; new tabs still open. Typing a guess was checked in Chrome with and without it, three times each, and worked every time. The desktop app's browser pane drops typed text into a sandboxed frame, which looks exactly like the sandbox breaking the game.
- **`allow` grants full screen only**, not the clipboard or web share.
- **Progress lives in Framed's own storage.** Browsers keep the frame's copy apart from a direct visit's, so a streak on framed.wtf does not show up here.
- The page cannot tell if Framed starts refusing frames. The credit link under it still works.

`app/fullscreen-frame.js` holds the Full screen button that Framed shares with Cozy's featured game and Dead Air.

**What the club is hearing (2026-08-21).** `ClubRead` pulls today's rating average and top vibe words from `/api/rate` and `/api/vibe` — the corner had ignored data the same page collected hours earlier. It is the only album-specific knowledge in the generated tier that comes from people rather than a template, which is exactly why it must not be faked: both floors subtract the visitor's own rows first. The vibes table stores **one row per mood** and everyone picks up to three, so `total` is never a headcount; a malformed localStorage entry subtracts the maximum of three rather than zero, because overshooting hides the block and undershooting reports a lone voter as a room. The closing "mood words are scene directions" line only renders with mood words — an average alone says nothing about scene work, and "the room agrees" is a claim a mean cannot make.

**The club's call.** Every hand-written corner carries `clubCall: { pick, why }`, the club's own pick of game, film or TV and one line of why (`getClubCall` in `lib/soundtrack-corner.js`). It opens the club's notes, and the matching pitch card is tagged "The club's call". A generated corner has none rather than an invented one. `eval-site` fails on a hand-written corner without a valid call.

**The old cue sheet.** From August to December 2026 the corner asked whether each album belonged in a game, a film or on TV, and kept the answer as `aotd_soundtrack_<date>`, with an optional pitch as `aotd_cue_pitch_<date>`. Nothing writes those any more, but they are the visitor's own history, so a browser that has some still gets a folded "Your old cue sheet": three shelves of covers, twelve each until opened, a gold edge where the club made the same call, then the pitches. Storage holds dates, not albums, so past days come from `GET /api/soundtrack/days`, fetched only when there are past cues. A day before the schedule's record began (2026-07-14) is left off rather than given a guessed album. The logic is `lib/cue-sheet.js` (`test/cue-sheet.test.mjs`).

**`app/AlbumSleeve.js`** is the cover-or-emoji picture the board shares with Album vs Album and Blind Taste Test: an album with no cover, or one whose picture fails, shows its emoji at the same size (`.sleeve-emoji`).

The Archive's **cue log** has two columns: `You`, the scene each album went under (`scenesByDate`), or the old Game / Film / TV call for a day before the scene board, and `Room`, fed by `GET /api/soundtrack/history` (the last 30 days of the retired vote). Both are hidden at mobile like genre and year. **Each half appears only once it has something to say (2026-08-21).** At this site's actual traffic a day rarely reaches the two votes the room floor needs, and a `Room` column showing "·" thirty rows deep reads as a broken feature rather than a quiet one. `showRoom` and `showMine` are computed after the history request settles, so the table does not shuffle its own columns mid-load, and with neither populated the Archive is exactly the table it was before. It shows words, not the vote's emoji — "🎮🎬" in an 11px table is a cipher with its meaning hiding in a title attribute. Its padding rule has to be written `.archive-table th.archive-cue-head`: a bare class loses to `.archive-table th` at (0,1,1), and without it the table overflows 375px by a pixel.

The corner is cross-linked with the daily loop in both directions: `SoundtrackMini` on the home page (a `MiniTeaser` row) says where the project stands ("Soft Serve has 2 scenes to fill", "Playing under …", "… is finished. See the poster"), and the corner ends with a "play today's game" CTA (`onPlayToday`) that names the actual rotation game and jumps back to the home section.

Heardle and Lyric Challenge no longer fail over silently. If a game slot has to roll over, the user now sees a clear note explaining why Cover Art Challenge appeared. Lyric Challenge also picks from the lyric-backed subset first, so the fallback should be noticeably rarer instead of feeling random.

Most albums still use the deterministic generator in `lib/soundtrack-corner.js`, but a shortlist of marquee records and cult favorites now has hand-authored overrides in `lib/soundtrack-corner-data.js` so the biggest canonical albums feel curated instead of procedural.

**The generated tier's problem was length and repetition, not vocabulary (2026-08-21).** It ran a median 332 words against curated's 250 and said less, because every pitch was location + action + coda with a decade note on top — four clauses where a curated card uses two. Each card now takes **at most one** flourish, and the coda and scene-note carriers are different cards, so one pitch of the three lands bare (median 295 words now). Separately, three phrases appeared in 290 of 290 generated corners — "feels built for scene work", "lands best on screen when", "stay louder than generic background mood". `INTRO_FRAMES` and `BRIDGE_FRAMES` are seeded pools now; **add to them rather than editing one**, the same rule the genre profiles follow. Nothing in `INTRO_FRAMES` may assert that the album suits scene work: the vote sits above the pitches and asks exactly that. `COLON_INTRO_FRAME` is skipped for the 23 catalog titles that already contain a colon.

**The generator has facts now, not just inferences (2026-08-21 → 08-22).** Everything else it writes is derived from two fields, genre and year. `lib/album-facts.json` adds sourced ones — track count, runtime, longest track, and the MusicBrainz release type — and the corner uses them two ways. A **fact line** takes the coda's slot on its carrier card, so a live album is described as a live album ("the room and the crowd come with it") and a 4-track, 42-minute record is not discussed like a 22-track mixtape; release type outranks shape, because it changes what the record _is_ rather than how much of it you would use. And **shape affinity** joins the "Listen next" scorer at 3 against genre's 7 — a nudge between comparable candidates, never an override, and silent whenever either side lacks facts.

`buildFactLine` is exported and unit-tested against shapes the catalog does not necessarily hold yet: the facts file is fetched, partial and growing, so testing against whatever it currently contains would test the fetch instead of the logic. Facts are absent for roughly a quarter of the catalog by design — see `docs/album-data.md`.

Two `eval-site` guardrails hold this. One renders every album's corner and fails on a repeated recommendation reason, a doubled article, or a structurally thin corner. The other counts six-word runs across every generated intro and bridge and fails if one exceeds the largest decade bucket — **counted as word runs, not sentences, because all three of the original offenders sat inside a sentence that was unique per album.** A sentence-level version of this check passed a deliberately collapsed pool and had to be rewritten. Pitch-card skeletons are deliberately outside its scope; that repetition is grammar, not a claim.

The authoring pipeline for overrides and generator profiles lives in `docs/soundtrack-corner-research.md` (source policy, schedule-aware batch flow, floor-raising via genre profiles).

Use `npm run soundtrack-corner-report` to see how many albums currently have curated overrides, how much of the recognizable/priority pool is covered, how many coming days air a generated corner, and which uncovered albums air soonest.

Use `npm run eval-site` for the broader quality pass: album-pool variety summary, game-source coverage, soundtrack coverage, and a handful of UI/API guardrails.
