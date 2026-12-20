import { PROMPT_TEMPLATES, defaultGenerators, withOutputDefaults } from "./generators/defaults.js";

const LIST_LABELS = {
  sceneWorld: "Setting Genre",
  sceneRegion: "Region",
  sceneLocation: "Surrounding Setting",
  sceneSettlement: "Settlement Type",
  sceneTerrain: "Terrain",
  sceneTime: "Time of Day",
  sceneWeather: "Weather",
  sceneMood: "Atmosphere",
  npcRace: "Ancestry",
  npcGender: "Gender",
  npcAge: "Age",
  npcClass: "Class or Role",
  npcBackground: "Background",
  npcPersonality: "Personality",
  npcMotivation: "Motivation",
  npcAppearance: "Appearance",
  itemType: "Item Type",
  itemMaterial: "Material",
  itemQuality: "Quality",
  itemRarity: "Rarity",
  itemPower: "Power",
  itemAge: "Age",
  questType: "Quest Type",
  questObjective: "Objective",
  questAntagonist: "Antagonist",
  questLocation: "Location",
  questComplication: "Complication",
  questReward: "Reward",
  questTone: "Tone",
  sciWorld: "Sci-Fi Setting",
  sciLocation: "Sci-Fi Location",
  sciTech: "Technology",
  sciFaction: "Faction",
  sciThreat: "Threat"
};

export class FoundryGPTCore {
  static defaultGenerators() {
    return defaultGenerators();
  }

  static withOutputDefaults(generator) {
    return withOutputDefaults(generator);
  }

