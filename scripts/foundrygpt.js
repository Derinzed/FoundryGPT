import { FoundryGPTCore } from "./core.js";
import { FoundryGPTProvider } from "./provider.js";
import { FoundryGPTStorage } from "./storage.js";

const MODULE_ID = "FoundryGPT";
const DEFAULT_IMAGE_MODEL = "gpt-image-2.6-sunburst";
const RETIRED_IMAGE_MODELS = new Set(["gpt-image-1", "dall-e-3"]);

class FoundryGPTApplication extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "foundrygpt-generation",
    classes: ["foundrygpt-app"],
    tag: "div",
    window: { title: "FoundryGPT", resizable: true },
    position: { width: 620, height: "auto" }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/generator.hbs` }
  };

  constructor(type = "scene") {
    super({});
    this.type = type;
  }

  async _prepareContext() {
    const lists = game.settings.get(MODULE_ID, "lists");
    const relevant = Object.fromEntries(Object.entries(lists).filter(([key]) => {
      if (this.type === "scene") return key.startsWith("scene");
      if (this.type === "npc") return key.startsWith("npc");
      if (this.type === "item") return key.startsWith("item");
      if (this.type === "quest") return key.startsWith("quest");
      return true;
    }));
    return {
      typeLabel: this.type[0].toUpperCase() + this.type.slice(1),
      listRows: Object.entries(relevant).map(([key, list]) => ({
        key,
        label: key,
        options: list.options.map((option, index) => {
          const value = typeof option === "string" ? option : String(option.value);
          const enabled = typeof option === "object"
            ? option.enabled !== false
            : !list.disabledOptions?.includes(value);
          return { index, value, enabled };
        })
      }))
    };
  }

  async generate(override) {
    const api = game.modules.get(MODULE_ID).api;
    await api.generate(this.type, override);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.element.querySelector('[data-action="save-template"]')?.addEventListener("click", async () => {
      await this.applyOptionSelections();
      await saveTemplate("");
    });
    this.element.querySelector('[data-action="generate"]')?.addEventListener("click", async () => {
      try {
        await this.applyOptionSelections();
        const override = this.element.querySelector('[name="override"]')?.value ?? "";
        await this.generate(override);
      } catch (error) {
        console.error("FoundryGPT | Generation failed", error);
        ui.notifications.error(`FoundryGPT generation failed: ${error.message}`);
      }
    });
  }

  async applyOptionSelections() {
    const lists = foundry.utils.deepClone(game.settings.get(MODULE_ID, "lists"));
    for (const listKey of Object.keys(lists)) {
      const checkboxes = [...this.element.querySelectorAll(`[data-list-key="${CSS.escape(listKey)}"]`)];
      if (!checkboxes.length) continue;
      const disabledOptions = [];
      for (const checkbox of checkboxes) {
        if (!checkbox.checked) {
          const index = Number(checkbox.dataset.optionIndex);
          const option = lists[listKey].options[index];
          disabledOptions.push(typeof option === "string" ? option : option.value);
        }
      }
      lists[listKey].disabledOptions = disabledOptions;
    }
    await game.settings.set(MODULE_ID, "lists", lists);
  }
}

class FoundryGPTSettings extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "foundrygpt-settings",
    classes: ["foundrygpt-app"],
    tag: "div",
    window: { title: "FoundryGPT Settings", resizable: true },
    position: { width: 680, height: "auto" }
  };

  static PARTS = {
    form: { template: `modules/${MODULE_ID}/templates/settings.hbs` }
  };

  async _prepareContext() {
    const lists = game.settings.get(MODULE_ID, "lists");
    const textModels = [
      { value: "gpt-4.1-mini", label: "GPT-4.1 mini - low token cost, good for descriptions" },
      { value: "gpt-4.1", label: "GPT-4.1 - balanced quality and token use" },
      { value: "gpt-4o", label: "GPT-4o - strongest general speech generation" }
    ];
    const imageModels = [
      { value: DEFAULT_IMAGE_MODEL, label: "GPT-Image-2.6 Sunburst - detailed images" },
      { value: "gpt-image-2.6-flare", label: "GPT-Image-2.6 Flare - fast image generation" }
    ];
    const selectedText = game.settings.get(MODULE_ID, "textModel");
    const selectedImage = game.settings.get(MODULE_ID, "imageModel");
    const themes = [...new Set(Object.values(lists).map(list => list.theme))]
      .map(name => ({ name, enabled: Object.values(lists).some(list => list.theme === name && list.enabled) }));
    return {
      textApiKey: game.settings.get(MODULE_ID, "textApiKey"),
      imageApiKey: game.settings.get(MODULE_ID, "advancedImage") ? game.settings.get(MODULE_ID, "imageApiKey") : "",
      textModel: selectedText,
      textModels: textModels.map(model => ({ ...model, selected: model.value === selectedText })),
      imageModels: imageModels.map(model => ({ ...model, selected: model.value === selectedImage })),
      randomContext: game.settings.get(MODULE_ID, "randomContext"),
      autoNotetaking: game.settings.get(MODULE_ID, "autoNotetaking"),
      contextWeight: game.settings.get(MODULE_ID, "contextWeight"),
      themes,
      lists: JSON.stringify(lists, null, 2)
    };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.element.querySelector('[data-action="import-lists"]')?.addEventListener("click", async () => {
      try {
        await importCompendiumLists();
        this.render(true);
      } catch (error) {
        console.error("FoundryGPT | List import failed", error);
        ui.notifications.error(`FoundryGPT list import failed: ${error.message}`);
      }
    });
    this.element.querySelector('[data-action="save-settings"]')?.addEventListener("click", async () => {
      try {
        await this.saveSettings();
        ui.notifications.info("FoundryGPT settings saved.");
      } catch (error) {
        console.error("FoundryGPT | Settings save failed", error);
        ui.notifications.error(`FoundryGPT settings could not be saved: ${error.message}`);
      }
    });
  }

  async saveSettings() {
    const value = name => this.element.querySelector(`[name="${CSS.escape(name)}"]`)?.value ?? "";
    const checked = name => this.element.querySelector(`[name="${CSS.escape(name)}"]`)?.checked ?? false;
    const lists = FoundryGPTCore.parseTemplateJson(value("lists"));
    await game.settings.set(MODULE_ID, "textApiKey", value("textApiKey").trim());
    await game.settings.set(MODULE_ID, "textModel", value("textModel"));
    await game.settings.set(MODULE_ID, "imageApiKey", value("imageApiKey").trim());
    await game.settings.set(MODULE_ID, "imageModel", value("imageModel"));
    await game.settings.set(MODULE_ID, "advancedImage", true);
    await game.settings.set(MODULE_ID, "randomContext", checked("randomContext"));
    await game.settings.set(MODULE_ID, "autoNotetaking", checked("autoNotetaking"));
    await game.settings.set(MODULE_ID, "contextWeight", Number(value("contextWeight")));
    for (const theme of [...new Set(Object.values(lists).map(list => list.theme))]) {
      const themeEnabled = checked(`theme_${theme}`);
      for (const list of Object.values(lists)) {
        if (list.theme === theme) list.enabled = themeEnabled;
      }
    }
    await game.settings.set(MODULE_ID, "lists", lists);
  }
}

class FoundryGPTChat extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "foundrygpt-chat",
    classes: ["foundrygpt-app"],
    window: { title: "FoundryGPT Conversation", resizable: true },
    position: { width: 520, height: 520 }
  };

  constructor(actor) {
    super({});
    this.actor = actor;
    this.messages = [];
  }

  async _renderFrame(options) {
    await super._renderFrame(options);
  }

  async render(options = {}) {
    await super.render(options);
  }

  async getData() {
    return { actor: this.actor, messages: this.messages };
  }
}

async function ensureContextJournal() {
  let journal = game.journal.find(entry => entry.name === "FoundryGPTContext");
  if (!journal) {
    journal = await JournalEntry.create({
      name: "FoundryGPTContext",
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
      pages: [{
        name: "Campaign Context",
        type: "text",
        text: { content: "<p>Campaign context notes for FoundryGPT.</p>", format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML }
      }]
    });
  }
  return journal;
}

async function getContextText() {
  const journal = await ensureContextJournal();
  const weight = game.settings.get(MODULE_ID, "contextWeight");
  const pageText = journal.pages.map(page => page.text?.content ?? "").join("\n");
  const weightedText = weight > 0
    ? `<FoundryGPT campaign context weight ${weight}/100>${pageText.replace(/<[^>]+>/g, " ")}`
    : "";

  if (!game.settings.get(MODULE_ID, "randomContext")) return weightedText;
  const randomParts = [
    randomDocumentContext(game.actors, "actor"),
    randomDocumentContext(game.items, "item"),
    randomDocumentContext(game.scenes, "scene"),
    randomDocumentContext(game.journal, "journal")
  ].filter(Boolean);
  return [weightedText, ...randomParts].filter(Boolean).join("\n");
}

function randomDocumentContext(collection, label) {
  if (!collection?.size) return "";
  const documents = [...collection];
  const document = documents[FoundryGPTCore.randomIndex(documents.length)];
  return `Random ${label}: ${document.name}`;
}

function unpackJournalJson(document) {
  const definitions = {};
  for (const page of document.pages) {
    const raw = page.text?.content ?? "";
    const json = raw.replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
    if (!json) continue;
    try {
      Object.assign(definitions, JSON.parse(json));
    } catch (_error) {
      console.warn(`FoundryGPT | Could not parse list journal "${document.name}" page "${page.name}".`);
    }
  }
  return definitions;
}

async function loadCompendiumLists() {
  const pack = game.packs.get(`${MODULE_ID}.foundrygpt-lists`);
  if (!pack) return false;
  await pack.getIndex();
  let definitions = {};
  for (const index of pack.index) {
    const document = await pack.getDocument(index._id);
    if (document) Object.assign(definitions, unpackJournalJson(document));
  }
  if (!Object.keys(definitions).length) return false;
  const merged = FoundryGPTCore.mergeTemplates(FoundryGPTCore.defaultLists(), definitions);
  await game.settings.set(MODULE_ID, "lists", merged);
  return true;
}

async function importCompendiumLists() {
  const pack = game.packs.get(`${MODULE_ID}.foundrygpt-lists`);
  if (!pack) {
    ui.notifications.error("The FoundryGPT Generation Lists compendium is unavailable.");
    return;
  }
  await pack.getIndex();
  let definitions = {};
  const importedIds = [];
  for (const index of pack.index) {
    const source = await pack.getDocument(index._id);
    if (!source) continue;
    Object.assign(definitions, unpackJournalJson(source));

    const existing = game.journal.find(journal => journal.name === `${source.name} (Editable)`);
    if (existing) {
      importedIds.push(existing.id);
      continue;
    }
    const pages = source.pages.map(page => ({
      name: page.name,
      type: page.type,
      title: page.title?.toObject?.() ?? page.title,
      text: page.text?.toObject?.() ?? page.text,
      flags: { FoundryGPT: { importedDefinition: true } }
    }));
    const imported = await JournalEntry.create({
      name: `${source.name} (Editable)`,
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
      pages,
      flags: { FoundryGPT: { importedListJournal: true, sourceId: source.id } }
    });
    if (imported) importedIds.push(imported.id);
  }
  if (!Object.keys(definitions).length) {
    ui.notifications.error("No list definitions could be read from the compendium.");
    return;
  }
  await game.settings.set(MODULE_ID, "lists", definitions);
  await game.settings.set(MODULE_ID, "listsImported", true);
  await game.settings.set(MODULE_ID, "importedListJournalIds", importedIds);
  ui.notifications.info("Imported editable FoundryGPT list journals and applied their definitions.");
}

function providerFromSettings() {
  const textKey = game.settings.get(MODULE_ID, "textApiKey");
  const imageKey = game.settings.get(MODULE_ID, "advancedImage")
    ? game.settings.get(MODULE_ID, "imageApiKey")?.trim() || textKey
    : textKey;
  return new FoundryGPTProvider({
    textApiKey: textKey,
    textModel: game.settings.get(MODULE_ID, "textModel"),
    imageApiKey: imageKey,
    imageModel: game.settings.get(MODULE_ID, "imageModel")
  });
}

function parseJsonResponse(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]); } catch (_error) { return null; }
}

async function generate(type, override = "") {
  const lists = game.settings.get(MODULE_ID, "lists");
  let prompt = FoundryGPTCore.buildPrompt(type, lists, override);
  const context = await getContextText();
  if (context) prompt += `\nContext:\n${context}`;

  const provider = providerFromSettings();
  const isScene = type === "scene";
  const isNpc = type === "npc";
  const isItem = type === "item";
  const isQuest = type === "quest";

  let textPrompt = prompt;
  if (isNpc) textPrompt += "\nReturn JSON with name and description fields.";
  if (isItem) textPrompt += "\nReturn JSON with name and description fields.";
  if (isQuest) textPrompt += "\nReturn JSON with title and description fields.";
  if (isScene) textPrompt += "\nReturn a concise image prompt beginning with SCENE: and name it.";

  const text = await provider.generateText(textPrompt);
  const json = parseJsonResponse(text);
  const name = json?.name ?? json?.title ?? (isScene ? "Generated Scene" : `Generated ${type}`);
  const description = json?.description ?? text;
  const imagePrompt = isScene
    ? `${text.replace(/^.*?SCENE:\s*/is, "")}. No text or labels in the image.`
    : `${text}\nCreate a detailed, system-neutral, isolated image suitable for Foundry VTT.`;
  const image = await provider.generateImage(imagePrompt);
  const imagePath = await FoundryGPTStorage.saveGeneratedImage(name, image);
  await FoundryGPTStorage.saveText(isQuest ? "Descriptions" : "Descriptions", name, description);

  if (isScene) {
    await Scene.create({
      name,
      img: imagePath,
      background: { src: imagePath },
      padding: 0,
      grid: { type: CONST.GRID_TYPES.SQUARE }
    });
    ui.notifications.info(`FoundryGPT created scene "${name}".`);
  } else if (isNpc) {
    const actorType = CONFIG.Actor?.documentClass?.TYPES?.includes("npc")
      ? "npc"
      : CONFIG.Actor?.documentClass?.TYPES?.[0] ?? "character";
    await Actor.create({
      name,
      type: actorType,
      img: imagePath,
      token: { texture: { src: imagePath } },
      flags: { FoundryGPT: { description } }
    });
    ui.notifications.info(`FoundryGPT created NPC "${name}".`);
  } else if (isItem) {
    const itemType = CONFIG.Item?.documentClass?.TYPES?.includes("equipment")
      ? "equipment"
      : CONFIG.Item?.documentClass?.TYPES?.[0] ?? "item";
    await Item.create({
      name,
      type: itemType,
      img: imagePath,
      flags: { FoundryGPT: { description } }
    });
    ui.notifications.info(`FoundryGPT created item "${name}".`);
  } else if (isQuest) {
    await JournalEntry.create({
      name,
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
      pages: [{
        name: "Quest",
        type: "text",
        text: { content: `<p>${foundry.utils.escapeHTML(description).replace(/\n/g, "</p><p>")}</p>`, format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML }
      }],
      flags: { FoundryGPT: { generated: true } }
    });
    ui.notifications.info(`FoundryGPT created quest journal "${name}".`);
  }
  return { name, description, imagePath };
}

async function saveTemplate(name) {
  const dialog = await foundry.applications.api.DialogV2.wait({
    window: { title: "Save Template" },
    content: `<p>Template name</p><input name="templateName" type="text" value="${foundry.utils.escapeHTML(name)}">`,
    buttons: [{
      action: "save",
      label: "Save",
      callback: (_event, button) => button.form.elements.templateName.value
    }]
  });
  if (!dialog) return;
  const templates = game.settings.get(MODULE_ID, "templates");
  templates[dialog] = game.settings.get(MODULE_ID, "lists");
  await game.settings.set(MODULE_ID, "templates", templates);
  ui.notifications.info(`Saved FoundryGPT template "${dialog}".`);
}

async function ensureMacros() {
  if (!game.user.isGM) return;
  const macros = [
    ["Generate Scene", "scene"],
    ["Generate NPC", "npc"],
    ["Generate Item", "item"],
    ["Generate Quest", "quest"]
  ];
  for (const [name, type] of macros) {
    if (game.macros.find(macro => macro.name === name)) continue;
    await Macro.create({
      name,
      type: "script",
      img: "icons/svg/dice-target.svg",
      command: `game.modules.get("FoundryGPT").api.openGenerator("${type}");`,
      flags: { FoundryGPT: { generatedMacro: true } }
    });
  }
}

async function openChat(actor) {
  const existingDescription = actor.flags?.FoundryGPT?.description ?? "";
  const actorDescription = existingDescription || JSON.stringify(actor.system ?? {});
  const provider = providerFromSettings();
  const transcript = [];
  while (true) {
    const content = `
      <div class="foundrygpt-chat-log">
        ${transcript.map(turn => `<p><strong>You:</strong> ${foundry.utils.escapeHTML(turn.user)}</p><p><strong>${foundry.utils.escapeHTML(actor.name)}:</strong> ${foundry.utils.escapeHTML(turn.response)}</p>`).join("")}
      </div>
      <label>Message<textarea name="message" rows="3"></textarea></label>
    `;
    const chat = await foundry.applications.api.DialogV2.wait({
      window: { title: `Chat with ${actor.name}` },
      content,
      buttons: [
        { action: "send", label: "Send", default: true, callback: (_event, button) => button.form.elements.message.value },
        { action: "end", label: "End Conversation", callback: () => "__END__" }
      ],
      rejectClose: false
    });
    if (chat === "__END__" || chat == null) break;
    const message = String(chat).trim();
    if (!message) continue;
    const context = await getContextText();
    const fullPrompt = `Stay in character as ${actor.name}. Actor information: ${actorDescription}\n${context ? `Campaign context: ${context}\n` : ""}Conversation:\n${transcript.map(turn => `User: ${turn.user}\n${actor.name}: ${turn.response}`).join("\n")}\nUser: ${message}`;
    const response = await provider.generateText(fullPrompt);
    transcript.push({ user: message, response });
    await FoundryGPTStorage.saveText("Chats", actor.name, `You: ${message}\n${actor.name}: ${response}`);
  }
  ui.notifications.info(`FoundryGPT conversation with "${actor.name}" ended.`);
}

function registerSettings() {
  game.settings.registerMenu(MODULE_ID, "settingsMenu", {
    name: "FoundryGPT Settings",
    label: "Configure FoundryGPT",
    hint: "Choose models, API keys, themes, lists, context, and notetaking.",
    icon: "fas fa-robot",
    type: FoundryGPTSettings,
    restricted: false
  });

  const settings = [
    ["textApiKey", { scope: "client", config: false, type: String, default: "" }],
    ["textModel", { scope: "client", config: false, type: String, default: "gpt-4.1-mini" }],
    ["imageApiKey", { scope: "client", config: false, type: String, default: "" }],
    ["imageModel", { scope: "client", config: false, type: String, default: DEFAULT_IMAGE_MODEL }],
    ["advancedImage", { scope: "client", config: false, type: Boolean, default: false }],
    ["randomContext", { scope: "world", config: false, type: Boolean, default: false }],
    ["autoNotetaking", { scope: "world", config: false, type: Boolean, default: false }],
    ["contextWeight", { scope: "world", config: false, type: Number, default: 50 }],
    ["lists", { scope: "client", config: false, type: Object, default: FoundryGPTCore.defaultLists() }],
    ["templates", { scope: "client", config: false, type: Object, default: {} }],
    ["listsImported", { scope: "client", config: false, type: Boolean, default: false }],
    ["importedListJournalIds", { scope: "client", config: false, type: Array, default: [] }]
  ];
  for (const [key, options] of settings) game.settings.register(MODULE_ID, key, options);
}

Hooks.once("init", () => {
  registerSettings();
  game.modules.get(MODULE_ID).api = {
    openGenerator: type => new FoundryGPTApplication(type).render(true),
    generate,
    saveTemplate,
    core: FoundryGPTCore
  };
});

Hooks.once("ready", async () => {
  const imageModel = game.settings.get(MODULE_ID, "imageModel");
  if (RETIRED_IMAGE_MODELS.has(imageModel)) {
    await game.settings.set(MODULE_ID, "imageModel", DEFAULT_IMAGE_MODEL);
    ui.notifications.info(`FoundryGPT: ${imageModel} has been retired. Image model changed to GPT-Image-2.6 Sunburst; review the model and pricing in settings.`);
  }
  if (!game.settings.get(MODULE_ID, "listsImported")) {
    await loadCompendiumLists();
  }
  await ensureContextJournal();
  await ensureMacros();
  await FoundryGPTStorage.ensureFolders();
});

Hooks.on("getActorContextOptions", (actor, entries) => {
  entries.push({
    name: "Chat with",
    icon: '<i class="fas fa-comments"></i>',
    callback: () => openChat(actor)
  });
});

Hooks.on("getActorSheetHeaderButtons", (actorSheet, buttons) => {
  buttons.unshift({
    label: "Chat with",
    class: "foundrygpt-chat",
    icon: "fas fa-comments",
    onclick: () => openChat(actorSheet.actor)
  });
});

Hooks.on("chatMessage", async (chatLog, message) => {
  if (!game.settings.get(MODULE_ID, "autoNotetaking")) return true;
  const text = String(message).trim();
  if (!text) return true;
  const journal = await ensureContextJournal();
  const note = foundry.utils.escapeHTML(text).slice(0, 500);
  const page = journal.pages.find(item => item.name === "Campaign Context");
  if (page) {
    const content = `${page.text?.content ?? ""}<p>${note}</p>`;
    await page.update({ "text.content": content });
  }
  return true;
});
