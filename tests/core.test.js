import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FoundryGPTCore } from "../scripts/core.js";
import { FoundryGPTProvider } from "../scripts/provider.js";
import "./support/bundled-data.js";

test("default lists include Fantasy and Sci-Fi themes", () => {
  const lists = FoundryGPTCore.defaultLists();
  assert.deepEqual(lists.npcRace.themes, ["Fantasy", "Sci-Fi"]);
  assert.deepEqual(lists.sciTech.themes, ["Sci-Fi"]);
});

test("randomIndex returns a conventional in-bounds index", () => {
  assert.equal(FoundryGPTCore.randomIndex(4, () => 0), 0);
  assert.equal(FoundryGPTCore.randomIndex(4, () => 0.999), 3);
  assert.throws(() => FoundryGPTCore.randomIndex(0), RangeError);
});

test("disabled and empty lists are not selected", () => {
  assert.equal(FoundryGPTCore.chooseOption({ enabled: false, options: ["A"] }), null);
  assert.equal(FoundryGPTCore.chooseOption({ enabled: true, options: [] }), null);
});

test("disabled individual options are excluded from selection", () => {
  const selected = FoundryGPTCore.chooseOption({
    enabled: true,
    options: ["A", "B", "C"],
    disabledOptions: ["A", "C"]
  }, () => 0);
  assert.equal(selected, "B");
});

test("object options support individual enabled state", () => {
  const selected = FoundryGPTCore.chooseOption({
    enabled: true,
    options: [
      { value: "A", enabled: false },
      { value: "B", enabled: true }
    ]
  }, () => 0);
  assert.equal(selected, "B");
});

test("chooseOption uses only enabled list options", () => {
  const selected = FoundryGPTCore.chooseOption(
    { enabled: true, options: ["A", "B", "C"] },
    () => 0.34
  );
  assert.equal(selected, "B");
});

test("multi-select draws distinct checked entries within the requested range", () => {
  const list = { enabled: true, options: ["A", "B", "C", { value: "D", enabled: false }, "E"], disabledOptions: ["E"] };
  const binding = { key: "attributes", prompt: "Attributes: {attributes}.", multiSelect: true };
  assert.deepEqual(FoundryGPTCore.chooseListSelection(list, binding, { min: 2, max: 3 }, () => 0), ["A", "B"]);
  assert.deepEqual(FoundryGPTCore.chooseListSelection(list, binding, { min: 2, max: 3 }, () => 0.999), ["C", "B", "A"]);
  assert.deepEqual(FoundryGPTCore.chooseListSelection(list, binding, undefined, () => 0), ["A"]);
  for (const range of [{ min: 2, max: 1 }, { min: 0, max: 1 }, { min: "", max: 1 }, { min: 1, max: 1.5 }]) {
    assert.throws(() => FoundryGPTCore.chooseListSelection(list, binding, range), /Invalid selection range/);
  }
  assert.throws(() => FoundryGPTCore.chooseListSelection(list, binding, { min: 1, max: 4 }), /3 available/);
  assert.equal(FoundryGPTCore.chooseListSelection({ enabled: true, options: ["A"], disabledOptions: ["A"] }, binding), null);
  assert.equal(FoundryGPTCore.chooseListSelection({ enabled: false, options: ["A"] }, binding), null);
  assert.equal(FoundryGPTCore.chooseListSelection(list, { ...binding, multiSelect: false }, { min: 2, max: 3 }, () => 0), "A");
});

test("generator multi-select fills prompt slots with checked selections", () => {
  const generator = {
    basePrompt: "Create content.", options: [], includeOtherLists: false,
    lists: [{ key: "attributes", prompt: "Attributes: {attributes}.", multiSelect: true }]
  };
  const lists = { attributes: { enabled: true, options: ["A", "B", "C"], disabledOptions: ["B"] } };
  const result = FoundryGPTCore.buildGeneratorPromptData("item", generator, lists, {}, "", () => 0, { attributes: { min: 2, max: 2 } });
  assert.equal(result.selections.attributes, "A, C");
  assert.match(result.prompt, /Attributes: A, C\./);
  assert.doesNotMatch(result.prompt, /B/);
  const invalid = structuredClone(FoundryGPTCore.defaultGenerators().item);
  invalid.lists[0].multiSelect = "true";
  assert.throws(() => FoundryGPTCore.validateGenerator("item", invalid), /invalid multiSelect/);
});

