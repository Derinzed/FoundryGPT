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
  const dialogOptions = [];
  let confirm = true;
  const errors = [];
  const warnings = [];
  const itemPacks = [];
  let npcPayload = { name: "NPC", description: "SCENE: A quiet forest", items: [] };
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
    actorDescriptionPath: "",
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
      DialogV2: { wait: async options => { dialogOptions.push(options); return dialogs.shift(); }, confirm: async () => confirm } } },
      utils: {
        deepClone: value => structuredClone(value), escapeHTML: value => value,
        getProperty: (object, path) => path.split(".").reduce((value, key) => value?.[key], object)
      }
    },
    Hooks: { once: (name, callback) => { callbacks[name] = callback; }, on: (name, callback) => { callbacks[name] = callback; } },
    game: {
      modules: { get: () => module },
      system: { id: "test-system", title: "Test System", version: "2.0" },
      settings: {
        registerMenu: (_module, _key, options) => { settingsClass = options.type; },
        register: (_module, key, options) => {
          if (key === "imageModel") defaultImageModel = options.default;
        },
        get: (_module, key) => settings[key],
        set: async (_module, key, value) => { settings[key] = value; }
      },
      packs: {
        get: id => id.endsWith("foundrygpt-location-lists") ? locationPack : pack,
        *[Symbol.iterator]() { yield* itemPacks; }
      },
      journal: { find: () => ({ pages: [] }) },
      user: { isGM: false }
    },
    CSS: { escape: value => value },
    CONST: {
      GRID_TYPES: { SQUARE: 1, GRIDLESS: 0 },
      DOCUMENT_OWNERSHIP_LEVELS: { OBSERVER: 2 },
      JOURNAL_ENTRY_PAGE_FORMATS: { HTML: 1 }
    },
    CONFIG: {
      Actor: { documentClass: { TYPES: ["npc"] } },
      Item: { documentClass: { TYPES: ["equipment"] } }
    },
    Scene: { create: async () => {} },
    Actor: { create: async data => ({ name: data.name, system: {} }) },
    Item: { create: async () => {} },
    JournalEntry: { create: async () => {} },
    Macro: { create: async () => {} },
    canvas: { tokens: { controlled: [] } },
    ui: { notifications: { info() {}, warn: message => warnings.push(message), error: message => errors.push(message) } }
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
    const body = JSON.parse(options.body);
    requests.push({ url, authorization: options.headers.Authorization, body });
    const isNpcPrompt = body.messages?.[1]?.content.includes("Game system:");
    return url.endsWith("/chat/completions")
      ? Response.json({ choices: [{ message: { content: isNpcPrompt ? JSON.stringify(npcPayload) : "SCENE: A quiet forest" } }] })
      : Response.json({ data: [{ b64_json: "dGVzdA==" }] });
  });

  await import("../scripts/foundrygpt.js");
  callbacks.init();
  assert.equal(defaultImageModel, "gpt-image-2.6-sunburst");
  await callbacks.ready();
  assert.equal(settings.imageModel, "gpt-image-2.6-sunburst");
  const createdMacros = [];
  globals.game.user.isGM = true;
  globals.game.macros = { find: predicate => createdMacros.find(predicate) };
  globals.Macro.create = async data => { createdMacros.push(data); };
  await callbacks.ready();
  await callbacks.ready();
  assert.equal(createdMacros.length, 5);
  assert.match(createdMacros.find(macro => macro.name === "Find Actor Text Fields").command, /api\.findActorTextFields/);
  globals.game.user.isGM = false;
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
    actorDescriptionPath: { value: "  system.details.description.value  " },
    actorNotesPath: { value: "" },
    contextWeight: { value: "0" },
    randomContext: { checked: false },
    autoNotetaking: { checked: false }
  };
  app.element = { querySelector: selector => fields[selector.match(/^\[name="(.*)"\]$/)?.[1]] };
  await app.saveSettings();
  assert.equal(settings.actorDescriptionPath, "system.details.description.value");
  assert.equal((await app._prepareContext()).actorDescriptionPath, "system.details.description.value");
  settings.actorDescriptionPath = "";
  fields.actorDescriptionPath.value = "";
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
  const sceneDefinition = structuredClone(settings.generators.scene);
  let customScene;
  globals.Scene.create = async data => { customScene = data; };
  settings.generators.scene.textPrompt = "Custom text for {sceneScaleDetail}.";
  settings.generators.scene.imagePrompt = "Custom image of {sceneScale}: {description}. {selectedPrompt}";
  settings.generators.scene.output.sceneScales.city = "a floating city map";
  settings.generators.scene.output.rules = { padding: 0.1, grid: "gridless" };
  await module.api.generate("scene", "", { sceneScale: "city" });
  const [customText, customImage] = requests.splice(0);
  assert.match(customText.body.messages[1].content, /Custom text for a floating city map/);
  assert.match(customImage.body.prompt, /Custom image of city: A quiet forest/);
  assert.equal(customScene.padding, 0.1);
  assert.equal(customScene.grid.type, 0);
  settings.generators.scene = sceneDefinition;
  await assert.rejects(() => module.api.generate("scene", "", { sceneScale: "planetary" }), /Invalid choice for "Scene scale"/);
  assert.equal(requests.length, 0);

  await module.api.generate("npc");
  let [text, image] = requests.splice(0);
  assert.match(text.body.messages[1].content, /Ancestry: Elven character/);
  assert.match(text.body.messages[0].content, /for the requested game system/);
  assert.doesNotMatch(text.body.messages[0].content, /system-neutral/);
  assert.match(text.body.messages[1].content, /Game system: Test System \(ID: test-system, version: 2\.0\)/);
  assert.match(text.body.messages[1].content, /Do not generate statistics, equipment, spells, feats/);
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

  const oldLists = settings.lists;
  settings.lists = {
    sceneWorld: { theme: "Fantasy", enabled: true, options: ["Fantasy only"] },
    sciWorld: { theme: "Sci-Fi", enabled: false, options: ["Sci-fi only"] },
    sceneMood: { themes: ["Fantasy", "Sci-Fi"], enabled: true, options: ["Shared mood"] }
  };
  settings.themeStates = {};
  assert.deepEqual((await app._prepareContext()).themes, [
    { name: "Fantasy", enabled: true }, { name: "Sci-Fi", enabled: false }
  ]);
  fields.lists.value = JSON.stringify(settings.lists);
  fields.theme_Fantasy.checked = false;
  fields["theme_Sci-Fi"].checked = true;
  await app.saveSettings();
  assert.equal(settings.lists.sceneMood.enabled, true);
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneMood", "sciWorld"]);
  await module.api.generate("scene", "", { sceneScale: "city" });
  let multiThemePrompt = requests.splice(0)[0].body.messages[1].content;
  assert.match(multiThemePrompt, /Shared mood/);
  assert.match(multiThemePrompt, /Sci-fi only/);
  assert.doesNotMatch(multiThemePrompt, /Fantasy only/);

  fields.lists.value = JSON.stringify(settings.lists);
  fields["theme_Sci-Fi"].checked = false;
  await app.saveSettings();
  assert.equal(settings.lists.sceneMood.enabled, false);
  assert.deepEqual((await generator._prepareContext()).listRows, []);
  await module.api.generate("scene", "", { sceneScale: "city" });
  multiThemePrompt = requests.splice(0)[0].body.messages[1].content;
  assert.doesNotMatch(multiThemePrompt, /Shared mood|Sci-fi only|Fantasy only/);

  settings.lists.sceneLocationKind = { themes: ["Fantasy", "Sci-Fi"], enabled: true, options: ["Building"] };
  await assert.rejects(() => module.api.generate("scene", "", { sceneScale: "location" }), /No enabled choices/);
  assert.equal(requests.length, 0);

  fields.lists.value = JSON.stringify(settings.lists);
  fields.theme_Fantasy.checked = true;
  await app.saveSettings();
  assert.equal(settings.lists.sceneMood.enabled, true);
  assert.deepEqual((await app._prepareContext()).themes, [
    { name: "Fantasy", enabled: true }, { name: "Sci-Fi", enabled: false }
  ]);
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneWorld", "sceneMood"]);
  settings.lists = oldLists;
  settings.themeStates = { Fantasy: true, "Sci-Fi": false };
  fields.theme_Fantasy.checked = true;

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
    generatorTextPrompt: { value: "Return JSON with title and description fields." },
    generatorImagePrompt: { value: "Create an illustration. {description}" },
    generatorSceneScales: { value: "{}" }, generatorOutputRules: { value: '{"pageName":"Legends"}' },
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
  assert.equal(settings.generators.lore.imagePrompt, "Create an illustration. {description}");
  assert.equal(app.settingsDraft.fields.textApiKey.value, "unsaved-key");
  editorFields.textApiKey.value = "reset";
  await app._onRender({}, {});
  assert.equal(editorFields.textApiKey.value, "unsaved-key");
  assert.equal(details.open, true);
  let createdJournal;
  globals.JournalEntry.create = async data => { createdJournal = data; return data; };
  await module.api.generate("lore");
  const [, loreImage] = requests.splice(0);
  assert.match(loreImage.body.prompt, /Create an illustration/);
  assert.equal(createdJournal.pages[0].name, "Legends");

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
    sceneShipType: { enabled: true, options: ["World ship"] },
    sceneMood: { themes: ["Fantasy", "Sci-Fi"], enabled: true, options: ["Imported shared mood"] }
  }) } }] };
  globals.game.journal.get = () => worldJournal;
  editorFields.listSource.value = "world-journal";
  editorFields.lists.value = JSON.stringify(settings.lists);
  await settingHandlers['[data-action="import-lists"]']();
  assert.deepEqual(settings.lists.sceneShipType.options, ["World ship"]);
  const savedThemeStates = settings.themeStates;
  settings.themeStates = { Fantasy: false, "Sci-Fi": false };
  generator.optionValues.sceneScale = "city";
  assert.equal((await generator._prepareContext()).listRows.some(row => row.key === "sceneMood"), false);
  settings.themeStates = savedThemeStates;

  const actor = {
    name: "NPC", isOwner: true,
    system: { notes: { value: "<p>Existing notes</p>" }, details: { description: { value: "Default description" } } },
    async update(changes) {
      if (Object.hasOwn(changes, "system.notes.value")) this.system.notes.value = changes["system.notes.value"];
      if (Object.hasOwn(changes, "system.details.description.value")) this.system.details.description.value = changes["system.details.description.value"];
    }
  };
  let actorData;
  globals.Actor.create = async data => { actorData = data; return actor; };
  settings.actorDescriptionPath = "system.details.description.value";
  settings.actorNotesPath = "system.notes.value";
  await module.api.generate("npc");
  requests.splice(0);
  assert.equal(actorData.img, "image.png");
  assert.equal(actorData.prototypeToken.texture.src, "image.png");
  assert.match(actorData.flags.FoundryGPT.description, /quiet forest/);
  assert.equal(actor.system.details.description.value, "<p>SCENE: A quiet forest</p>");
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

  settings.actorDescriptionPath = "system.invalid";
  await assert.rejects(() => module.api.generate("npc"), /no text description field/);
  requests.splice(0);

  settings.actorDescriptionPath = "system.notes.value";
  settings.actorNotesPath = "system.notes.value";
  actor.system.notes.value = "<p>Existing notes</p>";
  await module.api.generate("npc");
  requests.splice(0);
  assert.equal(actor.system.notes.value, "<p>Existing notes</p><p>SCENE: A quiet forest</p>");

  globals.game.system = { id: "pf2e", title: "Pathfinder Second Edition", version: "7.9.1" };
  npcPayload = {
    name: "NPC", description: "An explorer", items: [], spellcasting: null,
    stats: {
      level: 2, armorClass: 18, hitPoints: 35, speed: 25, perception: 8,
      abilities: { str: 3, dex: 2, con: 2, int: 0, wis: 1, cha: 0 },
      saves: { fortitude: 8, reflex: 6, will: 5 }, skills: { athletics: 9 }
    }
  };
  await module.api.generate("npc");
  const [pf2eRequest] = requests.splice(0);
  assert.match(pf2eRequest.body.messages[1].content, /Create a Pathfinder 2e NPC/);
  assert.equal(actorData.system.details.level.value, 2);
  assert.equal(actorData.system.attributes.hp.max, 35);
  assert.deepEqual(actorData.system.skills.athletics, { base: 9 });
  const spellSource = {
    _id: "spell", name: "Force Barrage", type: "spell",
    system: { traits: { value: [] }, location: { value: null } }
  };
  itemPacks.push({
    collection: "pf2e.spells", title: "PF2e Spells", documentName: "Item", visible: true,
    metadata: { packageType: "system" },
    async getIndex() { return [{ _id: "spell", name: "Force Barrage", type: "spell" }]; },
    async getDocument() { return { type: "spell", source: spellSource }; }
  });
  globals.game.items.fromCompendium = document => structuredClone(document.source);
  const pf2eItems = [];
  actor.createEmbeddedDocuments = async (_type, items) => {
    pf2eItems.push(...structuredClone(items));
    return items.map(item => ({ ...item, id: item.type === "spellcastingEntry" ? "entry-id" : "spell-id" }));
  };
  npcPayload.items = [{ name: "Force Barrage", kind: "spell", uses: 2 }];
  npcPayload.spellcasting = { tradition: "arcane", ability: "int", attack: 8, dc: 18, focusPoints: 0 };
  await module.api.generate("npc");
  requests.splice(0);
  assert.deepEqual(actorData.flags.FoundryGPT.requestedItems, ["Force Barrage"]);
  assert.deepEqual(pf2eItems.find(item => item.type === "spell").system.location, {
    value: "entry-id", uses: { value: 2, max: 2 }
  });
  npcPayload.stats.level = "2";
  await assert.rejects(() => module.api.generate("npc"), /level to be an integer/);
  assert.equal(requests.splice(0).length, 1);
  itemPacks.length = 0;
  globals.game.system = { id: "test-system", title: "Test System", version: "2.0" };
  globals.game.packs[Symbol.iterator] = () => { throw new Error("Unsupported systems must not search compendiums"); };
  actor.createEmbeddedDocuments = async () => { throw new Error("Unsupported systems must not add items"); };
  npcPayload = { name: "NPC", description: "An explorer", stats: { hitPoints: 999 }, items: ["Longsword"] };
  warnings.length = 0;
  await module.api.generate("npc");
  requests.splice(0);
  assert.equal(Object.hasOwn(actorData, "system"), false);
  assert.equal(Object.hasOwn(actorData.flags.FoundryGPT, "requestedItems"), false);
  assert.ok(warnings.some(message => message.includes("image and description only")));

  npcPayload = { name: "", description: "An explorer" };
  await assert.rejects(() => module.api.generate("npc"), /expected JSON with a name and description/);
  assert.equal(requests.splice(0).length, 1);
  npcPayload = { name: "NPC", description: "SCENE: A quiet forest", items: [] };

  actor.type = "npc";
  actor.toObject = () => ({ system: structuredClone(actor.system) });
  actor.system.details.privateField = "Do not display this value";
  const actorUpdate = t.mock.method(actor, "update");
  const secondActor = {
    name: "Other actor", type: "creature", isOwner: true,
    system: { biography: { value: "private biography" }, counter: 1, items: [{ note: "array entry" }] },
    toObject() { return { system: structuredClone(this.system) }; }
  };
  globals.canvas.tokens.controlled = [{ actor }];
  globals.game.actors.contents = [actor, secondActor];
  dialogOptions.length = 0;
  dialogs.push("1", undefined);
  await module.api.findActorTextFields();
  assert.match(dialogOptions[0].content, /NPC \(npc\) - selected token/);
  assert.match(dialogOptions[0].content, /Other actor \(creature\)/);
  assert.equal(dialogOptions[0].buttons[0].callback(null, { form: { elements: { actor: { value: "1" } } } }), "1");
  assert.match(dialogOptions[1].content, /system\.biography\.value/);
  assert.doesNotMatch(dialogOptions[1].content, /private biography|system\.items\.0\.note/);
  dialogOptions.length = 0;
  dialogs.push("0", undefined);
  await module.api.findActorTextFields();
  assert.match(dialogOptions[1].content, /system\.details\.description\.value/);
  assert.match(dialogOptions[1].content, /system\.notes\.value/);
  assert.doesNotMatch(dialogOptions[1].content, /Do not display this value/);
  assert.equal(actorUpdate.mock.calls.length, 0);
  dialogOptions.length = 0;
  dialogs.push(null);
  await module.api.findActorTextFields();
  assert.equal(dialogOptions.length, 1);
  globals.canvas.tokens.controlled = [];
  globals.game.actors.contents = [{ isOwner: false }];
  await module.api.findActorTextFields();
  assert.match(errors.at(-1), /No owned actors/);
});
