import assert from "node:assert/strict";
import test from "node:test";
import {
  installStorageFallback,
  isTemporary,
  memoryStorage,
} from "../lib/storage-fallback.js";

const blocked = () =>
  Object.defineProperties(
    {},
    Object.fromEntries(
      ["localStorage", "sessionStorage"].map((name) => [
        name,
        {
          configurable: true,
          get() {
            throw new Error("SecurityError");
          },
        },
      ]),
    ),
  );

test("blocked storage is replaced by one that works for the visit", () => {
  const win = blocked();
  assert.throws(() => win.localStorage);
  installStorageFallback(win);
  win.localStorage.setItem("k", 8);
  assert.equal(win.localStorage.getItem("k"), "8");
  assert.equal(win.sessionStorage.getItem("k"), null);
  installStorageFallback(win);
  assert.equal(win.localStorage.getItem("k"), "8", "a second call keeps it");
});

test("storage switched off (null) is replaced too", () => {
  const win = { localStorage: null, sessionStorage: null };
  installStorageFallback(win);
  assert.equal(win.localStorage.getItem("anything"), null);
});

test("working storage is left alone, and so is the server", () => {
  const real = memoryStorage();
  const win = { localStorage: real, sessionStorage: real };
  installStorageFallback(win);
  assert.equal(win.localStorage, real);
  installStorageFallback();
});

test("the stand-in can be told from real storage", () => {
  const win = blocked();
  installStorageFallback(win);
  assert.equal(isTemporary(win.localStorage), true);
  // A real Storage hands back strings, even for a key of that name
  assert.equal(isTemporary({ temporary: "true" }), false);
  assert.equal(isTemporary({}), false);
  assert.equal(isTemporary(undefined), false);
});

test("it can be walked by index, as Your Stats does", () => {
  const s = memoryStorage();
  s.setItem("a", "1");
  s.setItem("b", "2");
  assert.deepEqual(
    [s.length, s.key(0), s.key(1), s.key(2)],
    [2, "a", "b", null],
  );
  s.removeItem("a");
  assert.equal(s.length, 1);
  s.clear();
  assert.equal(s.length, 0);
});
