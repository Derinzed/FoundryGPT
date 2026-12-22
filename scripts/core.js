let bundledData;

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
  npcLevel: "Character Level",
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
  static setBundledData(data) {
    bundledData = structuredClone(data);
  }

  static defaultGenerators() {
    if (!bundledData) throw new Error("Bundled journal definitions are not loaded yet.");
    return structuredClone(bundledData.generators);
  }

  static withOutputDefaults(generator) {
    const defaults = Object.values(this.defaultGenerators()).find(entry => entry.output.type === generator.output.type);
    if (!defaults) throw new Error(`No bundled defaults for output type "${generator.output.type}".`);
    return {
      ...generator,
      basePrompt: generator.output.type === "actor" && generator.basePrompt === "Create a system-neutral non-player character using these selected details."
        ? defaults.basePrompt : generator.basePrompt,
      preGenerationPrompt: generator.preGenerationPrompt ?? defaults.preGenerationPrompt,
      textPrompt: generator.textPrompt ?? defaults.textPrompt,
      imagePrompt: generator.imagePrompt ?? defaults.imagePrompt,
      output: {
        ...generator.output,
        rules: { ...defaults.output.rules, ...generator.output.rules },
        ...(defaults.output.sceneScales ? { sceneScales: { ...(generator.output.sceneScales ?? defaults.output.sceneScales) } } : {})
      }
    };
  }

  static validateGenerator(id, generator) {
    if (!/^[a-z][a-z0-9_-]*$/.test(id) || ["__proto__", "constructor", "prototype"].includes(id)) throw new Error("Generator IDs must start with a lowercase letter and contain only lowercase letters, numbers, underscores, or hyphens.");
    if (!generator || typeof generator !== "object" || typeof generator.label !== "string" || !generator.label.trim() || typeof generator.basePrompt !== "string" || !generator.basePrompt.trim()) throw new Error(`Generator "${id}" needs a label and basePrompt.`);
    if (!["scene", "actor", "item", "journal", "world"].includes(generator.output?.type)) throw new Error(`Generator "${id}" must create a scene, actor, item, journal, or world.`);
    if (generator.output.imageSize !== undefined && !["auto", "1024x1024", "1536x1024", "1024x1536"].includes(generator.output.imageSize)) {
      throw new Error(`Generator "${id}" has an invalid image size.`);
    }
    for (const key of ["preGenerationPrompt", "textPrompt", "imagePrompt"]) {
      if (generator[key] !== undefined && (typeof generator[key] !== "string" || !generator[key].trim())) throw new Error(`Generator "${id}" needs a non-empty ${key}.`);
    }
    if (generator.output.sceneScales !== undefined && (!generator.output.sceneScales || typeof generator.output.sceneScales !== "object"
      || Array.isArray(generator.output.sceneScales) || !Object.keys(generator.output.sceneScales).length
      || Object.entries(generator.output.sceneScales).some(([key, value]) => !key.trim() || typeof value !== "string" || !value.trim()))) {
      throw new Error(`Generator "${id}" has invalid scene scale descriptions.`);
    }
    if (generator.output.rules !== undefined) {
      const rules = generator.output.rules;
      const allowed = { scene: ["padding", "grid"], journal: ["pageName"], actor: [], item: [], world: ["batchSize", "biblePrompt", "loopChance", "sections"] }[generator.output.type];
      if (!rules || typeof rules !== "object" || Array.isArray(rules) || Object.keys(rules).some(key => !allowed.includes(key))
        || (rules.padding !== undefined && (typeof rules.padding !== "number" || !Number.isFinite(rules.padding) || rules.padding < 0 || rules.padding > 1))
        || (rules.grid !== undefined && !["square", "gridless"].includes(rules.grid))
        || (rules.pageName !== undefined && (typeof rules.pageName !== "string" || !rules.pageName.trim()))
        || (rules.batchSize !== undefined && (!Number.isInteger(rules.batchSize) || rules.batchSize < 1 || rules.batchSize > 20))
        || (rules.biblePrompt !== undefined && (typeof rules.biblePrompt !== "string" || !rules.biblePrompt.trim()))
        || (rules.loopChance !== undefined && (typeof rules.loopChance !== "number" || !Number.isFinite(rules.loopChance) || rules.loopChance < 0 || rules.loopChance > 1))) {
        throw new Error(`Generator "${id}" has invalid output rules.`);
      }
    }
    if (!Array.isArray(generator.options) || !Array.isArray(generator.lists)) throw new Error(`Generator "${id}" needs options and lists arrays.`);
    if (generator.output.type === "world") {
      const count = generator.options.find(option => option.id === "tileCount");
      const requiredSlider = (option, min, max) => option && option.type === "slider" && option.min === min && option.max === max
        && (option.step ?? 1) === 1 && !option.when && !option.disableWithLists && !this.listThemes(option).length;
      const layered = ["blockCount", "surroundingLayers", "borderTiles"].map(key => generator.options.find(option => option.id === key));
      const validLayout = requiredSlider(count, 1, 1000)
        || (requiredSlider(layered[0], 1, 1000) && requiredSlider(layered[1], 0, 15) && requiredSlider(layered[2], 0, 20));
      const sections = generator.output.rules?.sections;
      const sectionKeys = ["overview", "concept", "location", "procedural", "connections", "bible", "npcs", "sceneButton"];
      if (!validLayout
        || !Number.isInteger(generator.output.rules?.batchSize) || typeof generator.output.rules?.biblePrompt !== "string"
        || !generator.output.rules.biblePrompt.trim() || typeof generator.output.rules.loopChance !== "number"
        || !sections || typeof sections !== "object" || Array.isArray(sections)
        || sectionKeys.some(key => typeof sections[key] !== "string" || !sections[key].trim())
        || Object.keys(sections).some(key => !sectionKeys.includes(key)) || !sections.location.includes("{number}")) {
        throw new Error(`World generator "${id}" needs valid layered sliders or a legacy 1–1000 tileCount slider, batchSize, biblePrompt, loopChance, and valid sections.`);
      }
    }
    const optionIds = new Set();
    for (const option of generator.options) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(option.id ?? "") || optionIds.has(option.id)) throw new Error(`Generator "${id}" has an invalid or duplicate option ID.`);
      if (typeof option.label !== "string" || !option.label.trim()) throw new Error(`Option "${option.id}" needs a label.`);
      this.listThemes(option);
      if (option.type === "slider") {
        if (!Number.isInteger(option.min) || !Number.isInteger(option.max) || option.min >= option.max
          || !Number.isInteger(option.default) || option.default < option.min || option.default > option.max
          || (option.step !== undefined && (!Number.isInteger(option.step) || option.step < 1))
          || (option.default - option.min) % (option.step ?? 1) !== 0 || option.sourceList || option.choices) {
          throw new Error(`Option "${option.id}" has an invalid slider range or default.`);
        }
      } else if (option.type !== undefined && option.type !== "select") {
        throw new Error(`Option "${option.id}" has an invalid type.`);
      } else if (option.sourceList) {
        if (typeof option.sourceList !== "string") throw new Error(`Option "${option.id}" has an invalid source list.`);
      } else if (!Array.isArray(option.choices) || !option.choices.length || option.choices.some(choice => {
        const value = typeof choice === "string" ? choice : choice?.value;
        if (typeof value !== "string" || !value.trim() || (typeof choice !== "string"
          && (!choice || typeof choice !== "object" || Array.isArray(choice)
            || (choice.enabled !== undefined && typeof choice.enabled !== "boolean")))) return true;
        if (typeof choice !== "string") this.listThemes(choice);
        return false;
      })) {
        throw new Error(`Option "${option.id}" needs valid choices or a sourceList.`);
      }
      if (option.type !== "slider" && option.default !== undefined && (typeof option.default !== "string" || (!option.sourceList
        && !option.choices.some(choice => (typeof choice === "string" ? choice : choice.value) === option.default)))) throw new Error(`Option "${option.id}" has an invalid default.`);
      if (option.disableWithLists !== undefined && typeof option.disableWithLists !== "boolean") throw new Error(`Option "${option.id}" has an invalid disableWithLists flag.`);
      if (option.when && Object.keys(option.when).some(key => !optionIds.has(key))) throw new Error(`Option "${option.id}" may only depend on an earlier option.`);
      optionIds.add(option.id);
    }
    const listKeys = new Set();
    for (const binding of generator.lists) {
      if (typeof binding.key !== "string" || !binding.key || typeof binding.prompt !== "string" || !binding.prompt.includes(`{${binding.key}}`)) throw new Error(`Generator "${id}" has an invalid list binding.`);
      if (binding.multiSelect !== undefined && typeof binding.multiSelect !== "boolean") throw new Error(`List binding "${binding.key}" has an invalid multiSelect value.`);
      if (binding.scope !== undefined && (generator.output.type !== "world" || binding.scope !== "region")) throw new Error(`Generator "${id}" has an invalid list scope.`);
      if (binding.tileRules !== undefined) {
        const rules = binding.tileRules;
        if (generator.output.type !== "world" || !rules || typeof rules !== "object" || Array.isArray(rules)
          || Object.keys(rules).some(key => !["center", "related", "border", "coreEvent"].includes(key))
          || !["select", "omit"].includes(rules.center)
          || !["inherit", "vary", "select", "omit"].includes(rules.related)
          || !["blend", "select", "omit"].includes(rules.border)
          || (rules.coreEvent !== undefined && typeof rules.coreEvent !== "boolean")
          || (rules.coreEvent && (rules.border !== "omit" || !["inherit", "omit"].includes(rules.related)))) {
          throw new Error(`Generator "${id}" has invalid tile rules for "${binding.key}".`);
        }
      }
      if (listKeys.has(binding.key)) throw new Error(`Generator "${id}" has duplicate list binding "${binding.key}".`);
      listKeys.add(binding.key);
    }
    for (const entry of [...generator.options, ...generator.lists]) {
      if (entry.when !== undefined && (!entry.when || typeof entry.when !== "object" || Array.isArray(entry.when) || Object.entries(entry.when).some(([key, value]) => !optionIds.has(key) || typeof value !== "string"))) throw new Error(`Generator "${id}" has an invalid option condition.`);
    }
    return generator;
  }

  static conditionMatches(when, options) {
    return !when || Object.entries(when).every(([key, value]) => options[key] !== undefined && String(options[key]) === value);
  }

  static listOptionConditionMatches(option, options) {
    return !option || typeof option !== "object" || !option.when || Object.entries(option.when).every(([key, value]) =>
      !Object.hasOwn(options, key) || String(options[key]) === value);
  }

  static optionChoices(option, lists, options = {}, themeStates = this.themeStates(lists)) {
    if (!this.matchesThemes(option, themeStates)) return [];
    if (!option.sourceList) return option.choices
      .filter(choice => typeof choice === "string" || (choice.enabled !== false && this.matchesThemes(choice, themeStates)))
      .map(choice => typeof choice === "string" ? choice : choice.value);
    const list = lists[option.sourceList];
    if (!list?.enabled || !this.matchesThemes(list, themeStates) || !this.conditionMatches(list.when, options)) return [];
    const disabled = new Set(list.disabledOptions ?? []);
    return (list.options ?? []).filter(value => this.listOptionConditionMatches(value, options))
      .filter(value => typeof value === "string" || this.matchesThemes(value, themeStates))
      .filter(value => typeof value === "string" ? !disabled.has(value) : value.enabled !== false && !disabled.has(value.value))
      .map(value => typeof value === "string" ? value : value.value).filter(value => typeof value === "string" && value.trim());
  }

  static sliderValue(option, value = option.default) {
    if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) throw new Error(`Invalid value for "${option.label}".`);
    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(number) || number < option.min || number > option.max
      || (number - option.min) % (option.step ?? 1) !== 0) throw new Error(`Invalid value for "${option.label}".`);
    return number;
  }

  static generatorLists(id, generator, lists, options) {
    const bound = new Set(generator.lists.map(binding => binding.key));
    const result = {};
    for (const binding of generator.lists) {
      if (this.conditionMatches(binding.when, options) && lists[binding.key]
        && this.conditionMatches(lists[binding.key].when, options)) {
        result[binding.key] = this.filterListOptions(lists[binding.key], option => this.listOptionConditionMatches(option, options));
      }
    }
    if (generator.includeOtherLists) {
      for (const [key, list] of Object.entries(this.listsForType(id, lists))) {
        if (!bound.has(key) && this.conditionMatches(list.when, options)
          && !generator.options.some(option => option.sourceList === key)) {
          result[key] = this.filterListOptions(list, option => this.listOptionConditionMatches(option, options));
        }
      }
    }
    return result;
  }

  static buildGeneratorPrompt(id, generator, lists, options, override = "", rng = Math.random, listRanges = {}) {
    return this.buildGeneratorPromptData(id, generator, lists, options, override, rng, listRanges).prompt;
  }

  static buildGeneratorPromptData(id, generator, lists, options, override = "", rng = Math.random, listRanges = {}) {
    const available = this.generatorLists(id, generator, lists, options);
    const lines = [generator.basePrompt];
    const selections = {};
    for (const option of generator.options) {
      if (this.conditionMatches(option.when, options) && options[option.id]) lines.push(`${option.label}: ${options[option.id]}.`);
    }
    const used = new Set();
    for (const binding of generator.lists) {
      if (!available[binding.key]) continue;
      used.add(binding.key);
      const choice = this.chooseListSelection(available[binding.key], binding, listRanges[binding.key], rng);
      if (choice) {
        const text = Array.isArray(choice) ? choice.join(", ") : choice;
        selections[binding.key] = text;
        lines.push(binding.prompt.replace(`{${binding.key}}`, () => text));
      }
    }
    for (const [key, list] of Object.entries(available)) {
      if (used.has(key)) continue;
      const choice = this.chooseOption(list, rng);
      if (choice) {
        selections[key] = choice;
        lines.push(`${this.listLabel(key, list)}: ${choice}.`);
      }
    }
    if (override?.trim()) lines.push(`User override: ${override.trim()}`);
    return { prompt: lines.join("\n"), selections };
  }

  static defaultLists() {
    if (!bundledData) throw new Error("Bundled journal definitions are not loaded yet.");
    return structuredClone(bundledData.lists);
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

  static chooseListSelection(list, binding, range, rng = Math.random) {
    if (!binding?.multiSelect) return this.chooseOption(list, rng);
    if (!list?.enabled) return null;
    const parse = value => {
      if ((typeof value !== "string" && typeof value !== "number") || String(value).trim() === "") return NaN;
      return Number(value);
    };
    const min = parse(range?.min ?? 1);
    const max = parse(range?.max ?? 1);
    const label = this.listLabel(binding.key, list);
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 1 || max < min) {
      throw new Error(`Invalid selection range for "${label}": use positive whole numbers with minimum no greater than maximum.`);
    }
    const disabled = new Set(list.disabledOptions ?? []);
    const choices = [...new Set((list.options ?? []).filter(option => typeof option === "string" || option?.enabled !== false)
      .map(option => typeof option === "string" ? option : String(option?.value ?? ""))
      .filter(value => value.trim() && !disabled.has(value)))];
    if (!choices.length) return null;
    if (max > choices.length) throw new Error(`"${label}" needs at least ${max} checked, eligible entries for its selection range; ${choices.length} available.`);
    const count = min + this.randomIndex(max - min + 1, rng);
    const selected = [];
    for (let index = 0; index < count; index++) selected.push(...choices.splice(this.randomIndex(choices.length, rng), 1));
    return selected;
  }

  static chooseOneOrMore(list, rng = Math.random) {
    const option = this.chooseOption(list, rng);
    if (!option) return [];
    return [option];
  }

  static listsForType(type, lists) {
    const types = ["scene", "npc", "item", "quest"];
    return Object.fromEntries(Object.entries(lists ?? {}).filter(([key, list]) => {
      const owner = types.find(candidate => key.startsWith(candidate));
      const compatible = Array.isArray(list.generators)
        ? !list.generators.length || list.generators.includes(type)
        : !owner || owner === type;
      return !list.excludeFromAutomatic && compatible;
    }));
  }

  static listLabel(key, list = {}) {
    if (typeof list.label === "string" && list.label.trim()) return list.label.trim();
    if (Object.hasOwn(LIST_LABELS, key)) return LIST_LABELS[key];
    const label = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim();
    return label ? label[0].toUpperCase() + label.slice(1) : key;
  }

  static buildPrompt(type, lists, override = "", rng = Math.random) {
    const generator = this.defaultGenerators()[type];
    if (!generator) throw new Error(`Unknown generation type: ${type}`);
    const relevant = Object.fromEntries(Object.entries(this.listsForType(type, lists))
      .filter(([, list]) => this.conditionMatches(list.when, {})));
    const selections = {};
    for (const [key, list] of Object.entries(relevant)) {
      const selection = this.chooseOption(list, rng);
      if (selection) selections[key] = selection;
    }

    const used = new Set();
    const lines = [generator.basePrompt, ...generator.lists.map(binding => binding.prompt)].flatMap(line => {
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

  static matchesThemes(entry, states) {
    const themes = this.listThemes(entry);
    return !themes.length || themes.some(theme => states[theme]);
  }

  static themeStates(lists, saved = {}, generators = {}) {
    const entries = Object.values(lists).map(list => ({ list, themes: this.listThemes(list) }));
    const generatorThemes = Object.values(generators).flatMap(generator => (generator.options ?? []).flatMap(option => [
      ...this.listThemes(option),
      ...(Array.isArray(option.choices) ? option.choices.flatMap(choice =>
        choice && typeof choice === "object" ? this.listThemes(choice) : []) : [])
    ]));
    const names = new Set(entries.flatMap(entry => [
      ...entry.themes,
      ...(Array.isArray(entry.list.options) ? entry.list.options.flatMap(option =>
        option && typeof option === "object" ? this.listThemes(option) : []) : [])
    ]).concat(generatorThemes));
    return Object.fromEntries([...names].map(name => {
      if (Object.hasOwn(saved, name)) return [name, Boolean(saved[name])];
      const matching = entries.filter(entry => entry.themes.includes(name));
      const unconditional = matching.filter(entry => !entry.list.when);
      const candidates = unconditional.length ? unconditional : matching;
      const exclusive = candidates.filter(entry => entry.themes.length === 1);
      const enabled = matching.length
        ? (exclusive.length ? exclusive : candidates).some(entry => entry.list.enabled)
        : entries.some(({ list }) => list.enabled && Array.isArray(list.options) && list.options.some(option =>
          option && typeof option === "object" && option.enabled !== false && this.listThemes(option).includes(name)))
          || generatorThemes.includes(name);
      return [name, enabled];
    }));
  }

  static listsWithThemes(lists, states) {
    return Object.fromEntries(Object.entries(lists).map(([key, list]) => {
      const themes = this.listThemes(list);
      const filtered = this.filterListOptions(list, option => {
        if (!option || typeof option !== "object") return true;
        const optionThemes = this.listThemes(option);
        return !optionThemes.length || optionThemes.some(theme => states[theme]);
      });
      return [key, {
        ...filtered,
        enabled: list.enabled && (!themes.length || themes.some(theme => states[theme]))
          && (!Array.isArray(list.options) || !list.options.length || filtered.options.length > 0)
      }];
    }));
  }

  static filterListOptions(list, predicate) {
    if (!Array.isArray(list.options)) return list;
    const options = [];
    const indexes = [];
    list.options.forEach((option, index) => {
      if (!predicate(option)) return;
      options.push(option);
      indexes.push(list._foundryGPTOptionIndices?.[index] ?? index);
    });
    return { ...list, options, _foundryGPTOptionIndices: indexes };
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
