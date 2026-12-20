import { generationFolder, parseDocument, SHARED_SLOTS } from "./common.js";

export const questDefinition = {
  lines: [
    "Create a system-neutral quest using these selected details.",
    "Objective: {questObjective}.", "Antagonist: {questAntagonist}.",
    "Location: {sceneLocation}.", "Complication: {questComplication}.", "Reward: {questReward}.",
    "Atmosphere: {sceneMood}.", "Faction: {factionType}.", "Threat: {threatType}.", ...SHARED_SLOTS
  ],
  outputDefaults: {
    textPrompt: "Return JSON with title and description fields.",
    imagePrompt: "Create a narrative illustration for this quest, suitable for Foundry VTT.\n{selectedPrompt}\nQuest details: {description}",
    rules: { pageName: "Quest" }
  }
};

export const journalGenerator = {
  parse: (text, id) => parseDocument(text, `Generated ${id}`),
  async create({ generator, name, description }) {
    await JournalEntry.create({
      name, folder: await generationFolder("JournalEntry"),
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
      pages: [{
        name: generator.output.rules.pageName, type: "text",
        text: { content: `<p>${foundry.utils.escapeHTML(description).replace(/\n/g, "</p><p>")}</p>`, format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML }
      }],
      flags: { FoundryGPT: { generated: true } }
    });
    ui.notifications.info(`FoundryGPT created quest journal "${name}".`);
  }
};
