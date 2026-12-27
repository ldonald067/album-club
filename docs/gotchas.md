# Gotchas

## Deployment

- **Railway "Deploy Crashed" notifications (mostly quieted 2026-07, not eliminated)**: Node exits with code 143 on SIGTERM by default, and Railway reports a nonzero exit as a crash when the old container is replaced during a rollout. `instrumentation.js` registers SIGTERM/SIGINT handlers that `process.exit(0)`, which stopped these being routine. **They are rare, not gone** — one arrived 2026-08-13. What that established: the exit code alone does not predict them, since `npm error ... signal SIGTERM` prints on _every_ rollout (it is the `npm`/`sh` wrapper, not Node) yet four deploys that day produced one email. What it did **not** establish is the actual trigger — the leading guess is that the flagged container died 53s in while a second deploy overlapped it, but that is one correlated event and the variable was never isolated. **Batching pushes is cheap insurance, not a proven fix.** Verify real health via `/api/health` (`uptimeSeconds` climbing = no crash loop) rather than by log severity — Railway tags all stderr `error`, including `npm warn`. Full diagnosis and the shelved fix: `docs/restart.md` → Running on Railway

## Next.js / Build

- **`allowedDevOrigins`** in `next.config.mjs`: Lets the dev server be opened at `127.0.0.1`; `localhost` is allowed already. Entries are bare hostnames: with a scheme or a port they match nothing, which is how the setting did nothing until 2026-12-20
- **Stale `.next` cache**: If you see `Cannot find module` or EBUSY errors (especially on OneDrive-synced folders), delete `.next/` and restart: `rm -rf .next && npm run dev`
- **Path alias**: `@/*` maps to project root via `jsconfig.json`
- **`next/dynamic` is not a bundle guarantee.** Turbopack prefetches dynamic chunks, so a "lazy" 295KB Webamp chunk shipped on the default view to everyone who never opened it. For anything genuinely heavy, load it from `/vendor` with a script tag and **measure a fresh production visit** — chunk names are hashed, so grepping for the library's name proves nothing. See `docs/components.md` → Webamp view

## JSX text

- **Escapes do not decode in bare JSX text**: `\u203a` written as JSX text ships those six characters to the page. Use the real character. This shipped twice.
- **Escapes do not decode in JSX attribute values either**: `label="\u{1F4CB} Share"` also ships verbatim, because attribute quotes are not a JS string literal. `label={"\u{1F4CB} Share"}` (inside braces) does decode. A grep for escapes must cover both forms
- **JSX decodes only HTML 4 named entities.** `&check;` is HTML5, so the Taste Test's badge shipped the literal text `&check; heard` until 2026-09-28. `eval-site` now fails on any named entity outside a known-safe list; write the real character (✓)
- **JSX can eat a leading space** before text that follows an element when that text contains an HTML entity: `<strong>{pct}%</strong> of today&apos;s vibes` rendered as `71%of`. Prettier collapses a `{" "}` fix back onto one line, so put the whole run in an expression: `{" of today's vibes"}`

## React / Hydration

- **Hydration**: Random values (online count, guest count, forum signatures) must init in `useEffect`, never in `useState` initializer — otherwise SSR/client mismatch
- **Animation states**: `justRevealed`/`justSubmitted` booleans distinguish fresh submissions (animate) from localStorage reloads (static). Prevents re-animating on page refresh
- **`React.Fragment` import**: `ForumPage.js` imports `React` explicitly because carousel uses `<React.Fragment>` for interleaving icons between album emojis

## Client-Side Patterns

- **Confetti**: Uses `canvas-confetti` (cached dynamic import) with `prefers-reduced-motion` check. Module cached in `_confetti` variable to avoid repeated `import()` calls
- **Welcome-back detection**: Old streak data must be captured BEFORE calling `updateStreak()` — the function overwrites localStorage. Wrong order = lost gap detection
- **`Array.findLast` compatibility**: Use `[...arr].reverse().find()` pattern (or pre-computed reversed constant like `STREAK_MILESTONES_DESC`) instead of `findLast` for broader browser support
- **Activity detection**: Event-driven via `CustomEvent("aotd-activity")`, NOT polling. See `docs/performance.md`

## Data

