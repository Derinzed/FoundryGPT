import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FoundryGPTCore } from "../scripts/core.js";

test("built-in generators use valid create-only definitions", () => {
  const generators = FoundryGPTCore.defaultGenerators();
  for (const [id, generator] of Object.entries(generators)) {
    assert.equal(FoundryGPTCore.validateGenerator(id, generator), generator);
  }
  assert.throws(() => FoundryGPTCore.validateGenerator("bad", {
    label: "Bad", basePrompt: "Bad", options: [], lists: [], output: { type: "execute" }
  }), /must create/);
});

test("location category displays and uses only matching cached lists", () => {
  const journal = JSON.parse(readFileSync(new URL("../packs/foundrygpt-location-lists.db", import.meta.url), "utf8"));
  const lists = JSON.parse(journal.pages[0].text.content);
  const generator = FoundryGPTCore.defaultGenerators().scene;
  assert.deepEqual(FoundryGPTCore.optionChoices(generator.options[1], lists), ["Building", "Ship", "Outdoor"]);
  const ship = { sceneScale: "location", locationKind: "Ship" };
  assert.deepEqual(Object.keys(FoundryGPTCore.generatorLists("scene", generator, lists, ship)), ["sceneShipType"]);
  const prompt = FoundryGPTCore.buildGeneratorPrompt("scene", generator, lists, ship, "", () => 0);
  assert.match(prompt, /Location type: Ship/);
  assert.match(prompt, /Ship type: Merchant ship/);
  assert.doesNotMatch(prompt, /Tavern|Forest clearing/);
  assert.deepEqual(Object.keys(FoundryGPTCore.generatorLists("scene", generator, lists, { sceneScale: "world" })), []);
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
