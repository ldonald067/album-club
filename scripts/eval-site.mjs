import fs from "node:fs";
import path from "node:path";
import { SOUNDTRACK_OVERRIDES } from "../lib/soundtrack-corner-data.js";
import { SECTIONS } from "../app/sections.js";
import { catalogFingerprint } from "../lib/catalog-fingerprint.js";
import { MAX_TRACKS } from "../lib/vinyl-bands.js";
import { titlesAgree } from "../lib/title-match.js";
import {
  buildSoundtrackCorner,
  getAngleLabel,
} from "../lib/soundtrack-corner.js";

const rootDir = process.cwd();

const albumsPath = path.join(rootDir, "lib", "albums.json");
const lyricsPath = path.join(rootDir, "lib", "lyrics.json");
const factsPath = path.join(rootDir, "lib", "album-facts.json");
const soundtrackDataPath = path.join(
  rootDir,
  "lib",
  "soundtrack-corner-data.js",
);
const forumPagePath = path.join(rootDir, "app", "ForumPage.js");
const homePagePath = path.join(rootDir, "app", "page.js");
const ogImagePath = path.join(rootDir, "app", "opengraph-image.js");
const soundtrackCornerPath = path.join(rootDir, "app", "SoundtrackCorner.js");
const sceneBoardPath = path.join(rootDir, "app", "SceneBoard.js");
const sectionPagePath = path.join(rootDir, "app", "section-page.js");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function getAlbumKey(album) {
  return `${album.artist} - ${album.title}`.toLowerCase();
}

