import { FoundryGPTCore } from "../core.js";
import { generationFolder, renderPrompt } from "./common.js";
import { buildWorldPlan, PROCEDURAL_OPTIONS } from "./world-layout.js";

export { buildWorldPlan, seededRandom, worldTileCount } from "./world-layout.js";

const running = new Set();
const CHUNK_SIZE = 100;

function escape(value) {
  return foundry.utils.escapeHTML(String(value));
}

function paragraphs(value) {
  return escape(value).split(/\r?\n/).map(line => `<p>${line || "&nbsp;"}</p>`).join("");
}

function pagesOf(journal) {
  return journal.pages.contents ?? [...journal.pages];
}

export function worldLocationPages(journal) {
  return pagesOf(journal).filter(page => page.flags?.FoundryGPT?.worldLocation);
}

function tileNumber(page) {
  return page.flags.FoundryGPT.worldLocation.id;
}

export async function createProceduralWorld({ generator, options, lists, listRanges = {}, override, onProgress = () => {} }) {
  const plan = buildWorldPlan(generator, options, lists, override, undefined, listRanges);
  const sections = generator.output.rules.sections;
  const journal = await JournalEntry.create({
    name: `Procedural World ${new Date().toLocaleString()}`,
    folder: await generationFolder("JournalEntry"),
    ownership: { default: 0 },
    flags: { FoundryGPT: { world: {
      schemaVersion: 1, phase: "building", seed: plan.seed, tileCount: plan.tiles.length, variationShortfalls: plan.shortfalls,
      generator: structuredClone(generator), lists: structuredClone(lists), options: structuredClone(options), listRanges: structuredClone(listRanges), override
    } } }
  });
  if (!journal?.id) throw new Error("Foundry could not create the procedural world journal.");
  const pageData = [
    { name: sections.overview, flags: { FoundryGPT: { worldOverview: true } },
      text: { content: `<h2>${escape(sections.concept)}</h2>${paragraphs(override || "Add your world concept here before AI generation.")}<p>Seed: ${plan.seed}. Review and edit the locations and links before generating their descriptions.</p>` } },
    ...plan.tiles.map(tile => ({
      name: sections.location.replaceAll("{number}", String(tile.id)), flags: { FoundryGPT: { worldLocation: {
        id: tile.id, complete: false, selections: tile.selections, position: tile.position, pass: tile.pass,
        ...(tile.kind !== "border" ? { kind: tile.kind, blockId: tile.blockId, center: tile.center, layer: tile.layer,
          ...(tile.variations ? { variations: tile.variations } : {}) }
          : { kind: tile.kind, between: tile.between, progress: tile.progress })
      } } },
      text: { content: `<h2>${escape(sections.procedural)}</h2>${paragraphs(tile.prompt)}` }
    }))
  ].map(page => ({ ...page, type: "text", text: { ...page.text, format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML } }));
  try {
    const shortConcept = (override || "").trim().replace(/\s+/g, " ").slice(0, 60);
    await journal.update({ name: `${shortConcept || "Procedural World"} (${journal.id.slice(-6)})` });
    for (let index = 0; index < pageData.length; index += CHUNK_SIZE) {
      await journal.createEmbeddedDocuments("JournalEntryPage", pageData.slice(index, index + CHUNK_SIZE));
      onProgress("Creating pages", Math.min(index + CHUNK_SIZE, pageData.length), pageData.length);
    }
    const locations = new Map(worldLocationPages(journal).map(page => [tileNumber(page), page]));
    if (locations.size !== plan.tiles.length) throw new Error("Not all procedural location pages were created.");
    const updates = plan.tiles.map(tile => {
      const page = locations.get(tile.id);
      const exits = tile.neighbors.map(id => {
        const destination = locations.get(id);
        const target = plan.tiles[id - 1];
        const dx = target.position.x - tile.position.x;
        const dy = target.position.y - tile.position.y;
        const direction = dx === 1 ? "East" : dx === -1 ? "West" : dy === 1 ? "South" : "North";
        return `<li>${direction}: @UUID[${destination.uuid}]{${escape(destination.name).replace(/[{}]/g, "")}}</li>`;
      }).join("");
      return { _id: page.id, "text.content": `${page.text.content}<h2>${escape(sections.connections)}</h2>${exits ? `<ul>${exits}</ul>` : "<p>No connections.</p>"}` };
    });
    for (let index = 0; index < updates.length; index += CHUNK_SIZE) {
      await journal.updateEmbeddedDocuments("JournalEntryPage", updates.slice(index, index + CHUNK_SIZE));
      onProgress("Linking locations", Math.min(index + CHUNK_SIZE, updates.length), updates.length);
    }
    await journal.update({ "flags.FoundryGPT.world.phase": "procedural" });
  } catch (error) {
    await journal.update({ "flags.FoundryGPT.world.phase": "build-failed" });
    throw new Error(`Procedural world creation failed: ${error.message}. The incomplete journal "${journal.name}" was retained for inspection.`, { cause: error });
  }
  return journal;
}

