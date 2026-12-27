# Bringing the site back

The site went offline in the first days of November 2026, when the owner
ended their subscriptions. This file is what a return needs, in order. The
code, the catalog and every doc are in git and need nothing; what follows is
everything that lived **outside** git.

## Where things stood on 2026-11-03

- **littlealbumclub.net answers 404, "Application not found".** Railway
  removed the album-club deployment. The last backup that worked was taken on
  2026-10-31, and the backups on 11-01, 11-02 and 11-03 got a 404.
- **The Railway project still existed then.** Its name is
  `discerning-acceptance`. It held three services:
  - `album-club`, on littlealbumclub.net
  - `cozyfun`, on pixelfun.littlealbumclub.net
  - `dead-air`, on deadair.littlealbumclub.net
  - The volume `album-club-volume` was mounted at `/app/data` and held 88MB.
  - Do not count on any of this surviving a lapsed account.
- **Production is `origin/master` at the commit that added this file.**
  Nothing is unfinished on a branch. `deadair-content-note` was merged as
  PR #6 and can be deleted.

## The static copy, free, on GitHub Pages (since 2026-12-10)

While the real site is down, a free static copy runs at
**https://ldonald067.github.io/album-club/**. It is the same code, built into
plain files by `scripts/build-static.mjs` and deployed by
`.github/workflows/pages.yml` on every push to master and once a day just after
midnight UTC.

**What works:** everything a visitor does. Today's album, rating, vibes, every
game, the record of past days, skins, Webamp, all tabs. The calls the page used to make to
`/api/` are answered inside the browser from that visitor's own votes
(`lib/local-api.js`, which uses the same tally code as the server,
`lib/tallies.js`).

**What does not:** anything across visitors. There is no "where the room
landed", because the room is one person; the gates that hide it below two
voters stay closed. The Stats tab says its numbers are the visitor's own.

**How it knows the day.** The HTML is rendered at build time, so it goes
stale at midnight UTC. The build also writes `days/<date>.json` for the next
120 days, and `app/StaticDay.js` moves the page on to the visitor's day from
them. Until that day's build runs, a visitor gets one recoverable React
hydration warning in the console (the page computes some text from the clock
as it renders); the page works. Those files do give away upcoming albums to anyone
who reads them, which the server never did.

**The cron switches itself off** after 60 days without a commit (GitHub's rule
for public repos). The 120 days of day files cover that gap; re-enable it
under Actions → Static copy when it happens.

**To try it locally:** `BASE_PATH=/album-club npm run build-static`, then the
`static` entry in `.claude/launch.json` (or
`node scripts/serve-static.mjs /album-club`) and open
http://localhost:4173/album-club/. The build works in a scratch copy of the
repo and writes only `out/`, so it is safe in a shared checkout.

**When the real site comes back**, nothing needs undoing: without
`STATIC_EXPORT` the build is the server build. Turn Pages off (Settings →
Pages) or keep it as a mirror. If you keep it, its numbers stay per-browser.

## The data, and where the copies are

The community data (ratings, vibes, votes) lived only in the SQLite database
on the volume. **The final copy is
`data/backups/2026-10-31/aotd-2026-10-31.db`, on the owner's Mac only**,
because `data/` is gitignored. Every row is an album or puzzle key, a score
or pick, and a timestamp. There are no IPs and no names, so a copy kept
anywhere else exposes no one. It passed `integrity_check`, and it holds:

| table              | rows |
| ------------------ | ---- |
| `ratings`          | 1    |
| `vibes`            | 1    |
| `guess_stats`      | 1    |
| `playlist_votes`   | 2    |
| `soundtrack_votes` | 3    |
| `matchup_votes`    | 0    |

The same snapshot is a GitHub Actions artifact, `aotd-db-41196789887`, which
expires on **2027-01-29**. If the Mac copy is lost after that date, so is the
data.

Starting with an empty database loses only the rows above. The app creates
`aotd.db` by itself on first start.

## Secrets that are not in the repo

