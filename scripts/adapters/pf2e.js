const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const SAVES = ["fortitude", "reflex", "will"];
const SKILLS = [
  "acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation",
  "medicine", "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"
];
const ITEM_TYPES = {
  equipment: ["weapon", "armor", "equipment", "consumable", "shield", "backpack", "treasure", "ammo", "book"],
  action: ["action"], feat: ["action", "feat"], spell: ["spell"]
};
const normalize = name => name.trim().normalize("NFKC").toLowerCase();
const escape = value => foundry.utils.escapeHTML(value);

function number(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`PF2e NPC response requires ${label} to be an integer from ${min} to ${max}.`);
  }
  return value;
}

function object(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`PF2e NPC response requires ${label} to be an object.`);
  return value;
}

function prepare(selections = {}) {
  const selected = selections.npcLevel;
  if (selected === undefined) return {};
  if (!/^(?:0|[1-9]\d*)$/.test(selected) || Number(selected) > 30) {
    throw new Error("The selected character level must be an integer from 0 to 30 for a PF2e NPC.");
  }
  const level = Number(selected);
  return { level, instructions: `The selected character level is ${level}. Use exactly this level for stats.level and build all statistics and abilities for that level.` };
}

function parse(json, selection = {}) {
  const stats = object(json.stats, "stats");
  const abilities = object(stats.abilities, "stats.abilities");
  const saves = object(stats.saves, "stats.saves");
  const skills = object(stats.skills, "stats.skills");
  const mappedStats = {
    level: number(stats.level, "level", -1, 30),
    armorClass: number(stats.armorClass, "armorClass", 0, 100),
    hitPoints: number(stats.hitPoints, "hitPoints", 1, 100000),
    speed: number(stats.speed, "speed", 0, 300),
    perception: number(stats.perception, "perception", -100, 100),
    abilities: Object.fromEntries(ABILITIES.map(key => [key, number(abilities[key], `abilities.${key}`, -100, 100)])),
    saves: Object.fromEntries(SAVES.map(key => [key, number(saves[key], `saves.${key}`, -100, 100)])),
    skills: Object.fromEntries(Object.entries(skills).map(([key, value]) => {
      if (!SKILLS.includes(key)) throw new Error(`PF2e NPC response has an unknown skill "${key}".`);
      return [key, number(value, `skills.${key}`, -100, 100)];
    }))
  };
  if (selection.level !== undefined && mappedStats.level !== selection.level) {
    throw new Error(`PF2e NPC response returned level ${mappedStats.level}, but the selected character level was ${selection.level}.`);
  }
  if (!Array.isArray(json.items)) throw new Error("PF2e NPC response requires an items array.");
  const unique = new Map();
  for (const raw of json.items) {
    object(raw, "item");
    if (typeof raw.name !== "string" || !raw.name.trim() || !Object.hasOwn(ITEM_TYPES, raw.kind)) {
      throw new Error("PF2e NPC items require a non-empty name and kind: equipment, action, feat, or spell.");
    }
    const item = { name: raw.name.trim(), kind: raw.kind };
    if (item.kind === "spell") item.uses = number(raw.uses, `uses for ${item.name}`, 1, 10);
    const key = `${item.kind}:${normalize(item.name)}`;
    if (!unique.has(key)) unique.set(key, item);
  }
  const items = [...unique.values()];
  let spellcasting = null;
  if (items.some(item => item.kind === "spell")) {
    const raw = object(json.spellcasting, "spellcasting");
    if (!["arcane", "divine", "occult", "primal"].includes(raw.tradition) || !ABILITIES.includes(raw.ability)) {
      throw new Error("PF2e NPC spellcasting requires a valid tradition and ability.");
    }
    spellcasting = {
      tradition: raw.tradition, ability: raw.ability,
      attack: number(raw.attack, "spellcasting.attack", -100, 100),
      dc: number(raw.dc, "spellcasting.dc", 0, 100),
      focusPoints: number(raw.focusPoints, "spellcasting.focusPoints", 0, 3)
    };
  }
  return { stats: mappedStats, items, spellcasting };
}

