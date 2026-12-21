import { FoundryGPTCore } from "./core.js";

const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);

export function readJournalDefinitions(documents) {
  const result = { lists: {}, generators: {}, provenance: { lists: {}, generators: {} } };
  for (const document of documents) {
    const metadata = document.flags?.FoundryGPT ?? {};
    const kind = metadata.kind ?? "lists";
    const version = metadata.schemaVersion ?? 1;
    if (!["lists", "generators"].includes(kind)) throw new Error(`Unknown journal kind in "${document.name}": ${kind}`);
    if (version !== 1) throw new Error(`Unsupported FoundryGPT schema version ${version} in "${document.name}".`);
    for (const page of document.pages) {
      const raw = (page.text?.content ?? "").replace(/<[^>]*>/g, "")
        .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
      if (!raw) continue;
      let definitions;
      try {
        definitions = JSON.parse(raw);
      } catch (error) {
        throw new Error(`Invalid JSON in "${document.name}" / "${page.name}": ${error.message}`);
      }
      if (!definitions || typeof definitions !== "object" || Array.isArray(definitions)) {
        throw new Error(`Definitions in "${document.name}" / "${page.name}" must be an object.`);
      }
      for (const [key, definition] of Object.entries(definitions)) {
        if (UNSAFE_KEYS.has(key) || !key.trim()) throw new Error(`Invalid definition key "${key}".`);
        if (Object.hasOwn(result[kind], key)) throw new Error(`Duplicate ${kind} definition "${key}".`);
        if (kind === "generators") FoundryGPTCore.validateGenerator(key, definition);
        else validateList(key, definition);
        result[kind][key] = definition;
        result.provenance[kind][key] = { journal: document.name, version };
      }
    }
  }
  return result;
}

export function validateList(key, list) {
  if (typeof key !== "string" || !key.trim() || UNSAFE_KEYS.has(key)) throw new Error(`Invalid list key "${key}".`);
  if (!list || typeof list !== "object" || Array.isArray(list) || typeof list.enabled !== "boolean" || !Array.isArray(list.options)) {
    throw new Error(`List "${key}" must define enabled and options.`);
  }
  if (list.generators !== undefined && (!Array.isArray(list.generators)
    || list.generators.some(id => typeof id !== "string" || !id.trim()))) {
    throw new Error(`List "${key}" has invalid generator compatibility.`);
  }
  if (list.when !== undefined && (!list.when || typeof list.when !== "object" || Array.isArray(list.when)
    || Object.entries(list.when).some(([option, value]) => !option.trim() || typeof value !== "string" || !value.trim()))) {
    throw new Error(`List "${key}" has an invalid option condition.`);
  }
  if (list.options.some(option => typeof option !== "string"
    && (!option || typeof option !== "object" || typeof option.value !== "string"))) {
    throw new Error(`List "${key}" has invalid options.`);
  }
  FoundryGPTCore.listThemes(list);
}

export function mergeImportedList(incoming, existing) {
  if (!existing) return structuredClone(incoming);
  const disabled = new Set(existing.disabledOptions ?? []);
  const previous = new Map((existing.options ?? []).map(option =>
    typeof option === "string" ? [option, !disabled.has(option)] : [option.value, option.enabled !== false && !disabled.has(option.value)]));
  const next = structuredClone(incoming);
  next.enabled = existing.enabled;
  const nextDisabled = new Set(next.disabledOptions ?? []);
  for (const option of next.options) {
    const value = typeof option === "string" ? option : option.value;
    if (!previous.has(value)) continue;
    if (previous.get(value)) nextDisabled.delete(value);
    else nextDisabled.add(value);
    if (typeof option === "object") option.enabled = previous.get(value);
  }
  next.disabledOptions = [...nextDisabled];
  return next;
}