test("buildPrompt fills standard slots with enabled selections and an override", () => {
  const lists = {
    npcRace: { enabled: true, options: ["Elf", "Dwarf"], disabledOptions: ["Dwarf"] },
    npcGender: { enabled: true, options: ["Woman"] },
    npcClass: { enabled: false, options: ["Mage"] }
  };
  const prompt = FoundryGPTCore.buildPrompt("npc", lists, "scarred", () => 0);
  assert.match(prompt, /Create a non-player character/);
  assert.match(prompt, /Ancestry: Elf\./);
  assert.match(prompt, /Gender: Woman\./);
  assert.match(prompt, /User override: scarred/);
  assert.doesNotMatch(prompt, /Dwarf|Mage|\{npcClass\}/);
});

test("generation prompts exclude other types' lists but retain shared lists", () => {
  const lists = {
    sceneWorld: { enabled: true, options: ["Fantasy"] },
    npcRace: { enabled: true, options: ["Elf"] },
    itemType: { enabled: true, options: ["Sword"] },
    sciTech: { enabled: true, options: ["Robots"] },
    customList: { enabled: true, options: ["Shared"] }
  };
  const prompt = FoundryGPTCore.buildPrompt("scene", lists, "", () => 0);
  assert.match(prompt, /Setting genre: Fantasy/);
  assert.match(prompt, /Technology: Robots/);
  assert.match(prompt, /Custom List: Shared/);
  assert.doesNotMatch(prompt, /Ancestry:|Item type:/);
  assert.deepEqual(Object.keys(FoundryGPTCore.listsForType("npc", lists)), ["npcRace", "sciTech", "customList"]);
});

test("each generation type uses its own prompt template and omits empty slots", () => {
  const lists = {
    sceneLocation: { enabled: true, options: ["Cavern"] },
    npcClass: { enabled: true, options: ["Ranger"] },
    itemMaterial: { enabled: true, options: ["Silver"] },
    questObjective: { enabled: true, options: ["Rescue a prisoner"] },
    sciTech: { enabled: false, options: ["Robots"] }
  };
  for (const [type, intro, detail] of [
    ["scene", /tabletop role-playing game map/, /Location type: Cavern/],
    ["npc", /non-player character/, /Class or role: Ranger/],
    ["item", /game item/, /Material: Silver/],
    ["quest", /quest/, /Objective: Rescue a prisoner/]
  ]) {
    const prompt = FoundryGPTCore.buildPrompt(type, lists, "", () => 0);
    assert.match(prompt, intro);
    assert.match(prompt, detail);
    assert.doesNotMatch(prompt, /Robots|\{[^}]+\}/);
  }
});

test("prompt slots use the random choice rather than listing possible options", () => {
  const prompt = FoundryGPTCore.buildPrompt("scene", {
    sceneLocation: { enabled: true, options: ["Forest", "Cavern"] }
  }, "", () => 0.9);
  assert.match(prompt, /Location type: Cavern/);
  assert.doesNotMatch(prompt, /Forest/);
});

test("list labels use readable built-in names and custom labels", () => {
  assert.equal(FoundryGPTCore.listLabel("sceneWorld"), "Setting Genre");
  assert.equal(FoundryGPTCore.listLabel("npcRace"), "Ancestry");
  assert.equal(FoundryGPTCore.listLabel("customList"), "Custom List");
  assert.equal(FoundryGPTCore.listLabel("customList", { label: "My list" }), "My list");
});

test("theme toggle updates only matching lists", () => {
  const lists = FoundryGPTCore.defaultLists();
  assert.equal(FoundryGPTCore.themeStates(lists)["Sci-Fi"], false);
  const disabled = FoundryGPTCore.applyTheme(lists, "Fantasy", false);
  assert.equal(disabled.npcRace.enabled, false);
  assert.equal(disabled.sciTech.enabled, false);
});

