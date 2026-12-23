---
name: deploy
description: Build and deploy the Album Of The Day Club site
disable-model-invocation: true
---

# Deploy

The site is a free static copy at https://ldonald067.github.io/album-club/, and **every push to `master` deploys it** (`.github/workflows/pages.yml`, "Static copy"). "Deploying" means verifying the build, then pushing. The Railway server has been offline since 2026-11-03; bringing it back, and checking its deploys, is in `docs/restart.md`.

## Steps

1. Run the full gate — `npm run lint && npm test && npm run build`, plus
   `npm run eval-site` for anything touching album or lyric data, and
   `BASE_PATH=/album-club npm run build-static` for anything touching pages,
   assets or the API. The build alone has passed changes that threw at runtime
2. If any of them fails, show the errors and stop — do NOT push. The Pages
   deploy does not wait for the "Build" workflow, so a push that fails its
   checks still goes live
3. If they pass, report the build output (the route table)
4. Confirm with the user, then push to `master` (or merge the PR)
5. **Verify the deploy by its run, not by eye.** "Static copy" and "Build"
   should both finish green on the commit you pushed:

   ```sh
   gh run list --limit 4
   ```

6. Then smoke-test https://ldonald067.github.io/album-club/ — the page loads,
   today's album renders, rate/vibe respond, and the console has no errors.
   Every tab is a route (`app/sections.js`: `/`, `/soundtrack`, `/cozy`,
   `/dead-air`, `/archive`, `/stats`, `/faq`); check the one you changed

## Notes

- Three GitHub Actions workflows: `build.yml` runs `npm ci`, lint, tests, `eval-site` and the server build on PRs and pushes to `master`; `pages.yml` builds and deploys the static copy on each push and once a day; `backup.yml` is manual only while Railway is offline
- The static copy has no server and no database: votes stay in each visitor's browser, and `/api/health` does not exist there
- Once Railway is back, the SQLite database (`data/aotd.db`) **only survives deploys because a volume is mounted at the service's `data/` path**. If `/api/health` ever reads `volumeMounted: false`, stop and fix that before pushing anything, because the next deploy wipes every community rating and vote
