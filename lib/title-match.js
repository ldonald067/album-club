/* Whether a release title names the catalog's record. One rule for both
   places that ask: scripts/fetch-album-facts.mjs, which acts on the answer
   before anything is written, and scripts/eval-site.mjs, which reports the
   stored facts that fail it. */

/** Lowercase, strip diacritics and punctuation, drop a leading article. */
export function normalizeName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* Containment is needed — "Music for Airports" is filed as "Ambient 1: Music
   for Airports" — but unbounded it matched Justice's "Cross" to "A Cross the
   Universe", their live album from the following year. Same artist and one
   year apart, so the artist and year checks both passed and the catalog got a
   19-track, 135-minute live record filed as a 12-track studio album.

   A real title variant adds a prefix or a bit of punctuation, so the longer
   string stays close in length. Doubling means it is a different record. */
const MAX_TITLE_GROWTH = 2;

/* MusicBrainz files scores under their full commercial title — "Interstellar:
   Original Motion Picture Soundtrack", "Drive: Original Motion Picture
   Soundtrack", "MADE IN ABYSS ORIGINAL SOUNDTRACK" — and against a catalog that
   says "Interstellar" the growth cap threw all of them out. That is a format
   suffix, not a different record, so it comes off before the comparison.

   Only the listed phrases are removed, and only from the candidate. "A Cross
   the Universe" contains none of them and stays rejected, which is the case
   the cap exists for. */
const EDITION_SUFFIX =
  /\b(original (motion picture )?(soundtrack|score)|complete motion picture score( promotional edition)?|motion picture soundtrack|original series soundtrack|soundtrack from the motion picture|deluxe edition|expanded edition|anniversary edition|special edition|remastered|reissue)\b/g;

function stripEditionText(value) {
  return value.replace(EDITION_SUFFIX, " ").replace(/\s+/g, " ").trim();
}

function withinGrowth(left, right) {
  if (!left || !right) return false;
  if (left === right) return true;
  if (!left.includes(right) && !right.includes(left)) return false;

  const [shorter, longer] =
    left.length < right.length ? [left, right] : [right, left];
  return longer.length <= shorter.length * MAX_TITLE_GROWTH;
}

export function titlesAgree(catalogTitle, candidateTitle) {
  const left = normalizeName(catalogTitle);
  const right = normalizeName(candidateTitle);

  return (
    withinGrowth(left, right) || withinGrowth(left, stripEditionText(right))
  );
}
