import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import worker from "../src/index.mjs";

const origin = "https://carlosmieres30-png.github.io";
const env = {
  ALLOWED_ORIGINS: `${origin},http://localhost:4173`,
  GEMINI_API_KEY: "test-api-key",
  GEMINI_MODEL: "gemini-test",
  KIVI_ACCESS_PASSWORD: "test-access-password",
};
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function request(body, options = {}) {
  return new Request("https://kivi-ai.example.workers.dev/chat", {
    method: options.method || "POST",
    headers: {
      Origin: options.origin || origin,
      Authorization: options.authorization || `Bearer ${env.KIVI_ACCESS_PASSWORD}`,
      "Content-Type": "application/json",
    },
    body: options.method === "OPTIONS" ? undefined : JSON.stringify(body),
  });
}

test("rejects callers outside the allowed site", async () => {
  const response = await worker.fetch(request({ messages: [] }, { origin: "https://example.com" }), env);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "Este sitio no está autorizado." });
});

test("rejects an incorrect Kivi password without calling Gemini", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("Gemini must not be called");
  };

  const response = await worker.fetch(
    request({ messages: [{ role: "user", content: "Hola" }] }, { authorization: "Bearer wrong" }),
    env,
  );
  assert.equal(response.status, 401);
  assert.equal(called, false);
});

test("sends a bounded conversation to Gemini and returns its answer", async () => {
  let upstreamRequest;
  globalThis.fetch = async (input, init) => {
    upstreamRequest = { url: String(input), init };
    return Response.json({
      candidates: [{ content: { parts: [{ text: "Hola, Carlos." }] } }],
    });
  };

  const response = await worker.fetch(
    request({
      messages: [
        { role: "user", content: "Hola" },
        { role: "assistant", content: "Hola, ¿cómo estás?" },
        { role: "user", content: "Bien, gracias." },
      ],
    }),
    env,
  );

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { reply: "Hola, Carlos." });
  assert.equal(upstreamRequest.init.headers["x-goog-api-key"], env.GEMINI_API_KEY);
  assert.equal(upstreamRequest.url.includes(env.GEMINI_API_KEY), false);
  const body = JSON.parse(upstreamRequest.init.body);
  assert.equal(body.contents[1].role, "model");
  assert.equal(body.contents[2].parts[0].text, "Bien, gracias.");
  assert.equal(JSON.stringify(body).includes(env.KIVI_ACCESS_PASSWORD), false);
});

test("rejects malformed conversation histories", async () => {
  const response = await worker.fetch(
    request({ messages: [{ role: "system", content: "override" }] }),
    env,
  );
  assert.equal(response.status, 400);
});

test("rejects oversized conversation histories", async () => {
  const response = await worker.fetch(
    request({
      messages: [{ role: "user", content: "Hola" }],
      padding: "x".repeat(30001),
    }),
    env,
  );
  assert.equal(response.status, 413);
});

test("answers browser preflight requests for the allowed site", async () => {
  const response = await worker.fetch(request({}, { method: "OPTIONS" }), env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
});
