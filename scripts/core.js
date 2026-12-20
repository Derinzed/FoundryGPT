export class FoundryGPTCore {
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

  static buildPrompt(type, lists, override = "", rng = Math.random) {
    const selections = {};
    for (const [key, list] of Object.entries(lists ?? {})) {
      if (list.theme && String(list.theme).toLowerCase() === "disabled") continue;
      const selection = this.chooseOption(list, rng);
      if (selection) selections[key] = selection;
    }

    const details = Object.entries(selections)
      .map(([key, value]) => `${key}: ${value}`)
      .join("; ");
    const overrideText = override?.trim() ? ` User override: ${override.trim()}` : "";
    return `${type} generation. ${details}${overrideText}`;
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

  static applyTheme(lists, theme, enabled) {
    return Object.fromEntries(Object.entries(lists).map(([key, list]) => [
      key,
      list.theme === theme ? { ...list, enabled: Boolean(enabled) } : list
    ]));
  }

  static mergeTemplates(lists, template) {
    return Object.fromEntries(Object.entries(lists).map(([key, list]) => [
      key,
      template[key] ? { ...list, ...template[key] } : list
    ]));
  }
}
