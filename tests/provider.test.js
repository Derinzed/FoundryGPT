import test from "node:test";
import assert from "node:assert/strict";
import { FoundryGPTProvider } from "../scripts/provider.js";

test("sends the configured text model and trimmed key to the text endpoint", async t => {
  let request;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    request = { url, options };
    return Response.json({ choices: [{ message: { content: " A scene " } }] });
  });
  const provider = new FoundryGPTProvider({ textApiKey: "  sk-test  ", textModel: "gpt-4.1-mini" });
  assert.equal(await provider.generateText("A prompt"), "A scene");
  assert.equal(request.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(request.options.headers.Authorization, "Bearer sk-test");
  assert.equal(JSON.parse(request.options.body).model, "gpt-4.1-mini");
  assert.equal(JSON.parse(request.options.body).messages[1].content, "A prompt");
});

test("scene images can use automatic sizing without changing other image defaults", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return Response.json({ data: [{ b64_json: "image" }] });
  });
  const provider = new FoundryGPTProvider({ imageApiKey: "sk-test", imageModel: "gpt-image-2.6-sunburst" });
  await provider.generateImage("map", { size: "auto" });
  await provider.generateImage("item");
  assert.equal(requests[0].size, "auto");
  assert.equal(requests[1].size, "1024x1024");
});

test("reports the API's 429 code and request ID after a rejected request", async t => {
  let sent = false;
  t.mock.method(globalThis, "fetch", async () => {
    sent = true;
    return Response.json(
      { error: { message: "Quota exceeded", code: "insufficient_quota" } },
      { status: 429, headers: { "x-request-id": "req-test" } }
    );
  });
  const provider = new FoundryGPTProvider({ textApiKey: "sk-test", textModel: "gpt-4.1-mini" });
  await assert.rejects(() => provider.generateText("test"), /Text API error 429: Quota exceeded \(code: insufficient_quota; request ID: req-test\)/);
  assert.equal(sent, true);
});

test("reports network failures without mislabeling them as quota errors", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Failed to fetch"); });
  const provider = new FoundryGPTProvider({ textApiKey: "sk-test", textModel: "gpt-4.1-mini" });
  await assert.rejects(() => provider.generateText("test"), /No response was received from the OpenAI API/);
});