function actorSystem({ stats, spellcasting }) {
  return {
    details: { level: { value: stats.level } },
    abilities: Object.fromEntries(Object.entries(stats.abilities).map(([key, mod]) => [key, { mod }])),
    attributes: {
      ac: { value: stats.armorClass }, hp: { value: stats.hitPoints, max: stats.hitPoints },
      speed: { value: stats.speed }
    },
    perception: { mod: stats.perception },
    saves: Object.fromEntries(Object.entries(stats.saves).map(([key, value]) => [key, { value }])),
    skills: Object.fromEntries(Object.entries(stats.skills).map(([key, base]) => [key, { base }])),
    ...(spellcasting?.focusPoints ? { resources: { focus: { value: spellcasting.focusPoints, max: spellcasting.focusPoints } } } : {})
  };
}

function featAsAction(data) {
  const system = data.system ?? {};
  const traits = system.traits?.value ?? [];
  const actionTraits = CONFIG.PF2E?.actionTraits ?? {};
  return {
    name: data.name, type: "action", img: data.img,
    system: {
      description: system.description,
      actionType: system.actionType,
      actions: system.actions,
      frequency: system.frequency,
      traits: { value: traits.filter(trait => Object.hasOwn(actionTraits, trait)) }
    }
  };
}

async function resolve({ items, spellcasting }) {
  if (!items.length) return { items: [], missing: [], ambiguous: [], converted: [] };
  const isSystemPack = pack => pack.collection.startsWith("pf2e.") && !["module", "world"].includes(pack.metadata?.packageType);
  const packs = [...game.packs].filter(pack => pack.documentName === "Item" && pack.visible)
    .sort((a, b) => Number(isSystemPack(b)) - Number(isSystemPack(a)) || a.collection.localeCompare(b.collection));
  const candidates = new Map(items.map(item => [normalize(item.name), []]));
  for (const pack of packs) {
    try {
      const index = await pack.getIndex({ fields: ["type"] });
      for (const entry of index) {
        if (typeof entry.name !== "string" || !entry._id) continue;
        const key = normalize(entry.name);
        if (candidates.has(key)) candidates.get(key).push({ pack, entry });
      }
    } catch (error) {
      console.error(`FoundryGPT | Could not index compendium "${pack.collection}"`, error);
      ui.notifications.warn(`FoundryGPT could not search compendium "${escape(pack.title)}"; see the console for details.`);
    }
  }
  const resolved = { items: [], missing: [], ambiguous: [], converted: [] };
  for (const requested of items) {
    const matches = [];
    for (const candidate of candidates.get(normalize(requested.name))) {
      if (candidate.entry.type && !ITEM_TYPES[requested.kind].includes(candidate.entry.type)) continue;
      try {
        const document = await candidate.pack.getDocument(candidate.entry._id);
        if (!document) throw new Error(`Item "${candidate.entry._id}" could not be loaded.`);
        if (ITEM_TYPES[requested.kind].includes(document.type)) matches.push({ ...candidate, document });
      } catch (error) {
        console.error(`FoundryGPT | Could not load item "${requested.name}" from "${candidate.pack.collection}"`, error);
        ui.notifications.warn(`FoundryGPT could not load "${escape(requested.name)}" from "${escape(candidate.pack.title)}"; see the console for details.`);
      }
    }
    matches.sort((a, b) => Number(isSystemPack(b.pack)) - Number(isSystemPack(a.pack))
      || Number(b.document.type === "action") - Number(a.document.type === "action")
      || a.pack.collection.localeCompare(b.pack.collection) || a.entry._id.localeCompare(b.entry._id));
    if (!matches.length) {
      resolved.missing.push(requested.name);
      continue;
    }
    const selected = matches[0];
    if (matches.length > 1) resolved.ambiguous.push(`${requested.name} (${selected.pack.title})`);
    let data = game.items.fromCompendium(selected.document, { clearFolder: true, clearOwnership: true, clearSort: true, keepId: false });
    delete data._id;
    if (data.type === "feat") {
      data = featAsAction(data);
      resolved.converted.push(requested.name);
    }
    const traits = data.system?.traits?.value ?? [];
    const focus = requested.kind === "spell" && (selected.document.isFocusSpell === true || traits.includes("focus"));
    const ritual = requested.kind === "spell" && (selected.document.isRitual === true || !!data.system?.ritual);
    const cantrip = requested.kind === "spell" && (selected.document.isCantrip === true || traits.includes("cantrip"));
    if (focus && !ritual && !cantrip && !spellcasting.focusPoints) throw new Error(`PF2e focus spell "${requested.name}" requires at least one focus point.`);
    resolved.items.push({ requested, data, focus, ritual });
  }
  return resolved;
}

