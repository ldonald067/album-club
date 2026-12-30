import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  BEATS,
  cleanLine,
  MEDIUMS,
  NOTE_MAX,
  offerProjects,
  openScenes,
  placeAlbum,
  placementOn,
  projectKey,
  projectSpan,
  PROJECTS_KEY,
  reactionTo,
  readProjects,
  saveProjects,
  scenesByDate,
  SCENE_COUNT,
  scrapProject,
  startProject,
  writeNote,
} from "../lib/scoring.js";
import { PICTURED, PROJECTS, scenePicture } from "../lib/scoring-projects.js";

const EMPTY = { current: null, shelf: [] };
const day = (n) => `2026-12-${String(n).padStart(2, "0")}`;
const album = (n, more) => ({
  title: `Album ${n}`,
  artist: `Artist ${n}`,
  year: 1990 + n,
  cover: "💿",
  image: `https://example.com/${n}.jpg`,
  color: "#123456",
  ...more,
});

function storageOf(value) {
  const map = new Map(value === undefined ? [] : [[PROJECTS_KEY, value]]);
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, text) => void map.set(key, String(text)),
  };
}

/** Score `template` from day `from`, one album a day, scenes in order */
function finish(state, template, from) {
  let next = startProject(state, template, day(from));
  for (let i = 0; i < SCENE_COUNT; i++) {
    const key = projectKey(next.current);
    next = placeAlbum(next, key, i, album(i), day(from + i));
  }
  return next;
}

