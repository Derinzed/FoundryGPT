import test from "node:test";
import assert from "node:assert/strict";
import { getSystemAdapter } from "../scripts/adapters/index.js";
import { pf2eAdapter } from "../scripts/adapters/pf2e.js";

function payload() {
  return {
    name: "Explorer", description: "A cautious explorer.",
    stats: {
      level: 4, armorClass: 22, hitPoints: 60, speed: 25, perception: 12,
      abilities: { str: 4, dex: 2, con: 3, int: 1, wis: 2, cha: 0 },
      saves: { fortitude: 12, reflex: 10, will: 8 }, skills: { athletics: 14, stealth: 10 }
    },
    items: [
      { name: "Longsword", kind: "equipment" },
      { name: "Shield Block", kind: "feat" },
      { name: "Force Barrage", kind: "spell", uses: 3 },
      { name: "Lay on Hands", kind: "spell", uses: 1 },
      { name: "Missing Item", kind: "equipment" }
    ],
    spellcasting: { tradition: "divine", ability: "cha", attack: 11, dc: 21, focusPoints: 1 }
  };
}

function installGlobals(t, packs, warnings) {
  const globals = {
    CONFIG: { PF2E: { actionTraits: { concentrate: "Concentrate" } } },
    foundry: { utils: { escapeHTML: value => value } },
    game: {
      packs,
      items: {
        fromCompendium(document, options) {
          assert.deepEqual(options, { clearFolder: true, clearOwnership: true, clearSort: true, keepId: false });
          return structuredClone(document.source);
        }
      }
    },
    ui: { notifications: { warn: message => warnings.push(message) } }
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
}

function pack(collection, type, documents) {
  return {
    collection, title: collection, visible: true, documentName: "Item", metadata: { packageType: type },
    async getIndex() { return documents.map(document => ({ _id: document.source._id, name: document.source.name, type: document.type })); },
    async getDocument(id) { return documents.find(document => document.source._id === id); }
  };
}

function doc(id, name, type, system = {}, extra = {}) {
  return { type, source: { _id: id, name, type, img: "icon.png", system }, ...extra };
}

test("PF2e adapter validates and maps NPC source fields; other systems are unsupported", () => {
  assert.equal(getSystemAdapter("pf2e", "npc"), pf2eAdapter);
  assert.equal(getSystemAdapter("pf2e", "character"), null);
  assert.equal(getSystemAdapter("other", "npc"), null);
  const data = pf2eAdapter.parse(payload());
  const selection = pf2eAdapter.prepare({ npcLevel: "4" });
  assert.match(selection.instructions, /exactly this level/);
  assert.equal(pf2eAdapter.parse(payload(), selection).stats.level, 4);
  assert.throws(() => pf2eAdapter.parse(payload(), pf2eAdapter.prepare({ npcLevel: "7" })), /selected character level was 7/);
  assert.throws(() => pf2eAdapter.prepare({ npcLevel: "invalid" }), /selected character level/);
  const system = pf2eAdapter.actorSystem(data);
  assert.deepEqual(system.details.level, { value: 4 });
  assert.deepEqual(system.abilities.str, { mod: 4 });
  assert.deepEqual(system.attributes.hp, { value: 60, max: 60 });
  assert.deepEqual(system.saves.fortitude, { value: 12 });
  assert.deepEqual(system.skills.athletics, { base: 14 });
  assert.deepEqual(system.resources.focus, { value: 1, max: 1 });
  const bad = payload();
  bad.stats.armorClass = "22";
  assert.throws(() => pf2eAdapter.parse(bad), /armorClass/);
  bad.stats.armorClass = 22;
  bad.stats.skills["__unknown"] = 20;
  assert.throws(() => pf2eAdapter.parse(bad), /unknown skill/);
  delete bad.stats.skills.__unknown;
  bad.items[2].uses = 0;
  assert.throws(() => pf2eAdapter.parse(bad), /uses for Force Barrage/);
});

test("PF2e items are resolved, feats become actions, weapons gain attacks, and spells link to entries", async t => {
  const systemSword = doc("sword", "Longsword", "weapon", { origin: "system" });
  const feat = doc("feat", "Shield Block", "feat", {
    description: { value: "Raise a shield." }, actionType: { value: "reaction" }, actions: { value: null },
    traits: { value: ["concentrate", "fighter"] }, rules: [{ key: "CharacterOnly" }]
  });
  const innate = doc("spell", "Force Barrage", "spell", { traits: { value: [] }, location: { value: null } });
  const focus = doc("focus", "Lay on Hands", "spell", { traits: { value: ["focus"] } }, { isFocusSpell: true });
  const moduleSword = doc("other", "Longsword", "weapon", { origin: "module" });
  const warnings = [];
  installGlobals(t, [
    pack("addons.items", "module", [moduleSword]),
    pack("pf2e.items", "system", [systemSword, feat, innate, focus])
  ], warnings);
  const data = pf2eAdapter.parse(payload());
  const resolved = await pf2eAdapter.resolve(data);
  assert.deepEqual(resolved.missing, ["Missing Item"]);
  assert.deepEqual(resolved.ambiguous, ["Longsword (pf2e.items)"]);
  assert.deepEqual(resolved.converted, ["Shield Block"]);
  assert.equal(resolved.items[0].data.system.origin, "system");
  assert.equal(systemSword.source._id, "sword");
  const batches = [];
  const actor = {
    name: "Explorer",
    async createEmbeddedDocuments(type, items) {
      assert.equal(type, "Item");
      batches.push(structuredClone(items));
      return items.map(item => {
        if (item.type === "spellcastingEntry") return { id: `${item.system.prepared.value}-entry`, type: item.type };
        if (item.type === "weapon") return {
          name: item.name, type: "weapon",
          toNPCAttacks: () => [{ toObject: () => ({ name: item.name, type: "melee" }) }]
        };
        return { ...item, id: "created" };
      });
    }
  };
  await pf2eAdapter.apply(actor, data, resolved);
  const action = batches[0].find(item => item.name === "Shield Block");
  assert.equal(action.type, "action");
  assert.deepEqual(action.system.actionType, { value: "reaction" });
  assert.deepEqual(action.system.traits.value, ["concentrate"]);
  assert.equal(action.system.rules, undefined);
  assert.equal(batches[1][0].type, "melee");
  const entries = batches.flat().filter(item => item.type === "spellcastingEntry");
  assert.deepEqual(entries.map(item => item.system.prepared.value), ["innate", "focus"]);
  assert.deepEqual(entries[0].system.spelldc, { value: 11, dc: 21 });
  const spells = batches.flat().filter(item => item.type === "spell");
  assert.deepEqual(spells[0].system.location, { value: "innate-entry", uses: { value: 3, max: 3 } });
  assert.deepEqual(spells[1].system.location, { value: "focus-entry" });
  assert.ok(warnings.some(message => message.includes("Missing Item")));
  assert.ok(warnings.some(message => message.includes("Longsword (pf2e.items)")));
  assert.ok(warnings.some(message => message.includes("review their descriptions and mechanics")));
});

test("PF2e adapter reports inaccessible packs and incomplete creation and validates focus resources", async t => {
  const warnings = [];
  const broken = {
    collection: "broken.items", title: "Broken", visible: true, documentName: "Item",
    metadata: { packageType: "module" }, async getIndex() { throw new Error("unavailable"); }
  };
  const focus = doc("focus", "Lay on Hands", "spell", { traits: { value: ["focus"] } }, { isFocusSpell: true });
  installGlobals(t, [broken, pack("pf2e.items", "system", [focus])], warnings);
  t.mock.method(console, "error", () => {});
  const input = payload();
  input.items = [{ name: "Lay on Hands", kind: "spell", uses: 1 }];
  input.spellcasting.focusPoints = 0;
  await assert.rejects(() => pf2eAdapter.resolve(pf2eAdapter.parse(input)), /requires at least one focus point/);
  assert.ok(warnings.some(message => message.includes("could not search compendium") && message.includes("Broken")));
  input.spellcasting.focusPoints = 1;
  const data = pf2eAdapter.parse(input);
  const resolved = await pf2eAdapter.resolve(data);
  await assert.rejects(() => pf2eAdapter.apply({ name: "Explorer", createEmbeddedDocuments: async () => [] }, data, resolved), /did not add all focus spellcasting entries/);
});

test("PF2e adapter falls back after item load failures and keeps rituals separate", async t => {
  const warnings = [];
  const broken = {
    collection: "pf2e.broken", title: "Broken", visible: true, documentName: "Item",
    metadata: { packageType: "system" },
    async getIndex() { return [{ _id: "bad", name: "Longsword", type: "weapon" }]; },
    async getDocument() { throw new Error("unavailable"); }
  };
  const sword = doc("sword", "Longsword", "weapon");
  const ritual = doc("ritual", "Resurrect", "spell", { ritual: { primary: { check: "religion" } }, traits: { value: [] } }, { isRitual: true });
  installGlobals(t, [broken, pack("other.items", "module", [sword, ritual])], warnings);
  t.mock.method(console, "error", () => {});
  const input = payload();
  input.items = [{ name: "Longsword", kind: "equipment" }, { name: "Resurrect", kind: "spell", uses: 1 }];
  const data = pf2eAdapter.parse(input);
  const resolved = await pf2eAdapter.resolve(data);
  const created = [];
  await pf2eAdapter.apply({
    name: "Explorer",
    async createEmbeddedDocuments(_type, items) {
      created.push(...structuredClone(items));
      return items.map(item => ({ ...item, id: "created" }));
    }
  }, data, resolved);
  assert.ok(warnings.some(message => message.includes("could not load") && message.includes("Broken")));
  assert.ok(warnings.some(message => message.includes("could not generate an NPC attack")));
  assert.equal(created.some(item => item.type === "spellcastingEntry"), false);
  assert.deepEqual(created.find(item => item.type === "spell").system.location, { value: null });
});
