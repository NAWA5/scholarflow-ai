import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import gemini from "../netlify/functions/gemini.js";

const endpoint = "https://example.test/.netlify/functions/gemini";
const post = (data, headers = {}) => gemini(new Request(endpoint, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: typeof data === "string" ? data : JSON.stringify(data)
}));

beforeEach(t => {
  for (const key of ["GEMINI_API_KEY", "GEMINI_MODEL"]) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  process.env.GEMINI_API_KEY = "test-fixture";
  delete process.env.GEMINI_MODEL;
  t.mock.method(globalThis, "fetch", () => { throw Error("Unexpected network call"); });
});

test("local mode: no credential, no provider requests", async () => {
  delete process.env.GEMINI_API_KEY;
  const health = await gemini(new Request(endpoint));
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.deepEqual(await health.json(), { ok: true, configured: false, model: "gemini-flash-latest" });
  const response = await post({ prompt: "Draft" });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "MISSING_API_KEY");
  assert.equal(fetch.mock.callCount(), 0);
});

test("bad model IDs cannot modify the provider URL", async () => {
  process.env.GEMINI_MODEL = "gemini-test/../../bad";
  assert.equal((await (await gemini(new Request(endpoint))).json()).configured, false);
  assert.equal((await post({ prompt: "Draft" })).status, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test("reject unsupported, malformed and oversized requests before generation", async () => {
  const response = await gemini(new Request(endpoint, { method: "DELETE" }));
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET, POST");
  assert.equal((await post({}, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  assert.equal((await post({}, { "Content-Type": "text/plain" })).status, 415);
  for (const input of ["{", null, { prompt: " " }, { prompt: "X", systemInstruction: {} },
    { prompt: "X", jsonMode: "false" }, { prompt: "X", maxOutputTokens: -1 }]) {
    assert.equal((await post(input)).status, 400);
  }
  assert.equal((await post({ prompt: "ا".repeat(350001) })).status, 413);
  assert.equal((await post({ prompt: "X", systemInstruction: "a".repeat(8193) })).status, 413);
  assert.equal((await post("a".repeat(1500001))).status, 413);
  assert.equal(fetch.mock.callCount(), 0);
});

test("forward only allowed parameters and return complete non-thought text", async () => {
  process.env.GEMINI_MODEL = "gemini-test";
  const parts = [{ thought: true, text: "private" }, { text: '{"score":' }, { text: "8}" }];
  fetch.mock.mockImplementation(async () => Response.json({
    candidates: [{ finishReason: "STOP", content: { parts } }],
    usageMetadata: { totalTokenCount: 10 }
  }));
  const response = await post({
    prompt: "راجع المسودة", systemInstruction: "Review", jsonMode: true, maxOutputTokens: 50000,
    tools: ["unknown"], thinkingLevel: "high"
  });
  assert.equal(response.status, 200);
  const [url, request] = fetch.mock.calls[0].arguments;
  assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent");
  assert.equal(request.headers["x-goog-api-key"], process.env.GEMINI_API_KEY);
  assert.equal(request.redirect, "error");
  assert.ok(request.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(request.body), {
    contents: [{ role: "user", parts: [{ text: "راجع المسودة" }] }],
    systemInstruction: { parts: [{ text: "Review" }] },
    generationConfig: { maxOutputTokens: 16384, responseMimeType: "application/json" }
  });
  assert.deepEqual(await response.json(), {
    text: '{"score":8}', model: "gemini-test", usage: { totalTokenCount: 10 }
  });
});

test("never present empty, incomplete, blocked or malformed results as valid reviews", async () => {
  for (const [content, code] of [
    [{}, "EMPTY_OUTPUT"],
    [{ promptFeedback: { blockReason: "SAFETY" } }, "BLOCKED"],
    [{ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: "part" }] } }] }, "INCOMPLETE_OUTPUT"],
    [{ candidates: [{ content: { parts: [{ text: "part" }] } }] }, "INVALID_OUTPUT"]
  ]) {
    fetch.mock.mockImplementation(async () => Response.json(content));
    const response = await post({ prompt: "Draft", jsonMode: true });
    assert.equal(response.ok, false);
    assert.equal((await response.json()).code, code);
  }
});

test("upstream errors, timeouts and quota limits do not leak request details", async () => {
  for (const [result, status] of [
    [new Response("private", { status: 429 }), 429],
    [Response.json({ error: { message: "private" } }, { status: 403 }), 502],
    [new DOMException("private", "TimeoutError"), 504],
    [new Error("private"), 502]
  ]) {
    fetch.mock.mockImplementation(async () => {
      if (result instanceof Error) throw result;
      return result;
    });
    const response = await post({ prompt: "Draft" });
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /private|test-fixture/);
  }
});