test("every project has all seven beats, opening first and ending last", () => {
  const ids = PROJECTS.map((project) => project.id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  const titles = PROJECTS.map((project) => project.title);
  assert.equal(new Set(titles).size, titles.length, "titles are unique");

  for (const { id, medium, title, plot, scenes } of PROJECTS) {
    assert.ok(MEDIUMS.includes(medium), id);
    assert.ok(title.length <= 28, `${id}: title ${title.length}`);
    assert.ok(plot.length <= 90, `${id}: plot ${plot.length}`);
    assert.deepEqual(
      scenes.map((scene) => scene.beat).sort(),
      [...BEATS].sort(),
      `${id}: beats`,
    );
    assert.equal(scenes[0].beat, "open", id);
    assert.equal(scenes.at(-1).beat, "end", id);
    // The name is the React key, and the row in the Archive
    const names = scenes.map((scene) => scene.name);
    assert.equal(new Set(names).size, SCENE_COUNT, `${id}: scene names`);
    for (const { icon, name, brief } of scenes) {
      assert.ok(icon, `${id}: ${name}`);
      assert.ok(name.length <= 28, `${id}: ${name}`);
      assert.ok(brief && brief.length <= 62, `${id}: ${brief}`);
      // An escape never decodes in JSX (CLAUDE.md)
      assert.ok(!/\\u/.test(name + brief + icon), `${id}: ${name}`);
    }
  }
  for (const medium of MEDIUMS) {
    const count = PROJECTS.filter((p) => p.medium === medium).length;
    assert.ok(count >= 8, `${medium}: ${count}`);
  }
});

test("a pictured project has a picture for every scene, started or not", () => {
  const ids = PROJECTS.map((project) => project.id);
  for (const id of PICTURED) assert.ok(ids.includes(id), id);
  for (const project of PROJECTS) {
    const started = startProject(EMPTY, project, day(1)).current;
    for (const scene of started.scenes) {
      const picture = scenePicture(started, scene);
      assert.equal(Boolean(picture), PICTURED.includes(project.id));
      if (picture) assert.ok(fs.existsSync(`public${picture}`), picture);
    }
  }
});

test("an album goes in one open scene, once a day, and stays there", () => {
  const started = startProject(EMPTY, PROJECTS[0], day(1));
  const key = projectKey(started.current);
  const placed = placeAlbum(started, key, 3, album(1), day(1));

  assert.deepEqual(placed.current.scenes[3].cue, {
    date: day(1),
    title: "Album 1",
    artist: "Artist 1",
    year: 1991,
    cover: "💿",
    image: "https://example.com/1.jpg",
  });
  assert.equal(openScenes(placed.current).length, SCENE_COUNT - 1);
  assert.equal(placementOn(placed, day(1)).scene.name, "The bike chase");
  assert.equal(placementOn(placed, day(2)), null);
  // The state it came from is untouched
  assert.equal(openScenes(started.current).length, SCENE_COUNT);

  // Not a second scene the same day, and not a scene that is taken
  assert.equal(placeAlbum(placed, key, 0, album(1), day(1)), null);
  assert.equal(placeAlbum(placed, key, 3, album(2), day(2)), null);
  assert.equal(placeAlbum(placed, key, 9, album(2), day(2)), null);
  // Not into a project this page was not showing
  assert.equal(placeAlbum(placed, "other:x", 0, album(2), day(2)), null);
  // Nor is a project replaced by starting another
  assert.equal(startProject(placed, PROJECTS[1], day(2)), null);
});

test("the seventh album finishes it, and that day opens no new scene", () => {
  const state = finish(EMPTY, PROJECTS[0], 1);
  assert.equal(state.current, null);
  assert.equal(state.shelf.length, 1);
  assert.equal(state.shelf[0].finished, day(7));
  assert.equal(placementOn(state, day(7)).finished, true);

  // The next can start at once, but its first album is tomorrow's
  const next = startProject(state, PROJECTS[9], day(7));
  const key = projectKey(next.current);
  assert.equal(placeAlbum(next, key, 0, album(7), day(7)), null);
  assert.ok(placeAlbum(next, key, 0, album(8), day(8)));

  const two = finish(state, PROJECTS[1], 8);
  assert.deepEqual(
    two.shelf.map((project) => project.id),
    [PROJECTS[1].id, PROJECTS[0].id],
    "newest first",
  );
});

test("a gap in the days costs nothing", () => {
  let state = startProject(EMPTY, PROJECTS[0], day(1));
  const key = projectKey(state.current);
  state = placeAlbum(state, key, 0, album(1), day(1));
  state = placeAlbum(state, key, 1, album(2), day(20));
  assert.equal(openScenes(state.current).length, SCENE_COUNT - 2);
  assert.deepEqual(scenesByDate(state), {
    [day(1)]: "Opening credits",
    [day(20)]: "The midnight shift",
  });
});

test("scrapping drops the project and nothing on the shelf", () => {
  const state = startProject(
    finish(EMPTY, PROJECTS[0], 1),
    PROJECTS[1],
    day(8),
  );
  const scrapped = scrapProject(state);
  assert.equal(scrapped.current, null);
  assert.equal(scrapped.shelf.length, 1);
});

test("what is saved reads back, and nothing malformed gets in", () => {
  const storage = storageOf();
  const state = startProject(
    finish(EMPTY, PROJECTS[0], 1),
    PROJECTS[1],
    day(8),
  );
  saveProjects(storage, state);
  assert.deepEqual(readProjects(storage), state);

  for (const bad of [undefined, "", "{", "null", "[]", '"film"', "7"]) {
    assert.deepEqual(readProjects(storageOf(bad)), EMPTY, String(bad));
  }
  const broken = JSON.parse(JSON.stringify(state));
  broken.current.scenes.pop();
  broken.shelf.push({ title: "Half a project" }, null);
  broken.shelf[0].scenes[2].cue.date = "yesterday";
  assert.deepEqual(
    readProjects(storageOf(JSON.stringify(broken))),
    EMPTY,
    "a project missing a scene, or with a cue on no day, is left out",
  );
  // An unfinished project has no business on the shelf
  const unfinished = { current: null, shelf: [state.current] };
  assert.deepEqual(readProjects(storageOf(JSON.stringify(unfinished))), EMPTY);
  assert.deepEqual(
    readProjects({
      getItem() {
        throw new Error("SecurityError");
      },
    }),
    EMPTY,
  );
});

test("a storage that refuses the write throws, so the page can say so", () => {
  const full = storageOf();
  full.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  assert.throws(() => saveProjects(full, EMPTY));
});

test("a note is one capped line on that day's scene, finished or not", () => {
  assert.equal(
    cleanLine("  two  mopeds,\none umbrella "),
    "two mopeds, one umbrella",
  );
  assert.equal(cleanLine(null), "");
  assert.equal(cleanLine("x".repeat(NOTE_MAX + 40)).length, NOTE_MAX);

  const done = finish(EMPTY, PROJECTS[0], 1);
  const noted = writeNote(done, day(7), " nobody  gets up ");
  assert.equal(placementOn(noted, day(7)).scene.cue.note, "nobody gets up");
  assert.equal(placementOn(noted, day(6)).scene.cue.note, undefined);
  assert.equal(
    placementOn(writeNote(noted, day(7), " "), day(7)).scene.cue.note,
    "",
  );
  assert.equal(writeNote(done, day(9), "no album that day"), null);
});

test("three offers: one of each, steady all day, nothing already made", () => {
  const offers = offerProjects(PROJECTS, [], day(1));
  assert.deepEqual(
    offers.map((project) => project.medium),
    MEDIUMS,
  );
  assert.deepEqual(offerProjects(PROJECTS, [], day(1)), offers);

  // "Show me three more" walks through all of them before repeating
  const seen = new Set();
  for (let turn = 0; turn < 8; turn++) {
    offerProjects(PROJECTS, [], day(1), turn).forEach((p) => seen.add(p.id));
  }
  assert.equal(seen.size, 24);

  const films = PROJECTS.filter((project) => project.medium === "film");
  const allButOne = films.slice(1);
  for (let turn = 0; turn < 8; turn++) {
    assert.equal(offerProjects(PROJECTS, allButOne, day(1), turn)[0], films[0]);
  }
  // Every film made: they come round again rather than leaving a hole
  assert.equal(offerProjects(PROJECTS, films, day(1))[0].medium, "film");
});

test("titles with pictures are offered before the rest, until they are made", () => {
  const offer = (shelf, date, turn) =>
    offerProjects(PROJECTS, shelf, date, turn, PICTURED);
  const pictured = PROJECTS.filter((project) => PICTURED.includes(project.id));

  for (const medium of MEDIUMS) {
    const ids = (list) =>
      list.filter((p) => p.medium === medium).map((p) => p.id);
    const lead = ids(pictured);
    for (let d = 1; d <= 8; d++) {
      const order = [];
      for (let turn = 0; turn < 8; turn++) {
        order.push(...ids(offer([], day(d), turn)));
      }
      assert.deepEqual(order.slice(0, lead.length).sort(), [...lead].sort());
      assert.equal(new Set(order).size, 8, "and every title still comes up");
    }
  }

  // Made ones step aside for the unmade, pictures or not
  for (const project of offer(pictured, day(1), 0)) {
    assert.ok(!PICTURED.includes(project.id), project.id);
  }
});

test("a finished project knows its days and its years", () => {
  const [project] = finish(EMPTY, PROJECTS[0], 1).shelf;
  assert.deepEqual(projectSpan(project), {
    from: day(1),
    to: day(7),
    years: [1990, 1996],
  });
});

test("every beat gets an answer, the same one all day", () => {
  for (const beat of BEATS) {
    const scene = { beat, cue: { date: day(3) } };
    assert.ok(reactionTo(scene), beat);
    assert.equal(reactionTo(scene), reactionTo(scene));
    const lines = [1, 2, 3, 4].map((n) =>
      reactionTo({ beat, cue: { date: day(n) } }),
    );
    assert.equal(new Set(lines).size, 4, `${beat}: four different days`);
  }
  assert.equal(reactionTo({ beat: "gone", cue: { date: day(3) } }), null);
  assert.equal(reactionTo({ beat: "low", cue: null }), null);
});

test("the home page's half stays small", () => {
  // lib/scoring.js is on the home page for the teaser. The projects and the
  // corner's generator are not, and an import here would put them there.
  const source = fs.readFileSync("lib/scoring.js", "utf8");
  assert.ok(!/^import /m.test(source), "lib/scoring.js imports nothing");
  const home = fs.readFileSync("app/ForumPage.js", "utf8");
  assert.ok(!home.includes("scoring-projects"));
});
