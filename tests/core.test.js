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

test("buildPrompt adds deterministic selections and override", () => {
  const lists = {
    race: { enabled: true, options: ["Elf"] },
    gender: { enabled: true, options: ["Woman"] }
  };
  const prompt = FoundryGPTCore.buildPrompt("npc", lists, "scarred", () => 0);
  assert.match(prompt, /race: Elf/);
  assert.match(prompt, /gender: Woman/);
  assert.match(prompt, /scarred/);
});

test("theme toggle updates only matching lists", () => {
  const lists = FoundryGPTCore.defaultLists();
  const disabled = FoundryGPTCore.applyTheme(lists, "Fantasy", false);
  assert.equal(disabled.npcRace.enabled, false);
  assert.equal(disabled.sciWorld.enabled, false);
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