  static validateGenerator(id, generator) {
    if (!/^[a-z][a-z0-9_-]*$/.test(id) || ["__proto__", "constructor", "prototype"].includes(id)) throw new Error("Generator IDs must start with a lowercase letter and contain only lowercase letters, numbers, underscores, or hyphens.");
    if (!generator || typeof generator !== "object" || typeof generator.label !== "string" || !generator.label.trim() || typeof generator.basePrompt !== "string" || !generator.basePrompt.trim()) throw new Error(`Generator "${id}" needs a label and basePrompt.`);
    if (!["scene", "actor", "item", "journal"].includes(generator.output?.type)) throw new Error(`Generator "${id}" must create a scene, actor, item, or journal.`);
    for (const key of ["textPrompt", "imagePrompt"]) {
      if (generator[key] !== undefined && (typeof generator[key] !== "string" || !generator[key].trim())) throw new Error(`Generator "${id}" needs a non-empty ${key}.`);
    }
    if (generator.output.sceneScales !== undefined && (!generator.output.sceneScales || typeof generator.output.sceneScales !== "object"
      || Array.isArray(generator.output.sceneScales) || !Object.keys(generator.output.sceneScales).length
      || Object.entries(generator.output.sceneScales).some(([key, value]) => !key.trim() || typeof value !== "string" || !value.trim()))) {
      throw new Error(`Generator "${id}" has invalid scene scale descriptions.`);
    }
    if (generator.output.rules !== undefined) {
      const rules = generator.output.rules;
      const allowed = { scene: ["padding", "grid"], journal: ["pageName"], actor: [], item: [] }[generator.output.type];
      if (!rules || typeof rules !== "object" || Array.isArray(rules) || Object.keys(rules).some(key => !allowed.includes(key))
        || (rules.padding !== undefined && (typeof rules.padding !== "number" || !Number.isFinite(rules.padding) || rules.padding < 0 || rules.padding > 1))
        || (rules.grid !== undefined && !["square", "gridless"].includes(rules.grid))
        || (rules.pageName !== undefined && (typeof rules.pageName !== "string" || !rules.pageName.trim()))) {
        throw new Error(`Generator "${id}" has invalid output rules.`);
      }
    }
    if (!Array.isArray(generator.options) || !Array.isArray(generator.lists)) throw new Error(`Generator "${id}" needs options and lists arrays.`);
    const optionIds = new Set();
    for (const option of generator.options) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(option.id ?? "") || optionIds.has(option.id)) throw new Error(`Generator "${id}" has an invalid or duplicate option ID.`);
      if (typeof option.label !== "string" || !option.label.trim()) throw new Error(`Option "${option.id}" needs a label.`);
      if (option.sourceList) {
        if (typeof option.sourceList !== "string") throw new Error(`Option "${option.id}" has an invalid source list.`);
      } else if (!Array.isArray(option.choices) || !option.choices.length || option.choices.some(value => typeof value !== "string" || !value.trim())) {
        throw new Error(`Option "${option.id}" needs non-empty string choices or a sourceList.`);
      }
      if (option.default !== undefined && (typeof option.default !== "string" || (!option.sourceList && !option.choices.includes(option.default)))) throw new Error(`Option "${option.id}" has an invalid default.`);
      if (option.when && Object.keys(option.when).some(key => !optionIds.has(key))) throw new Error(`Option "${option.id}" may only depend on an earlier option.`);
      optionIds.add(option.id);
    }
    const listKeys = new Set();
    for (const binding of generator.lists) {
      if (typeof binding.key !== "string" || !binding.key || typeof binding.prompt !== "string" || !binding.prompt.includes(`{${binding.key}}`)) throw new Error(`Generator "${id}" has an invalid list binding.`);
      if (listKeys.has(binding.key)) throw new Error(`Generator "${id}" has duplicate list binding "${binding.key}".`);
      listKeys.add(binding.key);
    }
    for (const entry of [...generator.options, ...generator.lists]) {
      if (entry.when !== undefined && (!entry.when || typeof entry.when !== "object" || Array.isArray(entry.when) || Object.entries(entry.when).some(([key, value]) => !optionIds.has(key) || typeof value !== "string"))) throw new Error(`Generator "${id}" has an invalid option condition.`);
    }
    return generator;
  }

  static conditionMatches(when, options) {
    return !when || Object.entries(when).every(([key, value]) => options[key] === value);
  }

  static optionChoices(option, lists) {
    if (!option.sourceList) return option.choices;
    const list = lists[option.sourceList];
    if (!list?.enabled) return [];
    const disabled = new Set(list.disabledOptions ?? []);
    return (list.options ?? []).filter(value => typeof value === "string" ? !disabled.has(value) : value.enabled !== false && !disabled.has(value.value))
      .map(value => typeof value === "string" ? value : value.value).filter(value => typeof value === "string" && value.trim());
  }

  static generatorLists(id, generator, lists, options) {
    const bound = new Set(generator.lists.map(binding => binding.key));
    const result = {};
    for (const binding of generator.lists) {
      if (this.conditionMatches(binding.when, options) && lists[binding.key]) result[binding.key] = lists[binding.key];
    }
    if (generator.includeOtherLists) {
      for (const [key, list] of Object.entries(this.listsForType(id, lists))) {
        if (!bound.has(key) && !generator.options.some(option => option.sourceList === key)) result[key] = list;
      }
    }
    return result;
  }

  static buildGeneratorPrompt(id, generator, lists, options, override = "", rng = Math.random) {
    const available = this.generatorLists(id, generator, lists, options);
    const lines = [generator.basePrompt];
    for (const option of generator.options) {
      if (this.conditionMatches(option.when, options) && options[option.id]) lines.push(`${option.label}: ${options[option.id]}.`);
    }
    const used = new Set();
    for (const binding of generator.lists) {
      if (!available[binding.key]) continue;
      used.add(binding.key);
      const choice = this.chooseOption(available[binding.key], rng);
      if (choice) lines.push(binding.prompt.replace(`{${binding.key}}`, () => choice));
    }
    for (const [key, list] of Object.entries(available)) {
      if (used.has(key)) continue;
      const choice = this.chooseOption(list, rng);
      if (choice) lines.push(`${this.listLabel(key, list)}: ${choice}.`);
    }
    if (override?.trim()) lines.push(`User override: ${override.trim()}`);
    return lines.join("\n");
  }

  static defaultLists() {
    return {
      sceneWorld: { theme: "Fantasy", enabled: true, options: ["High fantasy", "Dark fantasy", "Sword and sorcery", "Folk fantasy", "Heroic fantasy", "Low fantasy"] },
      sceneRegion: { theme: "Fantasy", enabled: true, options: ["Mountain", "Coast", "Forest", "Desert", "Wetlands", "Plains", "Tundra", "Island"] },
      sceneLocation: { theme: "Fantasy", enabled: true, options: ["Settlement", "Wilderness", "Dungeon", "Temple", "Ruins", "Road", "Crossroads", "Cavern"] },
      sceneSettlement: { theme: "Fantasy", enabled: true, options: ["Village", "City", "Fortress", "Ancient ruin", "Monastery", "Nomad camp", "Trading post", "Castle"] },
      sceneTerrain: { theme: "Fantasy", enabled: true, options: ["Rocky", "Wooded", "Frozen", "Marshy", "River valley", "Volcanic", "Coastal", "Cultivated"] },
      sceneTime: { theme: "Fantasy", enabled: true, options: ["Dawn", "Morning", "Midday", "Sunset", "Night", "Moonlit", "Storm-lit"] },
      sceneWeather: { theme: "Fantasy", enabled: true, options: ["Clear", "Overcast", "Rain", "Fog", "Snow", "Thunderstorm", "Windy", "Eerie calm"] },
      sceneMood: { theme: "Fantasy", enabled: true, options: ["Peaceful", "Tense", "Mysterious", "Ominous", "Celebratory", "Melancholy", "Triumphant"] },
      npcRace: { theme: "Fantasy", enabled: true, options: ["Human", "Elf", "Dwarf", "Halfling", "Orc", "Tiefling", "Gnome", "Half-orc", "Goblin", "Dragonborn"] },
      npcGender: { theme: "Fantasy", enabled: true, options: ["Woman", "Man", "Nonbinary"] },
      npcAge: { theme: "Fantasy", enabled: true, options: ["Child", "Young adult", "Adult", "Middle-aged", "Older adult", "Ancient"] },
      npcClass: { theme: "Fantasy", enabled: true, options: ["Warrior", "Mage", "Rogue", "Cleric", "Ranger", "Artificer", "Druid", "Bard", "Paladin", "Monk"] },
      npcBackground: { theme: "Fantasy", enabled: true, options: ["Acolyte", "Noble", "Soldier", "Merchant", "Scholar", "Outlander", "Artisan", "Criminal", "Hermit", "Entertainer"] },
      npcPersonality: { theme: "Fantasy", enabled: true, options: ["Brave", "Cautious", "Cheerful", "Suspicious", "Ambitious", "Compassionate", "Grim", "Eccentric", "Patient", "Impulsive"] },
      npcMotivation: { theme: "Fantasy", enabled: true, options: ["Protect family", "Gain knowledge", "Seek redemption", "Accumulate wealth", "Protect a secret", "Revenge", "Serve a deity", "Explore", "Gain status", "Find belonging"] },
      npcAppearance: { theme: "Fantasy", enabled: true, options: ["Scarred", "Elegant", "Weathered", "Regal", "Unkempt", "Armored", "Robed", "Wild-haired", "Tattooed", "Disguised"] },
      itemType: { theme: "Fantasy", enabled: true, options: ["Weapon", "Armor", "Potion", "Relic", "Scroll", "Tool", "Wondrous item", "Ring", "Amulet", "Consumable"] },
      itemMaterial: { theme: "Fantasy", enabled: true, options: ["Iron", "Steel", "Silver", "Gold", "Bronze", "Wood", "Obsidian", "Crystal", "Bone", "Enchanted cloth"] },
      itemQuality: { theme: "Fantasy", enabled: true, options: ["Crude", "Common", "Fine", "Masterwork", "Exquisite", "Worn", "Pristine"] },
      itemRarity: { theme: "Fantasy", enabled: true, options: ["Common", "Uncommon", "Rare", "Very rare", "Legendary", "Unique"] },
      itemPower: { theme: "Fantasy", enabled: true, options: ["Protective", "Elemental", "Healing", "Deceptive", "Strengthening", "Divination", "Summoning", "Cursed"] },
      itemAge: { theme: "Fantasy", enabled: true, options: ["New", "Aged", "Centuries-old", "Ancient", "Prehistoric", "Recently ruined"] },
      questType: { theme: "Fantasy", enabled: true, options: ["Rescue", "Investigation", "Retrieval", "Diplomacy", "Exploration", "Infiltration", "Escort", "Bounty", "Defense", "Discovery"] },
      questObjective: { theme: "Fantasy", enabled: true, options: ["Find a person", "Recover an artifact", "Kill a monster", "Break a curse", "Deliver a message", "Secure a location", "Uncover a traitor", "Prevent a ritual"] },
      questAntagonist: { theme: "Fantasy", enabled: true, options: ["Bandit leader", "Corrupt noble", "Cult", "Dragon", "Undead", "Fey court", "Necromancer", "Warlock", "Monster pack", "Mysterious benefactor"] },
      questLocation: { theme: "Fantasy", enabled: true, options: ["Village", "Capital", "Dungeon", "Forest", "Mountain", "Underworld", "Castle", "Ancient temple", "Borderland", "Hidden valley"] },
      questComplication: { theme: "Fantasy", enabled: true, options: ["A traitor", "Bad weather", "A rival party", "Limited time", "A moral choice", "Unreliable guide", "Political tension", "A false accusation"] },
      questReward: { theme: "Fantasy", enabled: true, options: ["Gold", "Magic item", "Information", "Land", "Favor", "Renown", "Safe passage", "Rare resource"] },
      questTone: { theme: "Fantasy", enabled: true, options: ["Heroic", "Horror", "Political", "Comedic", "Melancholy", "Mystery", "Romantic", "War", "Epic"] },
      sciWorld: { theme: "Sci-Fi", enabled: false, options: ["Far future", "Cyberpunk", "Post-apocalyptic", "Interstellar", "Near future", "Solar system age", "First contact"] },
      sciLocation: { theme: "Sci-Fi", enabled: false, options: ["Orbital station", "Colony", "Starship", "Megacity", "Alien planet", "Moon base", "Asteroid", "Derelict", "Dyson structure"] },
      sciTech: { theme: "Sci-Fi", enabled: false, options: ["Cybernetics", "AI", "Nanotechnology", "Faster-than-light travel", "Energy shields", "Genetic engineering", "Robotics", "Quantum systems"] },
      sciFaction: { theme: "Sci-Fi", enabled: false, options: ["Corporate enclave", "Planetary republic", "Military coalition", "Research guild", "Smuggler union", "Alien alliance", "Synthetic collective", "Rebel fleet"] },
      sciThreat: { theme: "Sci-Fi", enabled: false, options: ["AI uprising", "Alien incursion", "Biohazard", "Civil war", "Corporate coup", "Solar event", "Rogue fleet", "Unstable portal", "Resource collapse"] }
    };
  }

  static randomIndex(length, rng = Math.random) {
    if (!Number.isInteger(length) || length < 1) throw new RangeError("length must be a positive integer");
    return Math.floor(rng() * length);
  }

  static chooseOption(list, rng = Math.random) {
    if (!list?.enabled) return null;
    const disabledOptions = new Set(Array.isArray(list.disabledOptions) ? list.disabledOptions : []);
    const options = Array.isArray(list.options)
      ? list.options
          .map(option => typeof option === "string"
            ? { value: option, enabled: true }
            : { value: String(option?.value ?? ""), enabled: option?.enabled !== false })
          .filter(option => option.value.trim() && option.enabled && !disabledOptions.has(option.value))
      : [];
    if (!options.length) return null;
    return options[this.randomIndex(options.length, rng)].value;
  }

  static chooseOneOrMore(list, rng = Math.random) {
    const option = this.chooseOption(list, rng);
    if (!option) return [];
    return [option];
  }

  static listsForType(type, lists) {
    const types = ["scene", "npc", "item", "quest"];
    return Object.fromEntries(Object.entries(lists ?? {}).filter(([key]) => {
      const owner = types.find(candidate => key.startsWith(candidate));
      return !owner || owner === type;
    }));
  }

  static listLabel(key, list = {}) {
    if (typeof list.label === "string" && list.label.trim()) return list.label.trim();
    if (Object.hasOwn(LIST_LABELS, key)) return LIST_LABELS[key];
    const label = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
    return label ? label[0].toUpperCase() + label.slice(1) : key;
  }

  static buildPrompt(type, lists, override = "", rng = Math.random) {
    if (!Object.hasOwn(PROMPT_TEMPLATES, type)) throw new Error(`Unknown generation type: ${type}`);
    const relevant = this.listsForType(type, lists);
    const selections = {};
    for (const [key, list] of Object.entries(relevant)) {
      const selection = this.chooseOption(list, rng);
      if (selection) selections[key] = selection;
    }

    const used = new Set();
    const lines = PROMPT_TEMPLATES[type].flatMap(line => {
      const match = line.match(/\{([A-Za-z0-9_]+)\}/);
      if (!match) return [line];
      const key = match[1];
      used.add(key);
      return Object.hasOwn(selections, key)
        ? [line.replace(match[0], () => selections[key])]
        : [];
    });
    for (const [key, value] of Object.entries(selections)) {
      if (!used.has(key)) lines.push(`${this.listLabel(key, relevant[key])}: ${value}.`);
    }
    if (override?.trim()) lines.push(`User override: ${override.trim()}`);
    return lines.join("\n");
  }

  static parseTemplateJson(value) {
    if (typeof value !== "string") return value;
    try {
      const parsed = JSON.parse(value);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Template must be a JSON object");
      return parsed;
    } catch (error) {
      throw new Error(`Invalid list template JSON: ${error.message}`);
    }
  }

  static listThemes(list) {
    const themes = [];
    for (const value of [list.theme, list.themes]) {
      if (value === undefined) continue;
      const entries = Array.isArray(value) ? value : [value];
      if (entries.some(name => typeof name !== "string" || !name.trim())) throw new Error("List themes must be non-empty strings.");
      themes.push(...entries.map(name => name.trim()));
    }
    return [...new Set(themes)];
  }

  static themeStates(lists, saved = {}) {
    const entries = Object.values(lists).map(list => ({ list, themes: this.listThemes(list) }));
    const names = new Set(entries.flatMap(entry => entry.themes));
    return Object.fromEntries([...names].map(name => {
      if (Object.hasOwn(saved, name)) return [name, Boolean(saved[name])];
      const matching = entries.filter(entry => entry.themes.includes(name));
      const exclusive = matching.filter(entry => entry.themes.length === 1);
      return [name, (exclusive.length ? exclusive : matching).some(entry => entry.list.enabled)];
    }));
  }

  static listsWithThemes(lists, states) {
    return Object.fromEntries(Object.entries(lists).map(([key, list]) => {
      const themes = this.listThemes(list);
      return [key, { ...list, enabled: list.enabled && (!themes.length || themes.some(theme => states[theme])) }];
    }));
  }

  static applyTheme(lists, theme, enabled) {
    const previous = this.themeStates(lists);
    const states = { ...previous, [theme]: Boolean(enabled) };
    return Object.fromEntries(Object.entries(lists).map(([key, list]) => {
      const themes = this.listThemes(list);
      if (!themes.includes(theme)) return [key, list];
      const wasEnabled = themes.some(name => previous[name]);
      const isEnabled = themes.some(name => states[name]);
      return [key, { ...list, enabled: !isEnabled ? false : !wasEnabled ? true : list.enabled }];
    }));
  }

  static mergeTemplates(lists, template) {
    return Object.fromEntries(Object.entries(lists).map(([key, list]) => [
      key,
      template[key] ? { ...list, ...template[key] } : list
    ]));
  }
}
