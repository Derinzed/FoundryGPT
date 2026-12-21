import test from "node:test";
import assert from "node:assert/strict";
import { mergeImportedList, readJournalDefinitions } from "../scripts/journal-data.js";
import { FoundryGPTCore } from "../scripts/core.js";
import "./support/bundled-data.js";

const journal = (kind, definitions, version = 1) => ({
  name: "Example", flags: { FoundryGPT: { kind, schemaVersion: version } },
  pages: [{ name: "Definitions", text: { content: `<pre>${JSON.stringify(definitions)}</pre>` } }]
});

test("journal kinds and versions are validated while legacy list journals remain importable", () => {
  const list = { enabled: true, options: ["A"] };
  const legacy = { name: "Legacy", pages: [{ name: "Lists", text: { content: JSON.stringify({ custom: list }) } }] };
  const profile = FoundryGPTCore.defaultGenerators().item;
  const parsed = readJournalDefinitions([legacy, journal("generators", { custom: profile })]);
  assert.deepEqual(parsed.lists.custom, list);
  assert.deepEqual(parsed.generators.custom, profile);
  assert.deepEqual(parsed.provenance.generators.custom, { journal: "Example", version: 1 });
  assert.throws(() => readJournalDefinitions([journal("lists", { custom: list }, 2)]), /Unsupported.*version/);
  assert.throws(() => readJournalDefinitions([legacy, legacy]), /Duplicate lists definition/);
  assert.throws(() => readJournalDefinitions([journal("unknown", {})]), /Unknown journal kind/);
  assert.throws(() => readJournalDefinitions([journal("lists", { custom: { ...list, generators: [5] } })]), /invalid generator compatibility/);
  assert.throws(() => readJournalDefinitions([journal("lists", { custom: { ...list, when: { kind: 2 } } })]), /invalid option condition/);
});

test("list imports preserve matching selections without retaining removed option values", () => {
  const existing = { enabled: false, options: ["A", { value: "B", enabled: false }, "Removed"], disabledOptions: ["A", "Removed"] };
  const incoming = { enabled: true, options: [{ value: "A", theme: "Fantasy" }, "B", "New"] };
  const merged = mergeImportedList(incoming, existing);
  assert.equal(merged.enabled, false);
  assert.equal(merged.options[0].enabled, false);
  assert.deepEqual(merged.disabledOptions, ["A", "B"]);
  assert.equal(FoundryGPTCore.chooseOption({ ...merged, enabled: true }, () => 0), "New");
  assert.equal(incoming.options[0].enabled, undefined);
  assert.deepEqual(existing.disabledOptions, ["A", "Removed"]);
});

test("explicit compatibility overrides legacy key prefixes", () => {
  const lists = {
    itemShared: { enabled: true, options: ["A"], generators: [] },
    custom: { enabled: true, options: ["B"], generators: ["quest"] },
    npcLegacy: { enabled: true, options: ["C"] }
  };
  assert.deepEqual(Object.keys(FoundryGPTCore.listsForType("scene", lists)), ["itemShared"]);
  assert.deepEqual(Object.keys(FoundryGPTCore.listsForType("quest", lists)), ["itemShared", "custom"]);
  assert.deepEqual(Object.keys(FoundryGPTCore.listsForType("npc", lists)), ["itemShared", "npcLegacy"]);
});
