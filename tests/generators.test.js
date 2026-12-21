import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FoundryGPTCore } from "../scripts/core.js";
import { generationFolder } from "../scripts/generators/common.js";
import { sceneGenerator } from "../scripts/generators/scene.js";
import "./support/bundled-data.js";

function bundledLists(journalId) {
  const journals = readFileSync(new URL("../packs/foundrygpt-attributes.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line));
  const journal = journals.find(entry => entry._id === journalId);
  assert.ok(journal, `missing bundled journal ${journalId}`);
  return JSON.parse(journal.pages[0].text.content.replace(/^<pre>|<\/pre>$/g, ""));
}

test("generation folders reuse matching root folders and coordinate concurrent creation", async t => {
  const previousGame = Object.getOwnPropertyDescriptor(globalThis, "game");
  const previousFolder = Object.getOwnPropertyDescriptor(globalThis, "Folder");
  t.after(() => {
    if (previousGame) Object.defineProperty(globalThis, "game", previousGame);
    else delete globalThis.game;
    if (previousFolder) Object.defineProperty(globalThis, "Folder", previousFolder);
    else delete globalThis.Folder;
  });
  const folders = [
    { id: "scene-root", name: "FoundryGPT", type: "Scene", folder: null },
    { id: "actor-nested", name: "FoundryGPT", type: "Actor", folder: { id: "parent" } }
  ];
  globalThis.game = { folders: { find: predicate => folders.find(predicate) } };
  let release;
  let creations = 0;
  globalThis.Folder = { create: async data => {
    creations += 1;
    return new Promise(resolve => { release = () => resolve({ id: "actor-root", ...data }); });
  } };
  assert.equal(await generationFolder("Scene"), "scene-root");
  const first = generationFolder("Actor");
  const second = generationFolder("Actor");
  assert.equal(creations, 1);
  release();
  assert.deepEqual(await Promise.all([first, second]), ["actor-root", "actor-root"]);
  globalThis.Folder.create = async () => undefined;
  await assert.rejects(() => generationFolder("Item"), /could not create.*Item folder/);
  globalThis.Folder.create = async () => ({ id: "item-root" });
  assert.equal(await generationFolder("Item"), "item-root");
});

test("scene creation reports unreadable or empty image dimensions", async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Image");
  t.after(() => previous ? Object.defineProperty(globalThis, "Image", previous) : delete globalThis.Image);
  globalThis.Image = class { async decode() { throw new Error("invalid image"); } };
  await assert.rejects(() => sceneGenerator.create({ imagePath: "bad.png" }), /could not read.*dimensions/);
  globalThis.Image = class { async decode() {} };
  await assert.rejects(() => sceneGenerator.create({ imagePath: "empty.png" }), /invalid dimensions/);
});

test("list-free scenes follow the requested map scale instead of defaulting to a battlemap", () => {
  const scene = FoundryGPTCore.defaultGenerators().scene;
  const state = sceneGenerator.prepare(scene, {}, {}, { disableLists: true });
  assert.match(state.sceneScaleDetail, /scale.*user request/);
  assert.doesNotMatch(state.sceneScaleDetail, /battlemap|location/i);
  assert.equal(sceneGenerator.prepare(scene, {}).sceneScale, "location");
});

test("built-in generators use valid create-only definitions", () => {
  const generators = FoundryGPTCore.defaultGenerators();
  for (const [id, generator] of Object.entries(generators)) {
    assert.equal(FoundryGPTCore.validateGenerator(id, generator), generator);
    for (const binding of generator.lists) {
      assert.ok(FoundryGPTCore.defaultLists()[binding.key], `${id} references missing ${binding.key}`);
    }
    assert.ok(generator.options.every(option => !option.sourceList), `${id} duplicates an option as a list`);
  }
  assert.throws(() => FoundryGPTCore.validateGenerator("bad", {
    label: "Bad", basePrompt: "Bad", options: [], lists: [], output: { type: "execute" }
  }), /must create/);
});

test("location category filters a shared attribute and quests can reuse it", () => {
  const lists = bundledLists("fgptLocation0001");
  const generator = FoundryGPTCore.defaultGenerators().scene;
  assert.deepEqual(FoundryGPTCore.optionChoices(generator.options[1], lists), ["Building", "Ship", "Outdoor", "Starship"]);
  const ship = { sceneScale: "location", locationKind: "Ship" };
  assert.deepEqual(Object.keys(FoundryGPTCore.generatorLists("scene", generator, lists, ship)), ["sceneLocation"]);
  const prompt = FoundryGPTCore.buildGeneratorPrompt("scene", generator, lists, ship, "", () => 0);
  assert.match(prompt, /Location category: Ship/);
  assert.match(prompt, /Location type: Merchant ship/);
  assert.doesNotMatch(prompt, /Tavern|Forest clearing/);
  const quest = FoundryGPTCore.defaultGenerators().quest;
  assert.equal(FoundryGPTCore.generatorLists("quest", quest, lists, {}).sceneLocation.options.length, lists.sceneLocation.options.length);
  assert.deepEqual(Object.keys(FoundryGPTCore.generatorLists("scene", generator, lists, { sceneScale: "world" })), []);
});

test("generator options and choices honor their theme states", () => {
  const generator = {
    label: "Example", basePrompt: "Create a thing.", lists: [], output: { type: "item" },
    options: [
      { id: "kind", label: "Kind", choices: ["Common", { value: "Starship", theme: "Sci-Fi" }], default: "Starship" },
      { id: "drive", label: "Drive", theme: "Sci-Fi", choices: ["Warp"] }
    ]
  };
  FoundryGPTCore.validateGenerator("example", generator);
  assert.deepEqual(FoundryGPTCore.themeStates({}, {}, { example: generator }), { "Sci-Fi": true });
  assert.deepEqual(FoundryGPTCore.optionChoices(generator.options[0], {}, {}, { "Sci-Fi": false }), ["Common"]);
  assert.deepEqual(FoundryGPTCore.optionChoices(generator.options[0], {}, {}, { "Sci-Fi": true }), ["Common", "Starship"]);
  assert.equal(FoundryGPTCore.matchesThemes(generator.options[1], { "Sci-Fi": false }), false);
  assert.deepEqual(FoundryGPTCore.optionChoices(generator.options[1], {}, {}, { "Sci-Fi": false }), []);
  const sourceLists = { kinds: { enabled: true, options: ["Ship", { value: "Starship", theme: "Sci-Fi" }] } };
  assert.deepEqual(FoundryGPTCore.optionChoices({ sourceList: "kinds" }, sourceLists, {}, { "Sci-Fi": false }), ["Ship"]);
  sourceLists.kinds.when = { scale: "location" };
  assert.deepEqual(FoundryGPTCore.optionChoices({ sourceList: "kinds" }, sourceLists, { scale: "world" }, { "Sci-Fi": true }), []);
  assert.deepEqual(FoundryGPTCore.optionChoices({ sourceList: "kinds" }, sourceLists, { scale: "location" }, { "Sci-Fi": true }), ["Ship", "Starship"]);
  assert.equal(FoundryGPTCore.matchesThemes({ themes: ["Fantasy", "Sci-Fi"] }, { Fantasy: false, "Sci-Fi": true }), true);
  assert.throws(() => FoundryGPTCore.validateGenerator("example", {
    ...generator, options: [{ id: "kind", label: "Kind", choices: [{ value: "Bad", themes: [3] }] }]
  }), /themes must be non-empty strings/);
});

test("starship shapes are available only for a Sci-Fi starship", () => {
  const generator = FoundryGPTCore.defaultGenerators().scene;
  const allLists = FoundryGPTCore.defaultLists();
  const science = FoundryGPTCore.listsWithThemes(allLists, { Fantasy: false, "Sci-Fi": true });
  const fantasy = FoundryGPTCore.listsWithThemes(allLists, { Fantasy: true, "Sci-Fi": false });
  const selected = { sceneScale: "location", locationKind: "Starship" };
  assert.ok(FoundryGPTCore.generatorLists("scene", generator, science, selected).starshipShape.enabled);
  assert.equal(FoundryGPTCore.generatorLists("scene", generator, fantasy, selected).starshipShape.enabled, false);
  for (const options of [{ sceneScale: "location", locationKind: "Ship" }, { sceneScale: "location", locationKind: "Building" }, { sceneScale: "world" }]) {
    assert.equal(FoundryGPTCore.generatorLists("scene", generator, science, options).starshipShape, undefined);
  }
  const oldGenerator = { ...generator, lists: generator.lists.filter(binding => binding.key !== "starshipShape") };
  assert.equal(FoundryGPTCore.generatorLists("scene", oldGenerator, science, { sceneScale: "location", locationKind: "Ship" }).starshipShape, undefined);
  assert.ok(FoundryGPTCore.generatorLists("scene", oldGenerator, science, selected).starshipShape.enabled);
  assert.match(FoundryGPTCore.buildGeneratorPrompt("scene", generator, science, selected, "", () => 0), /Starship hull shape: Wedge-shaped/);
  assert.doesNotMatch(FoundryGPTCore.buildPrompt("scene", science, "", () => 0), /Starship hull shape/i);
});

test("generator conditions only depend on defined earlier options", () => {
  const generator = {
    label: "Example", basePrompt: "Create a thing.",
    options: [
      { id: "first", label: "First", choices: ["A"], when: { later: "B" } },
      { id: "later", label: "Later", choices: ["B"] }
    ],
    lists: [], output: { type: "item" }
  };
  assert.throws(() => FoundryGPTCore.validateGenerator("example", generator), /earlier option/);
});

test("legacy generator definitions receive editable output defaults without changing saved data", () => {
  const generator = FoundryGPTCore.defaultGenerators().npc;
  delete generator.preGenerationPrompt;
  delete generator.textPrompt;
  delete generator.imagePrompt;
  generator.basePrompt = "Create a system-neutral non-player character using these selected details.";
  const effective = FoundryGPTCore.withOutputDefaults(generator);
  assert.match(effective.preGenerationPrompt, /generator inputs/);
  assert.equal(generator.preGenerationPrompt, undefined);
  assert.match(effective.imagePrompt, /character portrait/);
  assert.equal(effective.basePrompt, "Create a non-player character using these selected details.");
  assert.match(generator.basePrompt, /system-neutral/);
  assert.equal(generator.imagePrompt, undefined);
  assert.throws(() => FoundryGPTCore.validateGenerator("bad", { ...generator, imagePrompt: "" }), /imagePrompt/);
  assert.throws(() => FoundryGPTCore.validateGenerator("bad", { ...generator, preGenerationPrompt: "" }), /preGenerationPrompt/);
  assert.throws(() => FoundryGPTCore.validateGenerator("bad", { ...generator, output: { type: "actor", rules: { code: "unsafe" } } }), /output rules/);
});

test("imported character levels drive NPC prompts for new and existing definitions", () => {
  const lists = bundledLists("fgptLevelLists01");
  assert.deepEqual(lists.npcLevel.options, Array.from({ length: 20 }, (_, i) => String(i + 1)));
  assert.deepEqual(FoundryGPTCore.defaultLists().npcLevel, lists.npcLevel);
  lists.npcLevel.disabledOptions = lists.npcLevel.options.filter(value => value !== "7");
  const generator = FoundryGPTCore.defaultGenerators().npc;
  for (const definition of [generator, { ...generator, lists: generator.lists.filter(binding => binding.key !== "npcLevel") }]) {
    const result = FoundryGPTCore.buildGeneratorPromptData("npc", definition, lists, {}, "", () => 0);
    assert.equal(result.selections.npcLevel, "7");
    assert.match(result.prompt, /Character [Ll]evel: 7/);
  }
  lists.npcLevel.enabled = false;
  assert.equal(FoundryGPTCore.buildGeneratorPromptData("npc", generator, lists, {}).selections.npcLevel, undefined);
});
