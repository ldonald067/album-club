/* What counts as naming an album, for the four games that ask for one, and
   the list that drops down as you type.

   Matching used to be lowercase and nothing else, so "bjork", "beyonce" and
   "sigur ros" found no album at all, and neither did "what’s going on" typed
   on an iPhone, whose keyboard curls the apostrophe. Everything is compared
   folded now: no accents, no case, no punctuation. test/guess-match.test.mjs
   holds that no two albums in the catalog fold to the same title. */

import { ALBUMS } from "./albums.js";

// Letters that are not a plain letter plus an accent, so NFD leaves them alone
const LETTERS = {
  æ: "ae",
  œ: "oe",
  ø: "o",
  ð: "d",
  þ: "th",
  ß: "ss",
  ł: "l",
  ı: "i",
};

/** Lowercase words with no accents or punctuation, one space between them.
    Apostrophes close up ("don't" is "dont"); anything else parts words. */
export function foldText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[æœøðþßłı]/g, (c) => LETTERS[c])
    .replace(/['\u2018\u2019\u02bc`\u00b4]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The same with the spaces out, so "maad city" is "m.A.A.d city". */
export const squashText = (value) => foldText(value).replaceAll(" ", "");

/** Whether two titles are the same album's. Text with no letters or digits
    folds to nothing, and nothing equals nothing, so that is never a match. */
export function sameTitle(a, b) {
  const left = squashText(a);
  return left !== "" && left === squashText(b);
}

const INDEX = ALBUMS.map((album) => ({
  album,
  names: [album.title, album.artist].flatMap((name) => [
    foldText(name),
    squashText(name),
  ]),
  title: squashText(album.title),
}));

// Closed up, a short query finds itself across the joins of unrelated words
const SQUASH_FROM = 4;

/** Albums whose title or artist contains `query`, in catalog order, without
    the ones already guessed. */
export function searchAlbums(query, guesses = [], limit = 5) {
  const folded = foldText(query);
  if (!folded) return [];
  const squashed = folded.replaceAll(" ", "");
  const tried = new Set(guesses.map(squashText));
  const found = [];
  for (const { album, names, title } of INDEX) {
    if (tried.has(title)) continue;
    const hit = names.some(
      (name) =>
        name.includes(folded) ||
        (squashed.length >= SQUASH_FROM && name.includes(squashed)),
    );
    if (hit) found.push(album);
    if (found.length === limit) break;
  }
  return found;
}

/** What to do with a typed guess: { title }, the catalog's own spelling of
    the album it names, or { problem }, why it should not cost a guess. A typo
    used to, and so did entering the same wrong album twice. */
export function checkAlbumGuess(text, guesses = []) {
  const typed = squashText(text);
  const match = typed && INDEX.find((entry) => entry.title === typed);
  if (!match) {
    return {
      problem:
        "That title isn't in the rotation, so it didn't cost a guess. Pick one from the list as you type.",
    };
  }
  if (guesses.some((g) => sameTitle(g, match.album.title))) {
    return { problem: "You already tried that one. No guess spent." };
  }
  return { title: match.album.title };
}
