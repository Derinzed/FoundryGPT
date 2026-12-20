import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FoundryGPTStorage } from "../scripts/storage.js";
import { FoundryGPTCore } from "../scripts/core.js";

test("scene generation sends text and image requests using the configured keys", async t => {
  const callbacks = {};
  const module = {};
  let settingsClass;
  let defaultImageModel;
  let packLoads = 0;
  const dialogs = [];
  let confirm = true;
  const errors = [];
  const pack = {
    index: [{ _id: "lists" }],
    async getIndex() { packLoads += 1; },
    async getDocument() {
      return { pages: [{ name: "Lists", text: { content: JSON.stringify({
        sceneWorld: { theme: "Fantasy", enabled: true, options: ["Default"] },
        sciWorld: { theme: "Sci-Fi", enabled: true, options: ["Default"] }
      }) } }] };
    }
  };
  const locationJournal = JSON.parse(readFileSync(new URL("../packs/foundrygpt-location-lists.db", import.meta.url), "utf8"));
  const locationPack = {
    index: [{ _id: locationJournal._id }],
    async getIndex() { packLoads += 1; },
    async getDocument() { return locationJournal; }
  };
  const settings = {
    lists: { sceneLocationKind: { enabled: true, options: ["Building", "Ship", "Outdoor"] } },
    generators: FoundryGPTCore.defaultGenerators(),
    templates: {},
    actorNotesPath: "",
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
    foundry: {
      applications: { api: { ApplicationV2: class {
        render() { return this; }
        async _onRender() {}
      }, HandlebarsApplicationMixin: base => class extends base {},
      DialogV2: { wait: async () => dialogs.shift(), confirm: async () => confirm } } },
      utils: {
        deepClone: value => structuredClone(value), escapeHTML: value => value,
        getProperty: (object, path) => path.split(".").reduce((value, key) => value?.[key], object)
      }
    },
    Hooks: { once: (name, callback) => { callbacks[name] = callback; }, on: (name, callback) => { callbacks[name] = callback; } },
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
      packs: { get: id => id.endsWith("foundrygpt-location-lists") ? locationPack : pack },
      journal: { find: () => ({ pages: [] }) },
      user: { isGM: false }
    },
    CSS: { escape: value => value },
    CONST: {
      GRID_TYPES: { SQUARE: 1 },
      DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2 },
      JOURNAL_ENTRY_PAGE_FORMATS: { HTML: 1 }
    },
    CONFIG: {
      Actor: { documentClass: { TYPES: ["npc"] } },
      Item: { documentClass: { TYPES: ["equipment"] } }
    },
    Scene: { create: async () => {} },
    Actor: { create: async () => {} },
    Item: { create: async () => {} },
    JournalEntry: { create: async () => {} },
    ui: { notifications: { info() {}, warn() {}, error: message => errors.push(message) } }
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
  assert.match(textRequest.body.messages[1].content, /Create new and distinct content/);
  assert.doesNotMatch(textRequest.body.messages[1].content, /Reference-use rules/);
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
    lists: { value: JSON.stringify(settings.lists) },
    actorNotesPath: { value: "" },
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

  settings.lists = {
    sceneLocationKind: { enabled: true, options: ["Building", "Ship", "Outdoor"] },
    sceneWorld: { enabled: true, options: ["Fantastic world"] },
    sceneLocation: { enabled: true, options: ["Cavern", "Ruins"], disabledOptions: ["Ruins"] },
    npcRace: { enabled: true, options: ["Elven character"] },
    itemType: { enabled: true, options: ["Magic sword"] },
    sciTech: { enabled: true, options: ["Robotics"] },
    sciWorld: { enabled: false, theme: "Sci-Fi", options: ["Cyberpunk"] }
  };
  for (const [scale, mapType] of [
    ["world", /world map/],
    ["region", /regional map/],
    ["city", /city map/],
    ["location", /battlemap/]
  ]) {
    await module.api.generate("scene", "", { sceneScale: scale });
    const [text, image] = requests.splice(0);
    assert.match(text.body.messages[1].content, new RegExp(`${scale}-scale TTRPG map`));
    assert.match(text.body.messages[1].content, /Setting genre: Fantastic world/);
    if (scale === "location") assert.match(text.body.messages[1].content, /Surrounding setting: Cavern/);
    assert.match(text.body.messages[1].content, /Technology: Robotics/);
    assert.doesNotMatch(text.body.messages[1].content, /Elven character|Magic sword|Cyberpunk|Ruins/);
    assert.match(image.body.prompt, new RegExp(`${scale}-scale TTRPG map`));
    assert.match(image.body.prompt, mapType);
    assert.match(image.body.prompt, /straight-down, overhead map view/);
    assert.match(image.body.prompt, /Setting genre: Fantastic world/);
    if (scale === "location") assert.match(image.body.prompt, /Surrounding setting: Cavern/);
    assert.doesNotMatch(image.body.prompt, /Cyberpunk|Ruins/);
  }
  await assert.rejects(() => module.api.generate("scene", "", { sceneScale: "planetary" }), /Invalid choice for "Scene scale"/);
  assert.equal(requests.length, 0);

  await module.api.generate("npc");
  let [text, image] = requests.splice(0);
  assert.match(text.body.messages[1].content, /Ancestry: Elven character/);
  assert.doesNotMatch(text.body.messages[1].content, /Fantastic world|Magic sword/);
  assert.match(image.body.prompt, /character portrait of the NPC/);
  assert.match(image.body.prompt, /Ancestry: Elven character/);

  await module.api.generate("item");
  [text, image] = requests.splice(0);
  assert.match(text.body.messages[1].content, /Item type: Magic sword/);
  assert.doesNotMatch(text.body.messages[1].content, /Fantastic world|Elven character/);
  assert.match(image.body.prompt, /image of the item/);
  assert.match(image.body.prompt, /Item type: Magic sword/);

  const generator = module.api.openGenerator("scene");
  const sceneContext = await generator._prepareContext();
  assert.equal(sceneContext.isScene, true);
  assert.deepEqual(sceneContext.listRows.map(row => row.key), ["sceneWorld", "sceneLocation", "sciTech", "sceneLocationKind"]);
  assert.deepEqual(sceneContext.listRows.map(row => row.label), ["Setting Genre", "Surrounding Setting", "Technology", "Scene Location Kind"]);
  settings.lists.sciTech.enabled = false;
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneWorld", "sceneLocation", "sceneLocationKind"]);
  const handlers = {};
  const optionHandlers = {};
  generator.element = {
    querySelector(selector) {
      if (selector === '[name="override"]') return { value: "" };
      if (selector === '[name="sceneScale"]') return { value: "city" };
      return { addEventListener: (_event, handler) => { handlers[selector] = handler; } };
    },
    querySelectorAll: selector => selector === "[data-generator-option]" ? [{
      addEventListener: (_event, handler) => { optionHandlers.sceneScale = handler; }
    }] : []
  };
  await generator._onRender({}, {});
  await optionHandlers.sceneScale({ currentTarget: { dataset: { generatorOption: "sceneScale" }, value: "city" } });
  await handlers['[data-action="generate"]']();
  assert.match(requests.splice(0)[1].body.prompt, /city-scale TTRPG map/);

  settings.lists = {
    sceneWorld: {
      enabled: true,
      options: [{ value: "Dark fantasy", enabled: false }],
      disabledOptions: ["Dark fantasy"]
    }
  };
  generator.element.querySelectorAll = () => [{ checked: true, dataset: { optionIndex: "0" } }];
  await generator.applyOptionSelections();
  assert.equal(settings.lists.sceneWorld.options[0].enabled, true);
  assert.deepEqual(settings.lists.sceneWorld.disabledOptions, []);

  settings.lists = {
    sceneWorld: { theme: "Fantasy", enabled: true, options: ["Custom"] },
    sceneTerrain: { theme: "Fantasy", enabled: false, options: ["Forest"] },
    sciWorld: { theme: "Sci-Fi", enabled: false, options: ["Cyberpunk"] },
    sciTech: { theme: "Sci-Fi", enabled: false, options: ["Robotics"] }
  };
  fields.lists.value = JSON.stringify(settings.lists);
  fields.theme_Fantasy = { checked: true };
  fields["theme_Sci-Fi"] = { checked: false };
  await app.saveSettings();
  assert.equal(settings.lists.sceneTerrain.enabled, false);
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneWorld"]);

  fields.lists.value = JSON.stringify(settings.lists);
  fields["theme_Sci-Fi"].checked = true;
  await app.saveSettings();
  assert.equal(settings.lists.sciWorld.enabled, true);
  assert.equal(settings.lists.sciTech.enabled, true);
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneWorld", "sciWorld", "sciTech"]);

  fields.lists.value = JSON.stringify(settings.lists);
  fields["theme_Sci-Fi"].checked = false;
  await app.saveSettings();
  assert.equal(settings.lists.sciWorld.enabled, false);
  assert.equal(settings.lists.sciTech.enabled, false);

  settings.listsImported = false;
  settings.listsInitialized = false;
  await callbacks.ready();
  assert.equal(settings.listsInitialized, false);
  assert.deepEqual(settings.lists.sceneWorld.options, ["Custom"]);
  assert.equal(settings.lists.sciWorld.enabled, false);
  settings.lists.sceneWorld.enabled = false;
  await callbacks.ready();
  assert.equal(packLoads, 0);
  assert.equal(settings.lists.sceneWorld.enabled, false);

  settings.contextWeight = 50;
  settings.randomContext = true;
  settings.lists.sceneLocationKind = { enabled: true, options: ["Building", "Ship", "Outdoor"] };
  globals.game.actors = Object.assign([{ name: "Reference Actor" }], { size: 1 });
  globals.game.items = Object.assign([{ name: "Reference Item" }], { size: 1 });
  globals.game.scenes = Object.assign([{ name: "Reference Scene" }], { size: 1 });
  globals.game.journal = Object.assign([{
    name: "FoundryGPTContext",
    pages: [{ text: { content: "<p>Reference campaign notes</p>" } }]
  }], { size: 1 });
  for (const type of ["scene", "npc", "item", "quest"]) {
    await module.api.generate(type);
    const [referenceText, referenceImage] = requests.splice(0);
    const prompt = referenceText.body.messages[1].content;
    assert.match(prompt, /Reference campaign notes/);
    assert.match(prompt, /Random actor: Reference Actor/);
    assert.match(prompt, /Random item: Reference Item/);
    assert.match(prompt, /Random scene: Reference Scene/);
    assert.match(prompt, /Random journal: FoundryGPTContext/);
    assert.match(prompt, /exactly one abstract hook from all references combined/);
    assert.match(prompt, /not one hook per reference/);
    assert.match(prompt, /do not copy their names, wording, identifiable characters, places, items, plots, or visual designs/);
    assert.match(referenceImage.body.prompt, /without copying or recreating reference material or introducing additional reference hooks/);
    assert.doesNotMatch(referenceImage.body.prompt, /Reference Actor|Reference Item|Reference Scene|Reference campaign notes/);
  }

  settings.contextWeight = 0;
  settings.randomContext = false;
  settings.lists = {
    sceneLocationKind: { enabled: true, options: ["Building", "Ship", "Outdoor"] },
    sceneShipType: { enabled: true, options: ["Galley", "Frigate"], disabledOptions: ["Frigate"] }
  };
  generator.optionValues = { sceneScale: "location", locationKind: "Ship" };
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key).sort(), ["sceneLocationKind", "sceneShipType"]);
  generator.optionValues.locationKind = "Building";
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneLocationKind"]);
  generator.optionValues.locationKind = "Ship";
  const generatorHandlers = {};
  generator.element = {
    querySelector(selector) {
      if (selector === '[name="override"]') return { value: "Extra detail" };
      return { addEventListener: (_event, handler) => { generatorHandlers[selector] = handler; } };
    },
    querySelectorAll: selector => selector === '[data-list-key="sceneShipType"]'
      ? [{ checked: true, dataset: { optionIndex: "0" } }, { checked: false, dataset: { optionIndex: "1" } }]
      : []
  };
  await generator._onRender({}, {});
  dialogs.push("Ships");
  await generatorHandlers['[data-action="save-template"]']();
  assert.deepEqual(settings.templates.Ships.options, { sceneScale: "location", locationKind: "Ship" });
  assert.deepEqual(settings.templates.Ships.selections.sceneShipType, ["Frigate"]);
  assert.equal(settings.templates.Ships.override, "Extra detail");
  settings.lists.sceneShipType.disabledOptions = [];
  generator.optionValues = { sceneScale: "world" };
  await generatorHandlers['[name="template"]']({ currentTarget: { value: "Ships" } });
  assert.deepEqual(settings.lists.sceneShipType.disabledOptions, ["Frigate"]);
  assert.equal(generator.optionValues.locationKind, "Ship");
  assert.equal(generator.override, "Extra detail");
  assert.deepEqual((await module.api.openGenerator("npc")._prepareContext()).templates, []);
  await assert.rejects(() => { dialogs.push("__proto__"); return module.api.saveTemplate("", {}); }, /valid template name/);

  const settingHandlers = {};
  const editorFields = {
    generatorId: { value: "lore" }, generatorLabel: { value: "Lore" },
    generatorPrompt: { value: "Create a legend." }, generatorOptions: { value: "[]" },
    generatorLists: { value: "[]" }, generatorOutput: { value: "journal" },
    generatorDocumentType: { value: "" }, generatorOtherLists: { checked: false },
    lists: { name: "lists", value: JSON.stringify(settings.lists) },
    textApiKey: { name: "textApiKey", value: "unsaved-key" },
    listSource: { value: "compendiums" }
  };
  const details = { open: true };
  app.editorId = "__new";
  app.element = {
    querySelector(selector) {
      if (selector === "details") return details;
      const name = selector.match(/^\[name="(.*)"\]$/)?.[1];
      if (name && editorFields[name]) return editorFields[name];
      return { addEventListener: (_event, handler) => { settingHandlers[selector] = handler; } };
    },
    querySelectorAll: () => [editorFields.lists, editorFields.textApiKey]
  };
  await app._onRender({}, {});
  await settingHandlers['[data-action="save-generator"]']();
  assert.equal(settings.generators.lore.output.type, "journal");
  assert.equal(app.settingsDraft.fields.textApiKey.value, "unsaved-key");
  editorFields.textApiKey.value = "reset";
  await app._onRender({}, {});
  assert.equal(editorFields.textApiKey.value, "unsaved-key");
  assert.equal(details.open, true);
  let createdJournal;
  globals.JournalEntry.create = async data => { createdJournal = data; return data; };
  await module.api.generate("lore");
  requests.splice(0);
  assert.equal(createdJournal.pages[0].name, "Quest");

  editorFields.lists.value = JSON.stringify(settings.lists);
  await settingHandlers['[data-action="import-lists"]']();
  assert.equal(packLoads, 2);
  assert.deepEqual(settings.lists.sceneLocationKind.options, ["Building", "Ship", "Outdoor"]);
  assert.ok(settings.lists.sceneShipType.options.includes("Merchant ship"));
  settings.lists.sceneShipType.options = ["Custom ship"];
  editorFields.lists.value = JSON.stringify(settings.lists);
  confirm = false;
  await settingHandlers['[data-action="import-lists"]']();
  assert.deepEqual(settings.lists.sceneShipType.options, ["Custom ship"]);
  confirm = true;
  const worldJournal = { pages: [{ name: "Custom lists", text: { content: JSON.stringify({
    sceneShipType: { enabled: true, options: ["World ship"] }
  }) } }] };
  globals.game.journal.get = () => worldJournal;
  editorFields.listSource.value = "world-journal";
  editorFields.lists.value = JSON.stringify(settings.lists);
  await settingHandlers['[data-action="import-lists"]']();
  assert.deepEqual(settings.lists.sceneShipType.options, ["World ship"]);

  const actor = {
    name: "NPC", isOwner: true, system: { notes: { value: "<p>Existing notes</p>" } },
    async update(changes) { this.system.notes.value = changes["system.notes.value"]; }
  };
  let actorData;
  globals.Actor.create = async data => { actorData = data; return actor; };
  settings.actorNotesPath = "system.notes.value";
  await module.api.generate("npc");
  requests.splice(0);
  assert.equal(actorData.img, "image.png");
  assert.equal(actorData.prototypeToken.texture.src, "image.png");
  assert.match(actorData.flags.FoundryGPT.description, /quiet forest/);
  assert.match(actor.system.notes.value, /Existing notes.*quiet forest/);

  const controls = [{ action: "existing" }];
  callbacks.getHeaderControlsActorSheetV2({ actor }, controls);
  assert.equal(controls.length, 2);
  assert.equal(controls[1].action, "existing");
  dialogs.push("Hello", "__END__");
  await controls[0].onClick();
  requests.splice(0);
  assert.match(actor.system.notes.value, /Existing notes.*FoundryGPT Conversation.*Hello.*quiet forest/);
  settings.actorNotesPath = "system.missing";
  t.mock.method(console, "error", () => {});
  await controls[0].onClick();
  assert.match(errors.at(-1), /no text notes field/);
});