- **Artist-name tokens need stop words removed.** `filterSongHits` matched a hit if any token over two characters appeared in its title, so "The Beatles" → `["the","beatles"]` accepted almost anything. Fixed, but the same trap applies to any future name-matching
- **Genius search ranks by popularity, not album membership.** The `/search` endpoint carries no album field, so `"<artist> <album title>"` cheerfully returns the artist's biggest hit from a different record. A 2026-07 refill produced four Kendrick albums all filed under "Not Like Us", _In Rainbows_ → "Creep", _Melodrama_ → "Royals", _Mayhem_ → "Shallow", and — repeating the exact incident the guards were written for — Bon Iver's _For Emma_ → Kanye's "Monster", slurs included. `fetch-lyrics.mjs` now calls `/songs/:id` for each candidate and rejects it unless the album name matches. **There is no artist-only fallback search** — it returns the wrong album by construction. A miss is fine; a confidently wrong entry is not
- **Lyrics data quality**: Genius search returns wrong-artist songs, fan translation pages, and liner-note credits. This warning existed and was not enforced, and 8 of 88 entries turned out wrong — including a rap verse containing a racial slur filed under Miles Davis' _Kind of Blue_, an instrumental record. `fetch-lyrics.mjs` now enforces four guards (instrumental denylist, translation-page URL/title filter, credits-line filter, minimum two blankable words). **Still audit the results after any fetch** — the guards catch the known failure shapes, not novelty
- **Never index a per-game pool by `dayOfYear`**: each game airs every `GAME_TYPES.length` days, so `order[dayOfYear % pool.length]` samples the pool at that stride and collapses annual variety to `pool/cadence` whenever the two share a factor — a pool of 80 shows 16 albums a year instead of 73, silently. `pickRotatingPoolAlbum` indexes by _appearance ordinal_ for this reason, and `npm run eval-site` fails if that regresses
- **`results.total` from `/api/vibe` is not a headcount**: the `vibes` table stores one row per mood and everyone picks up to three, so a mood chosen unanimously reads as ~33%. Neither `vibes` nor `matchup_votes` has a voter column or uniqueness constraint, so neither total counts people (see `docs/STATUS.md` open item 6)
- **Carousel duplication**: Track content is rendered twice (two `.map()` loops) so `translateX(-50%)` creates seamless infinite loop
- **Seeded permutation cache**: `lib/albums.js` caches shuffle permutations in a Map. Most seeds are year-based (few entries), but the daily Versus/Taste pairs seed per-day for full-year variety, so the Map grows ~2 entries/day (~730/year, ~1-2 MB of int arrays). Bounded and reset on every deploy — negligible in practice, but not the old "5-10/year"
- **Adding albums shifts the rotation**: the featured album is `dayOfYear`-indexed into a seeded shuffle of the whole catalog, so a catalog edit changes which album a future day computes. Days already recorded in `lib/schedule.json` are served from it and never move; run `npm run pin-schedule` after any catalog or lyrics edit — see `docs/album-data.md` → "The pinned schedule"

## Verifying colour: the ways the measurement lies

Every one of these was hit while auditing the Vintage skin, and each produced a
confident wrong answer before it was caught. A contrast sweep that ignores them
will both miss real failures and invent fake ones.

- **`background-color` is transparent when the background is a gradient.** The
  banner, the nav, the footer and every button use gradients, which live in
  `background-image`. A sweep that walks ancestors looking for a
  non-transparent `background-color` sails past them and lands on the page
  cream, then reports white-on-cream — `banner-title @1.84`, `btn-submit @1.03`.
  Every one of those is a false alarm. Check the real gradient stops instead
- **`opacity` composites the text into whatever is behind it.** Declared white
  at `opacity: 0.7` is not white; on the teal title bar it renders 3.14:1. The
  declared colour passes and the rendered pixel fails. Multiply opacity through
  ancestors and blend against the background before computing the ratio
- **A hidden browser pane freezes the animation timeline at zero.** In the
  in-app preview `document.visibilityState` is `hidden` and
  `document.timeline.currentTime` stays `0`, so CSS transitions never advance
  and hold their _start_ value forever. `.taste-play-btn` fades 0.5 → 1 over
  150ms as React enables it; frozen mid-flight it measures 3.46:1 and looks
  like a real AA failure on an enabled control. It is not — the button renders
  at full opacity in any visible browser. Call
  `document.getAnimations().forEach(a => a.finish())` before sampling.
  The tell was that no CSS rule, inline style, or ancestor explained the value:
  nulling all sixteen `opacity` rules one at a time never moved it