- **The local `.env`** holds `GENIUS_ACCESS_TOKEN`, `LASTFM_API_KEY` and
  `YOUTUBE_API_KEY`. Only the data scripts use them; the site runs without
  any of them. `.env.example` says where each key comes from. Moving to a new
  machine means copying `.env` by hand, or making new keys.
- **The Railway service's variables** were `BACKUP_TOKEN` and
  `VOTE_RETENTION_DAYS`. `VOTE_RETENTION_DAYS` defaults to 365 when unset
  (`lib/db.js`). `RAILWAY_VOLUME_MOUNT_PATH` and `RAILWAY_PUBLIC_DOMAIN` are
  injected by Railway itself.
  - On any other host, set `DATA_DIR` to a persistent folder.
  - Set `SITE_URL` to the site's address, or the Open Graph card points at
    the wrong one.
- **The GitHub repo secrets** `BACKUP_URL` and `BACKUP_TOKEN` are still set.
  Nobody can read the token back out of GitHub or a deleted service, so on a
  return make a new long random token. Set it in both places
  (`docs/project.md` → Database Backups).

## Bringing it back, step by step

1. **Install and check locally.** You need Node 20.12 or later; CI uses
   Node 22.

   ```bash
   npm ci
   npm run lint
   npm test
   npm run build
   npm run eval-site
   ```

   The dependency ranges are caret ranges (`next ^16.5.3`, `react ^19.0.0`).
   `npm ci` installs exactly the versions in `package-lock.json`, so it
   builds what shipped. Only run `npm install` when choosing to upgrade.

2. **Host it.** On Railway, use a service from the GitHub repo. The build
   command is `npm run build` and the start command is `npm start`
   (`next start`). Attach a volume.
   - Pushing to `master` auto-deploys again only once the service is
     connected to the repo.
   - Until then, `CLAUDE.md`'s "pushing to master deploys production" does
     not hold.
   - Check a deploy with `GET /api/health`: it should show the commit SHA and
     `volumeMounted: true`.

3. **Restore the database (optional).** Put the backup on the volume as
   `aotd.db` before the first visitor, or skip this step and start empty. On
   Railway, one route is `railway ssh` into the running service and writing
   the file into the mount path. **This step has not been tried here.**
   Afterwards, read a rating back on the site to confirm it worked.

4. **The domain.** littlealbumclub.net depends on its registration. The
   registrar is not recorded in this repo. If it lapses, change the live domain
   in `app/layout.js` and set `SITE_URL`.
   - **The contact address.** The footer used to link to rainbowpudding at this
     domain. The domain has no MX record (checked 2026-12-23 and 12-26), so
     that mail was lost and the link came out. To put one back, set up mail for
     the domain, send a test, then restore the footer line from git history
     (`app/ForumPage.js`, before 2026-12-26). Its envelope icon is still in the
     icon font.

5. **The tabs that frame other deploys.** The Dead Air tab frames
   `https://dead-air-2dx.pages.dev/`, from the separate `dead-air` repo
   (`app/ForumPage.js`, `DEAD_AIR_URL`), on Cloudflare Pages' free plan since
   2026-12-10 (it was `deadair.littlealbumclub.net` on Railway before). The
   game allows framing from `ldonald067.github.io` and `littlealbumclub.net`
   (its `scripts/headers.mjs`). The Cozy shelf's _Night Desk
   Terrarium_ frames `https://pixelfun.littlealbumclub.net/`, the `cozyfun`
   service. Each tab shows a broken frame
   until its own deploy is back. The itch.io embeds do not depend on us.

6. **Backups.** Restore the two `schedule` lines in
   `.github/workflows/backup.yml`. Set the new token, then run the workflow
   once by hand. A green run is not proof: check that it uploaded an
   artifact.

7. **Analytics.** GoatCounter (littlealbumclub.goatcounter.com) is its own
   account, and the script tag is in `app/layout.js`.

## What will have drifted, and how to find it

The site is driven by the date, so the rotation, the weekly poster costumes
and Halloween week all carry on by themselves. What does not keep is
everything that points outside:

- **Videos die.** Run `npm run audit-youtube-ids`. It is read-only, takes
  about 4 minutes, and exits 1 on a dead, clipped or wrong-album id.
