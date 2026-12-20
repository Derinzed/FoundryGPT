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
  "Sci-fi setting: {sciWorld}.",
  "Sci-fi location: {sciLocation}.",
  "Technology: {sciTech}.",
  "Faction: {sciFaction}.",
  "Threat: {sciThreat}."
];

