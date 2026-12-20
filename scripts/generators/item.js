import { generationFolder, parseDocument, SHARED_SLOTS } from "./common.js";

export const itemDefinition = {
  lines: [
    "Create a system-neutral game item using these selected details.",
    "Item type: {itemType}.", "Material: {itemMaterial}.", "Craftsmanship: {itemQuality}.", "Condition: {itemCondition}.",
    "Rarity: {itemRarity}.", "Power: {itemPower}.", "Age: {itemAge}.", ...SHARED_SLOTS
  ],
  outputDefaults: {
    textPrompt: "Return JSON with name and description fields.",
    imagePrompt: "Create an image of the item described below, suitable for an item icon in Foundry VTT. The item itself is the main subject, not a character.\n{selectedPrompt}\nItem details: {description}"
  }
};

export const itemGenerator = {
  parse: (text, id) => parseDocument(text, `Generated ${id}`),
  async create({ generator, name, description, imagePath }) {
    const itemType = generator.output.documentType || (CONFIG.Item?.documentClass?.TYPES?.includes("equipment")
      ? "equipment" : CONFIG.Item?.documentClass?.TYPES?.[0] ?? "item");
    await Item.create({ name, folder: await generationFolder("Item"), type: itemType, img: imagePath, flags: { FoundryGPT: { description } } });
    ui.notifications.info(`FoundryGPT created item "${name}".`);
  }
};