- **Covers break.** Run `npm run audit-covers` (about 1 minute).
- **The full-album refetch was finished and applied on 2026-12-11**
  (`docs/STATUS.md`, open item 3). Whole-album videos die like any others,
  so the audit above is how to find the ones that have gone.
- **The pinned schedule** covers days through `pinnedThrough` in
  `lib/schedule.json`. Days after that are
  worked out from the catalog, the same as before. Run `npm run pin-schedule`
  with the first catalog edit, as always.

## Running on Railway: what was learned (to 2026-11)

Moved here from `docs/STATUS.md` on 2026-12-20, as they stood at the pause.
They describe the server deploy, and hold again once it is back.

- **DB persistence:** a Railway volume is attached; `lib/db.js` writes to
  `RAILWAY_VOLUME_MOUNT_PATH`. Data survives deploys (verified).
- **Backups:** `GET /api/backup` (Bearer token only) is pulled daily by
  `.github/workflows/backup.yml` into a 90-day artifact. Checked 2026-10-20:
  every run succeeds and uploads a real SQLite file. The cron says 06:00 UTC;
  GitHub starts it a few hours late. Details in `docs/project.md` → Database
  Backups.
- **Deploy "crashed" notifications: rare, not gone.** `instrumentation.js`
  exits 0 on SIGTERM, which is why these stopped being routine after 2026-07.
  One still arrived on 2026-08-13. **What the evidence supports:** the exit
  code alone does not predict them. The `npm error ... signal SIGTERM` line
  prints after `Stopping Container` on _every_ rollout — it is the `npm`/`sh`
  wrapper, not Node — yet four deploys that day produced one email. **What is
  only a hypothesis:** that overlapping deploys trigger it (the flagged
  container died 53s in while a second push's deploy overlapped it — one
  correlated event, never isolated). Three practices follow regardless:
  - **Batch commits; don't push twice within a few minutes.**
  - **Leave the notification on.** Muting is the only option that can hurt.
  - **Judge health by `GET /api/health` with a climbing `uptimeSeconds`**,
    never by log severity — Railway tags all stderr `error`. A single-replica
    deploy has a real few-second 502 gap mid-swap.
  - **A push can fail to start a deploy.** `3dba7b9` (2026-10-20) got no
    deployment at all — not waiting, not skipped — though CI passed; the
    next push deployed normally in under five minutes and carried it. If
    `/api/health` has not shown a new SHA after ~5 minutes, look at the
    service's deployments (the `railway` MCP's `list-deployments`) before
    assuming a slow build. Railway's GitHub check suite always reads
    "queued", so it is no signal.

  **If a crash email ever follows a single isolated deploy, that refutes the
  timing hypothesis — it does not confirm any replacement.** One candidate fix
  is verified and deliberately shelved: starting without the npm/sh wrapper
  (`node node_modules/next/dist/bin/next start`, serves correctly and exits 0
  on a real SIGTERM, checked locally 2026-08-13). It changes the production
  start path to chase a mechanism the evidence does not support.

- **Server Action probe traffic is external and inert.** Bursts of
  `Failed to find Server Action "x"` in the deploy logs are a scanner
  fingerprinting Next.js. This app defines **no** server actions and has no
  middleware, so the request dies at the manifest lookup. It stops being inert
  the day a server action is added.
- **Railway agent tooling is installed.** The `use-railway` skill and a local
  `railway mcp` server authenticate through the existing CLI login. `get_logs`
  needs an explicit `service_id` when you also pass a `deployment_id`. **Both
  repos live in one Railway project** — `album-club` and `cozyfun`. The server
  also exposes destructive tools (`remove_volume` would target the SQLite
  volume); do not call that class without asking.

## Working on it with Claude again

`CLAUDE.md`, `.claude/settings.json`, the hooks and the skills in
`.claude/skills/` are all in git. The per-machine memory under `~/.claude/`
is not, but everything it held that matters is in `docs/STATUS.md`. A new
session should read this file, then `docs/STATUS.md`.
