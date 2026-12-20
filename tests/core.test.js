import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FoundryGPTCore } from "../scripts/core.js";
import { FoundryGPTProvider } from "../scripts/provider.js";

test("default lists include Fantasy and Sci-Fi themes", () => {
  const lists = FoundryGPTCore.defaultLists();
  assert.equal(lists.npcRace.theme, "Fantasy");
  assert.equal(lists.sciWorld.theme, "Sci-Fi");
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
  const disabled = FoundryGPTCore.applyTheme(lists, "Fantasy", false);
  assert.equal(disabled.npcRace.enabled, false);
  assert.equal(disabled.sciWorld.enabled, false);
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

test("template JSON is validated", () => {
  assert.deepEqual(FoundryGPTCore.parseTemplateJson('{"race":{"enabled":true}}'), {
    race: { enabled: true }
  });
  assert.throws(() => FoundryGPTCore.parseTemplateJson("[]"), /Invalid list template JSON/);
});

test("the list compendium contains valid JournalEntry JSON lines", () => {
  const path = new URL("../packs/foundrygpt-lists.db", import.meta.url);
  const lines = readFileSync(path, "utf8").trim().split(/\r?\n/).filter(Boolean);
  assert.equal(lines.length, 5);
  for (const line of lines) {
    const journal = JSON.parse(line);
    assert.equal(journal.pages[0].type, "text");
    const definitions = JSON.parse(journal.pages[0].text.content);
    assert.ok(Object.keys(definitions).length >= 5);
  }
});

test("every major generation has fully defined compendium lists", () => {
  const lines = readFileSync(new URL("../packs/foundrygpt-lists.db", import.meta.url), "utf8").trim().split(/\r?\n/);
  const combined = Object.assign({}, ...lines.map(line => {
    const journal = JSON.parse(line);
    return JSON.parse(journal.pages[0].text.content);
  }));
  for (const key of [
    "sceneWorld", "sceneRegion", "sceneLocation", "sceneWeather", "sceneMood",
    "npcRace", "npcGender", "npcAge", "npcClass", "npcAppearance",
    "itemType", "itemMaterial", "itemRarity", "itemPower",
    "questType", "questObjective", "questAntagonist", "questReward",
    "sciWorld", "sciLocation", "sciTech", "sciFaction", "sciThreat"
  ]) {
    assert.ok(combined[key]?.options?.length >= 3, `${key} should be fully defined`);
  }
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
