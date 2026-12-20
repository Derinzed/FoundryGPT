import { generationFolder, parseDocument } from "./common.js";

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