- **A translucent background is not the colour it reports.** `.playlist-btn`
  sits on `rgba(90,154,90,0.15)` — a 15% green wash over cream, which renders
  as a pale mint. Treat that `rgba` as opaque and `#333` on it looks like
  3.73:1; composite it properly and it is 10.56:1. This produced **three false
  findings in one pass** — both playlist buttons and all four vibe labels were
  reported as failures and are fine. Walk the ancestor chain collecting every
  background with `alpha > 0` and blend them back-to-front over the body colour

Related: WCAG 1.4.3 exempts **disabled** controls from contrast. Check
`el.matches(':disabled')` before filing one — dimmed-but-enabled is a real
failure, dimmed-and-disabled is not.

The habit that catches every one of them: **a contrast finding is not real until you have
the composited background**, not the declared one. Every trap above is the same
mistake wearing a different hat — trusting a declared value over a rendered
pixel.

## Touch screens

- **A field under 16px makes an iPhone zoom the page in when it is tapped**, and
  the page stays zoomed. The `(pointer: coarse)` block in `globals.css` sets the
  fields to 16px. Seen in Safari on the iOS 26.5 simulator, before and after.
  A `<select>` at 11px did not zoom.
- **`min-height` centres the text of a button, but not of a link.** A link given
  a 44px tap target needs `inline-flex` and `align-items: center`, or its text
  sits at the top. Flex then drops the space between an icon and its label, so
  it needs a `gap` as well.

## Verifying with browser automation: the instrument lies too

Same shape as the colour traps above, one layer up — the tool doing the
measuring behaves differently from a real browser. Each of these produced a
confident wrong answer. **These are observations about specific tools, not laws
of automation.** Where a rule is stated, the evidence behind it is named, so the
next reader can tell whether their harness is covered.

- **The in-app pane's `tabs_close` did not fire `pagehide`.** The terrarium's
  window ownership hands itself back when the holding window departs, and that
  release is broadcast from a `pagehide` listener. Closing the second window
  with that tool left the first stuck on "another window is tending this
  terrarium", which got written up as a missing feature and nearly became a
  change request. It is implemented and it works — release the window by
  _navigating it away_ and the first resumes on its own. Building the "fix"
  would have added a second claim path to the one subsystem where a race means
  two engines writing divergent saves. **Prefer a navigation for unload-driven
  behaviour here.** Two caveats worth keeping: other harnesses may close tabs
  differently, and a navigation only exercises the navigation path — departure
  by a **real human closing the tab** has never been measured, and that is the
  action that first looked broken
- **Chrome refused fullscreen to every synthesized click tried here.**
  `requestFullscreen()` from an automated click rejected with
  `TypeError: not granted` in the in-app pane, in real Chrome through the
  extension, and — the control that matters — on a plain page with no iframe at
  all, which is what points at the automation rather than the embed. Treat
  fullscreen _engagement_ as human-verifiable until some driver is shown to
  manage it. What automation can prove is the preconditions:
  `document.fullscreenEnabled` measured **inside** the frame, and
  `iframe.featurePolicy.allowsFeature("fullscreen", origin)` from the parent.
  The pane's own click (`computer` left_click) does no better: on 2026-10-18 it
  neither entered fullscreen nor was refused — the request just never settled.
  A refusal is provable by calling the button from script, which always rejects
- **The pane's phone emulation draws a 15px classic scrollbar inside an
  iframe.** A game that fits a 327px viewport on its own was clipped in a 327px
  frame (Dead Air, 2026-10-18). A phone overlays its scrollbars, so measure the
  embedded app alone at the frame's size before calling it too narrow
