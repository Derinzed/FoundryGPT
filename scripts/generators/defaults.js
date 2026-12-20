import { sceneDefinition } from "./scene.js";
import { npcDefinition } from "./actor.js";
import { itemDefinition } from "./item.js";
import { questDefinition } from "./journal.js";

const DEFINITIONS = { scene: sceneDefinition, npc: npcDefinition, item: itemDefinition, quest: questDefinition };
const OUTPUT_TYPES = { scene: "scene", npc: "actor", item: "item", quest: "journal" };
const DEFAULT_PRE_GENERATION_PROMPT = "Rewrite the supplied generator inputs as a clear, well-organized prompt for creating the requested content. Preserve every selected detail and the user's request; do not generate the content itself or introduce conflicting details. Return only the rewritten prompt.";
export const PROMPT_TEMPLATES = Object.fromEntries(Object.entries(DEFINITIONS).map(([id, definition]) => [id, definition.lines]));
const OUTPUT_DEFAULTS = Object.fromEntries(Object.entries(DEFINITIONS).map(([id, definition]) => [OUTPUT_TYPES[id], definition.outputDefaults]));

export function withOutputDefaults(generator) {
  const defaults = OUTPUT_DEFAULTS[generator.output.type];
  return {
    ...generator,
    basePrompt: generator.output.type === "actor" && generator.basePrompt === "Create a system-neutral non-player character using these selected details."
      ? PROMPT_TEMPLATES.npc[0] : generator.basePrompt,
    preGenerationPrompt: generator.preGenerationPrompt ?? DEFAULT_PRE_GENERATION_PROMPT,
    textPrompt: generator.textPrompt ?? defaults.textPrompt,
    imagePrompt: generator.imagePrompt ?? defaults.imagePrompt,
    output: {
      ...generator.output,
      rules: { ...defaults.rules, ...generator.output.rules },
      ...(defaults.sceneScales ? { sceneScales: { ...(generator.output.sceneScales ?? defaults.sceneScales) } } : {})
    }
  };
}

export function defaultGenerators() {
  return Object.fromEntries(Object.entries(DEFINITIONS).map(([id, definition]) => {
    const lists = definition.lines.slice(1).map(prompt => {
      const key = prompt.match(/\{([^}]+)\}/)[1];
      return { key, prompt, ...definition.listOverrides?.[key] };
    });
    lists.push(...(definition.extraLists ?? []));
    return [id, withOutputDefaults({
      label: id === "npc" ? "NPC" : id[0].toUpperCase() + id.slice(1),
      basePrompt: definition.lines[0],
      options: structuredClone(definition.options ?? []),
      lists: structuredClone(lists),
      includeOtherLists: true,
      output: { type: OUTPUT_TYPES[id] }
    })];
  }));
}
