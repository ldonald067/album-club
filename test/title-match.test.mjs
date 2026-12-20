import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeName, titlesAgree } from "../lib/title-match.js";

test("a filed prefix or punctuation is still the same record", () => {
  assert.equal(
    titlesAgree("Music for Airports", "Ambient 1: Music for Airports"),
    true,
  );
  assert.equal(titlesAgree("The Glow Pt. 2", "The Glow, Pt. 2"), true);
});

test("a title doubled in length is a different record", () => {
  // Justice's "Cross" once matched their live album the year after
  assert.equal(titlesAgree("Cross", "A Cross the Universe"), false);
  assert.equal(titlesAgree("Bon Iver", "Bon Iver, Bon Iver"), false);
});

test("a score's commercial suffix comes off before the comparison", () => {
  assert.equal(
    titlesAgree(
      "Interstellar",
      "Interstellar: Original Motion Picture Soundtrack",
    ),
    true,
  );
  assert.equal(titlesAgree("Loveless", "Loveless (Remastered)"), true);
});

test("names compare without case, accents, punctuation or a leading The", () => {
  assert.equal(
    normalizeName("The Velvet Underground & Nico"),
    "velvet underground nico",
  );
  assert.equal(normalizeName("Sigur Rós"), "sigur ros");
  assert.equal(titlesAgree("", "Anything"), false);
});
