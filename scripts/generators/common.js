const pendingFolders = new Map();

export async function generationFolder(type) {
  const existing = game.folders.find(folder => folder.name === "FoundryGPT" && folder.type === type && !folder.folder);
  if (existing) return existing.id;

  if (!pendingFolders.has(type)) {
    pendingFolders.set(type, (async () => {
      const folder = await Folder.create({ name: "FoundryGPT", type });
      if (!folder?.id) throw new Error(`Foundry could not create the FoundryGPT ${type} folder.`);
      return folder.id;
    })());
  }
  const pending = pendingFolders.get(type);
  try {
    return await pending;
  } finally {
    if (pendingFolders.get(type) === pending) pendingFolders.delete(type);
  }
}

export function parseJsonResponse(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]); } catch (_error) { return null; }
}

export function parseDocument(text, fallbackName) {
  const json = parseJsonResponse(text);
  return { name: json?.name ?? json?.title ?? fallbackName, description: json?.description ?? text };
}

export function renderPrompt(template, values) {
  return template.replace(/\{(selectedPrompt|description|sceneScale|sceneScaleDetail)\}/g, (_match, key) => values[key] ?? "");
}
export const SHARED_SLOTS = [
  "Setting genre: {sceneWorld}.",
  "Technology: {sciTech}."
];

