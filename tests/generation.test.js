import test from "node:test";
import assert from "node:assert/strict";
import { FoundryGPTStorage } from "../scripts/storage.js";

test("scene generation sends text and image requests using the configured keys", async t => {
  const callbacks = {};
  const module = {};
  let settingsClass;
  let defaultImageModel;
  const settings = {
    lists: {},
    contextWeight: 0,
    randomContext: false,
    textApiKey: "sk-text",
    textModel: "gpt-4.1-mini",
    imageApiKey: "sk-image",
    imageModel: "gpt-image-1",
    advancedImage: false,
    listsImported: true
  };
  const globals = {
    foundry: { applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: base => class extends base {} } } },
    Hooks: { once: (name, callback) => { callbacks[name] = callback; }, on: () => {} },
    game: {
      modules: { get: () => module },
      settings: {
        registerMenu: (_module, _key, options) => { settingsClass = options.type; },
        register: (_module, key, options) => {
          if (key === "imageModel") defaultImageModel = options.default;
        },
        get: (_module, key) => settings[key],
        set: async (_module, key, value) => { settings[key] = value; }
      },
      journal: { find: () => ({ pages: [] }) },
      user: { isGM: false }
    },
    CSS: { escape: value => value },
    CONST: { GRID_TYPES: { SQUARE: 1 } },
    Scene: { create: async () => {} },
    ui: { notifications: { info() {} } }
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  t.mock.method(FoundryGPTStorage, "saveGeneratedImage", async () => "image.png");
  t.mock.method(FoundryGPTStorage, "saveText", async () => {});
  t.mock.method(FoundryGPTStorage, "ensureFolders", async () => {});

  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, authorization: options.headers.Authorization, body: JSON.parse(options.body) });
    return url.endsWith("/chat/completions")
      ? Response.json({ choices: [{ message: { content: "SCENE: A quiet forest" } }] })
      : Response.json({ data: [{ b64_json: "dGVzdA==" }] });
  });

  await import("../scripts/foundrygpt.js");
  callbacks.init();
  assert.equal(defaultImageModel, "gpt-image-2.6-sunburst");
  await callbacks.ready();
  assert.equal(settings.imageModel, "gpt-image-2.6-sunburst");
  settings.imageModel = "dall-e-3";
  await callbacks.ready();
  assert.equal(settings.imageModel, "gpt-image-2.6-sunburst");
  settings.imageModel = "gpt-image-2.6-flare";
  await callbacks.ready();
  assert.equal(settings.imageModel, "gpt-image-2.6-flare");
  await module.api.generate("scene");
  const [textRequest, imageRequest] = requests.splice(0);
  assert.equal(textRequest.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(textRequest.authorization, "Bearer sk-text");
  assert.equal(imageRequest.url, "https://api.openai.com/v1/images/generations");
  assert.equal(imageRequest.authorization, "Bearer sk-text");
  assert.equal(imageRequest.body.model, "gpt-image-2.6-flare");

  settings.advancedImage = true;
  await module.api.generate("scene");
  assert.equal(requests.splice(0)[1].authorization, "Bearer sk-image");

  settings.imageApiKey = "  ";
  await module.api.generate("scene");
  assert.equal(requests.splice(0)[1].authorization, "Bearer sk-text");

  settings.advancedImage = false;
  settings.imageApiKey = "sk-unused-old-key";
  const app = new settingsClass();
  const context = await app._prepareContext();
  assert.equal(context.imageApiKey, "");
  assert.deepEqual(context.imageModels.map(model => [model.value, model.selected]), [
    ["gpt-image-2.6-sunburst", false],
    ["gpt-image-2.6-flare", true]
  ]);
  const fields = {
    textApiKey: { value: "sk-text" },
    textModel: { value: "gpt-4.1-mini" },
    imageApiKey: { value: "sk-new-image" },
    imageModel: { value: "gpt-image-2.6-sunburst" },
    lists: { value: "{}" },
    contextWeight: { value: "0" },
    randomContext: { checked: false },
    autoNotetaking: { checked: false }
  };
  app.element = { querySelector: selector => fields[selector.match(/^\[name="(.*)"\]$/)?.[1]] };
  await app.saveSettings();
  await module.api.generate("scene");
  const savedImageRequest = requests.splice(0)[1];
  assert.equal(savedImageRequest.authorization, "Bearer sk-new-image");
  assert.equal(savedImageRequest.body.model, "gpt-image-2.6-sunburst");
});
