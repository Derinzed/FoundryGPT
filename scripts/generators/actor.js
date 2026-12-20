import { getActorTextField, appendActorNotes } from "../actor-text.js";
import { getSystemAdapter } from "../adapters/index.js";
import { generationFolder, parseJsonResponse, SHARED_SLOTS } from "./common.js";

const MODULE_ID = "FoundryGPT";

export const npcDefinition = {
  lines: [
    "Create a non-player character using these selected details.",
    "Ancestry: {npcRace}.", "Gender: {npcGender}.", "Age: {npcAge}.", "Class or role: {npcClass}.", "Character level: {npcLevel}.",
    "Background: {npcBackground}.", "Personality: {npcPersonality}.", "Motivation: {npcMotivation}.",
    "Appearance: {npcAppearance}.", "Faction: {factionType}.", ...SHARED_SLOTS
  ],
  outputDefaults: {
    textPrompt: "Create an original character with a useful description.",
    imagePrompt: "Create a character portrait of the NPC described below, suitable for an actor and token in Foundry VTT. The character is the main subject.\n{selectedPrompt}\nNPC details: {description}"
  }
};

export const actorGenerator = {
  prepare(generator, _options, selections) {
    if (!game.system?.id || !game.system?.title) throw new Error("The current game system is unavailable.");
    const actorType = generator.output.documentType || (CONFIG.Actor?.documentClass?.TYPES?.includes("npc")
      ? "npc" : CONFIG.Actor?.documentClass?.TYPES?.[0] ?? "character");
    const adapter = getSystemAdapter(game.system.id, actorType);
    const adapterState = adapter?.prepare?.(selections) ?? {};
    return {
      actorType, adapter, adapterState,
      textInstructions: `Game system: ${game.system.title} (ID: ${game.system.id}, version: ${game.system.version}). ${
        adapter ? adapter.prompt : 'Return only a JSON object with non-empty "name" and "description" strings. Do not generate statistics, equipment, spells, feats, or other game mechanics.'
      }${adapterState.instructions ? `\n${adapterState.instructions}` : ""}`,
      systemPrompt: "You are a concise Foundry VTT worldbuilding assistant. Create game-ready NPC content for the requested game system and follow the requested JSON format."
    };
  },
  parse(text, _id, state) {
    const json = parseJsonResponse(text);
    if (!json || typeof json.name !== "string" || !json.name.trim() || typeof json.description !== "string" || !json.description.trim()) {
      throw new Error("NPC generation returned an invalid response: expected JSON with a name and description.");
    }
    const data = state.adapter ? state.adapter.parse(json, state.adapterState) : null;
    return { name: json.name.trim(), description: json.description.trim(), data };
  },
  async resolve(result, state) {
    return state.adapter ? state.adapter.resolve(result.data) : null;
  },
  async create({ name, description, imagePath, state, result, resolved }) {
    const flags = { description };
    if (resolved) Object.assign(flags, { requestedItems: result.data.items.map(item => item.name), missingItems: resolved.missing });
    const actor = await Actor.create({
      name, folder: await generationFolder("Actor"), type: state.actorType, img: imagePath, prototypeToken: { texture: { src: imagePath } },
      ...(state.adapter ? { system: state.adapter.actorSystem(result.data) } : {}),
      flags: { FoundryGPT: flags }
    });
    if (!actor) throw new Error("Foundry could not create the generated NPC actor.");
    const descriptionPath = game.settings.get(MODULE_ID, "actorDescriptionPath");
    const notesPath = game.settings.get(MODULE_ID, "actorNotesPath");
    const descriptionHtml = `<p>${foundry.utils.escapeHTML(description).replace(/\n/g, "<br>")}</p>`;
    if (descriptionPath) {
      const previous = getActorTextField(actor, descriptionPath, "description");
      await actor.update({ [descriptionPath]: descriptionPath === notesPath ? `${previous}${descriptionHtml}` : descriptionHtml });
    } else {
      ui.notifications.warn("FoundryGPT: Configure the actor description field in settings to display NPC descriptions there.");
    }
    if (notesPath && notesPath !== descriptionPath) await appendActorNotes(actor, notesPath, descriptionHtml);
    if (state.adapter) await state.adapter.apply(actor, result.data, resolved);
    else ui.notifications.warn(`FoundryGPT: No NPC stat-building adapter for ${foundry.utils.escapeHTML(game.system.title)} and actor type "${foundry.utils.escapeHTML(state.actorType)}". Created an image and description only.`);
    ui.notifications.info(`FoundryGPT created NPC "${name}".`);
  }
};
