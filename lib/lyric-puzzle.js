/* Lyric Challenge: which words a day's line loses, what the hints say about
   them, and whether a guess fills them in.

   Which words go is a pure function of the line and the day, and has to stay
   one: change it and a half-played round changes under the player. So the
   test for a blankable word still counts only a-z, accents and all, exactly
   as it always has. */

import { foldText } from "./guess-match.js";

/* A second blank only when the line can spare the words. Two blanks on a
   short line leaves nothing to reason from — "Dreams of loneliness" became
   one visible word and a coin flip, and 27% of stored lines were down to
   three words or fewer. Short lines get a single blank instead. */
const MIN_VISIBLE_WORDS = 4;

/** The puzzle for one line: the line with its blanks, and the missing words
    in the order they are sung, spelled as the lyric spells them. They used to
    be stripped to a-z, which printed "corazón" as "corazn". */
export function lyricPuzzle(line, dayOfYear, albumTitle) {
  const words = line.split(" ");
  const blankable = words
    .map((w, i) => ({ w: w.replace(/[^a-zA-Z]/g, ""), i }))
    .filter((x) => x.w.length > 3)
    .map((x) => x.i);

  const seed = dayOfYear * 997 + albumTitle.length;
  const count = blankable.length;
  const first = count > 0 ? seed % count : 0;
  const blanks = [count > 0 ? blankable[first] : 0];
  if (count > 1 && words.length - 2 >= MIN_VISIBLE_WORDS) {
    // Offset by 1..count-1 so the second can never land on the first. A fixed
    // +7 stride collided whenever a line had exactly 7 blankable words.
    blanks.push(blankable[(first + 1 + (seed % (count - 1))) % count]);
  }
  blanks.sort((a, b) => a - b);

  return {
    blankedLine: words
      .map((w, i) => (blanks.includes(i) ? "____" : w))
      .join(" "),
    // Off the ends only: the marks inside a word ("don't", "oh-oh") are its own
    answers: blanks.map((i) =>
      words[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""),
    ),
  };
}

const letters = (word) => word.replace(/[^\p{L}\p{N}]/gu, "");
const both = (items) => items.join(" and ");

/** One hint per miss, up to three. Every blank is described: with two, the
    hints used to give the length and first letter of one without saying so. */
export function lyricHints(answers, misses, albumTitle) {
  const hints = [];
  const plural = answers.length > 1;
  if (misses >= 1) {
    const sizes = answers.map((a) => letters(a).length);
    hints.push(
      plural
        ? `The missing words have ${both(sizes)} letters`
        : `The missing word has ${sizes[0]} letters`,
    );
  }
  if (misses >= 2) {
    const initials = answers.map((a) => `"${letters(a)[0].toUpperCase()}"`);
    hints.push(
      plural
        ? `They start with ${both(initials)}`
        : `It starts with ${initials[0]}`,
    );
  }
  if (misses >= 3) hints.push(`From the album "${albumTitle}"`);
  return hints;
}

/** Whether two guesses are the same try. Spaces count, because fillsBlanks
    reads whole words: "every one" and "everyone" are different answers, and
    treating them as one refused the right word after the wrong one. */
export function sameTry(a, b) {
  const left = foldText(a);
  return left !== "" && left === foldText(b);
}

/** Whether every missing word is somewhere in the guess, in any order, as a
    whole word. Compared folded (lib/guess-match.js): an iPhone types "don’t"
    for a lyric stored as "don't", and that used to be marked wrong. */
export function fillsBlanks(guess, answers) {
  const typed = ` ${foldText(guess)} `;
  return answers.every((answer) => {
    const folded = foldText(answer);
    return (
      folded !== "" &&
      (typed.includes(` ${folded} `) ||
        // "oh-oh" typed as "ohoh"
        typed.includes(` ${folded.replaceAll(" ", "")} `))
    );
  });
}
