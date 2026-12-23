import assert from "node:assert/strict";
import test from "node:test";
import { ALBUMS } from "../lib/albums.js";
import {
  checkAlbumGuess,
  sameTitle,
  searchAlbums,
  squashText,
} from "../lib/guess-match.js";

const artists = (q) => searchAlbums(q).map((a) => a.artist);
const titles = (q) => searchAlbums(q).map((a) => a.title);

test("accents are optional when searching", () => {
  assert.ok(artists("bjork").includes("Björk"));
  assert.ok(artists("björk").includes("Björk"));
  assert.ok(artists("beyonce").includes("Beyoncé"));
  assert.ok(artists("sigur ros").includes("Sigur Rós"));
  assert.ok(titles("agaetis").includes("Ágætis byrjun"));
});

test("a curly apostrophe, a straight one and none all find the album", () => {
  for (const q of ["what’s going on", "what's going on", "whats going on"])
    assert.deepEqual(titles(q), ["What's Going On"], q);
});

test("punctuation inside a name does not have to be typed", () => {
  assert.ok(titles("maad city").includes("good kid, m.A.A.d city"));
  assert.ok(titles("ufof").includes("U.F.O.F."));
});

test("text with nothing to match finds nothing", () => {
  for (const q of ["", "  ", "...", "’"]) assert.deepEqual(titles(q), []);
  assert.equal(sameTitle("!!!", "???"), false);
});

test("an album already guessed leaves the list", () => {
  assert.deepEqual(searchAlbums("whats going on", ["What's Going On"]), []);
});

test("every album can be named by its own title, and by no other's", () => {
  const seen = new Map();
  for (const { title } of ALBUMS) {
    const key = squashText(title);
    assert.notEqual(key, "", `${title} folds to nothing`);
    assert.equal(seen.get(key), undefined, `${title} = ${seen.get(key)}`);
    seen.set(key, title);
    assert.deepEqual(checkAlbumGuess(title), { title });
  }
});

test("a guess comes back in the catalog's spelling", () => {
  assert.deepEqual(checkAlbumGuess("  WHAT’S going on "), {
    title: "What's Going On",
  });
});

test("a typo and a repeat are turned away, not counted", () => {
  assert.match(checkAlbumGuess("nevermnd").problem, /isn't in the rotation/);
  assert.match(checkAlbumGuess("...").problem, /isn't in the rotation/);
  assert.match(
    checkAlbumGuess("nevermind", ["Nevermind"]).problem,
    /already tried/,
  );
});