test("lists support multiple themes without enabling unrelated disabled themes", () => {
  const lists = {
    fantasy: { theme: "Fantasy", enabled: true },
    sciFi: { theme: "Sci-Fi", enabled: false },
    shared: { theme: "Fantasy", themes: ["Sci-Fi", "Fantasy"], enabled: true },
    disabled: { themes: ["Fantasy", "Sci-Fi"], enabled: false },
    unthemed: { enabled: true }
  };
  assert.deepEqual(FoundryGPTCore.listThemes(lists.shared), ["Fantasy", "Sci-Fi"]);
  const states = FoundryGPTCore.themeStates(lists);
  assert.deepEqual(states, { Fantasy: true, "Sci-Fi": false });
  assert.equal(FoundryGPTCore.applyTheme(lists, "Fantasy", false).shared.enabled, false);
  const withSciFi = FoundryGPTCore.listsWithThemes(lists, { Fantasy: false, "Sci-Fi": true });
  assert.equal(withSciFi.shared.enabled, true);
  assert.equal(withSciFi.disabled.enabled, false);
  assert.equal(withSciFi.fantasy.enabled, false);
  assert.equal(withSciFi.unthemed.enabled, true);
  assert.throws(() => FoundryGPTCore.listThemes({ themes: ["Fantasy", 3] }), /non-empty strings/);
});

test("shared attributes filter individual values by theme and generator option", () => {
  const lists = {
    locationType: {
      themes: ["Fantasy", "Sci-Fi"], enabled: true,
      options: [
        "Ruins",
        { value: "Tavern", theme: "Fantasy", when: { locationKind: "Building" } },
        { value: "Starship", theme: "Sci-Fi", when: { locationKind: "Ship" } }
      ],
      disabledOptions: ["Tavern"]
    }
  };
  const fantasy = FoundryGPTCore.listsWithThemes(lists, { Fantasy: true, "Sci-Fi": false });
  assert.deepEqual(fantasy.locationType._foundryGPTOptionIndices, [0, 1]);
  const generator = { lists: [{ key: "locationType", prompt: "Location: {locationType}." }], options: [], includeOtherLists: false };
  const ship = FoundryGPTCore.generatorLists("scene", generator, fantasy, { locationKind: "Ship" });
  assert.deepEqual(ship.locationType.options, ["Ruins"]);
  const science = FoundryGPTCore.listsWithThemes(lists, { Fantasy: false, "Sci-Fi": true });
  const selected = FoundryGPTCore.generatorLists("scene", generator, science, { locationKind: "Ship" });
  assert.deepEqual(selected.locationType._foundryGPTOptionIndices, [0, 2]);
  assert.equal(FoundryGPTCore.chooseOption(selected.locationType, () => 0.9), "Starship");
  assert.deepEqual(FoundryGPTCore.optionChoices({ sourceList: "locationType" }, science, { locationKind: "Building" }), ["Ruins"]);
  assert.deepEqual(FoundryGPTCore.optionChoices({ sourceList: "locationType" }, science, { locationKind: "Ship" }), ["Ruins", "Starship"]);
  assert.deepEqual(FoundryGPTCore.themeStates({ locationType: { enabled: true, options: [
    { value: "Elf", theme: "Fantasy" }, { value: "Robot", theme: "Sci-Fi" }
  ] } }), { Fantasy: true, "Sci-Fi": true });
});

test("bundled setting genres follow enabled themes", () => {
  const lists = FoundryGPTCore.defaultLists();
  const fantasy = FoundryGPTCore.listsWithThemes(lists, { Fantasy: true, "Sci-Fi": false });
  const science = FoundryGPTCore.listsWithThemes(lists, { Fantasy: false, "Sci-Fi": true });
  const values = list => list.options.map(option => typeof option === "string" ? option : option.value);
  assert.ok(values(fantasy.sceneWorld).includes("High fantasy"));
  assert.ok(!values(fantasy.sceneWorld).includes("Cyberpunk"));
  assert.ok(values(science.sceneWorld).includes("Cyberpunk"));
  assert.ok(!values(science.sceneWorld).includes("High fantasy"));
  assert.ok(values(science.sceneRegion).includes("Space"));
  assert.ok(!values(fantasy.sceneRegion).includes("Space"));
});

test("template JSON is validated", () => {
  assert.deepEqual(FoundryGPTCore.parseTemplateJson('{"race":{"enabled":true}}'), {
    race: { enabled: true }
  });
  assert.throws(() => FoundryGPTCore.parseTemplateJson("[]"), /Invalid list template JSON/);
});

