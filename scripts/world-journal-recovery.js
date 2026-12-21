import { readJournalDefinitions } from "./journal-data.js";

const WORLD_JOURNALS = new Map([
  ["fgptWorldProf001", "generators"],
  ["fgptWorldList001", "lists"]
]);

export function emptyWorldJournals(documents) {
  return documents.filter(document => WORLD_JOURNALS.has(document.id ?? document._id)
    && Array.from(document.pages ?? []).length === 0);
}

export function prepareWorldJournalRecovery(documents, recovery) {
  const targets = emptyWorldJournals(documents);
  if (!targets.length) return [];
  if (!Array.isArray(recovery)) throw new Error("The bundled world journal recovery data is invalid.");
  const sources = new Map(recovery.map(document => [document._id, document]));
  if (sources.size !== WORLD_JOURNALS.size || recovery.length !== WORLD_JOURNALS.size) {
    throw new Error("The bundled world journal recovery data is incomplete.");
  }
  for (const [id, kind] of WORLD_JOURNALS) {
    const source = sources.get(id);
    if (!source || source.flags?.FoundryGPT?.kind !== kind || !Array.isArray(source.pages) || source.pages.length !== 1) {
      throw new Error(`The bundled recovery data for ${id} is invalid.`);
    }
  }
  const definitions = readJournalDefinitions(recovery);
  if (!definitions.generators.world || !Object.keys(definitions.lists).length) throw new Error("The bundled world definitions are incomplete.");
  return targets.map(target => {
    const id = target.id ?? target._id;
    if (target.flags?.FoundryGPT?.kind !== WORLD_JOURNALS.get(id)) {
      throw new Error(`The empty world journal ${id} has unexpected metadata; it was not modified.`);
    }
    return { target, source: sources.get(id) };
  });
}

export async function recoverWorldJournals(pack, documents, recovery) {
  const targets = prepareWorldJournalRecovery(documents, recovery);
  if (!targets.length) return 0;
  if (pack.locked) throw new Error("Unlock the FoundryGPT Generation Lists compendium, then preview imports or reload to restore its empty world journals.");
  let repaired = 0;
  for (const { target, source } of targets) {
    if (Array.from(target.pages).length) continue;
    const pages = source.pages.map(({ _id, ...page }) => structuredClone(page));
    const created = await target.createEmbeddedDocuments("JournalEntryPage", pages);
    if (created?.length !== pages.length || Array.from(target.pages).length !== pages.length) {
      throw new Error(`Foundry did not restore the page in "${target.name}".`);
    }
    repaired++;
  }
  return repaired;
}