async function createItems(actor, items, label) {
  if (!items.length) return [];
  const created = await actor.createEmbeddedDocuments("Item", items);
  if (!Array.isArray(created) || created.length < items.length) throw new Error(`Foundry did not add all ${label} to NPC "${actor.name}".`);
  return created;
}

async function apply(actor, data, resolved) {
  const ordinary = resolved.items.filter(item => item.requested.kind !== "spell");
  const created = await createItems(actor, ordinary.map(item => item.data), "matched items");
  const attacks = [];
  for (const item of created.filter(item => item.type === "weapon")) {
    if (typeof item.toNPCAttacks !== "function") {
      ui.notifications.warn(`FoundryGPT could not generate an NPC attack for "${escape(item.name)}"; create it on the PF2e sheet.`);
      continue;
    }
    try {
      attacks.push(...item.toNPCAttacks().map(attack => attack.toObject()));
    } catch (error) {
      console.error(`FoundryGPT | Could not generate an NPC attack for "${item.name}"`, error);
      ui.notifications.warn(`FoundryGPT could not generate an NPC attack for "${escape(item.name)}"; see the console for details.`);
    }
  }
  await createItems(actor, attacks, "weapon attacks");
  const spells = resolved.items.filter(item => item.requested.kind === "spell");
  const entryIds = {};
  for (const category of ["innate", "focus"]) {
    if (!spells.some(item => !item.ritual && (item.focus ? "focus" : "innate") === category)) continue;
    const casting = data.spellcasting;
    const [entry] = await createItems(actor, [{
      name: category === "focus" ? "Focus Spells" : "Innate Spells", type: "spellcastingEntry",
      system: {
        ability: { value: casting.ability }, tradition: { value: casting.tradition },
        prepared: { value: category }, spelldc: { value: casting.attack, dc: casting.dc }
      }
    }], `${category} spellcasting entries`);
    if (!entry.id) throw new Error(`Foundry did not return an ID for the ${category} spellcasting entry.`);
    entryIds[category] = entry.id;
  }
  for (const spell of spells) {
    spell.data.system ??= {};
    spell.data.system.location = spell.ritual ? { value: null } : {
      value: entryIds[spell.focus ? "focus" : "innate"],
      ...(!spell.focus ? { uses: { value: spell.requested.uses, max: spell.requested.uses } } : {})
    };
  }
  await createItems(actor, spells.map(item => item.data), "spells");
  if (resolved.missing.length) ui.notifications.warn(`FoundryGPT could not find these NPC items in accessible compendiums: ${resolved.missing.map(escape).join(", ")}.`);
  if (resolved.ambiguous.length) ui.notifications.warn(`FoundryGPT found multiple matches and selected: ${resolved.ambiguous.map(escape).join(", ")}.`);
  if (resolved.converted.length) ui.notifications.warn(`FoundryGPT converted these feats to NPC actions; review their descriptions and mechanics manually: ${resolved.converted.map(escape).join(", ")}.`);
}

export const pf2eAdapter = {
  prompt: `Create a Pathfinder 2e NPC. Return only JSON with "name", "description", "stats", "items", and "spellcasting".
"stats" must contain integer level (-1 to 30), armorClass, hitPoints, speed (feet), perception, abilities (str, dex, con, int, wis, cha modifiers), saves (fortitude, reflex, will modifiers), and skills (an object mapping relevant skills to total modifiers). Skill keys may only be: acrobatics, arcana, athletics, crafting, deception, diplomacy, intimidation, medicine, nature, occultism, performance, religion, society, stealth, survival, thievery.
"items" is an array of objects with canonical existing PF2e item "name" and "kind": "equipment", "action", "feat", or "spell". Include useful equipment, actions/feats, and spells when appropriate. For each spell include integer "uses" from 1 to 10. Use an empty array if none apply. Do not copy items from the references.
If any spells are listed, "spellcasting" must contain tradition (arcane, divine, occult, or primal), ability (str, dex, con, int, wis, cha), integer attack, dc, and focusPoints (0 to 3; at least 1 for focus spells). Otherwise use null. These spells will be innate or focus spells.`,
  prepare, parse, actorSystem, resolve, apply
};