function getSoundtrackOverrideKeys(source) {
  return new Set(
    [...source.matchAll(/^  "([^"]+::[^"]+)": \{/gm)].map((match) => match[1]),
  );
}

function getSoundtrackOverrideKey(album) {
  return `${album.artist}::${album.title}`;
}

function formatPercent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function groupCounts(items, getKey) {
  const counts = new Map();

  for (const item of items) {
    const key = getKey(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return [...counts.entries()].sort((left, right) => right[1] - left[1]);
}

/* Mirrors scripts/fetch-album-facts.mjs. Deliberately a copy rather than an
   import: this exists to catch the fetcher's output being wrong, and a check
   that shares its subject's code cannot do that if the shared part is the bug. */
function getDecadeLabel(year) {
  return `${Math.floor(year / 10) * 10}s`;
}

function getGenreFamily(genre) {
  const value = String(genre || "").toLowerCase();

  if (/(hip-hop|hip hop|rap|trap)/.test(value)) return "Hip-Hop / Rap";
  if (/(jazz|bossa|fusion|bebop|swing)/.test(value)) return "Jazz";
  if (/(folk|country|americana|bluegrass|alt-country|chamber folk)/.test(value))
    return "Folk / Country";
  if (/(r&b|soul|funk|disco|neo-soul)/.test(value)) return "Soul / R&B / Funk";
  if (
    /(electronic|idm|ambient|house|techno|dance|synth|hyperpop|lofi|downtempo|trip-hop|french house|electropop)/.test(
      value,
    )
  ) {
    return "Electronic";
  }
  if (/(metal|hardcore|punk|emo|grind|post-hardcore)/.test(value))
    return "Heavy / Punk";
  if (
    /(classical|orchestral|soundtrack|anime|cinematic|score|piano)/.test(value)
  )
    return "Scores / Classical";
  if (/(pop|k-pop|art pop|synth-pop|city pop)/.test(value)) return "Pop";
  if (
    /(rock|indie|shoegaze|grunge|post-punk|new wave|britpop|gothic|garage|madchester|dream pop)/.test(
      value,
    )
  ) {
    return "Rock / Indie";
  }

  return "Other";
}

function printSection(title) {
  console.log(`\n${title}`);
  console.log("-".repeat(title.length));
}

function printGuardrail(pass, label, detail) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}`);
  console.log(`  ${detail}`);
  return pass ? 0 : 1;
}

const albums = readJson(albumsPath);
const lyrics = readJson(lyricsPath);
const albumFacts = fs.existsSync(factsPath) ? readJson(factsPath) : {};
const soundtrackSource = readText(soundtrackDataPath);
const forumSource = readText(forumPagePath);
const homePageSource = readText(homePagePath);
const soundtrackCornerSource = readText(soundtrackCornerPath);
const sceneBoardSource = readText(sceneBoardPath);
const sectionPageSource = readText(sectionPagePath);
// The tab titles and the per-day props moved out of section-page.js so the
// static copy can share them (app/section-copy.js, lib/page-props.js)
const sectionCopySource = readText(
  path.join(rootDir, "app", "section-copy.js"),
);
const pagePropsSource = readText(path.join(rootDir, "lib", "page-props.js"));
const layoutSource = readText(path.join(rootDir, "app", "layout.js"));

const recognizableAlbums = albums.filter((album) => album.recognizable);
const lyricKeys = new Set(Object.keys(lyrics).map((key) => key.toLowerCase()));
const albumsWithLyrics = recognizableAlbums.filter((album) =>
  lyricKeys.has(getAlbumKey(album)),
);
const albumsWithYoutube = recognizableAlbums.filter((album) => album.youtubeId);
const albumsWithCover = recognizableAlbums.filter((album) => album.image);
const soundtrackOverrideKeys = getSoundtrackOverrideKeys(soundtrackSource);
const soundtrackCoveredAlbums = albums.filter((album) =>
  soundtrackOverrideKeys.has(getSoundtrackOverrideKey(album)),
);
const soundtrackCoveredRecognizable = recognizableAlbums.filter((album) =>
  soundtrackOverrideKeys.has(getSoundtrackOverrideKey(album)),
);

const decadeCounts = groupCounts(albums, (album) => getDecadeLabel(album.year));
const genreFamilyCounts = groupCounts(albums, (album) =>
  getGenreFamily(album.genre),
);

let failures = 0;

console.log("Album Of The Day Club - Site Eval");
console.log("=================================\n");

printSection("Album pool");
console.log(
  `Total albums: ${albums.length} (${recognizableAlbums.length} recognizable, ${formatPercent(
    recognizableAlbums.length / albums.length,
  )})`,
);
console.log(
  `Decade spread: ${decadeCounts.length} decades represented (${decadeCounts
    .slice(0, 5)
    .map(([decade, count]) => `${decade}: ${count}`)
    .join(", ")})`,
);
console.log(
  `Broad genre spread: ${genreFamilyCounts.length} families (${genreFamilyCounts
    .slice(0, 6)
    .map(([family, count]) => `${family}: ${count}`)
    .join(", ")})`,
);

printSection("Game source coverage");
console.log(
  `Guess / scramble pool: ${recognizableAlbums.length} recognizable albums`,
);
console.log(
  `Cover Challenge pool: ${albumsWithCover.length}/${recognizableAlbums.length} recognizable albums (${formatPercent(
    albumsWithCover.length / recognizableAlbums.length,
  )})`,
);
console.log(
  `Heardle pool: ${albumsWithYoutube.length}/${recognizableAlbums.length} recognizable albums (${formatPercent(
    albumsWithYoutube.length / recognizableAlbums.length,
  )})`,
);
console.log(
  `Lyric Challenge pool: ${albumsWithLyrics.length}/${recognizableAlbums.length} recognizable albums (${formatPercent(
    albumsWithLyrics.length / recognizableAlbums.length,
  )})`,
);

printSection("Soundtrack Corner");
console.log(
  `Curated overrides: ${soundtrackCoveredAlbums.length}/${albums.length} (${formatPercent(
    soundtrackCoveredAlbums.length / albums.length,
  )})`,
);
console.log(
  `Recognizable coverage: ${soundtrackCoveredRecognizable.length}/${recognizableAlbums.length} (${formatPercent(
    soundtrackCoveredRecognizable.length / recognizableAlbums.length,
  )})`,
);

printSection("Override structure");
{
  const albumTitles = new Set(albums.map((album) => album.title));
  const catalogKeys = new Set(
    albums.map((album) => `${album.artist}::${album.title}`),
  );
  /* Ask the generator whether a key is real rather than keeping a second copy
     of the list here — a hand-maintained duplicate drifts the moment someone
     adds an angle. getAngleLabel also proves the key resolves to a label, which
     is what the UI actually renders. */
  const structureProblems = [];
  for (const [key, override] of Object.entries(SOUNDTRACK_OVERRIDES)) {
    if (!catalogKeys.has(key)) {
      structureProblems.push(`key does not match any album: ${key}`);
    }
    for (const rec of override.recommendations || []) {
      if (!albumTitles.has(rec.title)) {
        structureProblems.push(`rec not in catalog (${key}): ${rec.title}`);
      }
    }
    for (const angle of override.extraAngles || []) {
      if (!getAngleLabel(angle.key) || !angle.title || !angle.body) {
        structureProblems.push(`bad extra angle (${key}): ${angle.key}`);
      }
    }
    for (const medium of ["game", "film", "tv"]) {
      if (override.cards && !override.cards[medium]?.body) {
        structureProblems.push(`missing ${medium} card body (${key})`);
      }
    }
    // The club's call is the one-visitor corner's opponent: a hand-written
    // corner without one would silently fall back to "no club call today"
    const call = override.clubCall;
    if (
      !["game", "film", "tv"].includes(call?.pick) ||
      !call.why ||
      call.why.length > 120
    ) {
      structureProblems.push(`missing or bad clubCall (${key})`);
    }
  }
  structureProblems.forEach((problem) => console.log(`  ! ${problem}`));
  failures += printGuardrail(
    structureProblems.length === 0,
    "Curated overrides are structurally sound",
    "Bad keys or dangling recommendations silently vanish at runtime — catch them here.",
  );
}

printSection("Rendered corners");
{
  /* Everything above this section inspects the curated overrides as data. That
     left the 290 generated corners — the tier most visitors actually meet —
     with no check at all, and two faults shipped behind it: a doubled article
     in 33 bridge notes, and duplicate "Listen next" reasons in 63% of
     generated corners (11% printed the same sentence three times in one view).
     Both are obvious on sight and invisible to a structural read, so render
     every album and read the output. */
  const renderProblems = [];

  for (const album of albums) {
    const corner = buildSoundtrackCorner(album);
    const label = `${album.artist} - ${album.title}`;

    const reasons = corner.recommendations.map((rec) => rec.reason);
    if (new Set(reasons).size !== reasons.length) {
      renderProblems.push(`repeated recommendation reason (${label})`);
    }

    const prose = [
      corner.intro,
      corner.kicker,
      corner.bridgeNote,
      ...corner.cards.flatMap((card) => [card.title, card.body]),
      ...corner.extraAngles.flatMap((angle) => [angle.title, angle.body]),
      ...corner.listenFor,
      ...reasons,
    ].join(" \n ");

    const doubled = prose.match(/\b(the|a|an)\s+\1\b/i);
    if (doubled) {
      renderProblems.push(`doubled article "${doubled[0]}" (${label})`);
    }

    if (corner.cards.length !== 3 || corner.cards.some((card) => !card.body)) {
      renderProblems.push(`incomplete pitch cards (${label})`);
    }
    if (
      corner.extraAngles.length !== 2 ||
      corner.extraAngles.some((angle) => !getAngleLabel(angle.key))
    ) {
      renderProblems.push(`bad extra angles (${label})`);
    }
    if (corner.listenFor.length < 3) {
      renderProblems.push(`thin listen-for list (${label})`);
    }
    if (corner.recommendations.length !== 3) {
      renderProblems.push(`wrong recommendation count (${label})`);
    }
  }

  renderProblems
    .slice(0, 5)
    .forEach((problem) => console.log(`  ! ${problem}`));
  failures += printGuardrail(
    renderProblems.length === 0,
    "Every corner renders clean copy",
    renderProblems.length
      ? `${renderProblems.length} rendered corner problem(s) across ${albums.length} albums`
      : `All ${albums.length} corners render three distinct reasons and clean prose.`,
  );
}

{
  /* Three phrases used to appear in 290 of 290 generated corners — the intro's
     "feels built for scene work", the bridge's "stay louder than generic
     background mood", and "lands best on screen when". Card-title collisions
     are invisible at one album a day; a phrase in every corner is what a daily
     visitor actually meets. Seeded frame pools fixed it, and this keeps a pool
     from quietly collapsing back to a single entry.

     Counted as word runs, not sentences. Every one of those three sat *inside*
     a sentence that was unique per album ("OK Computer by Radiohead feels built
     for scene work"), so a sentence-level check passes a collapsed pool — the
     first version of this guardrail did exactly that and had to be rewritten.

     Intro and bridge only. The pitch cards keep a fixed skeleton on purpose
     ("If X scored Y, it would be the part where Z"); it is grammar, not a
     claim, and holding it to this ceiling would flag the template itself.

     The ceiling is the largest decade bucket rather than a fixed percentage.
     The decade vibe line legitimately lands once per album of its decade, so it
     sits exactly at the bucket size and nothing honest exceeds it; a fixed
     threshold would either flag it or drift as the catalog's spread changes. */
  const SHINGLE = 6;
  const generatedAlbums = albums.filter(
    (album) => !SOUNDTRACK_OVERRIDES[getSoundtrackOverrideKey(album)],
  );
  const decadeBuckets = new Map();
  const phraseAlbums = new Map();

  for (const album of generatedAlbums) {
    const decade = getDecadeLabel(album.year);
    decadeBuckets.set(decade, (decadeBuckets.get(decade) || 0) + 1);

    const corner = buildSoundtrackCorner(album);
    const words = `${corner.intro} ${corner.bridgeNote}`
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const phrases = new Set();

    for (let i = 0; i + SHINGLE <= words.length; i += 1) {
      phrases.add(words.slice(i, i + SHINGLE).join(" "));
    }
    for (const phrase of phrases) {
      phraseAlbums.set(phrase, (phraseAlbums.get(phrase) || 0) + 1);
    }
  }

  const ceiling = Math.max(...decadeBuckets.values());
  const ranked = [...phraseAlbums.entries()].sort(
    (left, right) => right[1] - left[1],
  );
  const overused = ranked.filter(([, count]) => count > ceiling);

  overused
    .slice(0, 3)
    .forEach(([phrase, count]) => console.log(`  ! ${count}x "${phrase}"`));

  failures += printGuardrail(
    overused.length === 0,
    "No phrase shows up in every corner",
    overused.length
      ? `${overused.length} phrase(s) exceed the ${ceiling}-album ceiling — an intro or bridge frame pool has collapsed`
      : `Most repeated intro/bridge phrase runs ${ranked[0][1]}/${generatedAlbums.length} ("${ranked[0][0]}"), under the ${ceiling}-album decade ceiling.`,
  );
}

printSection("Album facts");
{
  /* scripts/fetch-album-facts.mjs sources these from MusicBrainz and refuses to
     guess, so the file is partial by design — the catalog's DJ sets, radio
     mixes and curated playlists have no MusicBrainz release group at all. What
     is here has to be right, though: it is the only thing on the page stated as
     fact rather than as a reading. */
  const catalogByKey = new Map(
    albums.map((album) => [`${album.artist}::${album.title}`, album]),
  );
  const factProblems = [];
  const factNotes = [];

  for (const [key, facts] of Object.entries(albumFacts)) {
    const album = catalogByKey.get(key);

    if (!album) {
      factProblems.push(`not in the catalog: ${key}`);
      continue;
    }
    if (!(facts.tracks >= 1 && facts.tracks <= 60)) {
      factProblems.push(`implausible track count (${key}): ${facts.tracks}`);
    }
    if (!(facts.runtimeMinutes >= 5 && facts.runtimeMinutes <= 300)) {
      factProblems.push(
        `implausible runtime (${key}): ${facts.runtimeMinutes}`,
      );
    }
    if (facts.longestMinutes > facts.runtimeMinutes) {
      factProblems.push(`longest track exceeds the runtime (${key})`);
    }
    if (Math.abs((facts.releaseYear || 0) - album.year) > 1) {
      factProblems.push(
        `year drift (${key}): catalog ${album.year}, MusicBrainz ${facts.releaseYear}`,
      );
    }
    if (!facts.types?.length) {
      factProblems.push(`no release type (${key})`);
    }
    /* Reported, deliberately not failed. Release titles carry edition text that
       group titles do not — "Ready to Die (The Remaster CD and DVD)" — and
       several catalog entries abbreviate a longer real title ("Bon Iver" for
       "Bon Iver, Bon Iver", "Plantasia" for "Mother Earth's Plantasia"). As a
       hard check this fired nine times and eight were benign, which is the
       kind of guardrail people learn to scroll past. The same rule
       (lib/title-match.js) turns a candidate down where it can act on the
       answer: inside the fetcher, before anything is written. */
    if (facts.releaseTitle && !titlesAgree(album.title, facts.releaseTitle)) {
      factNotes.push(`${key} ← "${facts.releaseTitle}"`);
    }
    /* The one that already caught a live fault: "Purple Rain" matched Prince's
       *single* — same name, same year, same artist, score 100, and 3 tracks in
       19 minutes. An album-length record is not that small. */
    if (
      facts.types?.includes("Album") &&
      facts.tracks <= 3 &&
      facts.runtimeMinutes < 25
    ) {
      factProblems.push(
        `album-shaped record is single-sized (${key}): ${facts.tracks} tracks, ${facts.runtimeMinutes} min — probably matched a single`,
      );
    }
  }

  /* The DVD in "CD:12 + DVD:1" is the film, not a thirteenth song, and counting
     it turned Lemonade into a 13-track, 111-minute record. Guarded at the
     source because the resulting numbers look perfectly plausible on their own. */
  const fetcherSource = readText(
    path.join(rootDir, "scripts", "fetch-album-facts.mjs"),
  );
  if (!fetcherSource.includes("VIDEO_FORMATS")) {
    factProblems.push(
      "the fetcher no longer excludes video media — DVD tracks will be counted as songs",
    );
  }
  /* The exclusion existed and one of the two code paths ignored it: the fetch
     path counted a raw media flatMap while the refresh path used trackCount(),
     so Colors Live stored 8 CD tracks plus 14 DVD ones as 22 while its runtime
     counted only the CD. A split like that survives a spot-check, because
     whichever path you happen to test is the one that is right. */
  if (/release\?\.media \|\| \[\]\)\.flatMap/.test(fetcherSource)) {
    factProblems.push(
      "the fetcher counts media directly somewhere instead of through trackCount() — the fetch and refresh paths will disagree about video tracks",
    );
  }

  console.log(
    `Facts coverage: ${Object.keys(albumFacts).length}/${albums.length} albums (${formatPercent(
      Object.keys(albumFacts).length / albums.length,
    )})`,
  );
  factProblems.slice(0, 5).forEach((problem) => console.log(`  ! ${problem}`));
  if (factNotes.length) {
    console.log(
      `  note: ${factNotes.length} entr(y/ies) came from a differently-titled release — usually an edition suffix, worth an eyeball after a refill:`,
    );
    factNotes.slice(0, 3).forEach((note) => console.log(`      ${note}`));
  }
  failures += printGuardrail(
    factProblems.length === 0,
    "Sourced album facts are plausible",
    factProblems.length
      ? `${factProblems.length} problem(s) in lib/album-facts.json`
      : "Track counts, runtimes, longest tracks and years all check out against the catalog.",
  );
}

printSection("UI and API guardrails");
failures += printGuardrail(
  forumSource.includes("Heardle switched formats."),
  "Heardle fallback is explicit",
  "Users should see why the game rolled over instead of getting a silent component swap.",
);
failures += printGuardrail(
  forumSource.includes("Lyric Challenge took the day off."),
  "Lyric fallback is explicit",
  "Lyric mode should explain the swap when no clean source exists.",
);
failures += printGuardrail(
  forumSource.includes("Fresh sheet today.") &&
    forumSource.includes("wake the") &&
    forumSource.includes("board up."),
  "Stats empty state feels authored",
  "The stats board should sound like the site, not a blank admin page.",
);
failures += printGuardrail(
  sceneBoardSource.includes("listenNow.href") &&
    soundtrackCornerSource.includes("recommendation.href"),
  "Soundtrack Corner has clickable exits",
  "The corner should always give people somewhere real to go next.",
);
failures += printGuardrail(
  soundtrackCornerSource.includes("<SceneBoard") &&
    sceneBoardSource.includes("placeAlbum(") &&
    forumSource.includes("placementOn("),
  "The scene board is wired into the corner",
  "Placing the day's album in a scene is the corner's daily ritual, and the home teaser says where it went. Keep both.",
);
/* A daily site whose shared link said the same thing every day. The title, the
   description and the social card all name today's record now, and a link
   pasted into a chat shows what the club is listening to instead of a bare
   URL. Static metadata is the easy thing to drift back to, so it is checked. */
/* A product rule, and the owner feels strongly about it: nothing on this site
   broadcasts what a visitor did on it. Eight buttons were removed on
   2026-08-25 — Share Rating, Share Vibes, five Wordle-style result grids and
   Share My Day — and the risk is not that someone restores them deliberately,
   it is that a future activity ships with "copy your result" as an obvious
   finishing touch. Checked as source text because there is no rendered symptom
   to measure: an absent button looks exactly like a button nobody clicked.

   Scoped on purpose to the client components that hold what a visitor did:
   ForumPage.js, SoundtrackCorner.js since its cue sheet (2026-10-21), and
   SceneBoard.js, whose finished poster (2026-12-27) is the most share-shaped
   thing on the site. The Open Graph card and the twitter: tags in app/layout.js and
   app/page.js are not sharing under this rule — they carry today's album and
   nothing about any visitor — so they are deliberately outside what this
   checks. */
{
  const activitySources = [
    ["ForumPage.js", forumSource],
    ["SoundtrackCorner.js", soundtrackCornerSource],
    ["SceneBoard.js", sceneBoardSource],
  ];
  const sharingSignals = [
    ["ShareResultButton", "the removed share-result component is back"],
    ["navigator.clipboard", "a clipboard copy of user activity is back"],
    ["navigator.share", "a Web Share call, a share button in another shape"],
    ["share-btn", "the share button style is back"],
  ].flatMap(([needle, problem]) =>
    activitySources
      .filter(([, source]) => source.includes(needle))
      .map(([file]) => `${problem} (${file})`),
  );

  sharingSignals.forEach((problem) => console.log(`  ! ${problem}`));
  failures += printGuardrail(
    sharingSignals.length === 0,
    "Nothing on the site shares what a visitor did",
    sharingSignals.length
      ? `${sharingSignals.length} sharing signal(s) — see the non-negotiable in CLAUDE.md`
      : "No share buttons, clipboard copies or result grids. This is deliberate; see CLAUDE.md.",
  );
}

failures += printGuardrail(
  homePageSource.includes("export function generateMetadata") &&
    sectionCopySource.includes("album.title") &&
    sectionPageSource.includes("sectionCopy(key, album)") &&
    sectionPageSource.includes("openGraph"),
  "A shared link names the day's album",
  "app/page.js must export generateMetadata and app/section-page.js must build the title, description and card from today's album (copy in app/section-copy.js) — a daily site whose metadata never changes is a static link.",
);
/* Every tab in the nav is a route now, and this checks that each one is the
   route it claims to be — not merely that a folder exists.

   The first version only ran existsSync, and an adversarial review showed what
   that misses: copy app/stats/page.js to app/history/page.js without touching
   its two "stats" literals and you get a live /history whose nav highlights
   nothing and whose body and metadata are Stats, while this check reports
   success. A route's identity lives in three places — the folder name, the
   sectionMetadata argument and the SectionPage prop — and the failure mode is
   always that they disagree, so all three are compared. The opengraph-image is
   checked with them because image metadata is not inherited by nested
   segments: a tab without that file silently serves a text-only card. */
{
  const problems = [];

  for (const section of SECTIONS) {
    const dir = section.path === "/" ? "" : section.key;
    const pagePath = path.join(rootDir, "app", dir, "page.js");
    if (!fs.existsSync(pagePath)) {
      problems.push(`no app/${dir}/page.js`);
      continue;
    }
    const source = readText(pagePath);
    if (!source.includes(`sectionMetadata("${section.key}")`)) {
      problems.push(
        `app/${dir}/page.js does not call sectionMetadata("${section.key}")`,
      );
    }
    if (!source.includes(`section="${section.key}"`)) {
      problems.push(
        `app/${dir}/page.js does not render section="${section.key}"`,
      );
    }
    if (!fs.existsSync(path.join(rootDir, "app", dir, "opengraph-image.js"))) {
      problems.push(`app/${dir}/ has no opengraph-image.js — text-only card`);
    }
    if (!forumSource.includes(`activeSection === "${section.key}"`)) {
      problems.push(`ForumPage renders nothing for section "${section.key}"`);
    }
  }

  problems.forEach((p) => console.log(`  ! ${p}`));
  failures += printGuardrail(
    problems.length === 0,
    "Every tab is the route it claims to be",
    problems.length
      ? `${problems.length} mismatch(es) between app/sections.js, the route folders and ForumPage`
      : `All ${SECTIONS.length} tabs agree across folder, metadata, rendered section and card.`,
  );
}
failures += printGuardrail(
  fs.existsSync(ogImagePath) &&
    readText(ogImagePath).includes("ImageResponse") &&
    layoutSource.includes("metadataBase"),
  "The social card has an image and an absolute URL",
  "Without app/opengraph-image.js the card is text only; without metadataBase in the layout, og:image resolves relatively and no crawler can fetch it.",
);
failures += printGuardrail(
  soundtrackCornerSource.includes("vibes.total > myVibeCount") &&
    soundtrackCornerSource.includes("rating.total > iRated"),
  "The corner never quotes a room of one",
  "What the club is hearing must subtract the visitor's own rows before calling it a room — the vibes table stores one row per mood, not one per person.",
);
failures += printGuardrail(
  soundtrackCornerSource.indexOf("<SceneBoard") <
    soundtrackCornerSource.lastIndexOf("<ClubNotes") &&
    /<details className="corner-fold">\s*<summary>Read the club/.test(
      soundtrackCornerSource,
    ),
  "The corner is something to do before it is something to read",
  "The scene board comes first and the club's notes stay folded under it. Unfolded, they were three phone screens of reading around one tap.",
);
failures += printGuardrail(
  forumSource.includes("SoundtrackMini") &&
    soundtrackCornerSource.includes("onPlayToday"),
  "Corner and daily loop cross-link both ways",
  "Home should tease the corner; the corner should hand people back to today's game.",
);
/* The guessing games' players are hidden, but YouTube titles an iframe with
   its video's name and iOS opens a video full screen unless told not to.
   Either one gives the answer away, and neither shows in a desktop browser. */
{
  const players = forumSource.match(/new window\.YT\.Player\(/g)?.length ?? 0;
  const inline = forumSource.match(/playsinline: 1/g)?.length ?? 0;
  const hosts = ["heardle-player", "taste-player-a"].filter((id) =>
    new RegExp(`<div\\s+inert[^>]*>\\s*<div id="${id}"`).test(forumSource),
  ).length;
  failures += printGuardrail(
    players > 0 && inline === players && hosts === 2,
    "The hidden players do not give the answer away",
    `${players} players, ${inline} with playsinline, ${hosts} of 2 mount points inert. A screen reader reads the iframe's title otherwise.`,
  );
}
failures += printGuardrail(
  !/totalPlayers > 0/.test(forumSource) &&
    (forumSource.match(/results\.total > 1 \?/g)?.length ?? 0) >= 3,
  "No activity reports a room of one",
  "A single vote is the visitor's own. The split bars and the solve rate wait for a second one.",
);
failures += printGuardrail(
  forumSource.includes("Pick your number and lock it in. No take-backs.") &&
    forumSource.includes("Pick up to 3 moods that actually fit the record.") &&
    forumSource.includes("Start broad, then tighten up."),
  "Core activity prompts have been tuned",
  "Rate / vibe / puzzle copy should feel specific instead of stock filler.",
);