test("the list compendiums contain named journals with complete list pages", () => {
  const manifest = JSON.parse(readFileSync(new URL("../module.json", import.meta.url), "utf8"));
  const packs = manifest.packs.filter(pack => pack.type === "JournalEntry");
  assert.deepEqual(packs.map(pack => pack.path).sort(), ["packs/foundrygpt-attributes", "packs/foundrygpt-world-layers", "packs/foundrygpt-world-regions", "packs/foundrygpt-world-tiles"]);
  const path = new URL("../packs/foundrygpt-attributes.db", import.meta.url);
  const lines = readFileSync(path, "utf8").trim().split(/\r?\n/).filter(Boolean);
  const journals = lines.map(line => JSON.parse(line));
  assert.deepEqual(journals.map(journal => journal.name).sort(), [
    "Character Levels", "Items", "Location Types", "NPC Traits", "Quests", "Scenes", "Factions, Threats and Technology", "Generator Profiles", "Starship Shapes", "World Attributes", "World Generator"
  ].sort());
  journals.push(...readFileSync(new URL("../packs/foundrygpt-world-regions.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line)));
  journals.push(...readFileSync(new URL("../packs/foundrygpt-world-tiles.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line)));
  journals.push(...readFileSync(new URL("../packs/foundrygpt-world-layers.db", import.meta.url), "utf8")
    .trim().split(/\r?\n/).map(line => JSON.parse(line)));
  const keys = new Set();
  for (const journal of journals) {
    assert.match(journal._id, /^[A-Za-z0-9]{16}$/);
    assert.equal(journal.pages.length, 1);
    assert.match(journal.pages[0]._id, /^[A-Za-z0-9]{16}$/);
    assert.ok(journal.pages[0].name);
    assert.equal(journal.pages[0].type, "text");
    const definitions = JSON.parse(journal.pages[0].text.content.replace(/^<pre>|<\/pre>$/g, ""));
    assert.ok(Object.keys(definitions).length > 0);
    if (journal.flags.FoundryGPT.kind === "generators") {
      for (const [id, generator] of Object.entries(definitions)) FoundryGPTCore.validateGenerator(id, generator);
      continue;
    }
    for (const [key, list] of Object.entries(definitions)) {
      assert.equal(keys.has(key), false, `duplicate list ${key}`);
      keys.add(key);
      assert.equal(typeof list.enabled, "boolean");
      assert.ok(Array.isArray(list.options) && list.options.length > 0, `${key} should have options`);
    }
  }
});

test("every major generation has fully defined compendium lists", () => {
  const lines = ["../packs/foundrygpt-attributes.db", "../packs/foundrygpt-world-regions.db"]
    .flatMap(path => readFileSync(new URL(path, import.meta.url), "utf8").trim().split(/\r?\n/));
  const combined = Object.assign({}, ...lines.map(line => {
    const journal = JSON.parse(line);
    if (journal.flags.FoundryGPT.kind !== "lists") return {};
    return JSON.parse(journal.pages[0].text.content.replace(/^<pre>|<\/pre>$/g, ""));
  }));
  for (const key of [
    "sceneWorld", "sceneRegion", "sceneLocation", "sceneWeather", "sceneMood",
    "npcRace", "npcGender", "npcAge", "npcClass", "npcAppearance",
    "itemType", "itemMaterial", "itemRarity", "itemPower",
    "questObjective", "questAntagonist", "questReward",
    "sciTech", "factionType", "threatType", "npcLevel", "itemCondition", "starshipShape", "worldClimate", "worldEvent"
  ]) {
    assert.ok(combined[key]?.options?.length >= 3, `${key} should be fully defined`);
  }
  assert.deepEqual(FoundryGPTCore.defaultLists(), combined);
});

test("provider trims API keys and rejects missing keys before network use", async () => {
  const provider = new FoundryGPTProvider({ textApiKey: "  ", textModel: "gpt-4.1-mini" });
  await assert.rejects(
    () => provider.generateText("test"),
    /No text API key/
  );
});

test("provider rejects account credentials instead of sending an API request", async () => {
  const provider = new FoundryGPTProvider({ textApiKey: "chatgpt-account-token", textModel: "gpt-4.1-mini" });
  await assert.rejects(
    () => provider.generateText("test"),
    /does not look like an API key/
  );
});
