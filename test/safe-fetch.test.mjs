import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadJson, postJson } from "../lib/safe-fetch.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function answer(status, body) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(
      typeof body === "string" ? body : JSON.stringify(body),
      {
        status,
      },
    );
  };
  return calls;
}

test("postJson sends JSON and returns the answer", async () => {
  const calls = answer(200, { total: 3 });
  assert.deepEqual(await postJson("/api/rate", { rating: 7 }), { total: 3 });
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers["Content-Type"], "application/json");
  assert.equal(calls[0].init.body, '{"rating":7}');
});

test("postJson throws the server's own message on a refusal", async () => {
  answer(429, { error: "Slow down a little." });
  await assert.rejects(postJson("/api/rate", {}), {
    message: "Slow down a little.",
  });
});

test("postJson still throws when the refusal has no JSON body", async () => {
  answer(502, "<html>Bad Gateway</html>");
  await assert.rejects(postJson("/api/rate", {}), {
    message: "Failed to submit",
  });
});

test("loadJson refuses an error body even with a 200", async () => {
  answer(200, { error: "busy" });
  await assert.rejects(loadJson("/api/rate"), {
    message: "Unexpected response body",
  });
});
