import { generationFolder, parseDocument } from "./common.js";

export const itemGenerator = {
  parse: (text, id) => parseDocument(text, `Generated ${id}`),
  async create({ generator, name, description, imagePath }) {
    const itemType = generator.output.documentType || (CONFIG.Item?.documentClass?.TYPES?.includes("equipment")
      ? "equipment" : CONFIG.Item?.documentClass?.TYPES?.[0] ?? "item");
    await Item.create({ name, folder: await generationFolder("Item"), type: itemType, img: imagePath, flags: { FoundryGPT: { description } } });
    ui.notifications.info(`FoundryGPT created item "${name}".`);
  }
};
