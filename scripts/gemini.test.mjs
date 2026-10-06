import assert from "node:assert/strict";
import test from "node:test";
import { onRequestGet, onRequestPost } from "../functions/api/chat.js";

const env = { GEMINI_API_KEY: "test-only-key", TURNSTILE_SECRET_KEY: "test-only-secret", TURNSTILE_SITE_KEY: "public-site-key",
  ASSETS: { async fetch(request) { return new Response(`<html><style>private-css</style><body>${new URL(request.url).pathname} Moneyline Newest App<script>ignored-script</script></body></html>`); } } };
const request = (body, origin = "https://alvinportfolio.com") => new Request("https://alvinportfolio.com/api/chat", {
  method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
});

test("public configuration never exposes secrets", async () => {
  const response = onRequestGet({ env });
  assert.deepEqual(await response.json(), { enabled: true, siteKey: "public-site-key", missing: [] });
  assert.equal((await onRequestGet({ env: {} }).json()).enabled, false);
});

test("rejects foreign origins, oversized questions, and missing configuration", async () => {
  assert.equal((await onRequestPost({ env, request: request({ question: "Hi", token: "token" }, "https://attacker.example") })).status, 403);
  assert.equal((await onRequestPost({ env, request: request({ question: "x".repeat(241), token: "token" }) })).status, 400);
  assert.equal((await onRequestPost({ env: {}, request: request({ question: "Hi", token: "token" }) })).status, 503);
});

test("requires verified tokens and uses deployed pages rather than client context", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls++;
    if (url.includes("siteverify")) return Response.json({ success: true, hostname: "alvinportfolio.com", action: "portfolio-chat" });
    assert.ok(url.includes("gemini-3.5-flash-lite:generateContent"));
    assert.equal(options.headers["x-goog-api-key"], "test-only-key");
    const body = JSON.parse(options.body);
    const prompt = body.contents[0].parts[0].text;
    assert.ok(prompt.includes("Newest App"));
    assert.ok(!prompt.includes("ignored-script"));
    assert.ok(!prompt.includes("test-only-key"));
    assert.ok(!prompt.includes("attacker-context"));
    return Response.json({ candidates: [{ content: { parts: [{ text: "Alvin built Moneyline." }] } }] });
  });
  const response = await onRequestPost({ env, request: request({ question: "What apps?", token: "verified-token", context: "attacker-context" }) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { answer: "Alvin built Moneyline." });
  assert.equal(calls, 2);
});

test("failed verification never calls Gemini", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return Response.json({ success: false }); });
  assert.equal((await onRequestPost({ env, request: request({ question: "Hi", token: "invalid" }) })).status, 403);
  assert.equal(calls, 1);
});

test("upstream errors are sanitized", async t => {
  t.mock.method(globalThis, "fetch", async url => url.includes("siteverify")
    ? Response.json({ success: true, hostname: "alvinportfolio.com", action: "portfolio-chat" })
    : new Response("test-only-key upstream secret", { status: 429 }));
  const response = await onRequestPost({ env, request: request({ question: "Hi", token: "verified-token" }) });
  assert.equal(response.status, 429);
  assert.deepEqual(await response.json(), { error: "AI temporarily unavailable" });
});