const apiRoutePaths = [
  path.join(rootDir, "app", "api", "rate", "route.js"),
  path.join(rootDir, "app", "api", "vibe", "route.js"),
  path.join(rootDir, "app", "api", "guess", "route.js"),
  path.join(rootDir, "app", "api", "playlist", "route.js"),
  path.join(rootDir, "app", "api", "matchup", "route.js"),
  path.join(rootDir, "app", "api", "stats", "route.js"),
  path.join(rootDir, "app", "api", "soundtrack", "route.js"),
  path.join(rootDir, "app", "api", "soundtrack", "history", "route.js"),
];
const apiSources = apiRoutePaths.map(readText);

failures += printGuardrail(
  apiSources.every((source) => source.includes("jsonNoStore(")),
  "API responses opt out of browser caching",
  "Public routes should stay fresh even when the browser gets overconfident.",
);
failures += printGuardrail(
  apiSources.every((source) => source.includes("jsonRateLimited(")),
  "API routes share rate-limit behavior",
  "429s should consistently send no-store headers and Retry-After guidance.",
);

// ─── Catalog data guardrails ───

// Read the cadence out of lib/albums.js rather than hardcoding 5, so this keeps
// working if the game rotation ever grows or shrinks.
const albumsSource = readText(path.join(rootDir, "lib", "albums.js"));
const gameTypesMatch = albumsSource.match(/const GAME_TYPES = \[([^\]]*)\]/);
const cadence = gameTypesMatch
  ? gameTypesMatch[1].split(",").filter((entry) => entry.trim()).length
  : 0;

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const gamePools = [
  ["recognizable (guess/cover/scramble)", recognizableAlbums.length],
  ["lyric", albumsWithLyrics.length],
  ["heardle", albumsWithYoutube.length],
];
// Guard the mechanism, not the arithmetic. A pool size sharing a factor with the
// cadence is only harmful while the sampler indexes on dayOfYear — that samples
// the pool at a stride of `cadence` and silently collapses variety to
// pool/cadence (80 albums would give 16 a year). Indexing by appearance ordinal
// removes the coupling, so what must never regress is the ordinal indexing.
const samplerUsesOrdinal =
  /const ordinal = Math\.floor\(getDayOfYear\((?:date)?\)/.test(albumsSource) &&
  /order\[ordinal % pool\.length\]/.test(albumsSource);
const coupledPools = gamePools.filter(
  ([, size]) => size > 0 && cadence > 0 && gcd(size, cadence) > 1,
);
failures += printGuardrail(
  samplerUsesOrdinal,
  "Daily-game sampler indexes by appearance ordinal",
  samplerUsesOrdinal
    ? `Pool size cannot interact with cadence ${cadence}.${
        coupledPools.length
          ? ` (${coupledPools.map(([n, s]) => `${n}=${s}`).join(", ")} share a factor with it, which is now harmless.)`
          : ""
      }`
    : `pickRotatingPoolAlbum looks like it indexes on dayOfYear again — that samples each pool at a stride of ${cadence}, so any pool sharing a factor with it loses most of its variety.`,
);

const colorCounts = new Map();
const emojiCounts = new Map();
for (const album of albums) {
  const color = (album.color || "").toLowerCase();
  colorCounts.set(color, (colorCounts.get(color) || 0) + 1);
  emojiCounts.set(album.cover, (emojiCounts.get(album.cover) || 0) + 1);
}
const dupColors = [...colorCounts].filter(([, n]) => n > 1);
const dupEmoji = [...emojiCounts].filter(([, n]) => n > 1);
failures += printGuardrail(
  dupColors.length === 0 && dupEmoji.length === 0,
  "Album accent colors and cover emoji are unique",
  dupColors.length || dupEmoji.length
    ? `Repeated colors: ${dupColors.map(([c]) => c).join(", ") || "none"}. Repeated emoji: ${dupEmoji.map(([e]) => e).join(", ") || "none"}.`
    : `All ${albums.length} albums carry a distinct color and emoji.`,
);

/* Two albums sharing a cover URL reads as a bug to anyone who sees both — and
   it hides a worse one, since a cover fetch that matched the wrong release
   often lands on an image already in use. Boiler Room Berlin and Tokyo shipped
   sharing one for months without anyone noticing. */
const imageCounts = new Map();
for (const album of albums) {
  if (!album.image) continue;
  imageCounts.set(album.image, (imageCounts.get(album.image) || 0) + 1);
}
const sharedImages = [...imageCounts].filter(([, n]) => n > 1);
/* Entries with no correct cover to give, by name and with the reason. The
   hero then shows the emoji on the album's colour. Wrong art is worse than
   none: Berlin wore The Angel's _Boiler Room_ (2000) film score, and every
   other entry here wore someone else's record too (each reason says whose).
   A session or broadcast has no sleeve; its cover is its own video's
   thumbnail, once one is confirmed. Add one only when nothing real exists to
   show — never to skip a fetch. */
const NO_COVER = new Map([
  [
    "Various Artists::Boiler Room: Berlin",
    "no set confirmed for the 2019 night; a session's cover is its own video's thumbnail",
  ],
  [
    "Four Tet::Essential Mix: Four Tet",
    "no Four Tet Essential Mix in 2022 (2010, 2015, 2018, 2026 exist); wore a PinkPantheress remix single",
  ],
  [
    "Solomun::Cercle: Solomun at Théâtre Antique",
    "a 2018 livestream with no release; wore his Cercle Chambord set",
  ],
  [
    "Various Artists::Anjunadeep Edition 400",
    "a radio episode with no release art; wore Anjunadeep Lost Classics 01",
  ],
  [
    "Peggy Gou::BBC Radio 1 Essential Mix: Peggy Gou",
    "a 2018 broadcast with no release art; wore her 2024 album I Hear You",
  ],
  [
    "Khruangbin::KEXP Live Sessions: Khruangbin",
    "a 2025 session with no release art; wore The Universe Smiles Upon You ii",
  ],
  [
    "Lofi Girl::Jazz Vibes",
    "no Lofi Girl release by this name; wore lofi garden's Jazz Vibes (2024)",
  ],
  [
    "jinsang::everything perfect is already here",
    "the title is claire rousay's 2022 album, whose cover it wore; no jinsang release by this name",
  ],
  [
    "Ravi Shankar::Midnight Ragas",
    "no Ravi Shankar release by this name; wore Ragas (1973, with Ali Akbar Khan)",
  ],
  [
    "Liniker::Mãe",
    "no Liniker release by this name; wore an ELSZ single she features on",
  ],
  /* Mood entries are a mood, not a record, so they have no sleeve of their
     own. Generic art that names nothing else (Rain Sounds, 90s R&B Slow Jams)
     stays. These wore a named record by someone else. */
  [
    "Lofi Girl::Calm Lofi Beats to Study To",
    "a stream with no release; wore another artist's Lofi Mix",
  ],
  [
    "Lofi Girl::Homework Radio",
    "a stream with no release; wore Radio Homework & Serpent's Eye's Girl LoFi",
  ],
  [
    "STEEZYASFUCK::Coffee Shop Radio",
    "a stream with no release; wore B.A.P's Coffee Shop",
  ],
  [
    "Shiloh Dynasty::Shiloh Dynasty Collection",
    "a collection with no release; wore Acidgvrl's What Happened to Shiloh Dynasty",
  ],
  [
    "Late Night Vibes::Vespertine Chill Mix",
    "a mix (owner-kept); wore ChrisStM's Late Night Vibes",
  ],
  [
    "Late Night Ambient::Geogaddi Ambient Mix",
    "a mix (owner-kept); wore Sense's Ruminous (Ambient Mix)",
  ],
  [
    "Various Artists::Japanese City Pop Mix",
    "a mood mix; wore the Spider-Man: Into the Spider-Verse soundtrack",
  ],
  [
    "Various Artists::Korean R&B Playlist",
    "a mood mix; wore The Nightmare Before Christmas soundtrack",
  ],
  [
    "Various Artists::French House Mix",
    "a mood mix; wore Mickey Mouse Clubhouse",
  ],
  [
    "Various Artists::Cozy Winter Jazz Mix",
    "a mood mix; wore Christmas Jazz: Instrumental Jazz for the Holidays",
  ],
  [
    "Various Artists::Late Night Drive Playlist",
    "a mood mix; wore the Saiyaara soundtrack",
  ],
  [
    "Various Artists::Sunday Morning Coffee Jazz",
    "a mood mix; wore Sunday Morning Coffee 2: A Tribute to Starbucks",
  ],
  [
    "Various Artists::City Pop Midnight Drive Mix",
    "a mood mix; wore Work Focus: Top Hits",
  ],
]);
const missingImages = albums.filter(
  (album) => !album.image && !NO_COVER.has(`${album.artist}::${album.title}`),
);
/* Production is https, so an http:// cover is mixed content: the browser either
   blocks it or silently upgrades it, and neither shows up in local dev because
   localhost is http itself. Eight coverartarchive.org URLs shipped this way. */
const insecureImages = albums.filter((album) =>
  (album.image || "").startsWith("http://"),
);
failures += printGuardrail(
  sharedImages.length === 0 &&
    missingImages.length === 0 &&
    insecureImages.length === 0,
  "Every album has its own cover image, served over https",
  sharedImages.length || missingImages.length || insecureImages.length
    ? `Shared by more than one album: ${
        sharedImages.map(([url]) => url).join(", ") || "none"
      }. Missing an image: ${
        missingImages.map((a) => `${a.artist} - ${a.title}`).join(", ") ||
        "none"
      }. Insecure http:// URL: ${
        insecureImages.map((a) => `${a.artist} - ${a.title}`).join(", ") ||
        "none"
      }.`
    : `All ${albums.length} albums carry a distinct, populated https image URL, but ${
        NO_COVER.size
      } named in NO_COVER, each with its reason.`,
);

/* A line whose blankable words are all the same word cannot be a puzzle: two
   get hidden, the rest stay printed, and the answer is sitting right there.
   "Okay (Okay, okay, okay)" shipped this way and read as broken rather than
   easy, because the blanks also swallowed the opening bracket. */
const selfRevealingLines = [];
for (const [key, value] of Object.entries(lyrics)) {
  const lines = Array.isArray(value) ? value : value.lines || [];
  for (const line of lines) {
    const words = line
      .split(" ")
      .filter((word) => word.replace(/[^a-zA-Z]/g, "").length > 3);
    const distinct = new Set(
      words.map((word) => word.replace(/[^a-zA-Z]/g, "").toLowerCase()),
    );
    if (distinct.size === 1 && words.length > 2) {
      selfRevealingLines.push(`${key}: "${line}"`);
    }
  }
}
failures += printGuardrail(
  selfRevealingLines.length === 0,
  "No lyric line gives its own answer away",
  selfRevealingLines.length
    ? `Every blankable word is the same, so the answer stays visible: ${selfRevealingLines.join("; ")}`
    : "No stored line repeats a single blankable word throughout.",
);

/* Every light background must resolve through the surface palette, so a skin
   can restyle the whole site by overriding variables. The vintage skin first
   tried enumerating classes and stayed incomplete through two audits — a raw
   hex here is exactly how the next surface escapes a skin unnoticed. Dark
   accent fills (bars, badges) are exempt; they are not surfaces. */
const cssSource = fs.readFileSync(
  path.join(rootDir, "app", "globals.css"),
  "utf-8",
);
const paletteEnd = cssSource.indexOf("VINTAGE SKIN — opt-in");
const cssBeforeSkin =
  paletteEnd === -1 ? cssSource : cssSource.slice(0, paletteEnd);
const rawSurfaces = [];
for (const match of cssBeforeSkin.matchAll(
  /background(?:-color)?:\s*(#[0-9a-fA-F]{3,6})\s*;/g,
)) {
  const hex = match[1].toLowerCase();
  const full =
    hex.length === 4
      ? "#" +
        hex
          .slice(1)
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  const r = parseInt(full.slice(1, 3), 16);
  const g = parseInt(full.slice(3, 5), 16);
  const b = parseInt(full.slice(5, 7), 16);
  // Only light values are "surfaces"; dark fills are decorative.
  if ((r + g + b) / 3 < 200) continue;
  // The palette definitions themselves are where the hexes belong.
  const line = cssBeforeSkin.slice(0, match.index).split("\n").length;
  rawSurfaces.push(`${hex} (globals.css:${line})`);
}
failures += printGuardrail(
  rawSurfaces.length === 0,
  "Light backgrounds go through the surface palette",
  rawSurfaces.length
    ? `Hardcoded light background(s) a skin cannot reach: ${rawSurfaces.join(", ")}. Add a --surface-* token instead.`
    : "No raw light background hexes outside the palette.",
);

/* The daily header tint. Each panel bar mixes the album's own colour into a
   dark ink, and the bar carries white 13px bold text — normal-size text, so
   4.5:1. The mix was raised on 2026-09-24 from a barely-visible 35/25 into
   blue to 70/60 into ink, which passes for every album today at 4.67:1. The
   margin is thin by design (stronger colour is the point), which is exactly
   why it is measured here: the next bright green added to the catalog could
   take it under, and nothing on screen would say so until someone squinted.

   Reads the four tokens out of globals.css rather than copying them, so this
   tracks the real CSS. The light-colour substitution mirrors isLightColor() in
   ForumPage.js: an album whose colour is light by luma is shown with #2a4570,
   because that is what --accent-color actually receives. */
{
  const token = (name) => {
    const m = cssSource.match(new RegExp(`${name}:\\s*([^;]+);`));
    return m ? m[1].trim() : null;
  };
  const pct = (v) => parseFloat(v) / 100;
  const hex3 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const tintTop = pct(token("--header-tint-top"));
  const tintBottom = pct(token("--header-tint-bottom"));
  const inkTop = hex3(token("--header-ink-top"));
  const inkBottom = hex3(token("--header-ink-bottom"));
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = ([r, g, b]) =>
    0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const whiteOn = (c) => 1.05 / (lum(c) + 0.05);
  const mixInto = (c, base, p) => c.map((v, i) => v * p + base[i] * (1 - p));
  const isLight = ([r, g, b]) =>
    (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5;

  let worst = { ratio: Infinity, album: null };
  for (const album of albums) {
    const own = hex3(album.color);
    const accent = isLight(own) ? hex3("#2a4570") : own;
    const ratio = Math.min(
      whiteOn(mixInto(accent, inkTop, tintTop)),
      whiteOn(mixInto(accent, inkBottom, tintBottom)),
    );
    if (ratio < worst.ratio) worst = { ratio, album };
  }
  const tokensFound = [tintTop, tintBottom].every(Number.isFinite);
  failures += printGuardrail(
    tokensFound && worst.ratio >= 4.5,
    "White header text stays readable on every day's tint",
    !tokensFound
      ? "Could not read --header-tint-* / --header-ink-* from globals.css"
      : `Worst day: ${worst.album.artist} — ${worst.album.title} (${worst.album.color}) at ${worst.ratio.toFixed(2)}:1${worst.ratio < 4.5 ? " — under 4.5:1; darken the ink or lower the tint" : ""}.`,
  );
}

// The lyric game blanks words longer than three characters and needs two of
// them to make a two-blank puzzle.
const blankable = (line) =>
  line.split(" ").filter((word) => word.replace(/[^a-zA-Z]/g, "").length > 3)
    .length;
const weakLyricLines = [];
for (const [key, value] of Object.entries(lyrics)) {
  const lines = Array.isArray(value) ? value : value.lines || [];
  for (const line of lines) {
    if (blankable(line) < 2) weakLyricLines.push(`${key}: "${line}"`);
  }
}
// A repeated line is dead weight: the game shows one line per airing, so
// storing the same chorus twice just narrows the variety when an album recurs.
const repeatedLineEntries = [];
const crossAlbumPayloads = new Map();
for (const [key, value] of Object.entries(lyrics)) {
  const lines = Array.isArray(value) ? value : value.lines || [];
  if (new Set(lines).size !== lines.length) repeatedLineEntries.push(key);
  const fingerprint = lines.join("\n");
  if (fingerprint) {
    crossAlbumPayloads.set(
      fingerprint,
      (crossAlbumPayloads.get(fingerprint) || []).concat(key),
    );
  }
}
const sharedPayloads = [...crossAlbumPayloads.values()].filter(
  (keys) => keys.length > 1,
);
failures += printGuardrail(
  repeatedLineEntries.length === 0,
  "No lyric entry repeats the same line",
  repeatedLineEntries.length
    ? `${repeatedLineEntries.length} entr(y/ies) store a duplicate line, e.g. ${repeatedLineEntries[0]}`
    : "Every stored line within an entry is distinct.",
);
// Two albums sharing lyrics means the fetcher matched the wrong song for at
// least one of them — the signature of a popularity-ranked search result.
// Compared line by line rather than as whole payloads: an earlier version only
// caught byte-identical blocks, so dropping or reordering a single line hid the
// very contamination it existed to detect.
const lineOwners = new Map();
for (const [key, value] of Object.entries(lyrics)) {
  const lines = Array.isArray(value) ? value : value.lines || [];
  for (const line of new Set(lines)) {
    const norm = line
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    // Very short lines ("oh oh oh") genuinely recur across songs
    if (norm.split(" ").length < 5) continue;
    if (!lineOwners.has(norm)) lineOwners.set(norm, new Set());
    lineOwners.get(norm).add(key);
  }
}
const overlaps = [...lineOwners.entries()].filter(([, keys]) => keys.size > 1);
failures += printGuardrail(
  overlaps.length === 0 && sharedPayloads.length === 0,
  "No two albums share the same lyrics",
  overlaps.length || sharedPayloads.length
    ? `${overlaps.length} distinctive line(s) appear under more than one album, e.g. "${overlaps[0]?.[0].slice(0, 50)}" in ${[...(overlaps[0]?.[1] || [])].join(" / ")}`
    : `All ${lineOwners.size} distinctive lines belong to exactly one album.`,
);

failures += printGuardrail(
  weakLyricLines.length === 0,
  "Every lyric line can carry two blanks",
  weakLyricLines.length
    ? `${weakLyricLines.length} line(s) have fewer than two blankable words, e.g. ${weakLyricLines[0]}`
    : "All stored lyric lines have at least two words long enough to blank.",
);

// ─── Pinned schedule (lib/schedule.json) ───
// A day's picks are recorded once and never re-derived — see lib/daily-picks.js.
// These fail when that promise is about to break.
const schedule = readJson(path.join(rootDir, "lib", "schedule.json"));
const catalogIds = new Set(albums.map((a) => `${a.artist}::${a.title}`));
const danglingIds = Object.entries(schedule.days || {}).flatMap(([key, day]) =>
  Object.values(day)
    .flat()
    .filter((id) => !catalogIds.has(id))
    .map((id) => `${key} ${id}`),
);
failures += printGuardrail(
  danglingIds.length === 0,
  "Every recorded pick still exists in the catalog",
  danglingIds.length
    ? `${danglingIds.length} recorded pick(s) point at an album no longer in lib/albums.json, e.g. ${danglingIds[0]}. Renaming or removing an album that has aired rewrites that day; restore it, or fix the id in lib/schedule.json by hand.`
    : `All ${Object.keys(schedule.days || {}).length} recorded days resolve.`,
);

const workingFingerprint = catalogFingerprint(albums, Object.keys(lyrics));
failures += printGuardrail(
  workingFingerprint === schedule.catalogFingerprint,
  "The schedule was pinned against this catalog",
  workingFingerprint === schedule.catalogFingerprint
    ? `Fingerprint ${workingFingerprint}; pinned through ${schedule.pinnedThrough}.`
    : "lib/albums.json or lib/lyrics.json changed since the schedule was pinned. Run `npm run pin-schedule` and commit lib/schedule.json with the edit, or today's picks change on deploy.",
);

// A change that moves the future must have recorded every day up to tomorrow
// first, or the days between the last pin and the deploy get re-derived. Only
// checkable where git can see what production serves.
let servedFingerprint = null;
try {
  const { execFileSync } = await import("node:child_process");
  servedFingerprint = JSON.parse(
    execFileSync("git", ["show", "origin/master:lib/schedule.json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  ).catalogFingerprint;
} catch {
  // no remote, or production has no schedule yet
}
const tomorrowKey = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const movesFuture =
  servedFingerprint !== null && servedFingerprint !== workingFingerprint;
failures += printGuardrail(
  !movesFuture || schedule.pinnedThrough >= tomorrowKey,
  "A catalog change is pinned through tomorrow",
  !movesFuture
    ? "This catalog picks the same future production does."
    : schedule.pinnedThrough >= tomorrowKey
      ? `This change moves the future; days through ${schedule.pinnedThrough} are recorded first.`
      : `This change moves the future but the schedule stops at ${schedule.pinnedThrough}. Run \`npm run pin-schedule\` again before merging.`,
);

// The schedule and the lyric file are server-only: pages get picks as props.
const clientImporters = fs
  .readdirSync(path.join(rootDir, "app"), { recursive: true })
  .filter((file) => /\.(js|jsx)$/.test(file))
  .map((file) => path.join(rootDir, "app", file))
  .filter((file) => /^["']use client["']/m.test(readText(file)))
  .filter((file) =>
    /(?:from|import\()\s*["'][^"']*(?:daily-picks|schedule\.json)["']/.test(
      readText(file),
    ),
  );
failures += printGuardrail(
  clientImporters.length === 0,
  "No client component imports the schedule",
  clientImporters.length
    ? `${clientImporters.map((f) => path.relative(rootDir, f)).join(", ")} import lib/daily-picks or lib/schedule.json; read picks from useDailyPicks() instead.`
    : "Picks reach the browser only as props from app/section-page.js.",
);

/* JSX decodes only the HTML 4 / XHTML named entities. An HTML5-only one —
   `&check;` was the case, under the Taste Test's "heard" badge — ships its
   raw characters to the page, the same failure as a literal `\u` escape in
   JSX text, and it is invisible until the badge renders. Allow the entities
   known to decode; anything else must be written as the real character. */
const JSX_SAFE_ENTITIES = new Set(
  "amp lt gt quot apos nbsp mdash ndash hellip lsquo rsquo ldquo rdquo middot bull copy reg trade times divide deg larr rarr uarr darr laquo raquo".split(
    " ",
  ),
);
const badEntities = fs
  .readdirSync(path.join(rootDir, "app"), { recursive: true })
  .filter((file) => /\.(js|jsx)$/.test(file))
  .flatMap((file) =>
    readText(path.join(rootDir, "app", file))
      .split("\n")
      .flatMap((line, i) =>
        [...line.matchAll(/&([a-zA-Z][a-zA-Z0-9]*);/g)]
          .filter(([, name]) => !JSX_SAFE_ENTITIES.has(name))
          .map(([entity]) => `app/${file}:${i + 1} ${entity}`),
      ),
  );
failures += printGuardrail(
  badEntities.length === 0,
  "Every named entity in JSX is one JSX decodes",
  badEntities.length
    ? `${badEntities.join(", ")} would ship as literal text; use the real character.`
    : "Only HTML 4 entities, which decode; everything else is a real character.",
);

/* Every day with a video gets the turntable (the owner's rule, 2026-10-09),
   and what its arm claims depends on what the video is. Sweeping every song
   ring, the run-out and "heard all the way through" claim the whole album,
   so they are kept to the audit's FULL_ALBUM and FULL_SESSION list
   (lib/full-album-videos.js), keyed on artist, album and id. An entry that
   no longer matches the catalog means an id or a title changed since the
   audit ran: harmless on the page — that album is just played as a single —
   but the list is stale, and a new whole-album video would go unnoticed.

   A one-song video the audit placed on the record (lib/song-videos.js)
   claims one song's band instead, so its entry must still fit the rings
   drawn today — the same track count as lib/album-facts.json, inside the
   2–20 the rings are drawn for. Any other video is played as a single, and
   a single's record must carry no song rings: an arm crossing the album's
   rings during one track says the whole album is playing. */
const fullAlbumVideos = readJson(
  path.join(rootDir, "lib", "full-album-videos.json"),
);
const catalogVideoKeys = new Set(
  albums
    .filter((album) => album.youtubeId)
    .map((album) => `${album.artist}::${album.title}::${album.youtubeId}`),
);
const staleFullAlbums = Object.keys(fullAlbumVideos).filter(
  (key) => !catalogVideoKeys.has(key),
);
const songVideos = readJson(path.join(rootDir, "lib", "song-videos.json"));
const songProblems = Object.entries(songVideos).flatMap(([key, entry]) => {
  if (!catalogVideoKeys.has(key)) {
    return [
      `lib/song-videos.json lists ${key}, which the catalog no longer has`,
    ];
  }
  if (Object.hasOwn(fullAlbumVideos, key)) {
    return [`${key} is listed as both the whole album and one song`];
  }
  const tracks = albumFacts[key.split("::").slice(0, 2).join("::")]?.tracks;
  const fits =
    Number.isInteger(entry.of) &&
    entry.of === tracks &&
    entry.of >= 2 &&
    entry.of <= MAX_TRACKS &&
    Number.isInteger(entry.track) &&
    entry.track >= 1 &&
    entry.track <= entry.of &&
    typeof entry.song === "string" &&
    entry.song.length > 0;
  return fits
    ? []
    : [
        `lib/song-videos.json puts ${key} at track ${entry.track} of ${entry.of}, which the rings (${tracks ?? "none"}) cannot show`,
      ];
});
const deckProblems = [
  ...staleFullAlbums.map(
    (key) =>
      `lib/full-album-videos.json lists ${key}, which the catalog no longer has`,
  ),
  ...songProblems,
  ...(pagePropsSource.includes("playsWholeAlbum: playsWholeAlbum(")
    ? []
    : ["lib/page-props.js no longer passes playsWholeAlbum"]),
  ...(pagePropsSource.includes("albumSong: songOnRecord(")
    ? []
    : ["lib/page-props.js no longer passes albumSong"]),
  ...(/hasDeck \? " has-deck"/.test(forumSource)
    ? []
    : ["ForumPage's has-deck is no longer gated on hasDeck"]),
  /* The run-out is decided in lib/tonearm.js — armClasses and recordTurns,
     tested per kind of day — and ForumPage only calls them. This used to
     grep for `deck === "runout" && wholeAlbum`, which three lines held: an
     adversarial review (2026-10-18) took the gate off the arm's class, and
     the check still passed on the other two. So ForumPage may not test the
     run-out itself at all; a new use belongs in lib/tonearm.js. */
  ...(/heard && wholeAlbum/.test(forumSource)
    ? []
    : ["ForumPage's full-play award is no longer kept to whole albums"]),
  ...(/"runout"/.test(forumSource)
    ? [
        "ForumPage tests the run-out itself — decide it in lib/tonearm.js (armClasses, recordTurns), where a test holds it",
      ]
    : []),
  ...(/className=\{armClasses\(\{\s*deck,\s*plays,/.test(forumSource) &&
  (forumSource.match(/recordTurns\(deck, plays\)/g) || []).length >= 2
    ? []
    : [
        "ForumPage no longer takes the arm's classes and the platter's turning from armClasses and recordTurns",
      ]),
  ...(/vinylBands = single \? null : trackBandsGradient/.test(forumSource)
    ? []
    : [
        "ForumPage draws song rings on a single, where the arm crosses them all",
      ]),
  /* The checks above read the lines that use the kind of day, and an
     adversarial review (2026-10-13) found them blind to the lines that decide
     it: `single = false`, or `wholeAlbum` true for any video, passed them all.
     The kind is now decided once, by recordPlays (lib/tonearm.js, tested in
     test/tonearm.test.mjs), and ForumPage must take all four from it. */
  ...([
    /const plays = recordPlays\(album\.youtubeId, playsWholeAlbum, albumSong\);/,
    /const wholeAlbum = plays === "album";/,
    /const song = plays === "song" \? albumSong : null;/,
    /const single = plays === "single";/,
    /const hasDeck = plays !== null;/,
  ].every((line) => line.test(forumSource))
    ? []
    : ["ForumPage no longer takes its kind of day from recordPlays"]),
];
deckProblems.forEach((p) => console.log(`  ! ${p}`));
failures += printGuardrail(
  deckProblems.length === 0,
  "The turntable's arm claims only what the video is",
  deckProblems.length
    ? "Re-run `npm run audit-youtube-ids -- --record` after any youtubeId, title or track-count change."
    : `Of ${catalogVideoKeys.size} stored videos, ${Object.keys(fullAlbumVideos).length} are a whole album or session and ${Object.keys(songVideos).length} one song placed on the record; the other ${catalogVideoKeys.size - Object.keys(fullAlbumVideos).length - Object.keys(songVideos).length} play as singles.`,
);

printSection("Manual checklist");
[
  "Check the forum at 375px wide and make sure the activity cards still breathe.",
  "Try one round each of Guess, Cover, Heardle, Lyric, and Scramble after a fresh reload.",
  "Open Soundtrack Corner and make sure the cards read like curation, not filler.",
  "Read the marquee, FAQ, and empty states once like a new visitor and trim anything that sounds canned.",
  "Spot-check a few recent rotation picks to keep decade and genre spread pleasantly unruly.",
].forEach((item) => console.log(`- ${item}`));

if (failures > 0) {
  console.log(`\n${failures} site eval check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log("\nAll site eval checks passed.");
}
