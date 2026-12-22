import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FoundryGPTStorage } from "../scripts/storage.js";
import { FoundryGPTCore } from "../scripts/core.js";
import "./support/bundled-data.js";

test("generator template nests the list-mode block around the list controls only", () => {
  const template = readFileSync(new URL("../templates/generator.hbs", import.meta.url), "utf8");
  const stack = [];
  let listBlock;
  for (const match of template.matchAll(/\{\{([#/])(if|unless|each)\b([^}]*)\}\}/g)) {
    const [, marker, name, argument] = match;
    if (marker === "#") stack.push({ name, argument: argument.trim(), start: match.index });
    else {
      const open = stack.pop();
      assert.equal(open?.name, name);
      if (open.name === "unless" && open.argument === "disableLists") {
        listBlock = [open.start, match.index + match[0].length];
      }
    }
  }
  assert.equal(stack.length, 0);
  assert.ok(listBlock);
  const lists = template.slice(...listBlock);
  assert.match(lists, /class="foundrygpt-lists"/);
  assert.match(lists, /\{\{#each listRows\}\}/);
  assert.doesNotMatch(lists, /name="override"|data-action="generate"/);
  assert.match(template.slice(listBlock[1]), /name="override"/);
  assert.match(template.slice(listBlock[1]), /data-action="generate"/);
});

test("scene generation sends text and image requests using the configured keys", async t => {
  const callbacks = {};
  const module = {};
  let settingsClass;
  let defaultImageModel;
  let defaultReviewPreparedPrompt;
  let packLoads = 0;
  const dialogs = [];
  const dialogOptions = [];
  let confirm = true;
  const errors = [];
  const warnings = [];
  const itemPacks = [];
  const folders = [
    { id: "scene-folder", name: "FoundryGPT", type: "Scene", folder: null },
    { id: "nested-actor", name: "FoundryGPT", type: "Actor", folder: { id: "parent" } }
  ];
  let itemData;
  let imageDimensions = { width: 1536, height: 1024 };
  let npcPayload = { name: "NPC", description: "SCENE: A quiet forest", items: [] };
  const bundledJournals = readFileSync(new URL("../packs/foundrygpt-attributes.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line));
  const regionalJournals = readFileSync(new URL("../packs/foundrygpt-world-regions.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line));
  const tileJournals = readFileSync(new URL("../packs/foundrygpt-world-tiles.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line));
  const layerJournals = readFileSync(new URL("../packs/foundrygpt-world-layers.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line));
  const recoveryJournals = JSON.parse(readFileSync(new URL("../data/world-journal-recovery.json", import.meta.url), "utf8"));
  let brokenWorldJournals = true;
  const pack = {
    locked: true,
    index: bundledJournals.map(journal => ({ _id: journal._id })),
    async getIndex() { packLoads += 1; },
    async getDocument(id) {
      const journal = bundledJournals.find(entry => entry._id === id);
      return brokenWorldJournals && recoveryJournals.some(entry => entry._id === id)
        ? { ...journal, pages: [] } : journal;
    }
  };
  const regionalPack = {
    index: regionalJournals.map(journal => ({ _id: journal._id })),
    async getIndex() {},
    async getDocument(id) { return regionalJournals.find(journal => journal._id === id); }
  };
  const tilePack = {
    index: tileJournals.map(journal => ({ _id: journal._id })),
    async getIndex() {},
    async getDocument(id) { return tileJournals.find(journal => journal._id === id); }
  };
  const layerPack = {
    index: layerJournals.map(journal => ({ _id: journal._id })),
    async getIndex() {},
    async getDocument(id) { return layerJournals.find(journal => journal._id === id); }
  };
  const settings = {
    lists: { sceneLocationKind: { enabled: true, options: ["Building", "Ship", "Outdoor"] } },
    generators: FoundryGPTCore.defaultGenerators(),
    templates: {},
    actorDescriptionPath: "",
    actorNotesPath: "",
    contextWeight: 0,
    randomContext: false,
    reviewPreparedPrompt: false,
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
        _onClose() {}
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
          if (key === "reviewPreparedPrompt") defaultReviewPreparedPrompt = options.default;
        },
        get: (_module, key) => settings[key],
        set: async (_module, key, value) => { settings[key] = value; }
      },
      packs: {
        get: id => id === "FoundryGPT.foundrygpt-generation-lists" ? pack
          : id === "FoundryGPT.foundrygpt-world-regions" ? regionalPack
            : id === "FoundryGPT.foundrygpt-world-tiles" ? tilePack
              : id === "FoundryGPT.foundrygpt-world-layers" ? layerPack : undefined,
        *[Symbol.iterator]() { yield* itemPacks; }
      },
      folders: { find: predicate => folders.find(predicate) },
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
    Item: { create: async data => { itemData = data; } },
    JournalEntry: { create: async () => {} },
    Folder: { create: async data => {
      const folder = { ...data, id: `folder-${data.type}`, folder: null };
      folders.push(folder);
      return folder;
    } },
    Image: class {
      async decode() {}
      get naturalWidth() { return imageDimensions.width; }
      get naturalHeight() { return imageDimensions.height; }
    },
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
  const preRequests = [];
  let holdText;
  let preFailure = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/data/world-journal-recovery.json")) return Response.json(recoveryJournals);
    const body = JSON.parse(options.body);
    const request = { url, authorization: options.headers.Authorization, body };
    const isPreGeneration = body.messages?.[0]?.content.startsWith("You prepare prompts for Foundry VTT generation.");
    (isPreGeneration ? preRequests : requests).push(request);
    if (holdText && url.endsWith("/chat/completions")) await holdText;
    if (isPreGeneration) {
      if (preFailure) return Response.json({ error: { message: "Refinement failed" } }, { status: 429 });
      return Response.json({ choices: [{ message: { content: `Prepared prompt:\n${body.messages[1].content}` } }] });
    }
    const isNpcPrompt = body.messages?.[1]?.content.includes("Game system:");
    return url.endsWith("/chat/completions")
      ? Response.json({ choices: [{ message: { content: isNpcPrompt ? JSON.stringify(npcPayload) : "SCENE: A quiet forest" } }] })
      : Response.json({ data: [{ b64_json: "dGVzdA==" }] });
  });

  await import("../scripts/foundrygpt.js");
  callbacks.init();
  assert.equal(defaultImageModel, "gpt-image-2.6-sunburst");
  assert.equal(defaultReviewPreparedPrompt, false);
  delete settings.generators.world;
  await callbacks.ready();
  brokenWorldJournals = false;
  assert.equal(settings.imageModel, "gpt-image-2.6-sunburst");
  assert.equal(settings.generators.world.output.type, "world");
  assert.ok(warnings.some(message => message.includes("using recovery definitions")));
  const worldWindow = module.api.openGenerator("world");
  const worldContext = await worldWindow._prepareContext();
  assert.equal(worldContext.isWorld, true);
  assert.deepEqual(
    (({ min, max, step, value }) => ({ min, max, step, value }))(worldContext.generatorOptions[0]),
    { min: 1, max: 1000, step: 1, value: 1 }
  );
  assert.equal(worldContext.worldTiles, 9);
  assert.equal(worldContext.worldEstimate, 5);
  worldWindow.optionValues.blockCount = 1000;
  assert.equal((await worldWindow._prepareContext()).worldTooLarge, true);
  worldWindow.optionValues.blockCount = 1;
  worldWindow.disableLists = true;
  assert.equal((await worldWindow._prepareContext()).generatorOptions[0].value, 1);
  const currentWorld = settings.generators.world;
  const legacyWorld = JSON.parse(bundledJournals.find(journal => journal._id === "fgptWorldProf001")
    .pages[0].text.content.replace(/^<pre>|<\/pre>$/g, "")).world;
  legacyWorld.options.push({ id: "season", label: "Season", choices: ["Winter"], default: "Winter" });
  settings.generators.world = legacyWorld;
  const migrated = await worldWindow._prepareContext();
  assert.deepEqual(migrated.generatorOptions.map(option => option.id), ["blockCount", "surroundingLayers", "borderTiles", "season"]);
  assert.equal(migrated.worldTiles, 9);
  assert.ok(settings.generators.world.options.some(option => option.id === "tileCount"));
  settings.generators.world = currentWorld;
  const appPrototype = Object.getPrototypeOf(worldWindow);
  const originalConsoleError = console.error;
  appPrototype.render = () => Promise.reject(new Error("render failed"));
  console.error = () => {};
  try {
    await assert.rejects(module.api.openGenerator("world"), /render failed/);
    assert.ok(errors.some(message => message.includes("could not open the world generator")));
  } finally {
    delete appPrototype.render;
    console.error = originalConsoleError;
    errors.length = 0;
  }
  const createdMacros = [];
  globals.game.user.isGM = true;
  globals.game.macros = { find: predicate => createdMacros.find(predicate) };
  globals.Macro.create = async data => { createdMacros.push(data); };
  await callbacks.ready();
  await callbacks.ready();
  assert.equal(createdMacros.length, 6);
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
  assert.equal(dialogOptions.length, 0);

  settings.generators.scene.output.imageSize = "1536x1024";
  await module.api.generate("scene");
  assert.equal(requests.splice(0)[1].body.size, "1536x1024");
  delete settings.generators.scene.output.imageSize;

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
    context_actors: { checked: true },
    context_items: { checked: true },
    context_scenes: { checked: true },
    context_journals: { checked: true },
    autoNotetaking: { checked: false },
    reviewPreparedPrompt: { checked: false }
  };
  app.element = { querySelector: selector => fields[selector.match(/^\[name="(.*)"\]$/)?.[1]] };
  await app.saveSettings();
  assert.equal(settings.reviewPreparedPrompt, false);
  fields.reviewPreparedPrompt.checked = true;
  await app.saveSettings();
  assert.equal((await app._prepareContext()).reviewPreparedPrompt, true);
  fields.reviewPreparedPrompt.checked = false;
  await app.saveSettings();
  assert.equal(settings.reviewPreparedPrompt, false);
  assert.equal(settings.actorDescriptionPath, "system.details.description.value");
  assert.equal((await app._prepareContext()).actorDescriptionPath, "system.details.description.value");
  settings.actorDescriptionPath = "";
  fields.actorDescriptionPath.value = "";
  await module.api.generate("scene");
  const savedImageRequest = requests.splice(0)[1];
  assert.equal(savedImageRequest.authorization, "Bearer sk-new-image");
  assert.equal(savedImageRequest.body.model, "gpt-image-2.6-sunburst");

  settings.lists = {
    sceneLocationKind: { enabled: true, options: ["Building", "Ship", "Outdoor"], excludeFromAutomatic: true },
    sceneWorld: { enabled: true, options: ["Fantastic world"] },
    sceneLocation: { enabled: true, options: ["Cavern", "Ruins"], disabledOptions: ["Ruins"] },
    npcRace: { enabled: true, options: ["Elven character"] },
    itemType: { enabled: true, options: ["Magic sword"] },
    sciTech: { enabled: true, options: ["Robotics"] },
    sciWorld: { enabled: false, theme: "Sci-Fi", options: ["Cyberpunk"] }
  };
  settings.reviewPreparedPrompt = true;
  const originalEscape = globals.foundry.utils.escapeHTML;
  globals.foundry.utils.escapeHTML = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  for (const type of ["scene", "npc", "item", "quest"]) {
    dialogs.push("Edited prompt for the final generation");
    await module.api.generate(type, "Discarded </textarea> original");
    const dialog = dialogOptions.at(-1);
    assert.match(dialog.content, /Original generation inputs:/);
    assert.match(dialog.content, /&lt;\/textarea&gt;/);
    assert.doesNotMatch(dialog.content, /Discarded <\/textarea>/);
    assert.equal(dialog.buttons[0].callback(null, { form: { elements: { preparedPrompt: { value: "Edited" } } } }), "Edited");
    const [text, image] = requests.splice(0);
    assert.match(text.body.messages[1].content, /Edited prompt for the final generation/);
    assert.match(image.body.prompt, /Edited prompt for the final generation/);
    assert.doesNotMatch(text.body.messages[1].content, /Discarded|Original generation inputs:/);
    assert.doesNotMatch(image.body.prompt, /Discarded|Original generation inputs:/);
  }
  globals.foundry.utils.escapeHTML = originalEscape;
  dialogs.push(null);
  assert.equal(await module.api.generate("scene", "Canceled"), null);
  assert.equal(requests.length, 0);
  dialogs.push("   ");
  await assert.rejects(() => module.api.generate("scene"), /prepared prompt cannot be empty/);
  assert.equal(requests.length, 0);
  settings.reviewPreparedPrompt = false;
  preRequests.length = 0;
  for (const type of ["scene", "npc", "item", "quest"]) {
    await module.api.generate(type, "A distinctive user request", {}, { disableLists: true });
    const pre = preRequests.shift();
    const [text, image] = requests.splice(0);
    assert.match(pre.body.messages[1].content, /User override: A distinctive user request/);
    assert.doesNotMatch(pre.body.messages[1].content, /Fantastic world|Cavern|Elven character|Magic sword|Robotics/);
    assert.match(text.body.messages[1].content, /Prepared prompt:/);
    assert.match(image.body.prompt, /Prepared prompt:/);
    assert.doesNotMatch(text.body.messages[1].content, /Fantastic world|Cavern|Elven character|Magic sword|Robotics/);
  }
  for (const request of ["a map of an oceanic world", "a city map with canals"]) {
    await module.api.generate("scene", request, {}, { disableLists: true });
    const pre = preRequests.shift();
    const [text, image] = requests.splice(0);
    for (const prompt of [pre.body.messages[1].content, text.body.messages[1].content, image.body.prompt]) {
      assert.ok(prompt.includes(request));
      assert.doesNotMatch(prompt, /location-scale|battlemap|Scene scale:|Location category:/i);
    }
  }
  preFailure = true;
  await assert.rejects(() => module.api.generate("item", "Failure test"), /Pre-generation prompt preparation failed:.*Refinement failed/);
  assert.equal(requests.length, 0);
  preFailure = false;
  preRequests.length = 0;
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
    if (scale === "location") assert.match(text.body.messages[1].content, /Location type: Cavern/);
    assert.match(text.body.messages[1].content, /Technology: Robotics/);
    assert.doesNotMatch(text.body.messages[1].content, /Elven character|Magic sword|Cyberpunk|Ruins/);
    assert.match(image.body.prompt, new RegExp(`${scale}-scale TTRPG map`));
    assert.equal(image.body.size, "auto");
    assert.match(image.body.prompt, mapType);
    assert.match(image.body.prompt, /straight-down, overhead map view/);
    assert.match(image.body.prompt, /Setting genre: Fantastic world/);
    if (scale === "location") assert.match(image.body.prompt, /Location type: Cavern/);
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
  assert.equal(customScene.folder, "scene-folder");
  assert.equal(customScene.width, 1536);
  assert.equal(customScene.height, 1024);
  settings.generators.scene.preGenerationPrompt = "Custom refinement for {sceneScaleDetail}: {selectedPrompt}";
  preRequests.length = 0;
  await module.api.generate("scene", "Floating gardens", { sceneScale: "city" });
  assert.match(preRequests[0].body.messages[1].content, /Custom refinement for a floating city map/);
  assert.match(preRequests[0].body.messages[1].content, /User override: Floating gardens/);
  assert.match(requests.splice(0)[0].body.messages[1].content, /Prepared prompt:.*Custom refinement/s);
  imageDimensions = { width: 1024, height: 1536 };
  await module.api.generate("scene", "portrait map", { sceneScale: "city" });
  const [, portraitImage] = requests.splice(0);
  assert.equal(portraitImage.body.size, "auto");
  assert.match(portraitImage.body.prompt, /User request: portrait map/);
  assert.equal(customScene.width, 1024);
  assert.equal(customScene.height, 1536);
  imageDimensions = { width: 1536, height: 1024 };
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
  assert.match(text.body.messages[1].content, /Setting genre: Fantastic world/);
  assert.doesNotMatch(text.body.messages[1].content, /Magic sword/);
  assert.match(image.body.prompt, /character portrait of the NPC/);
  assert.match(image.body.prompt, /Ancestry: Elven character/);

  await module.api.generate("item");
  assert.equal(itemData.folder, "folder-Item");
  [text, image] = requests.splice(0);
  assert.equal(image.body.size, "1024x1024");
  assert.match(text.body.messages[1].content, /Item type: Magic sword/);
  assert.match(text.body.messages[1].content, /Setting genre: Fantastic world/);
  assert.doesNotMatch(text.body.messages[1].content, /Elven character/);
  assert.match(image.body.prompt, /image of the item/);
  assert.match(image.body.prompt, /Item type: Magic sword/);

  const generator = module.api.openGenerator("scene");
  const sceneContext = await generator._prepareContext();
  assert.equal(sceneContext.isScene, true);
  assert.deepEqual(sceneContext.listRows.map(row => row.key), ["sceneLocation", "sceneWorld", "sciTech"]);
  assert.deepEqual(sceneContext.listRows.map(row => row.label), ["Surrounding Setting", "Setting Genre", "Technology"]);
  const previousThemeStates = settings.themeStates;
  const previousOptionValues = structuredClone(generator.optionValues);
  const previousSceneDefinition = settings.generators.scene;
  settings.generators.scene = {
    ...previousSceneDefinition,
    options: [...previousSceneDefinition.options, { id: "drive", label: "Drive", theme: "Sci-Fi", choices: ["Warp"] }]
  };
  settings.lists.starshipShape = FoundryGPTCore.defaultLists().starshipShape;
  settings.themeStates = { Fantasy: true, "Sci-Fi": false };
  generator.optionValues = { sceneScale: "location", locationKind: "Starship" };
  const fantasyScene = await generator._prepareContext();
  assert.ok(!fantasyScene.generatorOptions.find(option => option.id === "locationKind").choices.some(choice => choice.value === "Starship"));
  assert.ok(!fantasyScene.generatorOptions.some(option => option.id === "drive"));
  assert.equal(generator.optionValues.locationKind, "Building");
  assert.ok(!fantasyScene.listRows.some(row => row.key === "starshipShape"));
  await assert.rejects(() => module.api.generate("scene", "", { sceneScale: "location", locationKind: "Starship" }), /Invalid choice for "Location category"/);
  settings.themeStates = { Fantasy: false, "Sci-Fi": true };
  generator.optionValues.locationKind = "Starship";
  const starshipScene = await generator._prepareContext();
  assert.ok(starshipScene.generatorOptions.find(option => option.id === "locationKind").choices.some(choice => choice.value === "Starship"));
  assert.ok(starshipScene.generatorOptions.some(option => option.id === "drive"));
  assert.ok(starshipScene.listRows.some(row => row.key === "starshipShape"));
  await module.api.generate("scene", "", { sceneScale: "location", locationKind: "Starship" });
  assert.match(requests.splice(0)[0].body.messages[1].content, /Starship hull shape:/);
  generator.optionValues.locationKind = "Ship";
  assert.ok(!(await generator._prepareContext()).listRows.some(row => row.key === "starshipShape"));
  await module.api.generate("scene", "", { sceneScale: "location", locationKind: "Ship" });
  assert.doesNotMatch(requests.splice(0)[0].body.messages[1].content, /Starship hull shape:/);
  settings.generators.scene = previousSceneDefinition;
  settings.themeStates = previousThemeStates;
  generator.optionValues = previousOptionValues;
  delete settings.lists.starshipShape;
  settings.lists.sciTech.enabled = false;
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneLocation", "sceneWorld"]);
  const handlers = {};
  const optionHandlers = {};
  const generationStatus = {};
  generator.element = {
    querySelector(selector) {
      if (selector === "[data-generation-status]") return generationStatus;
      if (selector === '[name="override"]') return { value: "" };
      if (selector === '[name="sceneScale"]') return { value: "city" };
      return { addEventListener: (_event, handler) => { handlers[selector] = handler; } };
    },
    querySelectorAll: selector => selector === "[data-generator-option]" ? [{
      addEventListener: (_event, handler) => { optionHandlers.sceneScale = handler; }
    }] : []
  };
  await generator._onRender({}, {});
  const cachedLists = structuredClone(settings.lists);
  await handlers['[name="disableLists"]']({ currentTarget: { checked: true } });
  assert.equal((await generator._prepareContext()).disableLists, true);
  assert.deepEqual((await generator._prepareContext()).listRows, []);
  assert.deepEqual((await generator._prepareContext()).generatorOptions, []);
  await handlers['[name="disableLists"]']({ currentTarget: { checked: false } });
  assert.deepEqual(settings.lists, cachedLists);
  await optionHandlers.sceneScale({ currentTarget: { dataset: { generatorOption: "sceneScale" }, value: "city" } });
  await handlers['[data-action="generate"]']();
  assert.match(requests.splice(0)[1].body.prompt, /city-scale TTRPG map/);
  let releaseText;
  holdText = new Promise(resolve => { releaseText = resolve; });
  const firstGeneration = handlers['[data-action="generate"]']();
  const secondGeneration = handlers['[data-action="generate"]']();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(generationStatus.hidden, false);
  assert.equal(generationStatus.textContent, "Generating 2 requests...");
  assert.equal((await generator._prepareContext()).activeGenerations, 2);
  await generator._onRender({}, {});
  assert.equal(generationStatus.textContent, "Generating 2 requests...");
  const secondWindow = module.api.openGenerator("npc");
  const secondStatus = {};
  secondWindow.element = {
    querySelector: selector => selector === "[data-generation-status]" ? secondStatus : null,
    querySelectorAll: () => []
  };
  await secondWindow._onRender({}, {});
  assert.equal(secondStatus.hidden, false);
  assert.equal(secondStatus.textContent, "Generating 2 requests...");
  await optionHandlers.sceneScale({ currentTarget: { dataset: { generatorOption: "sceneScale" }, value: "world" } });
  releaseText();
  await Promise.all([firstGeneration, secondGeneration]);
  holdText = null;
  assert.equal(generationStatus.hidden, true);
  assert.equal(secondStatus.hidden, true);
  secondWindow._onClose({});
  assert.equal((await generator._prepareContext()).activeGenerations, 0);
  requests.splice(0);
  await assert.rejects(() => module.api.generate("unknown"), /Unknown generator/);
  assert.equal(generationStatus.hidden, true);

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
    customList: { enabled: true, options: [
      { value: "Fantasy", theme: "Fantasy" }, { value: "Science", theme: "Sci-Fi" }
    ], disabledOptions: ["Science"] }
  };
  settings.themeStates = { Fantasy: true, "Sci-Fi": false };
  const themedRow = (await generator._prepareContext()).listRows.find(row => row.key === "customList");
  assert.deepEqual(themedRow.options.map(option => option.index), [0]);
  generator.element.querySelectorAll = () => [{ checked: false, dataset: { optionIndex: "0" } }];
  await generator.applyOptionSelections();
  assert.deepEqual(settings.lists.customList.disabledOptions.sort(), ["Fantasy", "Science"]);

  settings.lists.customList = { enabled: true, options: [
    { value: "Hidden theme", theme: "Fantasy" },
    { value: "Hidden category", theme: "Sci-Fi", when: { locationKind: "Building" } },
    { value: "Visible ship", theme: "Sci-Fi", when: { locationKind: "Ship" } }
  ], disabledOptions: ["Hidden theme", "Hidden category"] };
  settings.themeStates = { Fantasy: false, "Sci-Fi": true };
  generator.optionValues = { sceneScale: "location", locationKind: "Ship" };
  const conditionalRow = (await generator._prepareContext()).listRows.find(row => row.key === "customList");
  assert.deepEqual(conditionalRow.options.map(option => option.index), [2]);
  generator.element.querySelectorAll = () => [{ checked: false, dataset: { optionIndex: "2" } }];
  await generator.applyOptionSelections();
  assert.deepEqual(settings.lists.customList.disabledOptions.sort(), ["Hidden category", "Hidden theme", "Visible ship"]);
  generator.optionValues.sceneScale = "world";
  const worldRow = (await generator._prepareContext()).listRows.find(row => row.key === "customList");
  assert.deepEqual(worldRow.options.map(option => option.value), ["Hidden category", "Visible ship"]);
  assert.equal(generator.optionValues.locationKind, "Ship");

  const savedSceneGenerator = settings.generators.scene;
  settings.generators.scene = {
    ...savedSceneGenerator,
    lists: [],
    options: [
      { id: "kind", label: "Kind", choices: ["Building", "Ship"] },
      { id: "place", label: "Place", sourceList: "customList" }
    ]
  };
  settings.lists.customList = { enabled: true, options: [
    { value: "Tavern", when: { kind: "Building" } },
    { value: "Frigate", when: { kind: "Ship" } }
  ] };
  generator.optionValues = { kind: "Ship", place: "Frigate" };
  const sourceContext = await generator._prepareContext();
  assert.deepEqual(sourceContext.generatorOptions[1].choices.map(choice => choice.value), ["Frigate"]);
  assert.deepEqual(sourceContext.listRows.find(row => row.key === "customList").options.map(option => option.index), [1]);
  await assert.rejects(() => module.api.generate("scene", "", { kind: "Ship", place: "Tavern" }), /Invalid choice for "Place"/);
  await module.api.generate("scene", "", { kind: "Ship", place: "Frigate" });
  assert.match(requests.splice(0)[0].body.messages[1].content, /Place: Frigate/);
  generator.disableLists = true;
  assert.deepEqual((await generator._prepareContext()).generatorOptions.map(option => option.id), ["kind"]);
  await module.api.generate("scene", "Freeform", {}, { disableLists: true });
  assert.doesNotMatch(requests.splice(0)[0].body.messages[1].content, /Tavern|Frigate|Place:/);
  generator.disableLists = false;
  settings.generators.scene = savedSceneGenerator;

  settings.themeStates = { Fantasy: true, "Sci-Fi": false };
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
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneWorld", "sciTech", "sciWorld"]);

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

  settings.lists.sceneLocationKind = { themes: ["Fantasy", "Sci-Fi"], enabled: true, options: ["Building"], excludeFromAutomatic: true };
  await module.api.generate("scene", "", { sceneScale: "location" });
  requests.splice(0);

  fields.lists.value = JSON.stringify(settings.lists);
  fields.theme_Fantasy.checked = true;
  await app.saveSettings();
  assert.equal(settings.lists.sceneMood.enabled, true);
  assert.deepEqual((await app._prepareContext()).themes, [
    { name: "Fantasy", enabled: true }, { name: "Sci-Fi", enabled: false }
  ]);
  assert.deepEqual((await generator._prepareContext()).listRows.map(row => row.key), ["sceneMood", "sceneWorld"]);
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
  assert.equal(packLoads, 1);
  assert.equal(settings.lists.sceneWorld.enabled, false);

  settings.contextWeight = 50;
  settings.randomContext = true;
  settings.lists.sceneLocationKind = { enabled: true, options: ["Building", "Ship", "Outdoor"], excludeFromAutomatic: true };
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
  settings.contextSources = { actors: true, items: false, scenes: false, journals: false };
  await module.api.generate("scene");
  const [filteredReference] = requests.splice(0);
  assert.match(filteredReference.body.messages[1].content, /Random actor: Reference Actor/);
  assert.doesNotMatch(filteredReference.body.messages[1].content, /Random item:|Random scene:|Random journal:/);
  settings.contextSources = { actors: true, items: true, scenes: true, journals: true };

  settings.contextWeight = 0;
  settings.randomContext = false;
  settings.lists = {
    sceneLocation: { enabled: true, options: [
      { value: "Galley", when: { locationKind: "Ship" } },
      { value: "Frigate", when: { locationKind: "Ship" } },
      { value: "Tavern", when: { locationKind: "Building" } }
    ], disabledOptions: ["Frigate"] }
  };
  generator.optionValues = { sceneScale: "location", locationKind: "Ship" };
  assert.deepEqual((await generator._prepareContext()).listRows[0].options.map(option => option.value), ["Galley", "Frigate"]);
  generator.optionValues.locationKind = "Building";
  assert.deepEqual((await generator._prepareContext()).listRows[0].options.map(option => option.value), ["Tavern"]);
  generator.optionValues.locationKind = "Ship";
  const multiBinding = settings.generators.scene.lists.find(binding => binding.key === "sceneLocation");
  multiBinding.multiSelect = true;
  const multiRow = (await generator._prepareContext()).listRows[0];
  assert.equal(multiRow.multiSelect, true);
  assert.equal(multiRow.rangeMin, 1);
  assert.equal(multiRow.rangeMax, 1);
  settings.lists.sceneLocation.disabledOptions = [];
  await module.api.generate("scene", "", { sceneScale: "location", locationKind: "Ship" },
    { listRanges: { sceneLocation: { min: 2, max: 2 } } });
  const [multiText] = requests.splice(0);
  assert.match(multiText.body.messages[1].content, /Galley/);
  assert.match(multiText.body.messages[1].content, /Frigate/);
  assert.doesNotMatch(multiText.body.messages[1].content, /Tavern/);
  settings.lists.sceneLocation.disabledOptions = ["Frigate"];
  await assert.rejects(() => module.api.generate("scene", "", { sceneScale: "location", locationKind: "Ship" },
    { listRanges: { sceneLocation: { min: 2, max: 2 } } }), /1 available/);
  const generatorHandlers = {};
  const rangeHandlers = [];
  let enableFrigate = false;
  generator.element = {
    querySelector(selector) {
      if (selector === '[name="override"]') return { value: "Extra detail" };
      return { addEventListener: (_event, handler) => { generatorHandlers[selector] = handler; } };
    },
    querySelectorAll: selector => {
      if (selector === '[data-list-key="sceneLocation"]') return [
        { checked: true, dataset: { optionIndex: "0" } }, { checked: enableFrigate, dataset: { optionIndex: "1" } }
      ];
      if (selector === "[data-list-range-key]") return [
        { addEventListener: (_event, handler) => rangeHandlers.push(handler) }
      ];
      return [];
    }
  };
  await generator._onRender({}, {});
  rangeHandlers[0]({ currentTarget: { dataset: { listRangeKey: "sceneLocation", listRangeBound: "min" }, value: "2" } });
  rangeHandlers[0]({ currentTarget: { dataset: { listRangeKey: "sceneLocation", listRangeBound: "max" }, value: "2" } });
  assert.equal((await generator._prepareContext()).listRows[0].rangeMax, "2");
  enableFrigate = true;
  await generatorHandlers['[data-action="generate"]']();
  const [windowText] = requests.splice(0);
  assert.match(windowText.body.messages[1].content, /Galley/);
  assert.match(windowText.body.messages[1].content, /Frigate/);
  enableFrigate = false;
  dialogs.push("Ships");
  await generatorHandlers['[data-action="save-template"]']();
  assert.deepEqual(settings.templates.Ships.options, { sceneScale: "location", locationKind: "Ship" });
  assert.deepEqual(settings.templates.Ships.listRanges, { sceneLocation: { min: "2", max: "2" } });
  assert.deepEqual(settings.templates.Ships.selections.sceneLocation, ["Frigate"]);
  assert.equal(settings.templates.Ships.override, "Extra detail");
  settings.lists.sceneLocation.disabledOptions = [];
  generator.optionValues = { sceneScale: "world" };
  generator.listRanges = {};
  await generatorHandlers['[name="template"]']({ currentTarget: { value: "Ships" } });
  assert.deepEqual(settings.lists.sceneLocation.disabledOptions, ["Frigate"]);
  assert.equal(generator.optionValues.locationKind, "Ship");
  assert.deepEqual(generator.listRanges, { sceneLocation: { min: "2", max: "2" } });
  assert.equal(generator.override, "Extra detail");
  await generatorHandlers['[name="disableLists"]']({ currentTarget: { checked: true } });
  dialogs.push("Freeform");
  await generatorHandlers['[data-action="save-template"]']();
  assert.equal(settings.templates.Freeform.disableLists, true);
  await generatorHandlers['[name="disableLists"]']({ currentTarget: { checked: false } });
  await generatorHandlers['[name="template"]']({ currentTarget: { value: "Freeform" } });
  assert.equal(generator.disableLists, true);
  generator.disableLists = false;
  delete multiBinding.multiSelect;
  generator.listRanges = {};
  assert.deepEqual((await module.api.openGenerator("npc")._prepareContext()).templates, []);
  await assert.rejects(() => { dialogs.push("__proto__"); return module.api.saveTemplate("", {}); }, /valid template name/);

  const settingHandlers = {};
  const editorFields = {
    generatorId: { value: "lore" }, generatorLabel: { name: "generatorLabel", value: "Lore" },
    generatorPrompt: { value: "Create a legend." }, generatorOptions: { value: "[]" },
    generatorLists: { value: "[]" }, generatorOutput: { value: "journal" },
    generatorPreGenerationPrompt: { value: "Prepare a myth with these inputs." },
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
    querySelectorAll: selector => selector === "[name]" ? [editorFields.lists, editorFields.textApiKey, editorFields.generatorLabel] : []
  };
  await app._onRender({}, {});
  await settingHandlers['[data-action="save-generator"]']();
  assert.equal(settings.generators.lore.output.type, "journal");
  assert.equal(settings.generators.lore.preGenerationPrompt, "Prepare a myth with these inputs.");
  assert.equal(settings.generators.lore.imagePrompt, "Create an illustration. {description}");
  assert.equal(app.settingsDraft.fields.textApiKey.value, "unsaved-key");
  app.editorId = "scene";
  editorFields.generatorLabel.value = "Unsaved scene";
  app.captureGeneratorDraft();
  app.editorId = "npc";
  editorFields.generatorLabel.value = "Unsaved NPC";
  app.captureGeneratorDraft();
  app.editorId = "scene";
  editorFields.generatorLabel.value = "reset";
  await app._onRender({}, {});
  assert.equal(editorFields.generatorLabel.value, "Unsaved scene");
  app.editorId = "lore";
  settings.generators.scene.label = "My customized scene";
  confirm = false;
  await settingHandlers['[data-action="adopt-generators"]']();
  assert.equal(settings.generators.scene.label, "My customized scene");
  confirm = true;
  await settingHandlers['[data-action="adopt-generators"]']();
  assert.equal(settings.generators.scene.label, "Scene");
  assert.equal(settings.generators.lore.label, "Lore");
  assert.equal(settings.builtInGeneratorBackups.at(-1).scene.label, "My customized scene");
  await settingHandlers['[data-action="restore-generators"]']();
  assert.equal(settings.generators.scene.label, "My customized scene");
  assert.equal(settings.generators.lore.label, "Lore");
  assert.equal(settings.builtInGeneratorBackups.length, 0);
  editorFields.textApiKey.value = "reset";
  await app._onRender({}, {});
  assert.equal(editorFields.textApiKey.value, "unsaved-key");
  assert.equal(details.open, true);
  let createdJournal;
  globals.JournalEntry.create = async data => { createdJournal = data; return data; };
  await module.api.generate("lore");
  assert.match(preRequests.at(-1).body.messages[1].content, /Prepare a myth with these inputs/);
  const [, loreImage] = requests.splice(0);
  assert.match(loreImage.body.prompt, /Create an illustration/);
  assert.match(loreImage.body.prompt, /Prepared prompt:/);
  assert.equal(createdJournal.pages[0].name, "Legends");
  assert.equal(createdJournal.folder, "folder-JournalEntry");

  settings.lists.sceneShipType = { enabled: true, options: ["Custom legacy ship"] };
  settings.generators.world = JSON.parse(bundledJournals.find(journal => journal._id === "fgptWorldProf001")
    .pages[0].text.content.replace(/^<pre>|<\/pre>$/g, "")).world;
  editorFields.lists.value = JSON.stringify(settings.lists);
  dialogs.push([...bundledJournals.filter(journal => journal._id !== "fgptWorldProf001"),
    ...regionalJournals.filter(journal => journal._id !== "fgptWorldRegP001"),
    ...tileJournals.filter(journal => journal._id !== "fgptWorldTile001"), ...layerJournals].flatMap(journal => {
    const definitions = JSON.parse(journal.pages[0].text.content.replace(/^<pre>|<\/pre>$/g, ""));
    return Object.keys(definitions);
  }).map((_, index) => index));
  await settingHandlers['[data-action="import-lists"]']();
  assert.equal(packLoads, 2);
  const preview = dialogOptions.at(-1);
  assert.match(preview.content, /replace|existing/);
  assert.deepEqual(preview.buttons[0].callback(null, { form: { querySelectorAll: () => [{ value: "0" }, { value: "2" }] } }), [0, 2]);
  assert.equal(settings.importBackups.length, 1);
  assert.equal(settings.importProvenance.lists.sceneLocation.sourceId, "compendiums");
  assert.ok(settings.lists.worldClimate.options.length);
  assert.ok(settings.lists.worldEvent.options.length);
  assert.ok(settings.generators.world.options.some(option => option.id === "borderTiles"));
  assert.equal(settings.generators.world.lists.find(binding => binding.key === "worldEvent").tileRules.coreEvent, true);
  assert.ok(settings.lists.sceneLocation.options.some(option => option.value === "Merchant ship"));
  assert.deepEqual(settings.lists.sceneShipType.options, ["Custom legacy ship"]);
  assert.equal(settings.lists.sceneShipType.excludeFromAutomatic, undefined);
  assert.deepEqual(settings.lists.npcLevel.options, Array.from({ length: 20 }, (_, i) => String(i + 1)));
  editorFields.listSource.value = "character-levels";
  settings.lists.sceneLocation.options = ["Custom ship"];
  editorFields.lists.value = JSON.stringify(settings.lists);
  dialogs.push([0]);
  await settingHandlers['[data-action="import-lists"]']();
  assert.equal(packLoads, 3);
  assert.deepEqual(settings.lists.sceneLocation.options, ["Custom ship"]);
  editorFields.listSource.value = "compendiums";
  settings.lists.sceneLocation.options = ["Custom ship"];
  editorFields.lists.value = JSON.stringify(settings.lists);
  const backupCount = settings.importBackups.length;
  dialogs.push(null);
  await settingHandlers['[data-action="import-lists"]']();
  assert.deepEqual(settings.lists.sceneLocation.options, ["Custom ship"]);
  assert.equal(settings.importBackups.length, backupCount);
  const worldJournal = { name: "Custom lists", pages: [{ name: "Custom lists", text: { content: JSON.stringify({
    sceneLocation: { enabled: true, options: ["World ship"] },
    sceneMood: { themes: ["Fantasy", "Sci-Fi"], enabled: true, options: ["Imported shared mood"] }
  }) } }] };
  globals.game.journal.get = () => worldJournal;
  editorFields.listSource.value = "world-journal";
  editorFields.lists.value = JSON.stringify(settings.lists);
  const previousMood = structuredClone(settings.lists.sceneMood);
  dialogs.push([0]);
  await settingHandlers['[data-action="import-lists"]']();
  assert.deepEqual(settings.lists.sceneLocation.options, ["World ship"]);
  assert.deepEqual(settings.lists.sceneMood, previousMood);
  editorFields.lists.value = JSON.stringify(settings.lists);
  await settingHandlers['[data-action="restore-import"]']();
  assert.deepEqual(settings.lists.sceneLocation.options, ["Custom ship"]);
  assert.equal(settings.importBackups.length, backupCount);

  const listHandlers = {};
  const gui = new settingsClass();
  const guiFields = {
    lists: { name: "lists", value: JSON.stringify({ custom: {
      label: "Before", enabled: true, options: [{ value: "A", theme: "Fantasy" }]
    } }) },
    listEditorKey: { name: "listEditorKey", value: "custom" },
    listEditorLabel: { name: "listEditorLabel", value: "After" },
    listEditorEnabled: { name: "listEditorEnabled", checked: false },
    listEditorThemes: { name: "listEditorThemes", value: "Fantasy, Sci-Fi" },
    listEditorCompatibility: { name: "listEditorCompatibility", value: "specific" },
    listEditorGenerators: { name: "listEditorGenerators", value: "scene, quest" },
    listEditorAddOptions: { name: "listEditorAddOptions", value: "B\nB" }
  };
  for (const [name, field] of Object.entries(guiFields)) {
    field.addEventListener = (_event, handler) => { listHandlers[name] = handler; };
  }
  gui.element = {
    querySelector(selector) {
      const name = selector.match(/^\[name="(.*)"\]$/)?.[1];
      if (name) return guiFields[name] ?? null;
      return { addEventListener: (_event, handler) => { listHandlers[selector] = handler; } };
    },
    querySelectorAll: selector => selector === "[name]" ? Object.values(guiFields) : []
  };
  await gui._onRender({ listEditorKey: "custom" }, {});
  listHandlers.listEditorLabel();
  await assert.rejects(() => gui.saveSettings(), /Apply the list editor changes/);
  listHandlers['[data-action="apply-list-editor"]']();
  const editedList = JSON.parse(guiFields.lists.value).custom;
  assert.equal(editedList.label, "After");
  assert.equal(editedList.enabled, false);
  assert.deepEqual(editedList.generators, ["scene", "quest"]);
  assert.deepEqual(editedList.themes, ["Fantasy", "Sci-Fi"]);
  assert.deepEqual(editedList.options, [{ value: "A", theme: "Fantasy" }, "B"]);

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
  assert.equal(actorData.folder, "folder-Actor");
  assert.equal(folders.filter(folder => folder.type === "Actor" && !folder.folder).length, 1);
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
  settings.lists.npcLevel.disabledOptions = settings.lists.npcLevel.options.filter(value => value !== "2");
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
  assert.match(pf2eRequest.body.messages[1].content, /selected character level is 2/);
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