function parseBatch(text, expected) {
  let result;
  try {
    const json = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    result = JSON.parse(json);
  } catch (error) {
    throw new Error("The AI returned invalid world batch JSON.", { cause: error });
  }
  if (!Array.isArray(result?.locations) || result.locations.length !== expected.length) throw new Error("The AI returned the wrong number of locations.");
  const byId = new Map();
  for (const location of result.locations) {
    if (!expected.includes(location?.id) || byId.has(location.id)
      || typeof location.title !== "string" || !location.title.trim()
      || typeof location.description !== "string" || !location.description.trim()
      || typeof location.npcs !== "string" || !location.npcs.trim()) {
      throw new Error("The AI returned an invalid or duplicate location. No unvalidated batch was saved.");
    }
    byId.set(location.id, location);
  }
  return byId;
}

export async function enrichWorld(journal, { provider, reviewPrompt, onProgress = () => {} }) {
  if (!journal?.id || !journal.flags?.FoundryGPT?.world || journal.isOwner === false) throw new Error("Select an owned procedural world journal.");
  if (running.has(journal.id)) throw new Error("This world is already being generated on this client.");
  const world = journal.flags.FoundryGPT.world;
  if (world.schemaVersion !== 1 || !["procedural", "complete"].includes(world.phase)) throw new Error("This procedural journal is incomplete or has an unsupported version.");
  running.add(journal.id);
  try {
    const generator = FoundryGPTCore.validateGenerator("world", world.generator);
    const locations = worldLocationPages(journal).sort((a, b) => tileNumber(a) - tileNumber(b));
    const ids = locations.map(tileNumber);
    if (ids.length !== (world.tileCount ?? world.options.tileCount) || ids.some((id, index) => id !== index + 1)) {
      throw new Error("The world is missing location pages or contains invalid or duplicate location IDs.");
    }
    const overview = pagesOf(journal).find(page => page.flags?.FoundryGPT?.worldOverview);
    if (!overview) throw new Error("The world overview page is missing.");
    if (locations.every(page => page.flags.FoundryGPT.worldLocation.complete)) {
      if (world.phase !== "complete") await journal.update({ "flags.FoundryGPT.world.phase": "complete" });
      return { completed: locations.length, total: locations.length };
    }

    let prepared = world.preparedPrompt;
    if (!prepared) {
      const contentOptions = Object.fromEntries(Object.entries(world.options).filter(([id]) => !PROCEDURAL_OPTIONS.has(id)));
      const inputs = `${generator.basePrompt}\nWorld options: ${JSON.stringify(contentOptions)}\nUser request: ${world.override || "(none)"}\nEdited overview (HTML):\n${overview.text.content}`;
      const instructions = renderPrompt(generator.preGenerationPrompt, { selectedPrompt: inputs });
      prepared = await provider.generateText(generator.preGenerationPrompt.includes("{selectedPrompt}") ? instructions : `${instructions}\n\n${inputs}`, {
        systemPrompt: "You prepare prompts for Foundry VTT generation. Return only the requested prompt, not generated content. Preserve the supplied selections and user request."
      });
      prepared = `${prepared}\n\nOriginal generation inputs:\n${inputs}`;
      if (reviewPrompt) {
        prepared = await reviewPrompt(prepared);
        if (prepared == null) return null;
        if (typeof prepared !== "string" || !prepared.trim()) throw new Error("The prepared prompt cannot be empty.");
      }
      await journal.update({ "flags.FoundryGPT.world.preparedPrompt": prepared });
    }
    if (!overview.flags.FoundryGPT.worldBibleGenerated) {
      const sampleCount = Math.min(20, locations.length);
      const sample = Array.from({ length: sampleCount }, (_, index) => {
        const page = locations[sampleCount === 1 ? 0 : Math.floor(index * (locations.length - 1) / (sampleCount - 1))];
        return { id: tileNumber(page), name: page.name, content: page.text.content.slice(0, 1200) };
      });
      const oldContent = overview.text.content;
      const bible = await provider.generateText(`${prepared}\n\nCurrent edited overview (HTML):\n${oldContent}\n\nRepresentative edited location pages (possibly truncated, not a complete inventory):\n${JSON.stringify(sample)}\n\n${generator.output.rules.biblePrompt}\nCreate original content. Return a concise world bible without changing the existing locations or connections.`);
      if (overview.text.content !== oldContent) throw new Error("The world overview changed during generation; retry to use the latest edits.");
      await overview.update({
        "text.content": `${oldContent}<h2>${escape(generator.output.rules.sections.bible)}</h2>${paragraphs(bible)}`,
        "flags.FoundryGPT.worldBibleGenerated": true
      });
    }
    const batchSize = generator.output.rules.batchSize;
    const pending = locations.filter(page => !page.flags.FoundryGPT.worldLocation.complete);
    const byUuid = new Map(locations.map(page => [page.uuid, page]));
    let completed = locations.length - pending.length;
    onProgress(completed, locations.length);
    for (let index = 0; index < pending.length; index += batchSize) {
      const batch = pending.slice(index, index + batchSize);
      const snapshots = batch.map(page => {
        const links = [...page.text.content.matchAll(/@UUID\[([^\]]+)\]|data-uuid=["']([^"']+)["']/g)]
          .map(match => byUuid.get(match[1] ?? match[2])).filter(Boolean);
        const neighbors = [...new Set(links)].slice(0, 10).map(linked => ({
          id: tileNumber(linked), name: linked.name, content: linked.text.content.slice(0, 400)
        }));
        return { id: tileNumber(page), name: page.name, content: page.text.content, neighbors };
      });
      const text = await provider.generateText(`${prepared}\n\nWorld overview and bible (HTML):\n${overview.text.content}\n\n${generator.textPrompt}\nRespect the existing location details and connections. Do not invent or alter links. Return only JSON of the form {"locations":[{"id":1,"title":"...","description":"...","npcs":"..."}]}. Return exactly the supplied IDs. The NPCs field may say none.\n\nEdited location pages (HTML):\n${JSON.stringify(snapshots)}`);
      const results = parseBatch(text, snapshots.map(page => page.id));
      for (let i = 0; i < batch.length; i++) {
        const page = batch[i];
        const snapshot = snapshots[i];
        if (page.name !== snapshot.name || page.text.content !== snapshot.content) throw new Error(`"${page.name}" changed during generation; retry to use the latest edits.`);
        const result = results.get(snapshot.id);
        await page.update({
          "text.content": `${snapshot.content}<h2>${escape(result.title)}</h2>${paragraphs(result.description)}<h3>${escape(generator.output.rules.sections.npcs)}</h3>${paragraphs(result.npcs)}`,
          "flags.FoundryGPT.worldLocation.complete": true
        });
        onProgress(++completed, locations.length);
      }
    }
    await journal.update({ "flags.FoundryGPT.world.phase": "complete" });
    return { completed, total: locations.length };
  } finally {
    running.delete(journal.id);
  }
}