- **To see another day locally, fake the server's clock.** There is no date
  override: today's album is picked on the server from `Date`. A temporary
  `.claude/launch.json` entry works: it runs `next dev` under `env` with
  `NODE_OPTIONS=--require=<file>`, the file replacing `globalThis.Date` — but copy
  `Date.UTC` and `Date.parse` onto the replacement explicitly (Next copies the
  global's own statics; without them every page 500s), and set the target
  UTC date absolutely, since a US evening is already tomorrow in UTC. Only
  the server needs it: the hero comes down as props. Put `launch.json` back
  before committing
- **The pane's screenshot can lag a programmatic scroll**, still showing the old
  viewport after `scrollTo`/`scrollIntoView`. Geometry claims belong to
  `getBoundingClientRect()`, not to what a screenshot appears to show
- **Clicks into a cross-site iframe land wrong or not at all.** On localhost the
  pane delivered nothing into the cozy embed; on production, through
  `embed.html` → `index.html`, they arrived offset by hundreds of pixels — a
  click aimed at the top control row hit the room buttons. Drive an embedded app
  at its own origin, where `contentDocument` is readable and one frame level
  keeps coordinates honest. A single-level frame can work: on 2026-10-18 a
  pane click on Dead Air's Start Game in the live frame landed and started it
- **Resource timing does not see RSC fetches (2026-09-24).**
  `performance.getEntriesByType("resource")` recorded no request on a tab
  click, so it was reported — twice — that prefetch made tab switching free.
  The browser's own network log (`read_network_requests`, which is CDP) showed
  five prefetch requests on every page load and a fresh RSC request on the
  click anyway. Count requests from the network log, never from resource
  timing
- **A hidden pane throttles timers to one second.** Every click-to-navigate
  latency measured with `setTimeout` polling came back at exactly 1000ms, and
  `requestAnimationFrame` loops simply stalled. A suspiciously round or uniform
  timing is the throttle, not the site; `tabs_context` says when the pane is
  hidden. Measure server cost with curl instead, and do not report a
  client-side latency taken while hidden
- **A scripted `.click()` is not a user gesture for media on mobile.** Under
  the mobile preset, JS-clicking Play left YouTube unstarted (autoplay policy);
  a real tap through `computer`/`left_click` played. On desktop the same
  scripted click worked, so it looks like a mobile-only bug when it is the tool
- **A screenshot can come back blank while the pane is hidden** — solid page
  background, no content. It is not a rendering failure; confirm with
  `getBoundingClientRect` and computed styles, which are unaffected

The habit, same as for colour: **before filing what a tool reports, name the
specific thing the tool does differently from the user's path.** If you can name
it — a close primitive that skips `pagehide`, a click with no user activation —
the finding is about the tool. If you cannot, the finding is real and you have
learned nothing yet: automation surfaces genuine timing, focus, and ordering
bugs precisely because it is faster and more repeatable than a person. "Only
reproduces under automation" is a prompt to go looking, not a verdict.

- **To see another day in the static copy, shift the page's clock.** Today's album may have no video, so the hero player never mounts. Build and serve the static copy, then put this right after `<head>` in the gitignored `out/index.html` (here, one day ahead); `StaticDay` loads that day's file. One React #418 in the console is expected. Rebuild, or restore the file, when done.

  ```html
  <script>
    (() => {
      const D = Date,
        off = 86400000;
      window.Date = class extends D {
        constructor(...a) {
          super(...(a.length ? a : [D.now() + off]));
        }
        static now() {
          return D.now() + off;
        }
      };
    })();
  </script>
  ```

## Docs

- **Never write a derived count into prose.** Lyric coverage was corrected four separate times in one session because it was hard-coded in `CLAUDE.md`, `album-data.md`, `games.md` and `STATUS.md`. Pool sizes and coverage percentages come from `npm run eval-site`, which computes them. Historical narrative ("was 88, now 120") is fine — it's a fact about the past and doesn't rot

## CSS colour

- **Never hardcode a colour.** Every light background and every text colour
  resolves through a `--surface-*` / `--text-*` token in `:root`, so a skin can
  restyle the site by overriding the palette instead of chasing selectors.
  `npm run eval-site` fails on a raw light background hex and names the line.
  Two deliberate exceptions: `#fff` (already correct on dark surfaces) and
  `.clue.hidden`'s `#bbb`, which is meant to be unreadable. See `docs/skins.md`
- **Specificity beats source order, and `!important` beats a skin.**
  `.wrap-milestone` carried `color: var(--gold) !important` for no reason —
  `.wrap-message` sets the colour at equal specificity earlier in the file, so
  source order already won. The `!important` bought nothing and made the rule
  unreachable by any skin, pinning it to 2.62:1 on silver

## CSS classes: before you call one "unused"

Two traps, both hit during the 2026-07 dead-CSS removal:

- **Some classes are built dynamically and are invisible to grep.** `.hot-take-hot` / `.hot-take-crowd` only ever appear as `` `hot-take-${cls}` ``. A "which classes are referenced in JS?" sweep reports them as dead. They are annotated in `globals.css`; check for template-literal class construction (``className={`x-${y}`}``) before deleting anything
- **Some classes are shared across features whose names don't say so.** `.versus-btn`, `.versus-cover` and `.versus-info` are used by Blind Taste Test as well as Album vs Album. They are annotated at their definitions with the full consumer list. **The convention: if a name is a lie, rename it; if it's merely incomplete, annotate it at the definition.** A rename can't fix this anyway — any single name for a shared thing under-describes it, and the rename costs a large diff across rendered output that no test verifies
- **The `/* Chat agent */` block was a third trap** — it was mislabelled and contained all the live Soundtrack Corner styling, so a range delete would have destroyed a working feature. Removed rule-by-rule instead. Section comments are not to be trusted as boundaries

## Icons

- **Pixel icon SVGs are black** (`fill="#000000"`): Render as black pixel art silhouettes. Use `image-rendering: pixelated` CSS for crisp edges
- **HackerNoon Pixel Icons**: Iconfont loaded in `layout.js`, used via `<i className="hn hn-iconname">`
- **Streamline Pixel SVGs**: the files in `public/pixel-icons/` (CC BY 4.0), used as `<img>` tags for vibe buttons and carousel

## Easter Eggs

- **Konami code**: `↑↑↓↓←→←→BA` triggers confetti + vinyl spin animation
- **Vinyl disc**: Click to toggle spin, CSS uses multiple `radial-gradient` layers
- **Runout Groove**: click the vinyl again within 400ms and it flips — reverse spin plus a per-album matrix etching. The flip deliberately does **not** increment `aotd_vinyl_spins`; counting it would make the 33⅓ Club farmable by double-clicking. While the record is on the turntable only the label spins and flips it — a click on the grooves drops the needle there instead (`docs/components.md` → "The record on the deck")
- **Still Spinning**: `visibilitychange` swaps the tab title while you're away, restoring it on return. Registered inside the existing keydown/activity effect so it shares that cleanup, and it clears any pending vinyl spin-restore first or the 3s timer overwrites the away title
- **EST hover**: Hover over timestamp shows timezone tooltip
- **Forum signatures**: Random retro forum signature at bottom, set in `useEffect`
- **Visit ranks**: localStorage tracks visit count, displays rank badge in info-bar (7 tiers)

## Process

- **A hook blocks only on exit 2 or a JSON deny.** Exit 1 is a non-blocking error: the tool runs anyway. The `data/` edit guard in `.claude/settings.json` ended in `exit 1` and never blocked a thing — a live Write to `data/` went straight through (2026-09-29). It is `.claude/hooks/block-db-edits.mjs` now. Prove a new guard by triggering it for real, not by reading it

- **Sessions share this folder's working tree.** On 2026-09-29 a second session committed and pushed two minutes after this one, and its commit carried a file it never meant to touch. Broad staging (`git add -A`, `.`, `-u`, `git commit -a`) is now blocked by `.claude/hooks/block-broad-staging.mjs`; stage by name and read `git status` first. The push itself is safe — git rejects a push that would overwrite another session's commit

- **YouTube's `seekTo` plays a clip that has not started.** From the cued state it starts playback on its own — so blocking only `playVideo()` does not simulate a blocked play, and code that "only seeks" may be playing

- **Fail on evidence, never on a stopwatch.** A ten-second timeout added to inline playback turned a slow connection into permanent failure, and a late success could not undo it. Real signals only: the script erroring, the player reporting the media unplayable. A timeout that converts "slow" into "broken" looks responsible and is not
- **A stored `youtubeId` is not a playable album.** The 2026-09-24 audit found most were single songs, clips, teasers or dead in the embed, and nothing had checked. Any new player needs an `onError`, and any refetch must verify title and duration before storing — run `npm run audit-youtube-ids`
- **The session scratchpad is not durable.** It was cleared overnight on 2026-09-25, taking the only copy of the audit script and its results. Anything you would want tomorrow — a script, a data file, evidence behind a data change — goes in the repo
- **`codex exec` exits 0 when it fails on a usage limit** and writes an empty output file. Check the output is non-empty and read the `.log`; the exit code says nothing. The `adversarial-review` skill already checks this
