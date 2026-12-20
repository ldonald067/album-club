/**
 * Build the static copy of the site into out/: plain files, no server, for
 * GitHub Pages (docs/restart.md → the static copy).
 *
 * Usage:
 *   node scripts/build-static.mjs                       # site at the root
 *   BASE_PATH=/album-club node scripts/build-static.mjs # GitHub Pages path
 *   SITE_URL=https://… …                                # for the social card
 *
 * A static export cannot contain the API routes, and Next refuses a page that
 * says force-dynamic. Both are right for the server build, so neither is
 * edited in the repo: this copies the working tree into a scratch folder,
 * deletes app/api there, swaps force-dynamic for force-static there, builds
 * there with STATIC_EXPORT=1 (next.config.mjs), and copies out/ back. The
 * checkout this runs in is never touched apart from out/, which matters here
 * because several sessions can share it (CLAUDE.md).
 *
 * What the API did is answered in the browser instead (lib/local-api.js).
 * What the server knew — which day it is — is written ahead: one JSON file
 * per day for DAYS_AHEAD days (app/StaticDay.js moves the page on to the
 * visitor's day from them), and aired.json for the cue sheet.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/* How far ahead the day files run. The daily build refreshes them; this is
   how long the site stays on the right record if the build stops entirely
   (GitHub turns scheduled workflows off after 60 days without a commit). */
const DAYS_AHEAD = 120;

const repo = process.cwd();
const basePath = (process.env.BASE_PATH || "").replace(/\/$/, "");
const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { stdio: "inherit", ...opts });

// 1. A scratch copy: tracked files plus untracked ones git does not ignore
const build = fs.mkdtempSync(path.join(os.tmpdir(), "aotd-static-"));
const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { cwd: repo, encoding: "utf8" },
)
  .split("\0")
  .filter((f) => f && fs.existsSync(path.join(repo, f)));
for (const file of files) {
  const dest = path.join(build, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(repo, file), dest);
}
// node_modules is a copy, not a link: Next resolves packages from the real
// path, and a link out of the folder confuses its root. -c clones on APFS.
run("cp", [
  ...(process.platform === "darwin" ? ["-c"] : []),
  "-R",
  path.join(repo, "node_modules"),
  path.join(build, "node_modules"),
]);
console.log(`Building the static copy in ${build}`);

// 2. The two things a static export cannot hold
fs.rmSync(path.join(build, "app", "api"), { recursive: true, force: true });
const DYNAMIC = 'export const dynamic = "force-dynamic";';
let swapped = 0;
for (const file of fs.readdirSync(path.join(build, "app"), {
  recursive: true,
})) {
  if (!file.endsWith(".js")) continue;
  const full = path.join(build, "app", file);
  const source = fs.readFileSync(full, "utf8");
  if (!source.includes(DYNAMIC)) continue;
  fs.writeFileSync(
    full,
    source.replace(DYNAMIC, 'export const dynamic = "force-static";'),
  );
  swapped++;
}
if (swapped === 0) {
  throw new Error(
    "No page said force-dynamic. The build would not be the site as served; check this script against app/.",
  );
}
// robots.txt and the sitemap say nothing, which a server reads as dynamic
for (const file of ["robots.js", "sitemap.js"]) {
  fs.appendFileSync(
    path.join(build, "app", file),
    '\nexport const dynamic = "force-static";\n',
  );
}

// The scratch copy goes whether the build works or not
process.on("exit", () => fs.rmSync(build, { recursive: true, force: true }));

// 3. Build
run("npm", ["run", "build"], {
  cwd: build,
  env: {
    ...process.env,
    STATIC_EXPORT: "1",
    NEXT_PUBLIC_STATIC_EXPORT: "1",
    NEXT_PUBLIC_BASE_PATH: basePath,
    SITE_URL: process.env.SITE_URL || "",
    NEXT_TELEMETRY_DISABLED: "1",
  },
});

// 4. What the server knew about the days, written ahead
const out = path.join(build, "out");
const lib = (name) => import(pathToFileURL(path.join(build, "lib", name)).href);
const { dayProps } = await lib("page-props.js");
const { getAiredAlbums, FIRST_RECORDED_DAY } = await lib("daily-picks.js");
const shift = (key, days) =>
  new Date(Date.parse(`${key}T12:00:00Z`) + days * 86400000)
    .toISOString()
    .slice(0, 10);
const today = new Date().toISOString().slice(0, 10);
const last = shift(today, DAYS_AHEAD);
fs.mkdirSync(path.join(out, "days"), { recursive: true });
let written = 0;
for (let key = shift(today, -1); key <= last; key = shift(key, 1)) {
  fs.writeFileSync(
    path.join(out, "days", `${key}.json`),
    JSON.stringify(dayProps(key, { archive: true })),
  );
  written++;
}
fs.writeFileSync(
  path.join(out, "aired.json"),
  JSON.stringify(getAiredAlbums(FIRST_RECORDED_DAY, last)),
);
// GitHub Pages would hide _next/ from Jekyll otherwise
fs.writeFileSync(path.join(out, ".nojekyll"), "");

// The social cards. The export writes each one as a file named
// opengraph-image, with no extension, and GitHub Pages types a file by its
// extension: it served the cards as application/octet-stream. Each card
// takes .png, and the pages and their payloads point at the new name.
let cards = 0;
for (const file of fs.readdirSync(out, { recursive: true })) {
  const full = path.join(out, file);
  if (path.basename(file) === "opengraph-image") {
    fs.renameSync(full, `${full}.png`);
    cards++;
  } else if (/\.(html|txt)$/.test(file)) {
    const source = fs.readFileSync(full, "utf8");
    if (source.includes("/opengraph-image?")) {
      fs.writeFileSync(
        full,
        source.replaceAll("/opengraph-image?", "/opengraph-image.png?"),
      );
    }
  }
}
if (cards === 0) {
  throw new Error(
    "No opengraph-image in out/. The cards moved; check this script against the export.",
  );
}

// 5. Back into the checkout
const target = path.join(repo, "out");
fs.rmSync(target, { recursive: true, force: true });
run("cp", ["-R", out, target]);
console.log(
  `\nStatic copy in out/ (base path "${basePath || "/"}"): ${written} day files, through ${last}.`,
);
