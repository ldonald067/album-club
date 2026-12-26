import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  fillsBlanks,
  lyricHints,
  lyricPuzzle,
  sameTry,
} from "../lib/lyric-puzzle.js";

/* Made-up lines, not lyrics. */
const LONG = "every little window opens toward the quiet harbour";

test("a long line loses two different words, listed in reading order", () => {
  for (let day = 1; day <= 366; day++) {
    const { blankedLine, answers } = lyricPuzzle(LONG, day, "Title");
    assert.equal(blankedLine.match(/____/g).length, 2);
    assert.equal(answers.length, 2);
    assert.ok(LONG.indexOf(answers[0]) < LONG.indexOf(answers[1]));
    assert.ok(fillsBlanks(answers.join(" "), answers));
  }
});

test("a short line loses one word", () => {
  const { blankedLine, answers } = lyricPuzzle("paper lanterns", 3, "Title");
  assert.equal(blankedLine.match(/____/g).length, 1);
  assert.equal(answers.length, 1);
});

test("the answer keeps its accents and drops the marks around it", () => {
  assert.deepEqual(lyricPuzzle("(corazón),", 1, "T").answers, ["corazón"]);
  assert.deepEqual(lyricPuzzle("couldn't,", 1, "T").answers, ["couldn't"]);
});

test("hints describe every blank", () => {
  assert.deepEqual(lyricHints(["window", "quiet"], 3, "T"), [
    "The missing words have 6 and 5 letters",
    'They start with "W" and "Q"',
    'From the album "T"',
  ]);
  assert.deepEqual(lyricHints(["couldn't"], 2, "T"), [
    "The missing word has 7 letters",
    'It starts with "C"',
  ]);
  assert.deepEqual(lyricHints(["window"], 0, "T"), []);
});

test("a guess is judged by its letters, however the phone typed it", () => {
  assert.ok(fillsBlanks("couldn’t", ["couldn't"]));
  assert.ok(fillsBlanks("couldnt", ["couldn’t"]));
  assert.ok(fillsBlanks("corazon", ["corazón"]));
  assert.ok(fillsBlanks("OHOH", ["oh-oh"]));
  assert.ok(fillsBlanks("oh oh", ["oh-oh"]));
  assert.ok(fillsBlanks("quiet window", ["window", "quiet"]));
});

test("part of a word, or one of two, is not enough", () => {
  assert.equal(fillsBlanks("windows", ["window"]), false);
  assert.equal(fillsBlanks("wind", ["window"]), false);
  assert.equal(fillsBlanks("window", ["window", "quiet"]), false);
  assert.equal(fillsBlanks("", ["window"]), false);
});

test("a repeat is the same words, never the right answer respaced", () => {
  assert.ok(sameTry("Window", " window! "));
  assert.ok(sameTry("don’t", "dont"));
  assert.equal(sameTry("!!!", "???"), false);
  for (const [wrong, right, answers] of [
    ["every one", "everyone", ["everyone"]],
    ["quietwindow", "quiet window", ["quiet", "window"]],
  ]) {
    assert.equal(fillsBlanks(wrong, answers), false);
    assert.ok(fillsBlanks(right, answers));
    assert.equal(sameTry(wrong, right), false, `${wrong} blocks ${right}`);
  }
});

test("every stored line makes a puzzle its own answers solve", () => {
  const data = JSON.parse(
    fs.readFileSync(new URL("../lib/lyrics.json", import.meta.url), "utf8"),
  );
  for (const [key, { lines = [] }] of Object.entries(data))
    for (const line of lines)
      for (const day of [1, 2, 3, 5, 8, 13, 21]) {
        const { answers } = lyricPuzzle(line, day, key);
        assert.ok(
          answers.length && answers.every(Boolean),
          `${key}: a blank with no letters`,
        );
        assert.ok(fillsBlanks(answers.join(" "), answers), key);
        assert.equal(lyricHints(answers, 3, "T").length, 3);
      }
});
